import type { TranscriptData, SpellingResult } from '../types/transcript';

export function parseTimestampToSeconds(ts: string): number {
  if (!ts) return 0;
  const parts = ts.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

export function formatSecondsToTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatRelativeDate(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function countTranscriptWords(transcript: TranscriptData): number {
  let count = 0;
  for (const seg of transcript.segments) {
    const words = seg.text.trim().split(/\s+/).filter(Boolean);
    count += words.length;
  }
  return count;
}

export function formatExactOutput(
  transcript: TranscriptData,
  includeSpellingNotes = true,
  extraNotes: SpellingResult[] = []
): string {
  const lines: string[] = [];

  lines.push(`VIDEO TITLE: ${transcript.title}`);
  lines.push('');
  lines.push(`DURATION: ${transcript.duration}`);
  lines.push('');
  lines.push('TRANSCRIPT:');
  lines.push('');

  for (const seg of transcript.segments) {
    const bgTag = seg.isBackgroundConversation ? ' [Background]' : '';
    lines.push(`[${seg.timestamp}] ${seg.speaker}${bgTag}: ${seg.text}`);
    lines.push('');
  }

  lines.push('ADDITIONAL OUTPUT:');
  lines.push('');

  lines.push('Speakers:');
  if (transcript.speakers.length === 0) {
    lines.push('- None identified');
  } else {
    for (const sp of transcript.speakers) {
      const extra = sp.vocalCharacteristics ? ` (${sp.vocalCharacteristics})` : '';
      lines.push(`- ${sp.id}: ${sp.description}${extra}`);
    }
  }
  lines.push('');

  lines.push('Short Summary:');
  lines.push(transcript.summary || 'No summary available.');
  lines.push('');

  lines.push('Important Events:');
  if (transcript.events.length === 0) {
    lines.push('- None noted');
  } else {
    for (const ev of transcript.events) {
      lines.push(`- [${ev.timestamp}] ${ev.title}: ${ev.description}`);
    }
  }
  lines.push('');

  lines.push('Background Sounds:');
  if (transcript.backgroundSounds.length === 0) {
    lines.push('- None noted');
  } else {
    for (const sound of transcript.backgroundSounds) {
      const desc = sound.description ? ` — ${sound.description}` : '';
      lines.push(`- [${sound.timestamp}] ${sound.sound}${desc}`);
    }
  }

  const allNotes =
    extraNotes.length > 0 ? extraNotes : transcript.spellingNotes || [];
  if (includeSpellingNotes && allNotes.length > 0) {
    lines.push('');
    lines.push('Verified Spelling Notes (Verbatim Dialogue Unchanged):');
    for (const note of allNotes) {
      const comparison = note.matchesVerbatim
        ? `${note.verifiedSpelling} (matches transcript)`
        : `Heard as "${note.heardAs}" -> Verified spelling: ${note.verifiedSpelling}`;
      lines.push(`- ${comparison} [${note.category}]: ${note.explanation}`);
    }
  }

  return lines.join('\n').trim();
}

function secondsToSrtTime(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatSRT(transcript: TranscriptData): string {
  const totalDuration = parseTimestampToSeconds(transcript.duration);
  return transcript.segments
    .map((seg, idx) => {
      const startSec = parseTimestampToSeconds(seg.timestamp);
      const nextSeg = transcript.segments[idx + 1];
      let endSec = seg.endTimestamp
        ? parseTimestampToSeconds(seg.endTimestamp)
        : nextSeg
          ? parseTimestampToSeconds(nextSeg.timestamp)
          : totalDuration > startSec
            ? totalDuration
            : startSec + 4;
      if (endSec <= startSec) {
        endSec = startSec + 3;
      }
      return `${idx + 1}\n${secondsToSrtTime(startSec)} --> ${secondsToSrtTime(endSec)}\n${seg.speaker}: ${seg.text}`;
    })
    .join('\n\n');
}

export function sanitizeFileName(name: string): string {
  return (name || 'transcript')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 80) || 'transcript';
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadWindowsShortcut(appUrl: string, name = 'Scriptline'): void {
  const content = `[InternetShortcut]\r\nURL=${appUrl}\r\nIconIndex=0\r\n`;
  downloadTextFile(`${sanitizeFileName(name)}.url`, content, 'application/internet-shortcut');
}

const SPEAKER_COLOR_PALETTE = [
  { text: 'text-[#1D4ED8]', dot: 'bg-[#1D4ED8]', soft: 'bg-[#EFF6FF]' },
  { text: 'text-[#0F766E]', dot: 'bg-[#0F766E]', soft: 'bg-[#F0FDFA]' },
  { text: 'text-[#B45309]', dot: 'bg-[#B45309]', soft: 'bg-[#FFFBEB]' },
  { text: 'text-[#6D28D9]', dot: 'bg-[#6D28D9]', soft: 'bg-[#F5F3FF]' },
  { text: 'text-[#BE123C]', dot: 'bg-[#BE123C]', soft: 'bg-[#FFF1F2]' },
  { text: 'text-[#334155]', dot: 'bg-[#475569]', soft: 'bg-[#F1F5F9]' },
];

export function getSpeakerStyle(speakerId: string, allSpeakers: string[]) {
  const idx = allSpeakers.indexOf(speakerId);
  const safeIdx = idx >= 0 ? idx : Math.abs(hashString(speakerId));
  return SPEAKER_COLOR_PALETTE[safeIdx % SPEAKER_COLOR_PALETTE.length];
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}
