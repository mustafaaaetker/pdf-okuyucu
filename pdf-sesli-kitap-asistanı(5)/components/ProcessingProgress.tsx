import React from 'react';
import { motion } from 'motion/react';
import { ProcessingStage } from '../types';
import { 
  FileText, 
  Sparkles, 
  AudioLines, 
  CheckCircle2, 
  Loader2, 
  Play,
  Clock
} from 'lucide-react';

interface ProcessingProgressProps {
  stage: ProcessingStage;
  pdfPagesRead: number;
  pdfPagesTotal: number;
  totalChunks: number;
  readyChunks: number;
  errorMessage: string | null;
  onStartListening: () => void;
  onReset: () => void;
}

export const ProcessingProgress: React.FC<ProcessingProgressProps> = ({
  stage,
  pdfPagesRead,
  pdfPagesTotal,
  totalChunks,
  readyChunks,
  errorMessage,
  onStartListening,
  onReset,
}) => {
  const getStepStatus = (stepStage: ProcessingStage) => {
    // Determine the status of each step: 'idle', 'active', 'completed'
    if (stage === ProcessingStage.NONE) return 'idle';

    if (stepStage === ProcessingStage.READING_PDF) {
      if (stage === ProcessingStage.READING_PDF) return 'active';
      return 'completed';
    }

    if (stepStage === ProcessingStage.STRUCTURING_TEXT) {
      if (stage === ProcessingStage.READING_PDF) return 'idle';
      if (stage === ProcessingStage.STRUCTURING_TEXT) return 'active';
      return 'completed';
    }

    if (stepStage === ProcessingStage.GENERATING_AUDIO) {
      if (stage === ProcessingStage.GENERATING_AUDIO) return 'active';
      if (readyChunks > 0 && readyChunks === totalChunks) return 'completed';
      if (readyChunks > 0) return 'active';
      return 'idle';
    }

    return 'idle';
  };

  const steps = [
    {
      id: 'step-pdf',
      stageType: ProcessingStage.READING_PDF,
      title: 'PDF Okuma ve Metin Çıkarma',
      descriptionKey: () => {
        if (getStepStatus(ProcessingStage.READING_PDF) === 'completed') {
          return `${pdfPagesTotal} sayfa başarıyla okundu.`;
        }
        if (getStepStatus(ProcessingStage.READING_PDF) === 'active') {
          return `Okunan Sayfa: ${pdfPagesRead} / ${pdfPagesTotal || '?'}`;
        }
        return 'Sırasını bekliyor';
      },
      icon: FileText,
      color: 'from-blue-500 to-indigo-500',
    },
    {
      id: 'step-structure',
      stageType: ProcessingStage.STRUCTURING_TEXT,
      title: 'Yapay Zeka ile Metin Temizleme',
      descriptionKey: () => {
        if (getStepStatus(ProcessingStage.STRUCTURING_TEXT) === 'completed') {
          return 'Metin, sesli okuma akışına göre tamamen temizlendi.';
        }
        if (getStepStatus(ProcessingStage.STRUCTURING_TEXT) === 'active') {
          return 'Metinden sayfa numaraları, başlık bölünmeleri temizleniyor...';
        }
        return 'Beklemede';
      },
      icon: Sparkles,
      color: 'from-purple-500 to-pink-500',
    },
    {
      id: 'step-audio',
      stageType: ProcessingStage.GENERATING_AUDIO,
      title: totalChunks === 1 ? 'Kitabın Seslendirilmesi (Tek Seferde)' : 'Ses Parçalarının Seslendirilmesi',
      descriptionKey: () => {
        if (readyChunks === totalChunks && totalChunks > 0) {
          return 'Seslendirme başarıyla tamamlandı!';
        }
        if (readyChunks > 0) {
          return `Seslendiriliyor: ${readyChunks} / ${totalChunks} parça hazır.`;
        }
        if (getStepStatus(ProcessingStage.GENERATING_AUDIO) === 'active') {
          return totalChunks === 1 
            ? 'Tüm kitap tek parça olarak seslendiriliyor (bu süre PDF boyutuna göre biraz uzun sürebilir)...'
            : 'Anlatım ses dosyaları hazırlanıyor...';
        }
        return 'Beklemede';
      },
      icon: AudioLines,
      color: 'from-emerald-500 to-teal-500',
    },
  ];

  return (
    <div id="processing-container" className="w-full max-w-xl p-8 bg-slate-800/80 backdrop-blur-md border border-slate-700/60 rounded-2xl shadow-2xl">
      <div className="flex flex-col items-center text-center mb-8">
        <motion.div 
          animate={{ rotate: stage !== ProcessingStage.NONE ? 360 : 0 }}
          transition={{ repeat: Infinity, duration: 10, ease: "linear" }}
          className="w-16 h-16 bg-sky-500/10 rounded-full flex items-center justify-center text-sky-400 mb-4"
        >
          <Sparkles className="w-8 h-8" />
        </motion.div>
        <h2 className="text-2xl font-bold text-slate-100 tracking-tight">Kitabınız Hazırlanıyor...</h2>
        <p className="text-slate-400 mt-2 text-sm max-w-sm">
          Gemini yapay zeka entegrasyonu ile PDF'iniz pürüzsüz anlatımlı sesli kitaba dönüştürülüyor.
        </p>
      </div>

      {errorMessage && (
        <div id="processing-error-box" className="p-4 bg-red-900/30 border border-red-500/40 rounded-xl mb-6 text-center">
          <p className="text-red-300 text-sm font-medium">{errorMessage}</p>
          <button id="error-reset-button" onClick={onReset} className="mt-3 px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold transition-colors shadow">
            Tekrar Dene
          </button>
        </div>
      )}

      <div id="steps-list" className="space-y-4">
        {steps.map((step, index) => {
          const stepStatus = getStepStatus(step.stageType);
          const StepIcon = step.icon;

          return (
            <motion.div
              key={step.id}
              id={step.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`p-4 rounded-xl border transition-all duration-300 flex items-center gap-4 ${
                stepStatus === 'completed'
                  ? 'bg-slate-800/40 border-slate-700/50'
                  : stepStatus === 'active'
                  ? 'bg-slate-700/50 border-sky-500/50 shadow-md shadow-sky-500/5'
                  : 'bg-slate-800/20 border-slate-800/60 opacity-60'
              }`}
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-br ${step.color} text-white shadow-inner`}>
                <StepIcon className="w-5 h-5 animate-pulse" />
              </div>

              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-slate-100 leading-none mb-1">{step.title}</h3>
                <p className="text-xs text-slate-400 truncate">{step.descriptionKey()}</p>
              </div>

              <div className="flex items-center justify-center">
                {stepStatus === 'completed' ? (
                  <CheckCircle2 id={`${step.id}-check`} className="w-6 h-6 text-emerald-400" />
                ) : stepStatus === 'active' ? (
                  <Loader2 id={`${step.id}-spinner`} className="w-6 h-6 text-sky-400 animate-spin" />
                ) : (
                  <Clock id={`${step.id}-clock`} className="w-5 h-5 text-slate-600" />
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {readyChunks > 0 && (
        <motion.div
          id="ready-to-listen-banner"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-8 p-4 bg-gradient-to-r from-sky-900/30 to-indigo-950/30 border border-sky-500/30 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="text-center sm:text-left">
            <h4 className="font-semibold text-slate-200 text-sm">
              {totalChunks === 1 ? 'Kitabın Tamamı Hazır!' : 'İlk Sayfalar Hazır!'}
            </h4>
            <p className="text-slate-400 text-xs mt-1">
              {totalChunks === 1 
                ? 'Tüm anlatım başarıyla seslendirildi. Kesintisiz dinlemeye başlayabilirsiniz.'
                : 'Diğer sayfalar arka planda hazırlanırken hemen dinlemeye başlayabilirsiniz.'}
            </p>
          </div>
          <button
            id="start-listening-button"
            onClick={onStartListening}
            className="w-full sm:w-auto flex items-center justify-center px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-lg font-bold text-sm hover:from-sky-400 hover:to-indigo-400 transition-all duration-300 shadow shadow-sky-500/20 cursor-pointer"
          >
            <Play className="w-4 h-4 mr-2 fill-current" />
            Hemen Dinle
          </button>
        </motion.div>
      )}
    </div>
  );
};
