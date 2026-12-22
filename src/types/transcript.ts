export interface SpeakerInfo {
  id: string;
  description: string;
  vocalCharacteristics?: string;
}

export interface TranscriptSegment {
  timestamp: string;
  endTimestamp?: string;
  speaker: string;
  text: string;
  isBackgroundConversation?: boolean;
  vocalCues?: string[];
}

export interface TimelineEvent {
  timestamp: string;
  title: string;
  description: string;
}

export interface BackgroundSound {
  timestamp: string;
  sound: string;
  description?: string;
}

export type TermCategory =
  | 'person'
  | 'place'
  | 'activity'
  | 'organization'
  | 'slang'
  | 'term';

export interface SearchableTerm {
  term: string;
  category: TermCategory;
  firstTimestamp: string;
  context: string;
}

export interface WebSource {
  title: string;
  url: string;
}

export interface SpellingResult {
  heardAs: string;
  verifiedSpelling: string;
  category: TermCategory | string;
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
  matchesVerbatim: boolean;
  sources: WebSource[];
  searchedAt?: string;
}

export interface DictionaryEntry {
  id: string;
  heardAs: string;
  preferredSpelling: string;
  category: TermCategory | string;
  note: string;
  sources?: WebSource[];
  addedAt: string;
}

export interface TranscriptData {
  id: string;
  title: string;
  duration: string;
  language: string;
  speakers: SpeakerInfo[];
  segments: TranscriptSegment[];
  summary: string;
  events: TimelineEvent[];
  backgroundSounds: BackgroundSound[];
  searchableTerms: SearchableTerm[];
  spellingNotes?: SpellingResult[];
  originalFileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  createdAt: string;
}

export type AppRoute = 'workspace' | 'spelling' | 'dictionary' | 'library';

export type TranscriptionStage =
  | 'idle'
  | 'preparing'
  | 'uploading'
  | 'processing'
  | 'transcribing'
  | 'error';
