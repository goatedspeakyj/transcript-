import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ExternalLink,
  Loader2,
  Search,
} from 'lucide-react';
import type {
  DictionaryEntry,
  SearchableTerm,
  SpellingResult,
  TranscriptData,
} from '../types/transcript';

interface SpellingLabPanelProps {
  transcript: TranscriptData | null;
  initialQuery?: string;
  initialContext?: string;
  results: SpellingResult[];
  dictionary: DictionaryEntry[];
  onAddResults: (newResults: SpellingResult[]) => void;
  onSaveToDictionary: (result: SpellingResult) => void;
  onJumpToTimestamp?: (timestamp: string) => void;
  onBackToTranscript?: () => void;
}

export const SpellingLabPanel: React.FC<SpellingLabPanelProps> = ({
  transcript,
  initialQuery = '',
  initialContext = '',
  results,
  dictionary,
  onAddResults,
  onSaveToDictionary,
  onJumpToTimestamp,
  onBackToTranscript,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [context, setContext] = useState(initialContext);
  const [isSearching, setIsSearching] = useState(false);
  const [searchingTerm, setSearchingTerm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isInDictionary = (result: SpellingResult) =>
    dictionary.some(
      (entry) =>
        entry.preferredSpelling.toLowerCase() ===
          result.verifiedSpelling.toLowerCase() ||
        entry.heardAs.toLowerCase() === result.heardAs.toLowerCase()
    );

  const runSearch = async (
    terms: Array<{ term: string; category?: string; context?: string }>,
    label?: string
  ) => {
    if (terms.length === 0 || isSearching) return;
    setIsSearching(true);
    setSearchingTerm(label || terms[0].term);
    setError(null);
    try {
      const response = await fetch('/api/search-spelling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          terms,
          transcriptTitle: transcript?.title,
        }),
      });
      const data = (await response.json()) as {
        results?: SpellingResult[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Search request failed.');
      }
      if (Array.isArray(data.results)) {
        const stamped = data.results.map((r) => ({
          ...r,
          searchedAt: new Date().toISOString(),
        }));
        onAddResults(stamped);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to search right now.'
      );
    } finally {
      setIsSearching(false);
      setSearchingTerm(null);
    }
  };

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    runSearch([{ term: cleaned, context: context.trim() || undefined }]);
  };

  const handleVerifyDetectedTerm = (term: SearchableTerm) => {
    runSearch(
      [
        {
          term: term.term,
          category: term.category,
          context: term.context,
        },
      ],
      term.term
    );
  };

  const handleVerifyAllDetected = () => {
    if (!transcript || transcript.searchableTerms.length === 0) return;
    const unverified = transcript.searchableTerms.filter(
      (t) =>
        !results.some(
          (r) => r.heardAs.toLowerCase() === t.term.toLowerCase()
        )
    );
    const batch = (unverified.length > 0 ? unverified : transcript.searchableTerms).slice(0, 12);
    runSearch(
      batch.map((t) => ({
        term: t.term,
        category: t.category,
        context: t.context,
      })),
      `${batch.length} detected terms`
    );
  };

  const detectedTerms = transcript?.searchableTerms || [];

  return (
    <div className="mx-auto w-full max-w-[1120px] px-6 py-8 lg:py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E6EC]">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Spelling & Activity Search
          </h1>
          <p className="text-sm text-[#475569] max-w-[65ch] leading-relaxed">
            Search names, places, organizations, slang, and activities to learn their official spelling with live web sources. Your verbatim transcript stays completely unchanged.
          </p>
        </div>
        {transcript && onBackToTranscript && (
          <button
            type="button"
            onClick={onBackToTranscript}
            className="rounded-lg border border-[#E2E6EC] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Back to Transcript
          </button>
        )}
      </div>

      {/* Custom Search Form */}
      <form
        onSubmit={handleManualSearch}
        className="rounded-xl border border-[#E2E6EC] bg-white p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label
              htmlFor="spelling-search-query"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Name, activity, place, or phrase
            </label>
            <input
              id="spelling-search-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Lagos, Afrobeats, Ngozi Okonjo-Iweala..."
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            />
          </div>
          <div className="md:col-span-5">
            <label
              htmlFor="spelling-search-context"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Context from the video (optional)
            </label>
            <input
              id="spelling-search-context"
              type="text"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="e.g., Speaker mentions a dance style or town name"
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={!query.trim() || isSearching}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:bg-[#94A3B8] disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              {isSearching && searchingTerm === query.trim() ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Search
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {/* Detected terms from active transcript */}
      {transcript && detectedTerms.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Detected names & activities in &ldquo;{transcript.title}&rdquo;
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {detectedTerms.length} terms extracted for optional spelling verification
              </p>
            </div>
            <button
              type="button"
              disabled={isSearching}
              onClick={handleVerifyAllDetected}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isSearching && searchingTerm?.includes('detected') ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
              ) : (
                <Search className="h-3.5 w-3.5 text-[#1D4ED8]" />
              )}
              Verify All Terms
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {detectedTerms.map((item, idx) => {
              const alreadyVerified = results.some(
                (r) => r.heardAs.toLowerCase() === item.term.toLowerCase()
              );
              const busyHere = isSearching && searchingTerm === item.term;
              return (
                <div
                  key={`${item.term}-${idx}`}
                  className="flex items-start justify-between gap-4 rounded-xl border border-[#E2E6EC] bg-white px-4 py-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {item.term}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        {item.category}
                      </span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">
                        ·
                      </span>
                      {onJumpToTimestamp ? (
                        <button
                          type="button"
                          onClick={() => onJumpToTimestamp(item.firstTimestamp)}
                          className="text-xs font-mono text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          {item.firstTimestamp}
                        </button>
                      ) : (
                        <span className="text-xs font-mono text-[#64748B]">
                          {item.firstTimestamp}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      {item.context}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSearching}
                    onClick={() => handleVerifyDetectedTerm(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] hover:border-[#BFDBFE] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {busyHere ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : alreadyVerified ? (
                      <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    {alreadyVerified ? 'Checked' : 'Search'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Search results table/list */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Verification results
          </h2>
          {results.length > 0 && (
            <span className="text-xs text-[#64748B] font-mono tabular-nums">
              {results.length} checked · Verbatim text untouched
            </span>
          )}
        </div>

        {isSearching && results.length === 0 ? (
          <div className="rounded-xl border border-[#E2E6EC] bg-white px-6 py-10 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
            <p className="text-sm text-[#475569]">
              Searching web sources for <span className="font-medium text-[#0F172A]">{searchingTerm}</span>...
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-[#E2E6EC] bg-white px-6 py-10 text-center space-y-1.5">
            <p className="text-sm font-medium text-[#0F172A]">
              No spelling checks run yet
            </p>
            <p className="text-xs text-[#64748B] max-w-md mx-auto leading-relaxed">
              Enter any person&apos;s name, place, organization, slang word, or activity above to verify how it is spelled while keeping the spoken transcript untouched.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E6EC] rounded-xl border border-[#E2E6EC] bg-white overflow-hidden">
            {results.map((res, idx) => {
              const saved = isInDictionary(res);
              return (
                <article key={`${res.heardAs}-${idx}`} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display text-base font-semibold text-[#0F172A]">
                          {res.verifiedSpelling}
                        </span>
                        {!res.matchesVerbatim && (
                          <span className="text-xs text-[#B45309] font-medium">
                            Heard as &ldquo;{res.heardAs}&rdquo;
                          </span>
                        )}
                        <span className="text-[#CBD5E1]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[#64748B]">
                          {res.category}
                        </span>
                        <span className="text-[#CBD5E1]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[#64748B]">
                          {res.confidence} confidence
                        </span>
                      </div>
                      <p className="text-sm text-[#475569] leading-relaxed">
                        {res.explanation}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={saved}
                      onClick={() => onSaveToDictionary(res)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        saved
                          ? 'border border-[#E2E6EC] bg-[#F7F8FA] text-[#0F766E] cursor-default'
                          : 'border border-[#E2E6EC] bg-white text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] hover:border-[#BFDBFE]'
                      }`}
                    >
                      {saved ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Saved to Dictionary
                        </>
                      ) : (
                        <>
                          <BookOpen className="h-3.5 w-3.5" />
                          Save to Dictionary
                        </>
                      )}
                    </button>
                  </div>

                  {res.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs">
                      <span className="text-[#64748B] font-medium">Sources:</span>
                      {res.sources.slice(0, 4).map((src, sIdx) => (
                        <a
                          key={`${src.url}-${sIdx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline max-w-[260px] truncate"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
