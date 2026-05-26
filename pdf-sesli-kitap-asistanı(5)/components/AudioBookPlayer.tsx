import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChunkState, AppStatus, SentenceMarker } from '../types';
import { 
  Play, 
  Pause, 
  SkipBack, 
  SkipForward, 
  BookOpen, 
  Disc, 
  TrendingUp, 
  Volume2, 
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Loader2,
  Clock,
  AlertCircle,
  Download,
  DownloadCloud,
  Layers,
  Compass
} from 'lucide-react';

interface AudioBookPlayerProps {
  status: AppStatus;
  chunks: ChunkState[];
  currentChunkIndex: number;
  isPlaying: boolean;
  playbackSpeed: number;
  onPlayPause: () => void;
  onSelectChunk: (idx: number) => void;
  onPrevChunk: () => void;
  onNextChunk: () => void;
  onSpeedChange: (speed: number) => void;
  onReset: () => void;
  onDownloadChunk: (idx: number) => void;
  onDownloadFullBook: () => void;

  // New features
  isPlayingCombined: boolean;
  onPlayMarker: (markerId: string) => void;
}

export const AudioBookPlayer: React.FC<AudioBookPlayerProps> = ({
  status,
  chunks,
  currentChunkIndex,
  isPlaying,
  playbackSpeed,
  onPlayPause,
  onSelectChunk,
  onPrevChunk,
  onNextChunk,
  onSpeedChange,
  onReset,
  onDownloadChunk,
  onDownloadFullBook,

  // New features
  isPlayingCombined,
  onPlayMarker,
}) => {
  const currentChunk = chunks[currentChunkIndex] || null;
  const listRef = useRef<HTMLDivElement>(null);

  // Time Formatter for Sentence Markers
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Determine which sentences to render (combined track sentences vs segment sentences)
  const getSentencesToRender = (): SentenceMarker[] => {
    if (chunks.length > 1) {
      let accumulatedTime = 0;
      const combinedMarkers: SentenceMarker[] = [];
      const individualChunks = chunks.slice(0, chunks.length - 1); // Exclude the combined summary chunk itself
      individualChunks.forEach((chunk) => {
        if (chunk.status === 'ready' && chunk.audioBuffer && chunk.sentences) {
          chunk.sentences.forEach((marker) => {
            combinedMarkers.push({
              ...marker,
              approxTimeSeconds: accumulatedTime + marker.approxTimeSeconds,
            });
          });
          accumulatedTime += chunk.audioBuffer.duration;
        }
      });
      return combinedMarkers;
    }
    return currentChunk?.sentences || [];
  };

  const sentencesToRender = getSentencesToRender();

  // Auto scroll current chunk into view in list
  useEffect(() => {
    if (isPlayingCombined) return;
    const activeItem = document.getElementById(`chunk-card-${currentChunkIndex}`);
    if (activeItem && listRef.current) {
      listRef.current.scrollTo({
        top: activeItem.offsetTop - 120,
        behavior: 'smooth',
      });
    }
  }, [currentChunkIndex, isPlayingCombined]);

  // Visualizer bar animation helper
  const renderVisualizer = () => {
    if (!isPlaying) {
      return (
        <div className="flex items-end justify-center gap-1 h-8 px-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => (
            <div key={i} className="w-1 bg-sky-500/40 rounded-full transition-all duration-300" style={{ height: '4px' }} />
          ))}
        </div>
      );
    }

    return (
      <div className="flex items-end justify-center gap-1 h-8 px-4">
        {[20, 45, 15, 65, 80, 50, 70, 30, 55, 10].map((h, i) => (
          <motion.div
            key={i}
            className={`w-1 rounded-full ${isPlayingCombined ? 'bg-gradient-to-t from-indigo-500 to-cyan-400' : 'bg-gradient-to-t from-sky-500 to-indigo-400'}`}
            animate={{
              height: [`${h * 0.3}%`, `${h}%`, `${h * 0.6}%`, `${h * 0.3}%`],
            }}
            transition={{
              duration: 1 + i * 0.15,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>
    );
  };

  const speedOptions = [0.75, 1.0, 1.25, 1.5, 2.0];

  const totalChunks = chunks.length;
  const readyChunksCount = chunks.filter(c => c.status === 'ready').length;
  const isAllReady = readyChunksCount === totalChunks;

  return (
    <div id="player-layout-container" className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 md:p-6 bg-slate-900 border border-slate-800/80 rounded-3xl shadow-2xl relative overflow-hidden backdrop-blur-md">
      
      {/* Background Ambience Bloom */}
      <div className="absolute top-[-30%] left-[-20%] w-[60%] h-[60%] rounded-full bg-sky-500/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-30%] right-[-20%] w-[60%] h-[60%] rounded-full bg-indigo-500/10 blur-[120px] pointer-events-none" />

      {/* Main Player Left (7 Column) */}
      <div id="player-left-panel" className="lg:col-span-7 flex flex-col justify-between bg-slate-800/50 border border-slate-700/40 rounded-2xl p-4 md:p-6 relative">
        <div className="flex justify-between items-start mb-6 w-full">
          <div className="flex items-center gap-2">
            <span className="flex h-3 w-3 relative">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isPlaying ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
              <span className={`relative inline-flex rounded-full h-3 w-3 ${isPlaying ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </span>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest leading-none">
              {isPlaying ? 'Oynatılıyor' : 'Duraklatıldı'}
            </p>
          </div>

          <button
            id="reset-book-button"
            onClick={onReset}
            className="border border-slate-700 hover:border-slate-600 bg-slate-800/40 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Yeni PDF
          </button>
        </div>

        {/* Center Artwork / Cover */}
        <div className="flex flex-col items-center text-center my-2">
          <div className="relative w-36 h-36 md:w-40 md:h-40 rounded-full bg-slate-800 border-4 border-slate-700/50 shadow-2xl flex items-center justify-center p-2 mb-4 group">
            {/* Ambient rotating halo */}
            <div className={`absolute inset-0 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-500 opacity-20 group-hover:opacity-30 transition-opacity blur duration-1000 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '12s' }} />

            {/* Rotating Vinyl/CD Cover */}
            <motion.div
              animate={{ rotate: isPlaying ? 360 : 0 }}
              transition={{ repeat: Infinity, duration: 20, ease: 'linear' }}
              className="w-full h-full rounded-full bg-gradient-to-br from-slate-900 to-slate-950 flex items-center justify-center relative shadow-inner overflow-hidden"
            >
              {/* Central book icon */}
              <div className="z-10 bg-slate-900/90 rounded-full p-4 border border-slate-800 shadow shadow-sky-400/10">
                <BookOpen className={`w-10 h-10 ${isPlayingCombined ? 'text-indigo-400' : 'text-sky-400'}`} />
              </div>

              {/* Decorative radial vinyl tracks */}
              <div className="absolute inset-4 rounded-full border border-dashed border-slate-800 opacity-40" />
              <div className="absolute inset-8 rounded-full border border-dashed border-slate-800/80 opacity-30" />
              <div className="absolute inset-12 rounded-full border border-dashed border-slate-800/60 opacity-20" />
            </motion.div>

            {/* Float badge for status */}
            <span className={`absolute bottom-1 right-1 font-bold text-[10px] uppercase px-3 py-1 rounded-full border-2 border-slate-900 shadow ${
              isPlayingCombined 
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white' 
                : 'bg-gradient-to-r from-sky-500 to-indigo-500 text-slate-950'
            }`}>
              {isPlayingCombined ? 'TÜM KİTAP' : `PARÇA ${currentChunkIndex + 1}`}
            </span>
          </div>

          {/* Title & Subtitle */}
          <h2 className="text-lg md:text-xl font-bold text-slate-100 tracking-tight leading-snug max-w-lg truncate px-4">
            Seslendirilen Kitap
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {isPlayingCombined ? 'Birleştirilmiş Tam Kayıt Modu' : `Bölüm ${currentChunkIndex + 1} / ${totalChunks}`}
          </p>

          <div className="mt-2 w-full max-w-xs">{renderVisualizer()}</div>
        </div>

        {/* Current Text Transcription Box with Clickable Sentence Markers */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 my-5 text-left min-h-[160px] flex flex-col justify-start">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              İnteraktif Metin & işaretçi Akışı
            </span>
            <span className="text-[9px] font-semibold text-slate-600 tracking-normal lowercase italic">
              Metne tıklayarak o cümleden başlatın
            </span>
          </p>
          <div className="max-h-[130px] overflow-y-auto pr-1.5 custom-scrollbar space-y-1">
            {sentencesToRender.length > 0 ? (
              sentencesToRender.map((marker) => (
                <button
                  key={marker.id}
                  id={`sentence-marker-btn-${marker.id}`}
                  onClick={() => onPlayMarker(marker.id)}
                  className="w-full text-left p-2 hover:bg-slate-800 border border-transparent hover:border-slate-750/50 rounded-xl text-xs leading-relaxed text-slate-300 transition-all duration-150 flex items-start gap-2.5 group cursor-pointer"
                >
                  <span className="text-[9px] bg-slate-800 border border-slate-750 group-hover:border-sky-550/30 px-1.5 py-0.5 rounded-lg text-sky-400 font-mono tracking-tight group-hover:bg-sky-500 group-hover:text-slate-950 transition-colors font-bold flex-shrink-0">
                    {formatTime(marker.approxTimeSeconds)}
                  </span>
                  <span className="group-hover:text-white transition-colors text-slate-300">
                    {marker.text}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-xs text-slate-500 leading-relaxed font-normal p-1">
                {currentChunk ? currentChunk.text : 'Açıklama seçilemedi veya sentences listesi boş.'}
              </p>
            )}
          </div>
        </div>

        {/* Playback rate & Progress and main controls */}
        <div id="player-controls-section" className="space-y-4">
          {/* Controls button rail */}
          <div className="flex items-center justify-center gap-4">
            <button
              id="prev-chunk-btn"
              onClick={onPrevChunk}
              disabled={currentChunkIndex === 0}
              className="p-2.5 bg-slate-800/40 hover:bg-slate-800 border border-slate-750 rounded-full text-slate-450 hover:text-slate-100 transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            {/* Main Play / Pause Button */}
            <button
              id="main-play-pause-btn"
              onClick={onPlayPause}
              disabled={!currentChunk || (currentChunk.status !== 'ready' && currentChunk.status !== 'generating')}
              className={`p-4 rounded-full text-slate-950 hover:scale-105 active:scale-95 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg cursor-pointer ${
                currentChunk && currentChunk.status === 'generating'
                  ? 'bg-amber-400'
                  : isPlaying
                  ? 'bg-yellow-400'
                  : 'bg-gradient-to-r from-sky-450 to-cyan-400'
              }`}
            >
              {currentChunk && currentChunk.status === 'generating' ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current" />
              )}
            </button>

            <button
              id="next-chunk-btn"
              onClick={onNextChunk}
              disabled={currentChunkIndex === chunks.length - 1}
              className="p-2.5 bg-slate-800/40 hover:bg-slate-800 border border-slate-750 rounded-full text-slate-450 hover:text-slate-100 transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Speed settings list */}
          <div className="flex flex-col sm:flex-row items-center justify-between border-t border-slate-800/80 pt-4 gap-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs text-slate-450 font-bold uppercase tracking-wider">Hız:</span>
            </div>
            <div className="flex bg-slate-950 border border-slate-850 p-1 rounded-xl">
              {speedOptions.map(speed => (
                <button
                  key={speed}
                  id={`speed-btn-${speed}`}
                  onClick={() => onSpeedChange(speed)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    playbackSpeed === speed
                      ? 'bg-sky-500 text-slate-950 font-extrabold shadow-sm'
                      : 'text-slate-450 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  {speed.toFixed(2)}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Chapters / Chunks List Right (5 Column) */}
      <div id="player-right-panel" className="lg:col-span-5 flex flex-col bg-slate-800/20 border border-slate-850 rounded-2xl p-4 pb-3">
        <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-850">
          <div>
            <h3 className="text-sm font-bold text-slate-250 flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-sky-400" />
              Oynatma Listeleri
            </h3>
            <p className="text-slate-500 text-[10px] mt-0.5">
              Çalmak istediğiniz parçayı veya tam kitabı seçin
            </p>
          </div>
          <div className="bg-slate-950 border border-slate-850 px-2.5 py-1 rounded-full">
            <p className="text-[9px] font-bold text-slate-450 tracking-wider">
              {readyChunksCount}/{totalChunks} HAZIR
            </p>
          </div>
        </div>

        {/* Chunks and Full Track scroll grid */}
        <div 
          ref={listRef}
          id="chunks-list-overflow"
          className="flex-1 overflow-y-auto space-y-2 max-h-[460px] pr-1 scrollbar-thin scrollbar-thumb-slate-800 custom-scrollbar"
        >
          {chunks.map((chk, idx) => {
            const isCombinedChunk = chunks.length > 1 && idx === chunks.length - 1;
            const isActive = idx === currentChunkIndex;
            const isReady = chk.status === 'ready';
            const isGenerating = chk.status === 'generating';
            const isError = chk.status === 'error';

            return (
              <div
                key={chk.id}
                id={`chunk-card-${idx}`}
                onClick={() => {
                  if (isReady || isGenerating) {
                    onSelectChunk(idx);
                  }
                }}
                className={`p-3 rounded-xl border transition-all duration-300 flex items-center gap-3 relative cursor-pointer group hover:scale-[1.01] ${
                  isActive
                    ? isCombinedChunk 
                      ? 'border-indigo-500 bg-indigo-950/20 shadow-md' 
                      : 'border-sky-500 bg-sky-950/20 shadow-md'
                    : 'border-slate-850 hover:border-slate-800 bg-slate-950/30'
                } ${(!isReady && !isGenerating) ? 'opacity-40 cursor-not-allowed' : ''}`}
              >
                {/* Visual state badge indicating status */}
                <div className="flex items-center justify-center">
                  {isReady ? (
                    <div className={`p-1.5 rounded-lg ${
                      isActive && isPlaying 
                        ? isCombinedChunk ? 'bg-indigo-500 text-slate-950 shadow' : 'bg-sky-500 text-slate-950 shadow' 
                        : isCombinedChunk ? 'bg-slate-850 text-indigo-400 group-hover:bg-slate-800' : 'bg-slate-850 text-sky-400 group-hover:bg-slate-800'
                    }`}>
                      {isActive && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                    </div>
                  ) : isGenerating ? (
                    <div className="p-1.5 rounded-lg bg-slate-850 text-amber-450">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    </div>
                  ) : isError ? (
                    <div className="p-1.5 rounded-lg bg-slate-950 text-red-500">
                      <AlertCircle className="w-3.5 h-3.5" />
                    </div>
                  ) : (
                    <div className="p-1.5 rounded-lg bg-slate-900 text-slate-700">
                      <Clock className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center justify-between">
                    <p className={`text-xs font-bold ${
                      isActive 
                        ? isCombinedChunk ? 'text-indigo-400' : 'text-sky-400' 
                        : 'text-slate-350'
                    }`}>
                      {isCombinedChunk ? 'Kitabın Tamamı (Birleştirilmiş)' : (totalChunks === 1 ? 'Kitabın Tamamı' : `Bölüm ${idx + 1}`)}
                    </p>
                    {/* Status inline tags */}
                    <span className={`text-[8px] font-bold uppercase tracking-wider ${
                      isReady ? 'text-emerald-450' : 
                      isGenerating ? 'text-amber-450 animate-pulse' : 
                      isError ? 'text-red-400' : 'text-slate-600'
                    }`}>
                      {isReady ? 'Hazır' : 
                       isGenerating ? 'Okunuyor...' : 
                       isError ? 'Hata' : 'Sırada'}
                    </span>
                  </div>
                  <p className="text-slate-500 text-[11px] truncate mt-1">
                    {isCombinedChunk ? 'Tüm sayfalar birleşik olarak çalınır, kesintisiz okuma sağlar.' : chk.text}
                  </p>
                </div>

                {isReady && (
                  <button
                    id={`download-chunk-btn-${idx}`}
                    title={isCombinedChunk ? "Kitabın tamamını indir" : "Bu bölümü indir"}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadChunk(idx);
                    }}
                    className="p-2 hover:bg-slate-800 text-slate-450 hover:text-sky-400 rounded-xl transition-all border border-transparent hover:border-slate-750 flex-shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Combined Audiobook Export Option (son.wav) */}
        {totalChunks > 1 && (
          <div id="full-book-download-banner-bottom" className={`mt-3.5 p-3.5 border rounded-xl flex flex-col items-center justify-center text-center gap-3.5 ${
            isAllReady 
              ? 'bg-gradient-to-r from-emerald-950/30 via-teal-950/15 to-indigo-950/30 border-emerald-500/20' 
              : 'bg-slate-950/20 border-slate-850'
          }`}>
            <div className="text-left w-full flex items-center gap-2">
              <div className="flex-1">
                <h4 className={`font-bold text-xs flex items-center gap-1.5 ${isAllReady ? 'text-emerald-350' : 'text-slate-400'}`}>
                  {isAllReady ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      Kitabın Tamamı Hazır!
                    </>
                  ) : (
                    <>
                      <Loader2 className="w-4 h-4 text-sky-450 animate-spin" />
                      Son (Kitabın Tamamı) Birleştiriliyor
                    </>
                  )}
                </h4>
                <p className="text-slate-500 text-[11px] mt-0.5 leading-normal">
                  {isAllReady 
                    ? 'Tüm kayıtları tek bir pürüzsüz anlatım dosyasında birleştirip indirebilirsiniz.' 
                    : `Tüm bölümlerin tamamlanması bekleniyor (${readyChunksCount} / ${totalChunks}).`}
                </p>
              </div>
            </div>
            <button
              id="download-full-book-btn-bottom"
              onClick={onDownloadFullBook}
              disabled={!isAllReady}
              className={`w-full flex items-center justify-center py-2 px-3 rounded-lg font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm ${
                isAllReady
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 active:scale-95 cursor-pointer hover:shadow-emerald-500/10'
                  : 'bg-slate-900 border border-slate-850 text-slate-650 cursor-not-allowed'
              }`}
            >
              <DownloadCloud className="w-4 h-4 mr-1.5" />
              {isAllReady ? 'Kitabın Tamamını İndir (son.wav)' : 'Tamamlanması Bekleniyor'}
            </button>
          </div>
        )}

        {/* Informative real-time status card below list */}
        {!isAllReady && (
          <div id="realtime-status-banner-bottom" className="mt-3.5 p-3 bg-slate-950/40 border border-slate-850 rounded-xl flex items-center justify-between text-left">
            <span className="flex h-1.5 w-1.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-450 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-sky-450"></span>
            </span>
            <p className="text-[10px] text-slate-500 font-medium ml-2 flex-1 leading-normal">
              Arka planda diğer sayfalar dondurulmadan seslendiriliyor. İstediğiniz bölüme tıklayıp hemen dinleyebilirsiniz.
            </p>
          </div>
        )}
      </div>

    </div>
  );
};
