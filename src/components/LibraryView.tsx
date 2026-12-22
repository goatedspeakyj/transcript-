import React, { useState } from 'react';
import { Check, Copy, Download, Trash2, Upload } from 'lucide-react';
import type { TranscriptData } from '../types/transcript';
import {
  countTranscriptWords,
  downloadTextFile,
  formatExactOutput,
  formatRelativeDate,
  sanitizeFileName,
} from '../utils/formatters';

interface LibraryViewProps {
  transcripts: TranscriptData[];
  onOpenTranscript: (transcript: TranscriptData) => void;
  onDeleteTranscript: (id: string) => void;
  onNewUpload: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  transcripts,
  onOpenTranscript,
  onDeleteTranscript,
  onNewUpload,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (item: TranscriptData) => {
    const formatted = formatExactOutput(item, true, item.spellingNotes || []);
    try {
      await navigator.clipboard.writeText(formatted);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = formatted;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownload = (item: TranscriptData) => {
    const formatted = formatExactOutput(item, true, item.spellingNotes || []);
    downloadTextFile(`${sanitizeFileName(item.title)}_transcript.txt`, formatted);
  };

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8 lg:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E6EC]">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Transcript Library
          </h1>
          <p className="text-sm text-[#475569]">
            Completed transcripts saved on this device for quick review, search, and export.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewUpload}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          New Upload
        </button>
      </div>

      {transcripts.length === 0 ? (
        <div className="rounded-xl border border-[#E2E6EC] bg-white px-6 py-14 text-center space-y-3">
          <p className="font-display text-base font-semibold text-[#0F172A]">
            No transcripts saved yet
          </p>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            Upload your first video or audio file to generate a complete verbatim transcript with speakers, timestamps, events, and background sounds.
          </p>
          <button
            type="button"
            onClick={onNewUpload}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Upload Video
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2E6EC] bg-white divide-y divide-[#E2E6EC] overflow-hidden">
          {transcripts.map((item) => {
            const words = countTranscriptWords(item);
            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-[#F7F8FA] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenTranscript(item)}
                  className="text-left min-w-0 flex-1 space-y-1 cursor-pointer"
                >
                  <p className="text-sm font-semibold text-[#0F172A] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span className="font-mono text-[#0F172A]">{item.duration}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.speakers.length}{' '}
                      {item.speakers.length === 1 ? 'speaker' : 'speakers'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{words.toLocaleString()} words</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeDate(item.createdAt)}</span>
                  </p>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E6EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    aria-label={`Download ${item.title}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E6EC] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTranscript(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
