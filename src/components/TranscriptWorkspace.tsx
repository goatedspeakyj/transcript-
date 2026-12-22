import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Film,
  Search,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  DictionaryEntry,
  SpellingResult,
  TranscriptData,
} from '../types/transcript';
import {
  countTranscriptWords,
  downloadTextFile,
  formatExactOutput,
  formatSecondsToTimestamp,
  formatSRT,
  getSpeakerStyle,
  parseTimestampToSeconds,
  sanitizeFileName,
} from '../utils/formatters';

interface TranscriptWorkspaceProps {
  transcript: TranscriptData;
  mediaUrl: string | null;
  isAudio: boolean;
  spellingResults: SpellingResult[];
  dictionary: DictionaryEntry[];
  pendingSeekSeconds: number | null;
  onSeekConsumed: () => void;
  onNewUpload: () => void;
  onInspectSpelling: (query: string, context: string) => void;
  onOpenSpellingLab: () => void;
}

type InspectorTab = 'summary' | 'speakers' | 'events' | 'sounds';
type TranscriptMode = 'interactive' | 'formatted';

function renderVerbatimText(text: string, searchQuery: string): React.ReactNode {
  // Highlight bracketed vocal cues ([laughs], [whispering], [shouting], [Unclear]) and search matches
  const cueRegex = /(\[[^\]]+\])/g;
  const parts = text.split(cueRegex);

  return parts.map((part, i) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const isUnclear = /unclear|inaudible/i.test(part);
      return (
        <span
          key={`cue-${i}`}
          className={`font-mono text-[12px] px-1 py-0.5 rounded ${
            isUnclear
              ? 'bg-[#FEF3C7] text-[#92400E]'
              : 'bg-[#F1F5F9] text-[#475569]'
          }`}
        >
          {part}
        </span>
      );
    }

    const q = searchQuery.trim();
    if (!q) {
      return <React.Fragment key={`txt-${i}`}>{part}</React.Fragment>;
    }

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchRegex = new RegExp(`(${escaped})`, 'gi');
    const subParts = part.split(searchRegex);
    return (
      <React.Fragment key={`txt-${i}`}>
        {subParts.map((sub, j) =>
          sub.toLowerCase() === q.toLowerCase() ? (
            <mark
              key={`m-${i}-${j}`}
              className="bg-[#DBEAFE] text-[#1E3A8A] rounded px-0.5"
            >
              {sub}
            </mark>
          ) : (
            <React.Fragment key={`s-${i}-${j}`}>{sub}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  });
}

export const TranscriptWorkspace: React.FC<TranscriptWorkspaceProps> = ({
  transcript,
  mediaUrl,
  isAudio,
  spellingResults,
  dictionary,
  pendingSeekSeconds,
  onSeekConsumed,
  onNewUpload,
  onInspectSpelling,
  onOpenSpellingLab,
}) => {
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('speakers');
  const [viewMode, setViewMode] = useState<TranscriptMode>('interactive');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>('ALL');
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [showSpellingNotes, setShowSpellingNotes] = useState(true);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const speakerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sp of transcript.speakers) ids.add(sp.id);
    for (const seg of transcript.segments) ids.add(seg.speaker);
    return Array.from(ids);
  }, [transcript]);

  const totalWords = useMemo(() => countTranscriptWords(transcript), [transcript]);

  const exactFormattedText = useMemo(
    () => formatExactOutput(transcript, showSpellingNotes, spellingResults),
    [transcript, showSpellingNotes, spellingResults]
  );

  // Seek when navigating from another tab (e.g., Spelling Lab timestamp)
  useEffect(() => {
    if (pendingSeekSeconds === null) return;
    const el = mediaRef.current;
    if (el) {
      el.currentTime = pendingSeekSeconds;
      el.play().catch(() => {});
    }
    setCurrentTime(pendingSeekSeconds);
    onSeekConsumed();
  }, [pendingSeekSeconds, onSeekConsumed]);

  // Close export menu on outside click
  useEffect(() => {
    if (!exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [exportOpen]);

  const seekToTimestamp = (ts: string) => {
    const seconds = parseTimestampToSeconds(ts);
    const el = mediaRef.current;
    if (el) {
      el.currentTime = seconds;
      el.play().catch(() => {});
    }
    setCurrentTime(seconds);
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (mediaRef.current) {
      mediaRef.current.playbackRate = rate;
    }
  };

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transcript.segments.filter((seg) => {
      if (selectedSpeaker !== 'ALL' && seg.speaker !== selectedSpeaker) {
        return false;
      }
      if (!q) return true;
      return (
        seg.text.toLowerCase().includes(q) ||
        seg.speaker.toLowerCase().includes(q) ||
        seg.timestamp.includes(q)
      );
    });
  }, [transcript.segments, selectedSpeaker, searchQuery]);

  // Find active segment based on playback time
  const activeSegmentIndex = useMemo(() => {
    if (!mediaUrl || currentTime <= 0) return -1;
    let matchIdx = -1;
    for (let i = 0; i < transcript.segments.length; i++) {
      const start = parseTimestampToSeconds(transcript.segments[i].timestamp);
      if (currentTime >= start) {
        matchIdx = i;
      } else {
        break;
      }
    }
    return matchIdx;
  }, [mediaUrl, currentTime, transcript.segments]);

  // Match non-destructive spelling notes or dictionary entries appearing in a segment
  const getNotesForSegment = (text: string): Array<{ heard: string; verified: string; explanation: string }> => {
    if (!showSpellingNotes) return [];
    const lower = text.toLowerCase();
    const matched: Array<{ heard: string; verified: string; explanation: string }> = [];
    const seen = new Set<string>();

    for (const r of spellingResults) {
      if (r.heardAs && lower.includes(r.heardAs.toLowerCase())) {
        const key = r.verifiedSpelling.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          matched.push({
            heard: r.heardAs,
            verified: r.verifiedSpelling,
            explanation: r.explanation,
          });
        }
      }
    }
    for (const d of dictionary) {
      if (d.heardAs && lower.includes(d.heardAs.toLowerCase())) {
        const key = d.preferredSpelling.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          matched.push({
            heard: d.heardAs,
            verified: d.preferredSpelling,
            explanation: d.note,
          });
        }
      }
    }
    return matched.slice(0, 3);
  };

  const handleCopyFormatted = async () => {
    try {
      await navigator.clipboard.writeText(exactFormattedText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = exactFormattedText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setExportOpen(false);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportTxt = () => {
    const base = sanitizeFileName(transcript.title);
    downloadTextFile(`${base}_transcript.txt`, exactFormattedText);
    setExportOpen(false);
  };

  const handleExportSrt = () => {
    const base = sanitizeFileName(transcript.title);
    downloadTextFile(`${base}_subtitles.srt`, formatSRT(transcript));
    setExportOpen(false);
  };

  const handleExportJson = () => {
    const base = sanitizeFileName(transcript.title);
    downloadTextFile(
      `${base}_transcript.json`,
      JSON.stringify(
        {
          ...transcript,
          spellingNotes: spellingResults,
        },
        null,
        2
      ),
      'application/json;charset=utf-8'
    );
    setExportOpen(false);
  };

  const handleSelectionLookup = (segmentText: string) => {
    const selected = window.getSelection()?.toString().trim() || '';
    const candidate =
      selected.length > 0 && selected.length <= 80
        ? selected
        : segmentText
            .replace(/\[[^\]]+\]/g, '')
            .trim()
            .split(/\s+/)
            .slice(0, 6)
            .join(' ');
    onInspectSpelling(candidate, segmentText.slice(0, 220));
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-5 lg:px-8 py-6">
      {/* Compact studio metadata header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E2E6EC]">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] truncate">
            {transcript.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B]">
            <span className="font-mono tabular-nums text-[#0F172A]">
              {transcript.duration}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {speakerIds.length}{' '}
              {speakerIds.length === 1 ? 'speaker' : 'speakers'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{totalWords.toLocaleString()} words</span>
            <span aria-hidden="true">·</span>
            <span>{transcript.language}</span>
            {transcript.events.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {transcript.events.length} events
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onNewUpload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            New Video
          </button>

          <button
            type="button"
            onClick={handleCopyFormatted}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Transcript
              </>
            )}
          </button>

          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            {exportOpen && (
              <div className="absolute right-0 mt-2 w-48 rounded-xl border border-[#E2E6EC] bg-white shadow-lg py-1.5 z-30">
                <button
                  type="button"
                  onClick={handleExportTxt}
                  className="w-full px-4 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-[#64748B]" />
                  Plain Text (.TXT)
                </button>
                <button
                  type="button"
                  onClick={handleExportSrt}
                  className="w-full px-4 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] flex items-center gap-2 cursor-pointer"
                >
                  <Film className="h-3.5 w-3.5 text-[#64748B]" />
                  Subtitles (.SRT)
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="w-full px-4 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] flex items-center gap-2 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#64748B]" />
                  Structured Data (.JSON)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main split workspace: Sticky Player/Inspector + Verbatim Transcript */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 pt-6 items-start">
        {/* Left sticky dock */}
        <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[76px] space-y-5">
          {/* Media Player Stage */}
          <div className="rounded-xl overflow-hidden bg-[#0F141C] border border-[#1E293B]">
            {mediaUrl ? (
              isAudio ? (
                <div className="p-6 space-y-4">
                  <div className="flex items-center gap-3 text-white/90">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1E293B]">
                      <Volume2 className="h-5 w-5 text-[#60A5FA]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {transcript.originalFileName || transcript.title}
                      </p>
                      <p className="text-xs font-mono text-white/60 tabular-nums">
                        {formatSecondsToTimestamp(currentTime)} / {transcript.duration}
                      </p>
                    </div>
                  </div>
                  <audio
                    ref={(node) => {
                      mediaRef.current = node;
                    }}
                    src={mediaUrl}
                    controls
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    className="w-full"
                  />
                </div>
              ) : (
                <video
                  ref={(node) => {
                    mediaRef.current = node;
                  }}
                  src={mediaUrl}
                  controls
                  playsInline
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  className="w-full aspect-video bg-black object-contain"
                />
              )
            ) : (
              <div className="aspect-video flex flex-col items-center justify-center px-6 text-center text-white/75 space-y-2">
                <Film className="h-8 w-8 text-white/40" />
                <p className="text-sm font-medium text-white/90">
                  Saved transcript preview
                </p>
                <p className="text-xs text-white/55 max-w-xs leading-relaxed">
                  Re-upload the original video file in New Video to scrub playback alongside timestamps.
                </p>
              </div>
            )}

            {/* Timecode & speed strip */}
            {mediaUrl && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[#1E293B] bg-[#141B26] text-xs text-white/80">
                <span className="font-mono tabular-nums">
                  {formatSecondsToTimestamp(currentTime)}
                  <span className="text-white/40"> / {transcript.duration}</span>
                </span>
                <div className="flex items-center gap-1">
                  {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => handleSpeedChange(rate)}
                      className={`px-1.5 py-0.5 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                        playbackRate === rate
                          ? 'bg-[#1D4ED8] text-white'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Inspector Tabs: Speakers / Summary / Events / Background Sounds */}
          <div className="rounded-xl border border-[#E2E6EC] bg-white overflow-hidden">
            <div className="flex items-center border-b border-[#E2E6EC] bg-[#F7F8FA] overflow-x-auto">
              {(
                [
                  { id: 'speakers', label: 'Speakers' },
                  { id: 'summary', label: 'Summary' },
                  { id: 'events', label: `Events (${transcript.events.length})` },
                  {
                    id: 'sounds',
                    label: `Sounds (${transcript.backgroundSounds.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`flex-1 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
                    inspectorTab === tab.id
                      ? 'border-[#1D4ED8] text-[#1D4ED8] bg-white'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4 max-h-[380px] overflow-y-auto">
              {inspectorTab === 'speakers' && (
                <div className="divide-y divide-[#F1F5F9]">
                  {transcript.speakers.map((sp) => {
                    const style = getSpeakerStyle(sp.id, speakerIds);
                    const turns = transcript.segments.filter(
                      (s) => s.speaker === sp.id
                    ).length;
                    return (
                      <div key={sp.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSpeaker((prev) =>
                                prev === sp.id ? 'ALL' : sp.id
                              )
                            }
                            className={`text-sm font-semibold hover:underline cursor-pointer ${style.text}`}
                          >
                            {sp.id}
                          </button>
                          <span className="text-xs font-mono text-[#64748B] tabular-nums">
                            {turns} {turns === 1 ? 'turn' : 'turns'}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                          {sp.description}
                        </p>
                        {sp.vocalCharacteristics && (
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            {sp.vocalCharacteristics}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {inspectorTab === 'summary' && (
                <p className="text-sm text-[#334155] leading-relaxed">
                  {transcript.summary || 'No summary generated for this video.'}
                </p>
              )}

              {inspectorTab === 'events' && (
                <div className="divide-y divide-[#F1F5F9]">
                  {transcript.events.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No separate timestamped events noted.
                    </p>
                  ) : (
                    transcript.events.map((ev, idx) => (
                      <div key={`${ev.timestamp}-${idx}`} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                        <div className="flex items-baseline gap-2">
                          <button
                            type="button"
                            onClick={() => seekToTimestamp(ev.timestamp)}
                            className="font-mono text-xs text-[#1D4ED8] hover:underline shrink-0 tabular-nums cursor-pointer"
                          >
                            [{ev.timestamp}]
                          </button>
                          <span className="text-xs font-semibold text-[#0F172A]">
                            {ev.title}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {ev.description}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {inspectorTab === 'sounds' && (
                <div className="divide-y divide-[#F1F5F9]">
                  {transcript.backgroundSounds.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No notable background sounds reported.
                    </p>
                  ) : (
                    transcript.backgroundSounds.map((sound, idx) => (
                      <div key={`${sound.timestamp}-${idx}`} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                        <div className="flex items-baseline gap-2">
                          <button
                            type="button"
                            onClick={() => seekToTimestamp(sound.timestamp)}
                            className="font-mono text-xs text-[#1D4ED8] hover:underline shrink-0 tabular-nums cursor-pointer"
                          >
                            [{sound.timestamp}]
                          </button>
                          <span className="text-xs font-semibold text-[#0F172A]">
                            {sound.sound}
                          </span>
                        </div>
                        {sound.description && (
                          <p className="text-xs text-[#475569] leading-relaxed">
                            {sound.description}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Detected spelling prompt link */}
          {transcript.searchableTerms.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E6EC] bg-white px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F172A]">
                  {transcript.searchableTerms.length} names & activities detected
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  Verify spelling without changing spoken dialogue
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenSpellingLab}
                className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Spelling Lab
              </button>
            </div>
          )}
        </aside>

        {/* Right primary transcript column */}
        <main className="lg:col-span-7 xl:col-span-8 space-y-4 min-w-0">
          {/* Transcript toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Segmented mode switch */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#ECEFF3]">
              <button
                type="button"
                onClick={() => setViewMode('interactive')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'interactive'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Interactive View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('formatted')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'formatted'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Exact Output Format
              </button>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              {viewMode === 'interactive' && (
                <>
                  <div className="relative flex-1 sm:w-56">
                    <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find word or name..."
                      className="w-full rounded-lg border border-[#E2E6EC] bg-white pl-8 pr-8 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="Filter by speaker"
                    value={selectedSpeaker}
                    onChange={(e) => setSelectedSpeaker(e.target.value)}
                    className="rounded-lg border border-[#E2E6EC] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] cursor-pointer"
                  >
                    <option value="ALL">All speakers</option>
                    {speakerIds.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {(spellingResults.length > 0 || dictionary.length > 0) && (
                <button
                  type="button"
                  onClick={() => setShowSpellingNotes((p) => !p)}
                  className="text-xs font-medium text-[#475569] hover:text-[#0F172A] underline decoration-[#CBD5E1] underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  {showSpellingNotes ? 'Hide notes' : 'Show notes'}
                </button>
              )}
            </div>
          </div>

          {viewMode === 'formatted' ? (
            <div className="rounded-xl border border-[#E2E6EC] bg-white overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-[#E2E6EC] bg-[#F7F8FA]">
                <span className="text-xs font-medium text-[#475569]">
                  Formatted verbatim document (ready to copy or export)
                </span>
                <button
                  type="button"
                  onClick={handleCopyFormatted}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  {copied ? 'Copied' : 'Copy all'}
                </button>
              </div>
              <pre className="p-6 text-[13.5px] font-mono leading-[1.7] text-[#0F172A] whitespace-pre-wrap break-words overflow-x-auto">
                {exactFormattedText}
              </pre>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2E6EC] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
              {filteredSegments.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-1.5">
                  <p className="text-sm font-medium text-[#0F172A]">
                    No matching dialogue lines
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Try clearing your search filter or choosing &ldquo;All speakers&rdquo;.
                  </p>
                </div>
              ) : (
                filteredSegments.map((seg, idx) => {
                  const style = getSpeakerStyle(seg.speaker, speakerIds);
                  const originalIdx = transcript.segments.indexOf(seg);
                  const isActive =
                    activeSegmentIndex !== -1 && originalIdx === activeSegmentIndex;
                  const segNotes = getNotesForSegment(seg.text);

                  return (
                    <div
                      key={`${seg.timestamp}-${originalIdx}-${idx}`}
                      className={`group px-5 py-4 transition-colors ${
                        isActive ? 'bg-[#EFF6FF]/70' : 'hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4">
                        <div className="flex items-center gap-2.5 sm:w-44 shrink-0">
                          <button
                            type="button"
                            onClick={() => seekToTimestamp(seg.timestamp)}
                            className="font-mono text-xs text-[#64748B] hover:text-[#1D4ED8] transition-colors tabular-nums cursor-pointer"
                            title="Jump video to this timestamp"
                          >
                            [{seg.timestamp}]
                          </button>
                          <span
                            className={`text-xs font-semibold truncate ${style.text}`}
                          >
                            {seg.speaker}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <p
                            className={`text-[15px] leading-[1.68] ${
                              seg.isBackgroundConversation
                                ? 'text-[#475569] italic'
                                : 'text-[#0F172A]'
                            }`}
                          >
                            {seg.isBackgroundConversation && (
                              <span className="not-italic text-xs text-[#64748B] mr-1.5">
                                (Background)
                              </span>
                            )}
                            {renderVerbatimText(seg.text, searchQuery)}
                          </p>

                          {/* Non-destructive spelling reference notes */}
                          {segNotes.length > 0 && (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-xs text-[#475569]">
                              {segNotes.map((note, nIdx) => (
                                <span key={`${note.verified}-${nIdx}`}>
                                  <span className="text-[#64748B]">Spelling note: </span>
                                  <span className="font-medium text-[#0F172A]">
                                    {note.verified}
                                  </span>
                                  {note.heard.toLowerCase() !== note.verified.toLowerCase() && (
                                    <span className="text-[#64748B]">
                                      {' '}
                                      (heard as &ldquo;{note.heard}&rdquo;)
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectionLookup(seg.text)}
                          title="Search spelling of a name or activity in this line"
                          className="self-start opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Search className="h-3 w-3" />
                          Check spelling
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
