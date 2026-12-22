import React, { useState } from 'react';
import { ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import type { DictionaryEntry, TermCategory } from '../types/transcript';
import { formatRelativeDate } from '../utils/formatters';

interface DictionaryViewProps {
  entries: DictionaryEntry[];
  onAddEntry: (entry: Omit<DictionaryEntry, 'id' | 'addedAt'>) => void;
  onRemoveEntry: (id: string) => void;
}

export const DictionaryView: React.FC<DictionaryViewProps> = ({
  entries,
  onAddEntry,
  onRemoveEntry,
}) => {
  const [preferredSpelling, setPreferredSpelling] = useState('');
  const [heardAs, setHeardAs] = useState('');
  const [category, setCategory] = useState<TermCategory>('person');
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const spelling = preferredSpelling.trim();
    if (!spelling) return;
    onAddEntry({
      preferredSpelling: spelling,
      heardAs: heardAs.trim() || spelling,
      category,
      note: note.trim(),
    });
    setPreferredSpelling('');
    setHeardAs('');
    setNote('');
  };

  const filtered = entries.filter((item) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      item.preferredSpelling.toLowerCase().includes(q) ||
      item.heardAs.toLowerCase().includes(q) ||
      item.note.toLowerCase().includes(q) ||
      String(item.category).toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8 lg:py-10 space-y-8">
      <div className="space-y-1.5 pb-6 border-b border-[#E2E6EC]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
          Personal Spelling Dictionary
        </h1>
        <p className="text-sm text-[#475569] max-w-[65ch] leading-relaxed">
          Names, places, slang, and activities saved here are kept as passive spelling references on future uploads. Scriptline never alters a speaker&apos;s actual spoken words, grammar, or slang.
        </p>
      </div>

      {/* Add new spelling entry */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E6EC] bg-white p-5 space-y-4"
      >
        <h2 className="font-display text-sm font-semibold text-[#0F172A]">
          Add a name or activity spelling
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label
              htmlFor="dict-spelling"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Correct spelling
            </label>
            <input
              id="dict-spelling"
              type="text"
              required
              value={preferredSpelling}
              onChange={(e) => setPreferredSpelling(e.target.value)}
              placeholder="e.g., Chimamanda"
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="dict-heard"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Sounds like (optional)
            </label>
            <input
              id="dict-heard"
              type="text"
              value={heardAs}
              onChange={(e) => setHeardAs(e.target.value)}
              placeholder="e.g., Chima-manda"
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="dict-cat"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Category
            </label>
            <select
              id="dict-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as TermCategory)}
              className="w-full rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] cursor-pointer"
            >
              <option value="person">Person</option>
              <option value="place">Place</option>
              <option value="activity">Activity</option>
              <option value="organization">Organization</option>
              <option value="slang">Slang</option>
              <option value="term">Term</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Save
            </button>
          </div>
        </div>
        <div>
          <label
            htmlFor="dict-note"
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            Context note (optional)
          </label>
          <input
            id="dict-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Short explanation to remember how this name or activity is used"
            className="w-full rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
          />
        </div>
      </form>

      {/* Saved dictionary list */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Saved terms ({entries.length})
          </h2>
          {entries.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter saved terms..."
                className="w-full rounded-lg border border-[#E2E6EC] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E2E6EC] bg-white px-6 py-10 text-center space-y-1">
            <p className="text-sm font-medium text-[#0F172A]">
              {entries.length === 0
                ? 'Your dictionary is empty'
                : 'No matching entries'}
            </p>
            <p className="text-xs text-[#64748B]">
              {entries.length === 0
                ? 'Save verified spellings from the Spelling Lab or add terms above.'
                : 'Try a different filter term.'}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[#E2E6EC] bg-white overflow-hidden divide-y divide-[#E2E6EC]">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 px-5 py-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#0F172A]">
                      {item.preferredSpelling}
                    </span>
                    {item.heardAs &&
                      item.heardAs.toLowerCase() !==
                        item.preferredSpelling.toLowerCase() && (
                        <span className="text-xs text-[#64748B]">
                          heard as &ldquo;{item.heardAs}&rdquo;
                        </span>
                      )}
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-[#64748B]">
                      {item.category}
                    </span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-[#94A3B8]">
                      {formatRelativeDate(item.addedAt)}
                    </span>
                  </div>
                  {item.note && (
                    <p className="text-xs text-[#475569] leading-relaxed">
                      {item.note}
                    </p>
                  )}
                  {item.sources && item.sources.length > 0 && (
                    <div className="flex flex-wrap gap-3 pt-0.5 text-xs">
                      {item.sources.slice(0, 2).map((src, idx) => (
                        <a
                          key={`${src.url}-${idx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveEntry(item.id)}
                  aria-label={`Remove ${item.preferredSpelling}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
