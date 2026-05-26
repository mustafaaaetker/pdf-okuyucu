
export enum AppStatus {
  IDLE,
  PROCESSING_PDF,
  GENERATING_SPEECH,
  READY,
  PLAYING,
  FINISHED,
  ERROR,
}

export enum ProcessingStage {
  NONE,
  READING_PDF,
  STRUCTURING_TEXT,
  GENERATING_AUDIO,
}

export interface NarrationChunk {
  id: number;
  text: string;
}

export interface SentenceMarker {
  id: string; // e.g. "marker_chunkId_sentenceIdx"
  text: string;
  approxTimeSeconds: number;
  embedding?: number[];
  chunkId: number;
}

export interface ChunkState {
  id: number;
  text: string;
  audioBase64?: string;
  audioBuffer?: AudioBuffer | null;
  status: 'queued' | 'generating' | 'ready' | 'error';
  error?: string;
  sentences?: SentenceMarker[];
}


