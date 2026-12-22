import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const UPLOAD_DIR = path.join(os.tmpdir(), 'scriptline-uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname || '').replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 300 * 1024 * 1024, // 300 MB max video/audio upload
  },
});

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.3gp': 'video/3gpp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.flac': 'audio/flac',
};

function resolveMimeType(file: Express.Multer.File): string {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (file.mimetype && file.mimetype !== 'application/octet-stream') {
    if (file.mimetype === 'audio/x-m4a') return 'audio/mp4';
    if (file.mimetype === 'audio/mp3') return 'audio/mpeg';
    return file.mimetype;
  }
  return EXTENSION_MIME_MAP[ext] || 'video/mp4';
}

function formatSecondsToHHMMSS(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00:00';
  const rounded = Math.round(totalSeconds);
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function safeUnlink(filePath?: string): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function extractGeminiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(raw)) {
    return 'The Gemini API key could not be validated. Please check Settings > Secrets and try again.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'Rate limit or quota reached while contacting Gemini. Please wait a moment and try again, or check your billing quota in Settings > Secrets.';
  }
  if (/UNSUPPORTED|mime/i.test(raw)) {
    return 'This video or audio format could not be processed. Try converting it to MP4, WebM, MOV, MP3, or WAV and uploading again.';
  }
  return raw || 'An unexpected error occurred while processing the request.';
}

function parseJsonSafely<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced && fenced[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const braced = trimmed.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (braced && braced[1]) {
      try {
        return JSON.parse(braced[1]) as T;
      } catch {
        // continue
      }
    }
    return null;
  }
}

function extractAllTextFromInteraction(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim().length > 0) {
    return interaction.output_text;
  }
  let collected = '';
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text' && block.text) {
          collected += block.text;
        }
      }
    }
  }
  return collected;
}

const TRANSCRIPT_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Title of the video inferred from context/content or provided filename.',
    },
    duration: {
      type: 'string',
      description: 'Total video duration strictly in HH:MM:SS format.',
    },
    language: {
      type: 'string',
      description: 'Primary spoken language(s) detected in the video.',
    },
    speakers: {
      type: 'array',
      description: 'All distinct speakers heard in the video.',
      items: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Consistent speaker identifier such as "Speaker 1", "Speaker 2", "Background Voice 1".',
          },
          description: {
            type: 'string',
            description: 'Brief role or visual/audio identifier to distinguish the speaker.',
          },
          vocalCharacteristics: {
            type: 'string',
            description: 'Brief description of tone, pace, or accent observed (optional).',
          },
        },
        required: ['id', 'description'],
      },
    },
    segments: {
      type: 'array',
      description: 'Complete verbatim transcript broken chronologically by speaker turn. Do NOT summarize or omit any spoken words.',
      items: {
        type: 'object',
        properties: {
          timestamp: {
            type: 'string',
            description: 'Start timestamp strictly in HH:MM:SS format.',
          },
          endTimestamp: {
            type: 'string',
            description: 'End timestamp strictly in HH:MM:SS format if clear.',
          },
          speaker: {
            type: 'string',
            description: 'Speaker label matching speakers[].id, e.g., "Speaker 1", "Speaker 2".',
          },
          text: {
            type: 'string',
            description: 'Exact verbatim spoken words with proper punctuation, preserving slang/language/vocal cues like [laughs], [whispering], [shouting], [sighs], and marking unintelligible words as [Unclear].',
          },
          isBackgroundConversation: {
            type: 'boolean',
            description: 'True if this line is understandable background conversation rather than the primary speaker.',
          },
          vocalCues: {
            type: 'array',
            items: { type: 'string' },
            description: 'Vocal sounds present in this turn (e.g., laughter, shouting, whispering, crying, gasp, pause).',
          },
        },
        required: ['timestamp', 'speaker', 'text'],
      },
    },
    summary: {
      type: 'string',
      description: 'Short, accurate 2-4 sentence summary of what happens and is discussed in the video.',
    },
    events: {
      type: 'array',
      description: 'Important audio/visual events throughout the video with HH:MM:SS timestamps.',
      items: {
        type: 'object',
        properties: {
          timestamp: {
            type: 'string',
            description: 'Timestamp in HH:MM:SS format.',
          },
          title: {
            type: 'string',
            description: 'Short label for the event.',
          },
          description: {
            type: 'string',
            description: 'Brief factual description of the event.',
          },
        },
        required: ['timestamp', 'title', 'description'],
      },
    },
    backgroundSounds: {
      type: 'array',
      description: 'Separate list of notable non-speech background sounds with timestamps.',
      items: {
        type: 'object',
        properties: {
          timestamp: {
            type: 'string',
            description: 'Timestamp in HH:MM:SS format.',
          },
          sound: {
            type: 'string',
            description: 'Short name of the sound (e.g., Traffic, Applause, Door slam, Music, Crowd chatter).',
          },
          description: {
            type: 'string',
            description: 'Optional extra context about the sound.',
          },
        },
        required: ['timestamp', 'sound'],
      },
    },
    searchableTerms: {
      type: 'array',
      description: 'Key names of people, places, organizations, brands, activities, or distinctive slang/terms mentioned in the video whose official spelling the user may want to verify via web search.',
      items: {
        type: 'object',
        properties: {
          term: {
            type: 'string',
            description: 'Exact name, activity, place, brand, or term as heard/written in the transcript.',
          },
          category: {
            type: 'string',
            enum: ['person', 'place', 'activity', 'organization', 'slang', 'term'],
          },
          firstTimestamp: {
            type: 'string',
            description: 'HH:MM:SS timestamp where this term first appears.',
          },
          context: {
            type: 'string',
            description: 'Short phrase or context explaining how the speaker used the term.',
          },
        },
        required: ['term', 'category', 'firstTimestamp', 'context'],
      },
    },
  },
  required: [
    'title',
    'duration',
    'language',
    'speakers',
    'segments',
    'summary',
    'events',
    'backgroundSounds',
    'searchableTerms',
  ],
};

const TRANSCRIPTION_SYSTEM_INSTRUCTION = `You are a professional video transcription specialist whose highest priority is absolute verbatim accuracy.

STRICT TRANSCRIPTION RULES:
1. Transcribe EVERY spoken word EXACTLY as heard from the beginning to the very end of the video/audio. Do NOT summarize, condense, skip sentences, or paraphrase dialogue.
2. Identify ALL speakers consistently as Speaker 1, Speaker 2, Speaker 3, etc. Use descriptive background labels like "Background Voice 1" when understandable background voices are distinct from the main speakers.
3. Add accurate chronological timestamps throughout the transcript in strict HH:MM:SS format (e.g., 00:00:05, 00:01:24, 01:02:10).
4. Include important background conversations when they are understandable, marking them with isBackgroundConversation: true.
5. Identify laughter, shouting, whispering, crying, gasping, singing, coughing, sighs, and other important vocal sounds directly inline in brackets (e.g., [laughs], [shouting], [whispering], [sighs]) AND list them in vocalCues.
6. NEVER invent, remove, sanitize, or change any dialogue. Keep false starts, repetitions, and authentic phrasing when clearly spoken.
7. Use correct punctuation and natural paragraph spacing.
8. If a word or phrase cannot be understood with confidence, mark that exact spot as [Unclear]. Do NOT guess.
9. Preserve the original spoken language, code-switching, dialect, and slang exactly as the speaker says it. Do NOT translate or standardize slang into formal language.
10. Separate dialogue by speaker turn so each segment belongs to a single speaker.

ADDITIONAL OUTPUT REQUIREMENTS:
- List all distinct speakers with brief distinguishing descriptions.
- Provide a short factual summary of the video (in the summary field only — never replacing the transcript).
- List important events with HH:MM:SS timestamps (topic changes, arrivals, visual actions, key moments).
- Provide a separate section for non-speech background sounds with HH:MM:SS timestamps.
- Extract key names of people, places, organizations, brands, activities, and distinctive slang/terms into searchableTerms so the user can verify their official spelling via search WITHOUT altering what the speaker actually said.

If a user-provided spelling dictionary is included in the prompt, use it ONLY as passive spelling reference when a speaker clearly pronounces that exact proper noun or term. Never force a word into the transcript that was not spoken.`;

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/app-info', (_req: Request, res: Response) => {
    res.json({
      appUrl: process.env.APP_URL || '',
    });
  });

  app.post('/api/transcribe', upload.single('video'), async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a video or audio file to transcribe.' });
      return;
    }

    // Stream NDJSON progress updates so large videos never look frozen
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    let geminiFileName: string | null = null;

    try {
      const mimeType = resolveMimeType(file);
      const isAudio = mimeType.startsWith('audio/');
      const providedTitle = typeof req.body.title === 'string' ? req.body.title.trim() : '';
      const contextNotes = typeof req.body.contextNotes === 'string' ? req.body.contextNotes.trim() : '';
      const rawDuration = Number(req.body.videoDurationSeconds);
      const durationHint =
        Number.isFinite(rawDuration) && rawDuration > 0
          ? formatSecondsToHHMMSS(rawDuration)
          : '';

      let dictionaryList: string[] = [];
      if (typeof req.body.dictionaryTerms === 'string' && req.body.dictionaryTerms.trim()) {
        const parsed = parseJsonSafely<Array<{ term?: string; preferredSpelling?: string; note?: string } | string>>(
          req.body.dictionaryTerms
        );
        if (Array.isArray(parsed)) {
          dictionaryList = parsed
            .map((item) => {
              if (typeof item === 'string') return item.trim();
              if (item && typeof item === 'object') {
                const spelling = item.preferredSpelling || item.term || '';
                const note = item.note ? ` (${item.note})` : '';
                return spelling ? `${spelling}${note}` : '';
              }
              return '';
            })
            .filter(Boolean)
            .slice(0, 120);
        }
      }

      const titleFallback = path.basename(file.originalname || 'Uploaded Video', path.extname(file.originalname || ''));
      const INLINE_LIMIT_BYTES = 18 * 1024 * 1024; // 18 MB threshold for direct inline base64

      let mediaInputBlock:
        | { type: 'video' | 'audio'; data: string; mime_type: string }
        | { type: 'video' | 'audio'; uri: string; mime_type: string };

      if (file.size <= INLINE_LIMIT_BYTES) {
        sendEvent({
          type: 'status',
          stage: 'preparing',
          message: `Preparing "${file.originalname}" (${(file.size / (1024 * 1024)).toFixed(1)} MB) for full verbatim analysis...`,
        });
        const buffer = fs.readFileSync(file.path);
        mediaInputBlock = {
          type: isAudio ? 'audio' : 'video',
          mime_type: mimeType,
          data: buffer.toString('base64'),
        };
      } else {
        sendEvent({
          type: 'status',
          stage: 'uploading',
          message: `Uploading "${file.originalname}" (${(file.size / (1024 * 1024)).toFixed(1)} MB) for processing...`,
        });

        const uploaded = await ai.files.upload({
          file: file.path,
          config: {
            mimeType,
            displayName: providedTitle || titleFallback,
          },
        });

        if (!uploaded.name) {
          throw new Error('File upload did not return a valid file handle.');
        }
        geminiFileName = uploaded.name;

        sendEvent({
          type: 'status',
          stage: 'processing',
          message: 'Indexing audio and video timeline before verbatim transcription...',
        });

        let activeFile = uploaded;
        const maxWaitMs = 5 * 60 * 1000;
        const startedAt = Date.now();
        while (activeFile.state === 'PROCESSING') {
          if (Date.now() - startedAt > maxWaitMs) {
            throw new Error('Timed out while processing this video. Please try a shorter or smaller clip.');
          }
          await new Promise((resolve) => setTimeout(resolve, 2500));
          activeFile = await ai.files.get({ name: geminiFileName });
        }

        if (activeFile.state === 'FAILED') {
          throw new Error('This media file could not be decoded. Please verify the file plays properly and try MP4 or WebM.');
        }

        if (!activeFile.uri) {
          throw new Error('Uploaded file did not provide an accessible URI.');
        }

        mediaInputBlock = {
          type: isAudio ? 'audio' : 'video',
          uri: activeFile.uri,
          mime_type: activeFile.mimeType || mimeType,
        };
      }

      sendEvent({
        type: 'status',
        stage: 'transcribing',
        message: 'Transcribing every spoken word, speaker change, timestamp, vocal cue, and background sound...',
      });

      const promptParts: string[] = [
        `Carefully analyze this entire ${isAudio ? 'audio recording' : 'video'} and produce a complete, 100% verbatim transcript from start to finish.`,
        `Title hint: ${providedTitle || titleFallback}`,
      ];
      if (durationHint) {
        promptParts.push(`Measured media duration: ${durationHint} (ensure timestamps fit accurately within 00:00:00 to ${durationHint}).`);
      }
      if (contextNotes) {
        promptParts.push(`User-provided context notes (do NOT invent dialogue from this, use only to recognize speakers/topic): ${contextNotes}`);
      }
      if (dictionaryList.length > 0) {
        promptParts.push(
          `Passive spelling reference dictionary (use official spelling ONLY if clearly spoken; NEVER alter the speaker's actual wording, grammar, or slang):\n- ${dictionaryList.join('\n- ')}`
        );
      }
      promptParts.push(
        'Remember: do NOT summarize instead of transcribing. Include every spoken sentence, background conversations when understandable, vocal sounds like [laughs], [shouting], [whispering], and [Unclear] for unintelligible words. Preserve original language and slang.'
      );

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: TRANSCRIPTION_SYSTEM_INSTRUCTION,
        input: [
          mediaInputBlock,
          {
            type: 'text',
            text: promptParts.join('\n\n'),
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: TRANSCRIPT_SCHEMA,
        },
        generation_config: {
          thinking_level: 'medium',
        },
        store: false,
      });

      const rawText = extractAllTextFromInteraction(interaction);
      const parsed = parseJsonSafely<Record<string, unknown>>(rawText);

      if (!parsed || !Array.isArray(parsed.segments)) {
        throw new Error('Could not parse structured transcript output from the transcription engine. Please try again.');
      }

      const normalizedTitle =
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : providedTitle || titleFallback;

      const normalizedDuration =
        typeof parsed.duration === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(parsed.duration.trim())
          ? parsed.duration.trim()
          : durationHint || '00:00:00';

      sendEvent({
        type: 'result',
        data: {
          ...parsed,
          title: normalizedTitle,
          duration: normalizedDuration,
          originalFileName: file.originalname,
          fileSizeBytes: file.size,
          mimeType,
          createdAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      sendEvent({
        type: 'error',
        message: extractGeminiErrorMessage(err),
      });
    } finally {
      safeUnlink(file.path);
      if (geminiFileName) {
        ai.files.delete({ name: geminiFileName }).catch(() => {
          // Best-effort cleanup of remote uploaded media
        });
      }
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/search-spelling', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        query?: string;
        context?: string;
        category?: string;
        transcriptTitle?: string;
        terms?: Array<{ term: string; category?: string; context?: string }>;
      };

      const inputTerms: Array<{ term: string; category?: string; context?: string }> = [];
      if (Array.isArray(body.terms) && body.terms.length > 0) {
        for (const item of body.terms.slice(0, 12)) {
          if (item && typeof item.term === 'string' && item.term.trim()) {
            inputTerms.push({
              term: item.term.trim().slice(0, 120),
              category: typeof item.category === 'string' ? item.category : undefined,
              context: typeof item.context === 'string' ? item.context.slice(0, 260) : undefined,
            });
          }
        }
      } else if (typeof body.query === 'string' && body.query.trim()) {
        inputTerms.push({
          term: body.query.trim().slice(0, 120),
          category: typeof body.category === 'string' ? body.category : undefined,
          context: typeof body.context === 'string' ? body.context.slice(0, 260) : undefined,
        });
      }

      if (inputTerms.length === 0) {
        res.status(400).json({ error: 'Provide at least one name, activity, or term to search.' });
        return;
      }

      const termsBlock = inputTerms
        .map(
          (t, i) =>
            `${i + 1}. "${t.term}"${t.category ? ` [${t.category}]` : ''}${t.context ? ` — Context from video: "${t.context}"` : ''}`
        )
        .join('\n');

      const prompt = `You are a careful transcription spelling researcher. Use Google Search to verify the official, real-world spelling and meaning of each name, place, organization, activity, slang phrase, or term heard in a video transcript${body.transcriptTitle ? ` titled "${body.transcriptTitle}"` : ''}.

Terms to research:
${termsBlock}

CRITICAL RULE: You are ONLY providing spelling verification notes and context so the human transcriber can learn the correct spelling. Do NOT rewrite or alter what the speaker said.

Return ONLY valid JSON (no extra commentary) in this exact structure:
{
  "results": [
    {
      "heardAs": "exact term searched",
      "verifiedSpelling": "most accurate official spelling (keep identical if already correct)",
      "category": "person" | "place" | "activity" | "organization" | "slang" | "term",
      "confidence": "high" | "medium" | "low",
      "explanation": "1-2 concise factual sentences explaining who/what it is and spelling notes (including alternate phonetic spellings if relevant).",
      "matchesVerbatim": true,
      "sources": [
        { "title": "source title", "url": "https://..." }
      ]
    }
  ]
}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      // Extract grounded citation links from model_output text annotations
      const groundedSources: Array<{ title: string; url: string }> = [];
      const seenUrls = new Set<string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text' && Array.isArray((block as { annotations?: unknown[] }).annotations)) {
              for (const ann of (block as { annotations?: Array<{ type?: string; url?: string; title?: string }> }).annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                  seenUrls.add(ann.url);
                  groundedSources.push({
                    title: ann.title || ann.url,
                    url: ann.url,
                  });
                }
              }
            }
          }
        }
      }

      const rawText = extractAllTextFromInteraction(interaction);
      const parsed = parseJsonSafely<{
        results?: Array<{
          heardAs?: string;
          verifiedSpelling?: string;
          category?: string;
          confidence?: string;
          explanation?: string;
          matchesVerbatim?: boolean;
          sources?: Array<{ title?: string; url?: string }>;
        }>;
      }>(rawText);

      if (!parsed || !Array.isArray(parsed.results)) {
        res.json({
          results: inputTerms.map((t) => ({
            heardAs: t.term,
            verifiedSpelling: t.term,
            category: t.category || 'term',
            confidence: 'low',
            explanation: rawText.trim().slice(0, 400) || 'No definitive match returned from search.',
            matchesVerbatim: true,
            sources: groundedSources.slice(0, 3),
          })),
          groundedSources,
        });
        return;
      }

      const cleanedResults = parsed.results.map((item, idx) => {
        const heard = (item.heardAs || inputTerms[idx]?.term || '').trim();
        const verified = (item.verifiedSpelling || heard).trim();
        const itemSources = Array.isArray(item.sources)
          ? item.sources
              .filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
              .map((s) => ({ title: s.title || s.url || 'Source', url: s.url as string }))
          : [];
        return {
          heardAs: heard,
          verifiedSpelling: verified,
          category: item.category || inputTerms[idx]?.category || 'term',
          confidence: item.confidence === 'high' || item.confidence === 'low' ? item.confidence : 'medium',
          explanation: (item.explanation || '').trim(),
          matchesVerbatim: heard.toLowerCase() === verified.toLowerCase(),
          sources: itemSources.length > 0 ? itemSources : groundedSources.slice(0, 3),
        };
      });

      res.json({
        results: cleanedResults,
        groundedSources,
      });
    } catch (err) {
      res.status(500).json({ error: extractGeminiErrorMessage(err) });
    }
  });

  // Handle multer upload errors cleanly
  app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File exceeds the 300 MB upload limit. Please compress or trim the video and try again.' });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    next(err);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Scriptline server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Scriptline server:', err);
  process.exit(1);
});
