import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppStatus, ProcessingStage, ChunkState, NarrationChunk, SentenceMarker } from './types';
import { structurePdfText, generateSpeech, hasCustomApiKey } from './services/geminiService';
import { FileUpload } from './components/FileUpload';
import { ProcessingProgress } from './components/ProcessingProgress';
import { AudioBookPlayer } from './components/AudioBookPlayer';
import { SettingsModal } from './components/SettingsModal';
import { BookAssistant } from './components/BookAssistant';
import { Settings } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { mergeAudioBuffers, downloadAudioBufferAsWav } from './utils/audioUtils';

// --- AUDIO UTILITY DECODERS ---

// Base64 decoding for raw bytes
const decode = (base64: string): Uint8Array => {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
};

// Raw 16-bit Mono PCM data (24kHz) to AudioBuffer
const decodeAudioData = async (
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> => {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
};

// Text chunking utility into around 150 words per chunk
const chunkText = (text: string, chunkSizeInWords: number = 150): NarrationChunk[] => {
  const sentences = text.match(/[^.!?…]+[.!?…]?/g) || [];
  const chunks: NarrationChunk[] = [];
  let currentChunk = "";
  let chunkId = 0;

  for (const sentence of sentences) {
    const trimmedSentence = sentence.trim();
    if (trimmedSentence.length === 0) continue;

    const sentenceWords = trimmedSentence.split(/\s+/).length;
    const currentChunkWords = currentChunk.trim().split(/\s+/).length;

    if (currentChunkWords + sentenceWords > chunkSizeInWords && currentChunk.length > 0) {
      chunks.push({ id: chunkId++, text: currentChunk.trim() });
      currentChunk = trimmedSentence;
    } else {
      currentChunk += ` ${trimmedSentence}`;
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push({ id: chunkId++, text: currentChunk.trim() });
  }

  return chunks;
};

export default function App() {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [stage, setStage] = useState<ProcessingStage>(ProcessingStage.NONE);
  
  // Settings modal state
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [hasCustomKey, setHasCustomKey] = useState<boolean>(false);

  // Sync custom key state on mount
  useEffect(() => {
    setHasCustomKey(hasCustomApiKey());
  }, []);

  const handleCloseSettings = () => {
    setIsSettingsOpen(false);
    setHasCustomKey(hasCustomApiKey());
  };
  
  // Real-time progress trackers
  const [pdfPagesRead, setPdfPagesRead] = useState<number>(0);
  const [pdfPagesTotal, setPdfPagesTotal] = useState<number>(0);
  const [readyChunks, setReadyChunks] = useState<number>(0);
  
  // Audio state
  const [chunksState, setChunksState] = useState<ChunkState[]>([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [error, setError] = useState<string | null>(null);

  // Playback modes states (derived)
  const isPlayingCombined = chunksState.length > 1 && currentChunkIndex === chunksState.length - 1;

  // Web Audio Context Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playOffsetRef = useRef<number>(0);
  const playStartTimeRef = useRef<number>(0);
  const ignoreEndedEventRef = useRef<boolean>(false);
  
  // Process Cancellation and generation Refs
  const currentProcessIdRef = useRef<number>(0);

  // Initialize Audio Worker on Mount
  useEffect(() => {
    // CDN endpoints for pdfjs worker matching the exact version of the loaded API
    const pdfjsVersion = pdfjsLib.version || '5.4.296';
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://aistudiocdn.com/pdfjs-dist@${pdfjsVersion}/build/pdf.worker.mjs`;
    audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    
    return () => {
      audioContextRef.current?.close();
    };
  }, []);

  // Background speech synthesis sequentially
  const generateBackgroundSpeech = useCallback(async (initialChunks: NarrationChunk[]) => {
    const processId = ++currentProcessIdRef.current;
    setReadyChunks(0);
    setStage(ProcessingStage.GENERATING_AUDIO);

    // Initialize states
    const initialStates: ChunkState[] = initialChunks.map(c => ({
      id: c.id,
      text: c.text,
      status: 'queued' as const,
    }));
    
    // If multiple chapters exist, append a placeholder for the combined track at the list end
    if (initialChunks.length > 1) {
      initialStates.push({
        id: initialChunks.length,
        text: "Kitabet (Anlatım): Kitabın tamamı, tüm bölümler birleşik ve kesintisiz.",
        status: 'queued' as const,
        sentences: []
      });
    }
    setChunksState(initialStates);

    for (let i = 0; i < initialChunks.length; i++) {
      // Abort if a new PDF has been processed in the meantime
      if (processId !== currentProcessIdRef.current) {
        console.log("Cancelling background synthesis process:", processId);
        return;
      }

      setChunksState(prev => prev.map((ch, idx) => idx === i ? { ...ch, status: 'generating' } : ch));

      try {
        const rawText = initialChunks[i].text;
        
        // Apply the detailed text cleaning and audiobook editing prompt to this section
        const structuredText = await structurePdfText(rawText);
        
        // Synthesize speech from the structured, cleaned audiobook text (pass chunk index as chunkId)
        const speechRes = await generateSpeech(structuredText, i);
        const base64Audio = speechRes.audio;
        const sentenceMarkers = speechRes.sentences || [];
        
        // Decode to AudioBuffer
        let audioBuf: AudioBuffer | null = null;
        if (audioContextRef.current) {
          const audioData = decode(base64Audio);
          audioBuf = await decodeAudioData(audioData, audioContextRef.current, 24000, 1);
        }

        if (processId !== currentProcessIdRef.current) return;

        setChunksState(prev => prev.map((ch, idx) => idx === i ? {
          ...ch,
          text: structuredText, // Keep the cleaned, structured text in the UI
          audioBase64: base64Audio,
          audioBuffer: audioBuf,
          status: 'ready',
          sentences: sentenceMarkers
        } : ch));

        setReadyChunks(prev => prev + 1);

        // Auto transition overall screen to READY once Chapter 1 (index 0) is ready to play
        if (i === 0) {
          setStatus(AppStatus.READY);
        }

      } catch (err: any) {
        console.error(`Error in sequential voice synthesis for chunk ${i}:`, err);
        if (processId !== currentProcessIdRef.current) return;
        setChunksState(prev => prev.map((ch, idx) => idx === i ? {
          ...ch,
          status: 'error',
          error: err.message || "Bilinmeyen ses üreteç hatası"
        } : ch));
      }
    }
  }, []);

  // Main Handle PDF reader select
  const handleFileSelect = useCallback(async (file: File, mode: 'chunk' | 'single') => {
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      setError("Dosya boyutu 50MB'den büyük olamaz.");
      setStatus(AppStatus.ERROR);
      return;
    }
    
    // Increment Process ID to cancel any running loops
    currentProcessIdRef.current++;
    
    // Stop any active playing nodes
    stopCurrentAudio(true);
    
    setError(null);
    setStatus(AppStatus.PROCESSING_PDF);
    setStage(ProcessingStage.READING_PDF);
    setPdfPagesRead(0);
    setPdfPagesTotal(0);

    try {
      const fileReader = new FileReader();
      fileReader.onload = async (event) => {
        try {
          if (!event.target?.result) {
            throw new Error("Dosya okunamadı.");
          }
          const typedarray = new Uint8Array(event.target.result as ArrayBuffer);
          const pdf = await pdfjsLib.getDocument(typedarray).promise;
          
          setPdfPagesTotal(pdf.numPages);
          let fullText = '';
          
          for (let i = 1; i <= pdf.numPages; i++) {
            setPdfPagesRead(i);
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            fullText += textContent.items.map(item => 'str' in item ? item.str : '').join(' ');
          }

          setStage(ProcessingStage.STRUCTURING_TEXT);
          
          // Conditionally chunk text based on selected option:
          // 'single' treats the entire book text as a single log / section.
          // 'chunk' divides it into standard ~150 word segments.
          const chunks = mode === 'single'
            ? [{ id: 0, text: fullText.trim() }]
            : chunkText(fullText);
          
          setCurrentChunkIndex(0);
          
          // Trigger the sequential background generator loop
          generateBackgroundSpeech(chunks);

        } catch (innerErr: any) {
          console.error(innerErr);
          setError(innerErr.message || "PDF yüklenirken veya analiz edilirken hata oluştu.");
          setStatus(AppStatus.ERROR);
        }
      };
      
      fileReader.readAsArrayBuffer(file);
    } catch (e: any) {
      console.error(e);
      setError(e.message || "Belge okuyucu başlatılamadı.");
      setStatus(AppStatus.ERROR);
    }
  }, [generateBackgroundSpeech]);

  // Handle Play Chunk Node Builder
  const playChunk = useCallback(async (index: number, startFromBeginning: boolean = true) => {
    if (!audioContextRef.current) return;

    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume();
    }

    // Terminate running sources
    if (audioSourceRef.current) {
      ignoreEndedEventRef.current = true;
      try {
        audioSourceRef.current.stop();
      } catch (e) {}
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }

    if (startFromBeginning) {
      playOffsetRef.current = 0;
    }

    const chunk = chunksState[index];
    if (!chunk || chunk.status !== 'ready' || !chunk.audioBuffer) {
      setIsPlaying(false);
      return;
    }

    const source = audioContextRef.current.createBufferSource();
    source.buffer = chunk.audioBuffer;
    source.playbackRate.value = playbackSpeed;
    source.connect(audioContextRef.current.destination);

    playStartTimeRef.current = audioContextRef.current.currentTime;
    
    // Play with start offset parameter
    source.start(0, playOffsetRef.current);
    audioSourceRef.current = source;
    setIsPlaying(true);

    source.onended = () => {
      // Ignore manual stops to prevent overlapping transitions
      if (ignoreEndedEventRef.current) {
        ignoreEndedEventRef.current = false;
        return;
      }

      setIsPlaying(false);
      playOffsetRef.current = 0;

      const nextIdx = index + 1;
      const isNextCombined = chunksState.length > 1 && nextIdx === chunksState.length - 1;

      if (nextIdx < chunksState.length && !isNextCombined) {
        setCurrentChunkIndex(nextIdx);
        // Play next automatically ONLY if it is ready!
        if (chunksState[nextIdx].status === 'ready') {
          setTimeout(() => {
            playChunk(nextIdx, true);
          }, 150);
        }
      } else {
        setStatus(AppStatus.FINISHED);
      }
    };
  }, [chunksState, playbackSpeed]);

  // Stop / Pause audio
  const stopCurrentAudio = (resetOffset: boolean = false) => {
    if (audioSourceRef.current) {
      ignoreEndedEventRef.current = true;
      try {
        audioSourceRef.current.stop();
      } catch (e) {}
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }
    setIsPlaying(false);
    if (resetOffset) {
      playOffsetRef.current = 0;
    }
  };

  // Toggle Play / Pause Handler
  const handlePlayPause = useCallback(async () => {
    if (!audioContextRef.current || chunksState.length === 0) return;

    if (isPlaying) {
      const elapsed = (audioContextRef.current.currentTime - playStartTimeRef.current) * playbackSpeed;
      playOffsetRef.current += elapsed;
      stopCurrentAudio(false);
    } else {
      await playChunk(currentChunkIndex, false);
    }
  }, [isPlaying, currentChunkIndex, chunksState.length, playbackSpeed, playChunk]);

  const getCombinedSentenceMarkers = useCallback((): SentenceMarker[] => {
    let accumulatedTime = 0;
    const allMarkers: SentenceMarker[] = [];
    
    // Check if the last element is the combined chunk placeholder
    const normalCount = chunksState.length > 1 && chunksState[chunksState.length - 1].id === chunksState.length - 1
      ? chunksState.length - 1
      : chunksState.length;

    for (let i = 0; i < normalCount; i++) {
      const chunk = chunksState[i];
      if (chunk.status === 'ready' && chunk.audioBuffer && chunk.sentences) {
        chunk.sentences.forEach((marker) => {
          allMarkers.push({
            ...marker,
            approxTimeSeconds: accumulatedTime + marker.approxTimeSeconds,
          });
        });
        accumulatedTime += chunk.audioBuffer.duration;
      }
    }
    
    return allMarkers;
  }, [chunksState]);

  const playFromMarker = useCallback(async (markerId: string) => {
    let targetMarker: SentenceMarker | null = null;
    let targetChunkIndex = -1;
    
    const individualCount = chunksState.length > 1 ? chunksState.length - 1 : chunksState.length;
    for (let cIdx = 0; cIdx < individualCount; cIdx++) {
      const ch = chunksState[cIdx];
      if (ch.sentences) {
        const found = ch.sentences.find(m => m.id === markerId);
        if (found) {
          targetMarker = found;
          targetChunkIndex = cIdx;
          break;
        }
      }
    }
    
    if (!targetMarker || targetChunkIndex === -1) {
      console.warn("Marker not found inside audiobook chunksState:", markerId);
      return;
    }
    
    const hasCombined = chunksState.length > 1;
    if (hasCombined) {
      const combinedIndex = chunksState.length - 1;
      let accumulatedTime = 0;
      for (let i = 0; i < targetChunkIndex; i++) {
        if (chunksState[i].audioBuffer) {
          accumulatedTime += chunksState[i].audioBuffer!.duration;
        }
      }
      const absoluteSeconds = accumulatedTime + targetMarker.approxTimeSeconds;
      
      setCurrentChunkIndex(combinedIndex);
      playOffsetRef.current = absoluteSeconds;
      await playChunk(combinedIndex, false);
    } else {
      setCurrentChunkIndex(targetChunkIndex);
      playOffsetRef.current = targetMarker.approxTimeSeconds;
      await playChunk(targetChunkIndex, false);
    }
  }, [chunksState, playChunk]);

  // Consolidate individual buffers after background processes complete
  useEffect(() => {
    const hasCombined = chunksState.length > 1;
    if (!hasCombined) return;

    const combinedChunkIdx = chunksState.length - 1;
    const normalChunks = chunksState.slice(0, combinedChunkIdx);

    if (
      normalChunks.length > 0 &&
      normalChunks.every((c) => c.status === 'ready') &&
      audioContextRef.current
    ) {
      try {
        const readyBuffers = normalChunks.map((c) => c.audioBuffer as AudioBuffer);
        const merged = mergeAudioBuffers(readyBuffers, audioContextRef.current);
        const combinedMarkers = getCombinedSentenceMarkers();

        if (chunksState[combinedChunkIdx].status !== 'ready') {
          console.log("Synthesizing combined track inline within chunksState!");
          setChunksState(prev => {
            const next = [...prev];
            next[combinedChunkIdx] = {
              ...next[combinedChunkIdx],
              status: 'ready' as const,
              audioBuffer: merged,
              sentences: combinedMarkers
            };
            return next;
          });
          setCurrentChunkIndex(combinedChunkIdx);
        }

        // Auto triggers save combined markers to backend disk
        if (combinedMarkers.length > 0) {
          import('./services/geminiService').then(({ saveCombinedMarkers }) => {
            saveCombinedMarkers(combinedMarkers);
          });
        }
      } catch (err) {
        console.error("Merged buffer preparation failed:", err);
      }
    }
  }, [chunksState, getCombinedSentenceMarkers]);


  // Skip manually via selects
  const handleSelectChunk = useCallback((idx: number) => {
    const hasCombined = chunksState.length > 1;
    if (hasCombined) {
      const combinedIndex = chunksState.length - 1;
      if (idx === combinedIndex) {
        setCurrentChunkIndex(combinedIndex);
        playOffsetRef.current = 0;
        playChunk(combinedIndex, false);
      } else {
        // Calculate accumulated duration before the clicked chunk
        let accumulatedTime = 0;
        for (let i = 0; i < idx; i++) {
          if (chunksState[i].audioBuffer) {
            accumulatedTime += chunksState[i].audioBuffer!.duration;
          }
        }
        setCurrentChunkIndex(combinedIndex);
        playOffsetRef.current = accumulatedTime;
        const targetChunk = chunksState[combinedIndex];
        if (targetChunk && targetChunk.status === 'ready') {
          playChunk(combinedIndex, false);
        } else {
          // Fallback if combined is not ready yet
          setCurrentChunkIndex(idx);
          playChunk(idx, true);
        }
      }
    } else {
      setCurrentChunkIndex(idx);
      const targetChunk = chunksState[idx];
      if (targetChunk && targetChunk.status === 'ready') {
        playChunk(idx, true);
      } else {
        stopCurrentAudio(true);
      }
    }
  }, [chunksState, playChunk]);

  const handlePrevChunk = useCallback(() => {
    if (currentChunkIndex > 0) {
      handleSelectChunk(currentChunkIndex - 1);
    }
  }, [currentChunkIndex, handleSelectChunk]);

  const handleNextChunk = useCallback(() => {
    if (currentChunkIndex + 1 < chunksState.length) {
      handleSelectChunk(currentChunkIndex + 1);
    }
  }, [currentChunkIndex, chunksState.length, handleSelectChunk]);

  // Adjust reading speed changes
  const handleSpeedChange = useCallback((speed: number) => {
    setPlaybackSpeed(speed);
    
    // Adjust ongoing buffer rate value dynamically on-the-fly
    if (audioSourceRef.current && audioContextRef.current) {
      // Calculate elapsed based on old speed and update offset
      const elapsed = (audioContextRef.current.currentTime - playStartTimeRef.current) * playbackSpeed;
      playOffsetRef.current += elapsed;
      playStartTimeRef.current = audioContextRef.current.currentTime;
      audioSourceRef.current.playbackRate.setValueAtTime(speed, audioContextRef.current.currentTime);
    }
  }, [playbackSpeed]);

  // Global resets
  const resetApp = () => {
    currentProcessIdRef.current++; // Cancels loops
    stopCurrentAudio(true);
    setStatus(AppStatus.IDLE);
    setStage(ProcessingStage.NONE);
    setChunksState([]);
    setCurrentChunkIndex(0);
    setPdfPagesRead(0);
    setPdfPagesTotal(0);
    setReadyChunks(0);
    setError(null);
  };

  // Download section as WAV file
  const handleDownloadChunk = useCallback((idx: number) => {
    const chunk = chunksState[idx];
    if (chunk && chunk.status === 'ready' && chunk.audioBuffer) {
      downloadAudioBufferAsWav(chunk.audioBuffer, `bolum-${idx + 1}.wav`);
    } else {
      alert("Bu bölüm henüz seslendirilmeye hazır değil.");
    }
  }, [chunksState]);

  // Merge all ready audio buffers and export single son.wav
  const handleDownloadFullBook = useCallback(() => {
    try {
      const readyBuffers = chunksState
        .filter(c => c.status === 'ready' && c.audioBuffer)
        .map(c => c.audioBuffer as AudioBuffer);

      if (readyBuffers.length === 0) {
        alert("İndirilecek hazır bölüm bulunamadı.");
        return;
      }

      if (!audioContextRef.current) {
        alert("Ses birimi bulunamadı.");
        return;
      }

      const merged = mergeAudioBuffers(readyBuffers, audioContextRef.current);
      downloadAudioBufferAsWav(merged, "son.wav");
    } catch (err: any) {
      console.error("Combined audio merge failed:", err);
      alert("Ses birleştirme sırasında hata oluştu: " + err.message);
    }
  }, [chunksState]);

  const renderContent = () => {
    switch (status) {
      case AppStatus.IDLE:
        return <FileUpload onFileSelect={handleFileSelect} disabled={false} />;

      case AppStatus.PROCESSING_PDF:
        return (
          <ProcessingProgress
            stage={stage}
            pdfPagesRead={pdfPagesRead}
            pdfPagesTotal={pdfPagesTotal}
            totalChunks={chunksState.length}
            readyChunks={readyChunks}
            errorMessage={error}
            onStartListening={() => setStatus(AppStatus.READY)}
            onReset={resetApp}
          />
        );

      case AppStatus.READY:
      case AppStatus.GENERATING_SPEECH:
      case AppStatus.PLAYING:
      case AppStatus.FINISHED:
        return (
          <div className="w-full max-w-7xl grid grid-cols-1 xl:grid-cols-12 gap-6 items-start animate-fade-in duration-300">
            <div className="xl:col-span-7 w-full">
              <AudioBookPlayer
                status={status}
                chunks={chunksState}
                currentChunkIndex={currentChunkIndex}
                isPlaying={isPlaying}
                playbackSpeed={playbackSpeed}
                onPlayPause={handlePlayPause}
                onSelectChunk={handleSelectChunk}
                onPrevChunk={handlePrevChunk}
                onNextChunk={handleNextChunk}
                onSpeedChange={handleSpeedChange}
                onReset={resetApp}
                onDownloadChunk={handleDownloadChunk}
                onDownloadFullBook={handleDownloadFullBook}
                isPlayingCombined={isPlayingCombined}
                onPlayMarker={playFromMarker}
              />
            </div>
            <div className="xl:col-span-5 w-full">
              <BookAssistant
                markers={getCombinedSentenceMarkers()}
                isPlayingCombined={isPlayingCombined}
                onPlayFromMarker={playFromMarker}
                currentChunkIndex={currentChunkIndex}
              />
            </div>
          </div>
        );

      case AppStatus.ERROR:
        return (
          <div id="global-error-card" className="w-full max-w-lg p-8 bg-red-950/40 border border-red-500/30 rounded-2xl text-center shadow-lg">
            <h2 className="text-xl font-bold mb-3 text-red-200">Bir Hata Oluştu</h2>
            <p className="text-sm text-red-300 leading-relaxed mb-6">{error}</p>
            <button id="global-reset-btn" onClick={resetApp} className="px-6 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-slate-950 font-bold rounded-lg hover:from-sky-400 hover:to-indigo-400 transition-colors shadow">
              Yeniden Başlat
            </button>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div id="voice-book-app-root" className="min-h-screen w-full flex flex-col items-center justify-center p-4 md:p-8 bg-slate-950 text-white relative">
      {/* Settings Button */}
      <div className="absolute top-4 right-4 md:top-6 md:right-6 z-20">
        <button
          id="open-settings-btn"
          onClick={() => setIsSettingsOpen(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900/90 hover:bg-slate-850 border border-slate-800 hover:border-sky-500/50 rounded-xl text-xs font-bold text-slate-300 hover:text-sky-400 transition-all duration-200 shadow-lg active:scale-95 cursor-pointer backdrop-blur-sm"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Ayarlar</span>
          {hasCustomKey && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
          )}
        </button>
      </div>

      <header className="text-center mb-10 z-10">
        <h1 className="text-4xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400 tracking-tight">
          PDF Sesli Kitap Asistanı
        </h1>
        <p className="text-slate-400 text-sm md:text-base mt-2.5 max-w-2xl balance">
          PDF belgelerinizi akıllı biçimde paragraflara bölen, yapay zeka asistanı geçişleri ekleyen ve anında canlı okumaya başlayan dijital kitaplığınız.
        </p>
      </header>

      <main className="w-full flex justify-center z-10">
        {renderContent()}
      </main>

      <footer className="mt-16 text-slate-600 text-xs font-semibold uppercase tracking-widest z-10 flex items-center gap-1">
        <span>Powered by Gemini 3.1 &amp; 3.5</span>
      </footer>

      {/* Settings Modal */}
      <SettingsModal isOpen={isSettingsOpen} onClose={handleCloseSettings} />
    </div>
  );
}
