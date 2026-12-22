import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  FileAudio,
  FileVideo,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type {
  DictionaryEntry,
  TranscriptionStage,
  TranscriptData,
} from '../types/transcript';
import { formatFileSize, formatRelativeDate } from '../utils/formatters';

const STUDIO_HERO_IMAGE =
  '/src/assets/images/studio_desk_preview_1797924011565.jpg';

const ACCEPTED_MEDIA =
  'video/*,audio/*,.mp4,.m4v,.mov,.webm,.mkv,.avi,.mpeg,.mpg,.3gp,.mp3,.wav,.m4a,.aac,.ogg,.flac';

interface UploadViewProps {
  stage: TranscriptionStage;
  stageMessage: string;
  errorMessage: string | null;
  dictionary: DictionaryEntry[];
  recentTranscripts: TranscriptData[];
  onStartTranscription: (payload: {
    file: File;
    title: string;
    contextNotes: string;
  }) => void;
  onOpenTranscript: (transcript: TranscriptData) => void;
  onClearError: () => void;
  onOpenWindowsModal: () => void;
  onOpenDictionary: () => void;
}

const STAGE_STEPS: Array<{ key: TranscriptionStage; label: string }> = [
  { key: 'uploading', label: 'Uploading media' },
  { key: 'processing', label: 'Indexing timeline' },
  { key: 'transcribing', label: 'Transcribing verbatim' },
];

export const UploadView: React.FC<UploadViewProps> = ({
  stage,
  stageMessage,
  errorMessage,
  dictionary,
  recentTranscripts,
  onStartTranscription,
  onOpenTranscript,
  onClearError,
  onOpenWindowsModal,
  onOpenDictionary,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const isBusy =
    stage === 'preparing' ||
    stage === 'uploading' ||
    stage === 'processing' ||
    stage === 'transcribing';

  const handleFileChosen = (file: File | undefined | null) => {
    if (!file) return;
    onClearError();
    setSelectedFile(file);
    if (!title.trim()) {
      const cleaned = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleaned);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    const file = e.dataTransfer.files?.[0];
    handleFileChosen(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isBusy) return;
    onStartTranscription({
      file: selectedFile,
      title: title.trim(),
      contextNotes: contextNotes.trim(),
    });
  };

  const isAudioFile = selectedFile?.type.startsWith('audio/');
  const activeStepIdx =
    stage === 'preparing'
      ? 0
      : stage === 'uploading'
        ? 0
        : stage === 'processing'
          ? 1
          : stage === 'transcribing'
            ? 2
            : -1;

  return (
    <div className="mx-auto w-full max-w-[1280px] px-6 py-10 lg:py-14 space-y-14">
      {/* Main 2-column studio split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left: Editorial headline + Uploader form */}
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-[#0F172A] leading-[1.12] [text-wrap:balance]">
              Verbatim video transcription built for accuracy
            </h1>
            <p className="text-[15px] text-[#475569] leading-relaxed max-w-[60ch]">
              Upload any video or audio file to receive a word-for-word transcript with Speaker 1 / Speaker 2 labels, HH:MM:SS timestamps, vocal sounds, background audio, and web-verified spelling notes that never alter what the speaker said.
            </p>
          </div>

          {/* Upload surface */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isBusy) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => {
                if (!isBusy && !selectedFile) {
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-xl border transition-colors bg-white p-6 ${
                isDragging
                  ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
                  : 'border-[#E2E6EC] hover:border-[#CBD5E1]'
              } ${!selectedFile && !isBusy ? 'cursor-pointer' : ''}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_MEDIA}
                className="hidden"
                disabled={isBusy}
                onChange={(e) => handleFileChosen(e.target.files?.[0])}
              />

              {isBusy ? (
                <div className="space-y-5 py-2">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-base font-semibold text-[#0F172A]">
                        Transcribing {selectedFile?.name || 'media file'}
                      </p>
                      <p className="text-sm text-[#475569] mt-0.5 leading-relaxed">
                        {stageMessage || 'Analyzing spoken dialogue and audio cues...'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E2E6EC]">
                    {STAGE_STEPS.map((s, idx) => {
                      const done = activeStepIdx > idx;
                      const current = activeStepIdx === idx;
                      return (
                        <div key={s.key} className="space-y-1.5">
                          <div
                            className={`h-1 rounded-full transition-colors ${
                              done
                                ? 'bg-[#0F766E]'
                                : current
                                  ? 'bg-[#1D4ED8]'
                                  : 'bg-[#E2E6EC]'
                            }`}
                          />
                          <p
                            className={`text-xs font-medium ${
                              current
                                ? 'text-[#1D4ED8]'
                                : done
                                  ? 'text-[#0F766E]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {s.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : selectedFile ? (
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#0F141C] text-white">
                      {isAudioFile ? (
                        <FileAudio className="h-5 w-5" />
                      ) : (
                        <FileVideo className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                        {formatFileSize(selectedFile.size)}
                        {' · '}
                        {selectedFile.type || 'Media file'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="rounded-lg border border-[#E2E6EC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      aria-label="Remove selected file"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                        setTitle('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 py-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0F172A]">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold text-[#0F172A]">
                      Drop a video or audio file here, or click to browse
                    </p>
                    <p className="text-xs text-[#64748B] mt-1">
                      MP4 · MOV · WebM · MKV · AVI · MP3 · WAV · M4A · up to 300 MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="rounded-lg border border-[#E2E6EC] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Choose File
                  </button>
                </div>
              )}
            </div>

            {selectedFile && !isBusy && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="video-title-input"
                    className="block text-xs font-medium text-[#475569] mb-1.5"
                  >
                    Video title (optional)
                  </label>
                  <input
                    id="video-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Community Interview Part 1"
                    className="w-full rounded-lg border border-[#E2E6EC] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="video-context-input"
                    className="block text-xs font-medium text-[#475569] mb-1.5"
                  >
                    Topic or speaker notes (optional)
                  </label>
                  <input
                    id="video-context-input"
                    type="text"
                    value={contextNotes}
                    onChange={(e) => setContextNotes(e.target.value)}
                    placeholder="e.g., Two hosts discussing sports"
                    className="w-full rounded-lg border border-[#E2E6EC] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <p className="flex-1 leading-relaxed">{errorMessage}</p>
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Dismiss error"
                  className="text-[#991B1B]/70 hover:text-[#991B1B] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={!selectedFile || isBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:bg-[#94A3B8] disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Transcribing...
                    </>
                  ) : (
                    'Transcribe Video'
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenWindowsModal}
                  className="text-sm font-medium text-[#475569] hover:text-[#0F172A] underline decoration-[#CBD5E1] underline-offset-4 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Get Windows app link
                </button>
              </div>

              {dictionary.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenDictionary}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>
                    {dictionary.length} saved spelling{' '}
                    {dictionary.length === 1 ? 'note' : 'notes'} referenced passively
                  </span>
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right: Clean editorial studio visual */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="relative flex-1 min-h-[280px] rounded-2xl overflow-hidden bg-[#0F141C] border border-[#E2E6EC]">
            {!imgFailed ? (
              <img
                src={STUDIO_HERO_IMAGE}
                alt="Broadcast video transcription desk showing waveform monitor and studio microphone"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F141C] to-[#1E293B] text-white/80 p-8">
                <FileVideo className="h-10 w-10 mb-3 text-[#60A5FA]" />
                <p className="font-display text-lg font-medium">
                  Scriptline Studio
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F141C]/90 via-[#0F141C]/45 to-transparent p-5 pt-16">
              <p className="font-mono text-xs text-white/80 tabular-nums">
                [00:00:05] Speaker 1: Exact words, speakers & cues
              </p>
              <p className="text-xs text-white/65 mt-1">
                Preserves slang, original language, laughter, whispers, and background audio.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Clean 3-column capability row separated by hairline dividers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-8 border-t border-[#E2E6EC]">
        <div className="space-y-1.5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            01. Complete Verbatim Format
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Every spoken word separated by speaker with HH:MM:SS timestamps, vocal cues, [Unclear] markers, summary, events, and background sounds.
          </p>
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            02. Non-Destructive Spelling Search
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Verify names, places, and activities via Google Search to learn their official spelling without altering what the speaker actually said.
          </p>
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            03. Ready for Windows Desktop
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Install Scriptline as a standalone Windows app in Edge or Chrome, save the desktop shortcut link, and export transcripts as TXT, SRT, or JSON.
          </p>
        </div>
      </div>

      {/* Recent saved transcripts */}
      {recentTranscripts.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-[#E2E6EC]">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Recent transcripts
            </h2>
            <span className="text-xs text-[#64748B] font-mono tabular-nums">
              {recentTranscripts.length} saved locally
            </span>
          </div>
          <div className="divide-y divide-[#E2E6EC] border border-[#E2E6EC] rounded-xl bg-white overflow-hidden">
            {recentTranscripts.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenTranscript(item)}
                className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-2 font-mono tabular-nums">
                    <span>{item.duration}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">
                      {item.speakers.length}{' '}
                      {item.speakers.length === 1 ? 'speaker' : 'speakers'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">
                      {formatRelativeDate(item.createdAt)}
                    </span>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] whitespace-nowrap shrink-0">
                  <Search className="h-3.5 w-3.5" />
                  Open
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
