import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Search,
} from 'lucide-react';
import { downloadWindowsShortcut } from '../utils/formatters';

const HERO_IMAGE = '/src/assets/images/studio_desk_preview_1797924011565.jpg';
const DETAIL_IMAGE =
  '/src/assets/images/studio_headphones_detail_1797924370500.jpg';

interface LandingSiteProps {
  onLaunchApp: () => void;
  onOpenSpellingLab: () => void;
  onOpenDictionary: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstallPWA: () => Promise<boolean>;
  savedCount: number;
}

type FormatPreviewTab = 'verbatim' | 'cues' | 'spelling';

const FORMAT_SAMPLES: Record<FormatPreviewTab, { caption: string; body: string }> = {
  verbatim: {
    caption: 'Output formatted exactly for copy, review, or plain-text archive.',
    body: `VIDEO TITLE: Community Studio Session

DURATION: 00:12:48

TRANSCRIPT:

[00:00:05] Speaker 1: Welcome back to the video!

[00:00:09] Speaker 2: Thanks for having me, man. [laughs] Glad we finally made this happen.

[00:00:15] Speaker 1: Let's get started. First off, tell everybody where y'all filmed near [Unclear].

ADDITIONAL OUTPUT:

Speakers:
- Speaker 1: Host asking questions from off-camera left.
- Speaker 2: Guest seated at the desk microphone.

Short Summary:
Two speakers discuss recording locations, live audience reactions, and upcoming session plans.

Important Events:
- [00:00:05] Session opening: Speaker 1 introduces the guest.
- [00:04:12] Playback demo: Audio clip plays from laptop speakers.

Background Sounds:
- [00:00:02] Chair scrape and faint street traffic.
- [00:00:10] Brief studio laughter.`,
  },
  cues: {
    caption:
      'Vocal sounds, slang, and understandable background talk stay intact.',
    body: `[00:01:18] Speaker 1: Hold up, don't cut that part out—[shouting] turn the monitor down a little bit!

[00:01:24] Speaker 2: [whispering] I think the mic picked up the hallway folks talking.

[00:01:29] Background Voice 1: [Background] Yeah, bring the tripod through the side door.

[00:01:36] Speaker 1: [sighs] Alright, we're rolling again. Let's keep it raw, exact same wording as earlier.`,
  },
  spelling: {
    caption:
      'Names and activities are verified separately so spoken words never change.',
    body: `TRANSCRIPT LINE (Unchanged):
[00:02:14] Speaker 2: We drove out to Lekki after rehearsal to catch the afrobeats set.

SPELLING LAB VERIFICATION (Saved to Dictionary):
- Lekki [Place · High confidence]
  Verified spelling matches transcript. Peninsula area in Lagos State, Nigeria.
- Afrobeats [Activity / Genre · High confidence]
  Standard capitalized spelling recorded as a reference note only.`,
  },
};

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Does Scriptline rewrite or summarize the dialogue instead of transcribing it?',
    a: 'No. Scriptline is configured strictly for verbatim transcription. Every spoken sentence, slang phrase, repetition, and vocal cue stays as heard, with unintelligible words marked [Unclear]. The short summary sits in its own separate section under Additional Output.',
  },
  {
    q: 'How does spelling search work without changing what the speaker said?',
    a: 'When you check a name, place, brand, or activity in Spelling Lab, Scriptline searches live web sources and returns the official spelling alongside clickable citations. Those results are stored as reference notes and saved to your Dictionary so the original spoken line remains untouched.',
  },
  {
    q: 'Which video and audio files can I upload?',
    a: 'You can upload MP4, MOV, WebM, MKV, AVI, MPEG, MP3, WAV, M4A, AAC, OGG, and FLAC files up to 300 MB. Uploaded media plays locally in the studio player with clickable HH:MM:SS timestamps and playback speed controls.',
  },
  {
    q: 'How do I install Scriptline as a Windows app?',
    a: 'Open the live link below in Microsoft Edge or Google Chrome on Windows 10 or 11 and select Install Scriptline (or Menu → Apps → Install this site as an app). You can also download the Scriptline.url desktop shortcut directly from this page to launch it anytime.',
  },
  {
    q: 'What export formats are supported?',
    a: 'You can copy the exact plain-text layout in one click or download transcripts as .TXT, timed .SRT subtitles for video editors and players, or structured .JSON.',
  },
];

export const LandingSite: React.FC<LandingSiteProps> = ({
  onLaunchApp,
  onOpenSpellingLab,
  onOpenDictionary,
  isInstallable,
  isInstalled,
  onInstallPWA,
  savedCount,
}) => {
  const [previewTab, setPreviewTab] = useState<FormatPreviewTab>('verbatim');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgError, setHeroImgError] = useState(false);
  const [detailImgError, setDetailImgError] = useState(false);
  const [appUrl, setAppUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [shortcutSaved, setShortcutSaved] = useState(false);

  useEffect(() => {
    fetch('/api/app-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { appUrl?: string } | null) => {
        if (data?.appUrl && /^https?:\/\//i.test(data.appUrl)) {
          setAppUrl(data.appUrl.replace(/\/$/, ''));
        }
      })
      .catch(() => {
        // Fallback to window.location.origin
      });
  }, []);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
    } catch {
      const input = document.createElement('input');
      input.value = appUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleDownloadShortcut = () => {
    downloadWindowsShortcut(appUrl, 'Scriptline');
    setShortcutSaved(true);
    setTimeout(() => setShortcutSaved(false), 2400);
  };

  const activeSample = FORMAT_SAMPLES[previewTab];

  return (
    <div className="bg-[#F7F8FA] text-[#0F172A]">
      {/* Hero Section */}
      <section className="mx-auto w-full max-w-[1280px] px-6 lg:px-8 pt-12 lg:pt-16 pb-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <h1 className="font-display text-[clamp(2.25rem,4.1vw,3.5rem)] font-semibold tracking-tight text-[#0F172A] leading-[1.08] [text-wrap:balance]">
              Every spoken word, speaker, and cue captured faithfully
            </h1>
            <p className="text-base text-[#475569] leading-[1.65] max-w-[54ch]">
              Scriptline turns uploaded videos and recordings into complete verbatim transcripts with Speaker 1 / Speaker 2 labels, HH:MM:SS timestamps, vocal sounds, background audio, and web-verified spelling notes that never alter what the speaker said.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={onLaunchApp}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Transcription Studio
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#windows"
                className="text-sm font-medium text-[#334155] hover:text-[#0F172A] underline decoration-[#CBD5E1] underline-offset-4 transition-colors whitespace-nowrap"
              >
                Get Windows app
              </a>
            </div>
            {savedCount > 0 && (
              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                {savedCount} saved {savedCount === 1 ? 'transcript' : 'transcripts'} ready in your local library
              </p>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="relative flex-1 min-h-[300px] lg:min-h-[380px] rounded-2xl overflow-hidden bg-[#0F141C] border border-[#E2E6EC]">
              {!heroImgError ? (
                <img
                  src={HERO_IMAGE}
                  alt="Scriptline transcription desk showing dual-track audio waveforms on a dark reference monitor and boom microphone"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#0F141C] to-[#1E293B] flex items-center justify-center p-8 text-white/80">
                  <span className="font-display text-lg font-medium">
                    Scriptline Studio
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F141C]/90 via-[#0F141C]/40 to-transparent p-5 pt-16">
                <p className="font-mono text-xs text-white/90 tabular-nums">
                  [00:00:05] Speaker 1: Welcome back to the video!
                </p>
                <p className="text-xs text-white/65 mt-1">
                  Synced video playback, vocal cues, and exact speaker separation.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width specification strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 mt-12 pt-8 border-t border-[#E2E6EC]">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-[#0F172A]">
              Verbatim output
            </p>
            <p className="text-xs text-[#64748B] leading-relaxed">
              No summarizing or rewriting of spoken dialogue, dialect, or slang.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-[#0F172A]">
              HH:MM:SS timecodes
            </p>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Click any line, event, or background sound to jump straight to that moment.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-[#0F172A]">
              Web-verified spellings
            </p>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Confirm names and activities with source links saved separately from speech.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-[#0F172A]">
              Windows ready
            </p>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Install as a desktop app in Edge or Chrome, or export TXT, SRT, and JSON.
            </p>
          </div>
        </div>
      </section>

      {/* Asymmetric Capabilities & Format Showcase */}
      <section
        id="features"
        className="mx-auto w-full max-w-[1280px] px-6 lg:px-8 py-14 lg:py-20 border-t border-[#E2E6EC] space-y-10"
      >
        <div className="max-w-2xl space-y-2.5">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A] [text-wrap:balance]">
            Built around how accurate transcription actually works
          </h2>
          <p className="text-[15px] text-[#475569] leading-relaxed">
            Keep raw spoken dialogue untouched while organizing speakers, vocal reactions, background sounds, and spelling references in clean separate views.
          </p>
        </div>

        <div id="format" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Wide format specimen card */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E2E6EC] bg-white overflow-hidden flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E6EC] bg-[#F7F8FA]">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                01. Structured transcript format
              </h3>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#ECEFF3]">
                {(
                  [
                    { id: 'verbatim', label: 'Exact Output' },
                    { id: 'cues', label: 'Vocal Cues' },
                    { id: 'spelling', label: 'Spelling Note' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      previewTab === tab.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 p-6 bg-white flex flex-col justify-between gap-4">
              <pre className="font-mono text-[13px] leading-[1.7] text-[#0F172A] whitespace-pre-wrap break-words">
                {activeSample.body}
              </pre>
              <p className="text-xs text-[#64748B] pt-3 border-t border-[#F1F5F9]">
                {activeSample.caption}
              </p>
            </div>
          </div>

          {/* Secondary editorial image + discipline panel */}
          <div className="lg:col-span-5 rounded-2xl border border-[#E2E6EC] bg-white overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#0F141C] overflow-hidden">
              {!detailImgError ? (
                <img
                  src={DETAIL_IMAGE}
                  alt="Matte black open-back reference headphones resting beside an annotated script notebook on a dark studio desk"
                  referrerPolicy="no-referrer"
                  onError={() => setDetailImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#0F141C] to-[#334155]" />
              )}
            </div>
            <div className="p-6 space-y-2.5 flex-1">
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                02. Clear separation of speech and sound
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Laughter, shouting, whispering, gasps, and understandable background conversations are noted inline alongside speaker turns, while non-speech sounds like traffic, applause, or music sit in their own timestamped section.
              </p>
            </div>
          </div>

          {/* Lower asymmetric row */}
          <div className="lg:col-span-5 rounded-2xl border border-[#E2E6EC] bg-white p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                03. Spelling Lab &amp; Dictionary
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Verify unfamiliar names, places, organizations, slang, and activities with live web search citations. Save confirmed spellings to your personal dictionary so future uploads recognize them passively—without altering what anyone said.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={onOpenSpellingLab}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
              >
                <Search className="h-4 w-4" />
                Open Spelling Lab
              </button>
              <button
                type="button"
                onClick={onOpenDictionary}
                className="text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:underline whitespace-nowrap cursor-pointer"
              >
                Manage Dictionary
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[#E2E6EC] bg-white p-6 space-y-5">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              04. From upload to finished archive in three steps
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2 border-t border-[#F1F5F9]">
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[#1D4ED8] font-medium">Step 1</p>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Upload media
                </p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Drop an MP4, MOV, WebM, MKV, MP3, or WAV file up to 300 MB into the studio.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[#1D4ED8] font-medium">Step 2</p>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Review &amp; verify
                </p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Click any timestamp to scrub playback, filter speakers, and check spellings with sources.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[#1D4ED8] font-medium">Step 3</p>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Copy or export
                </p>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Copy the formatted document or download .TXT, timed .SRT subtitles, or .JSON.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Windows App Download & Direct Link Section */}
      <section
        id="windows"
        className="bg-[#0F141C] text-white border-y border-[#1E293B]"
      >
        <div className="mx-auto w-full max-w-[1280px] px-6 lg:px-8 py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#93C5FD]">
                <Monitor className="h-4 w-4" />
                <span>Windows 10 &amp; Windows 11</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-[1.15] [text-wrap:balance]">
                Run Scriptline directly as a Windows desktop app
              </h2>
              <p className="text-[15px] text-white/75 leading-relaxed max-w-[56ch]">
                Install Scriptline in Microsoft Edge or Google Chrome to pin it to your taskbar and open it in its own clean window, or save the desktop shortcut link below.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isInstalled ? (
                  <span className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-medium text-white">
                    <Check className="h-4 w-4 text-[#6EE7B7]" />
                    Installed on this device
                  </span>
                ) : isInstallable ? (
                  <button
                    type="button"
                    onClick={onInstallPWA}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2563EB] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Install Windows App
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={handleDownloadShortcut}
                  className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isInstallable && !isInstalled
                      ? 'border border-white/20 bg-white/5 text-white hover:bg-white/10'
                      : 'bg-[#1D4ED8] text-white hover:bg-[#2563EB]'
                  }`}
                >
                  {shortcutSaved ? (
                    <>
                      <Check className="h-4 w-4" />
                      Shortcut Downloaded (.url)
                    </>
                  ) : (
                    <>
                      <ExternalLink className="h-4 w-4" />
                      Download Windows Shortcut (.url)
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-[#253042] bg-[#161D28] p-6 space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="site-windows-link"
                  className="block text-xs font-medium text-white/70"
                >
                  Direct app link for Windows
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="site-windows-link"
                    type="text"
                    readOnly
                    value={appUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 rounded-lg border border-[#2D3B52] bg-[#0F141C] px-3 py-2.5 text-xs sm:text-sm font-mono text-white/95 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/40"
                  />
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D3B52] bg-white/10 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-4 w-4 text-[#6EE7B7]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              <ol className="space-y-2.5 text-sm text-white/75 pt-3 border-t border-[#253042] list-decimal list-inside leading-relaxed">
                <li>
                  Open the link above in <span className="text-white font-medium">Microsoft Edge</span> or <span className="text-white font-medium">Chrome</span> on Windows.
                </li>
                <li>
                  Choose <span className="text-white font-medium">Apps → Install this site as an app</span> in Edge, or click the install icon in Chrome&apos;s address bar.
                </li>
                <li>
                  Pin the installed app to your taskbar or launch from the downloaded <span className="font-mono text-xs text-white">Scriptline.url</span> file.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section
        id="faq"
        className="mx-auto w-full max-w-[920px] px-6 lg:px-8 py-16 lg:py-20 space-y-8"
      >
        <div className="space-y-2 text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Frequently asked questions
          </h2>
          <p className="text-sm text-[#475569]">
            How verbatim accuracy, spelling lookup, exports, and desktop setup behave.
          </p>
        </div>

        <div className="divide-y divide-[#E2E6EC] border-y border-[#E2E6EC]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 py-5 text-left cursor-pointer"
                >
                  <span className="text-[15px] font-medium text-[#0F172A]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-5 pr-8 text-sm text-[#475569] leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto w-full max-w-[1280px] px-6 lg:px-8 pb-16 lg:pb-20">
        <div className="rounded-2xl border border-[#E2E6EC] bg-white px-8 py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
              Ready to transcribe your next video?
            </h2>
            <p className="text-sm text-[#475569]">
              Upload any supported video or audio file to generate a complete timestamped verbatim transcript and verify unfamiliar spellings.
            </p>
          </div>
          <button
            type="button"
            onClick={onLaunchApp}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-6 py-3 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Upload a Video
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
