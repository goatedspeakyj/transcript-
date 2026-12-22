import { useCallback, useEffect, useState } from 'react';
import { Monitor, WifiOff } from 'lucide-react';
import type {
  AppRoute,
  DictionaryEntry,
  SpellingResult,
  TranscriptData,
  TranscriptionStage,
} from './types/transcript';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { parseTimestampToSeconds } from './utils/formatters';
import { UploadView } from './components/UploadView';
import { TranscriptWorkspace } from './components/TranscriptWorkspace';
import { SpellingLabPanel } from './components/SpellingLabPanel';
import { DictionaryView } from './components/DictionaryView';
import { LibraryView } from './components/LibraryView';
import { WindowsAppModal } from './components/WindowsAppModal';
import { LandingSite } from './components/LandingSite';

type SiteRoute = 'home' | AppRoute;

async function readMediaDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const isAudio = file.type.startsWith('audio/');
      const media = document.createElement(isAudio ? 'audio' : 'video');
      media.preload = 'metadata';

      const cleanup = () => {
        URL.revokeObjectURL(url);
        media.removeAttribute('src');
        media.load();
      };

      const timeout = setTimeout(() => {
        cleanup();
        resolve(null);
      }, 4000);

      media.onloadedmetadata = () => {
        clearTimeout(timeout);
        const d = Number.isFinite(media.duration) ? media.duration : null;
        cleanup();
        resolve(d);
      };
      media.onerror = () => {
        clearTimeout(timeout);
        cleanup();
        resolve(null);
      };
      media.src = url;
    } catch {
      resolve(null);
    }
  });
}

export default function App() {
  const [route, setRoute] = useState<SiteRoute>('home');
  const [library, setLibrary] = useLocalStorage<TranscriptData[]>(
    'scriptline_library_v1',
    []
  );
  const [dictionary, setDictionary] = useLocalStorage<DictionaryEntry[]>(
    'scriptline_dictionary_v1',
    []
  );

  const [activeTranscript, setActiveTranscript] =
    useState<TranscriptData | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [isAudioMedia, setIsAudioMedia] = useState(false);

  const [stage, setStage] = useState<TranscriptionStage>('idle');
  const [stageMessage, setStageMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [spellingResults, setSpellingResults] = useState<SpellingResult[]>([]);
  const [spellingPrefill, setSpellingPrefill] = useState<{
    query: string;
    context: string;
  }>({ query: '', context: '' });
  const [pendingSeekSeconds, setPendingSeekSeconds] = useState<number | null>(
    null
  );
  const [windowsModalOpen, setWindowsModalOpen] = useState(false);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Revoke previous object URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (mediaUrl) {
        URL.revokeObjectURL(mediaUrl);
      }
    };
  }, [mediaUrl]);

  const handleStartTranscription = useCallback(
    async ({
      file,
      title,
      contextNotes,
    }: {
      file: File;
      title: string;
      contextNotes: string;
    }) => {
      setErrorMessage(null);
      setStage('preparing');
      setStageMessage('Measuring media timeline and preparing upload...');

      // Create object URL for immediate synced playback once transcription completes
      const nextUrl = URL.createObjectURL(file);
      const nextIsAudio = file.type.startsWith('audio/');

      const measuredDuration = await readMediaDuration(file);

      const formData = new FormData();
      formData.append('video', file);
      if (title) formData.append('title', title);
      if (contextNotes) formData.append('contextNotes', contextNotes);
      if (measuredDuration && measuredDuration > 0) {
        formData.append('videoDurationSeconds', String(measuredDuration));
      }
      if (dictionary.length > 0) {
        formData.append('dictionaryTerms', JSON.stringify(dictionary));
      }

      try {
        const response = await fetch('/api/transcribe', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const fallbackText = await response.text();
          let message = 'Transcription request failed.';
          try {
            const parsed = JSON.parse(fallbackText) as { error?: string };
            if (parsed.error) message = parsed.error;
          } catch {
            if (fallbackText) message = fallbackText.slice(0, 240);
          }
          throw new Error(message);
        }

        if (!response.body) {
          throw new Error('No response stream received from server.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let completedTranscript: TranscriptData | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            let evt: {
              type?: string;
              stage?: TranscriptionStage;
              message?: string;
              data?: Omit<TranscriptData, 'id'>;
            };
            try {
              evt = JSON.parse(trimmed);
            } catch {
              continue;
            }
            if (evt.type === 'status' && evt.stage) {
              setStage(evt.stage);
              setStageMessage(evt.message || '');
            } else if (evt.type === 'error') {
              throw new Error(evt.message || 'Transcription failed.');
            } else if (evt.type === 'result' && evt.data) {
              completedTranscript = {
                ...evt.data,
                id: `tr-${Date.now()}-${Math.round(Math.random() * 10000)}`,
                spellingNotes: [],
              };
            }
          }
        }

        if (!completedTranscript) {
          throw new Error(
            'The server ended the connection before finishing the transcript. Please try again.'
          );
        }

        setMediaUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setIsAudioMedia(nextIsAudio);
        setActiveTranscript(completedTranscript);
        setSpellingResults([]);
        setLibrary((prev) => [completedTranscript!, ...prev].slice(0, 40));
        setStage('idle');
        setStageMessage('');
        setRoute('workspace');
      } catch (err) {
        URL.revokeObjectURL(nextUrl);
        setStage('error');
        setStageMessage('');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to transcribe this file. Please try again.'
        );
      }
    },
    [dictionary, setLibrary]
  );

  const handleOpenTranscript = (item: TranscriptData) => {
    setActiveTranscript(item);
    setSpellingResults(item.spellingNotes || []);
    setMediaUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setRoute('workspace');
  };

  const handleNewUpload = () => {
    setActiveTranscript(null);
    setMediaUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSpellingResults([]);
    setStage('idle');
    setErrorMessage(null);
    setRoute('workspace');
  };

  const handleDeleteTranscript = (id: string) => {
    setLibrary((prev) => prev.filter((item) => item.id !== id));
    if (activeTranscript?.id === id) {
      setActiveTranscript(null);
      setMediaUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  };

  const handleAddSpellingResults = (newResults: SpellingResult[]) => {
    setSpellingResults((prev) => {
      const next = [...prev];
      for (const item of newResults) {
        const existingIdx = next.findIndex(
          (r) => r.heardAs.toLowerCase() === item.heardAs.toLowerCase()
        );
        if (existingIdx >= 0) {
          next[existingIdx] = item;
        } else {
          next.unshift(item);
        }
      }

      if (activeTranscript) {
        const updated: TranscriptData = {
          ...activeTranscript,
          spellingNotes: next,
        };
        setActiveTranscript(updated);
        setLibrary((lib) =>
          lib.map((t) => (t.id === updated.id ? updated : t))
        );
      }

      return next;
    });
  };

  const handleSaveResultToDictionary = (res: SpellingResult) => {
    setDictionary((prev) => {
      const exists = prev.some(
        (d) =>
          d.preferredSpelling.toLowerCase() ===
            res.verifiedSpelling.toLowerCase() &&
          d.heardAs.toLowerCase() === res.heardAs.toLowerCase()
      );
      if (exists) return prev;
      const entry: DictionaryEntry = {
        id: `dict-${Date.now()}-${Math.round(Math.random() * 10000)}`,
        heardAs: res.heardAs,
        preferredSpelling: res.verifiedSpelling,
        category: res.category,
        note: res.explanation,
        sources: res.sources,
        addedAt: new Date().toISOString(),
      };
      return [entry, ...prev];
    });
  };

  const handleAddManualDictionaryEntry = (
    entry: Omit<DictionaryEntry, 'id' | 'addedAt'>
  ) => {
    const newEntry: DictionaryEntry = {
      ...entry,
      id: `dict-${Date.now()}-${Math.round(Math.random() * 10000)}`,
      addedAt: new Date().toISOString(),
    };
    setDictionary((prev) => [newEntry, ...prev]);
  };

  const handleRemoveDictionaryEntry = (id: string) => {
    setDictionary((prev) => prev.filter((item) => item.id !== id));
  };

  const handleInspectSpelling = (query: string, context: string) => {
    setSpellingPrefill({ query, context });
    setRoute('spelling');
  };

  const handleJumpToTimestamp = (timestamp: string) => {
    setPendingSeekSeconds(parseTimestampToSeconds(timestamp));
    setRoute('workspace');
  };

  const appNavItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'workspace', label: 'Workspace' },
    { id: 'spelling', label: 'Spelling Lab' },
    { id: 'dictionary', label: 'Dictionary' },
    { id: 'library', label: 'Library' },
  ];

  const isSiteHome = route === 'home';

  const navigateTo = (next: SiteRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E6EC]">
        <div className="mx-auto h-full w-full max-w-[1440px] px-5 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Scriptline
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          {isSiteHome ? (
            <nav
              aria-label="Website navigation"
              className="hidden md:flex items-center gap-7"
            >
              <a
                href="#features"
                className="text-sm font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap shrink-0 transition-colors"
              >
                Features
              </a>
              <a
                href="#format"
                className="text-sm font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap shrink-0 transition-colors"
              >
                Format
              </a>
              <a
                href="#windows"
                className="text-sm font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap shrink-0 transition-colors"
              >
                Windows
              </a>
              <a
                href="#faq"
                className="text-sm font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap shrink-0 transition-colors"
              >
                FAQ
              </a>
            </nav>
          ) : (
            <nav
              aria-label="App navigation"
              className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
            >
              {appNavItems.map((item) => {
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D4ED8] text-[#0F172A]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {isSiteHome ? (
              <button
                type="button"
                onClick={() => navigateTo('workspace')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F141C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Launch App
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setWindowsModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F141C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Monitor className="h-3.5 w-3.5" />
                {isInstalled ? 'Desktop Link' : 'Windows App'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main viewport */}
      <div className="flex-1">
        {route === 'home' && (
          <LandingSite
            onLaunchApp={() => navigateTo('workspace')}
            onOpenSpellingLab={() => navigateTo('spelling')}
            onOpenDictionary={() => navigateTo('dictionary')}
            isInstallable={isInstallable}
            isInstalled={isInstalled}
            onInstallPWA={install}
            savedCount={library.length}
          />
        )}

        {route === 'workspace' && !activeTranscript && (
          <UploadView
            stage={stage}
            stageMessage={stageMessage}
            errorMessage={errorMessage}
            dictionary={dictionary}
            recentTranscripts={library}
            onStartTranscription={handleStartTranscription}
            onOpenTranscript={handleOpenTranscript}
            onClearError={() => setErrorMessage(null)}
            onOpenWindowsModal={() => setWindowsModalOpen(true)}
            onOpenDictionary={() => setRoute('dictionary')}
          />
        )}

        {route === 'workspace' && activeTranscript && (
          <TranscriptWorkspace
            transcript={activeTranscript}
            mediaUrl={mediaUrl}
            isAudio={isAudioMedia}
            spellingResults={spellingResults}
            dictionary={dictionary}
            pendingSeekSeconds={pendingSeekSeconds}
            onSeekConsumed={() => setPendingSeekSeconds(null)}
            onNewUpload={handleNewUpload}
            onInspectSpelling={handleInspectSpelling}
            onOpenSpellingLab={() => setRoute('spelling')}
          />
        )}

        {route === 'spelling' && (
          <SpellingLabPanel
            key={`${spellingPrefill.query}-${spellingPrefill.context}`}
            transcript={activeTranscript}
            initialQuery={spellingPrefill.query}
            initialContext={spellingPrefill.context}
            results={spellingResults}
            dictionary={dictionary}
            onAddResults={handleAddSpellingResults}
            onSaveToDictionary={handleSaveResultToDictionary}
            onJumpToTimestamp={
              activeTranscript ? handleJumpToTimestamp : undefined
            }
            onBackToTranscript={
              activeTranscript ? () => setRoute('workspace') : undefined
            }
          />
        )}

        {route === 'dictionary' && (
          <DictionaryView
            entries={dictionary}
            onAddEntry={handleAddManualDictionaryEntry}
            onRemoveEntry={handleRemoveDictionaryEntry}
          />
        )}

        {route === 'library' && (
          <LibraryView
            transcripts={library}
            onOpenTranscript={handleOpenTranscript}
            onDeleteTranscript={handleDeleteTranscript}
            onNewUpload={handleNewUpload}
          />
        )}
      </div>

      {/* Minimal quiet footer */}
      <footer className="border-t border-[#E2E6EC] bg-white">
        <div className="mx-auto w-full max-w-[1440px] px-5 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>
            Scriptline · Verbatim video transcription &amp; spelling verification
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="text-[#475569] hover:text-[#0F172A] hover:underline cursor-pointer"
            >
              Website
            </button>
            <button
              type="button"
              onClick={() => navigateTo('workspace')}
              className="text-[#475569] hover:text-[#0F172A] hover:underline cursor-pointer"
            >
              Launch App
            </button>
            <button
              type="button"
              onClick={() => setWindowsModalOpen(true)}
              className="text-[#475569] hover:text-[#0F172A] hover:underline cursor-pointer"
            >
              Windows Shortcut (.url)
            </button>
          </div>
        </div>
      </footer>

      {/* Offline indicator */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#B45309] px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline — Saved transcripts &amp; dictionary remain available.</span>
        </div>
      )}

      {/* Windows App & Link Modal */}
      <WindowsAppModal
        open={windowsModalOpen}
        onClose={() => setWindowsModalOpen(false)}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        onInstall={install}
      />
    </div>
  );
}
