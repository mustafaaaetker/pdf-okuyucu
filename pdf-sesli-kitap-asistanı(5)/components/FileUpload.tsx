import React, { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { Upload, Book, Shield, FileText, Layers, FileAudio } from 'lucide-react';

interface FileUploadProps {
  onFileSelect: (file: File, mode: 'chunk' | 'single') => void;
  disabled: boolean;
}

export const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect, disabled }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<'chunk' | 'single'>('chunk');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragging(true);
    } else if (e.type === "dragleave") {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === "application/pdf" || file.name.endsWith('.pdf')) {
        onFileSelect(file, mode);
      }
    }
  };
  
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0], mode);
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div id="file-uploader-box" className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-6 bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 relative overflow-hidden shadow-2xl">
      
      {/* Glow highlight effect */}
      <div className="absolute top-[-20%] right-[-20%] w-[50%] h-[50%] rounded-full bg-sky-500/10 blur-[100px] pointer-events-none" />
      
      {/* Upload Drag Card (7 Column) */}
      <div className="md:col-span-12 lg:col-span-7 flex flex-col justify-center">
        <div 
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`w-full p-8 md:p-12 border-2 border-dashed rounded-2xl transition-all duration-300 flex flex-col items-center justify-center text-center relative ${
            isDragging 
              ? 'border-sky-400 bg-sky-950/20 scale-[1.01]' 
              : 'border-slate-700/80 hover:border-sky-500 bg-slate-800/20 hover:bg-slate-800/30'
          }`}
        >
          <input 
            ref={fileInputRef} 
            type="file" 
            accept=".pdf" 
            className="hidden" 
            onChange={handleChange} 
            disabled={disabled} 
          />
          
          <div className="p-4 bg-slate-800 border border-slate-700 rounded-full mb-4 shadow text-sky-400 group-hover:scale-110 transition-transform">
            <Upload className="w-8 h-8" />
          </div>

          <h3 className="text-xl font-bold text-slate-100 tracking-tight">
            PDF dosyanızı buraya sürükleyin
          </h3>
          <p className="text-slate-400 text-sm mt-1.5 mb-4">
            ya da bilgisayarınızdan seçmek için butona tıklayın
          </p>

          {/* Narration Mode Selector */}
          <div className="w-full max-w-md mx-auto grid grid-cols-2 gap-3 mb-6">
            <button
              type="button"
              id="mode-chunk-btn"
              onClick={() => setMode('chunk')}
              className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-left transition-all duration-250 cursor-pointer ${
                mode === 'chunk'
                  ? 'border-sky-500 bg-sky-950/40 text-white shadow-lg shadow-sky-500/10'
                  : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:bg-slate-900/40'
              }`}
            >
              <Layers className={`w-4 h-4 ${mode === 'chunk' ? 'text-sky-400' : 'text-slate-500'}`} />
              <div className="text-center">
                <div className="text-xs font-bold">Bölüm Bölüm</div>
                <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">Hızlı &amp; Parça Parça Canlı Akış</div>
              </div>
            </button>

            <button
              type="button"
              id="mode-single-btn"
              onClick={() => setMode('single')}
              className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-left transition-all duration-250 cursor-pointer ${
                mode === 'single'
                  ? 'border-indigo-500 bg-indigo-950/40 text-white shadow-lg shadow-indigo-500/10'
                  : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:bg-slate-900/40'
              }`}
            >
              <FileAudio className={`w-4 h-4 ${mode === 'single' ? 'text-indigo-400' : 'text-slate-500'}`} />
              <div className="text-center">
                <div className="text-xs font-bold">Tek Seferde</div>
                <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">Metni Tek Parçada Seslendir</div>
              </div>
            </button>
          </div>

          <button 
            id="file-select-trigger"
            onClick={onButtonClick} 
            disabled={disabled} 
            className="px-6 py-3 bg-gradient-to-r from-sky-500 to-indigo-500 text-slate-950 font-bold rounded-lg hover:from-sky-400 hover:to-indigo-400 transition-all duration-200 disabled:bg-slate-700 disabled:cursor-not-allowed shadow shadow-sky-500/10 mb-2"
          >
            Dosya Seçin
          </button>

          <div className="flex items-center gap-4 text-xs text-slate-500 mt-6 pt-6 border-t border-slate-800/80 w-full justify-center">
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-slate-500" />
              <span>Güvenli &amp; Şifreli</span>
            </div>
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Maks. 50MB</span>
            </div>
          </div>
        </div>
      </div>

      {/* Information Cards Side (5 Column) */}
      <div id="file-uploader-info-panel" className="md:col-span-12 lg:col-span-5 flex flex-col justify-between bg-slate-800/30 border border-slate-800 rounded-2xl p-6 md:p-8">
        <div>
          <h4 className="text-base font-bold text-slate-200 flex items-center gap-2 mb-4">
            <Book className="w-4 h-4 text-sky-450" />
            PDF Sesli Kitap Nedir?
          </h4>
          
          <ul className="space-y-4">
            <li className="flex gap-3">
              <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-sky-500/10 text-sky-400 font-bold text-xs">1</span>
              <div>
                <h5 className="text-sm font-semibold text-slate-200">Akıllı Parçalama &amp; Akış</h5>
                <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">
                  PDF belgenizin tüm sayfaları okunur ve yapay zeka tarafından akıcı, anlamlı ve geçişleri ayarlanmış paragraflara dönüştürülür.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-sky-500/10 text-sky-400 font-bold text-xs">2</span>
              <div>
                <h5 className="text-sm font-semibold text-slate-200">Arka Planda Canlı Seslendirme</h5>
                <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">
                  Sayfalarınız tek tek seslendirilirken beklemek zorunda kalmazsınız. İlk sayfa hazır olduğunda hemen canlı dinlemeye başlayabilirsiniz!
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-sky-500/10 text-sky-400 font-bold text-xs">3</span>
              <div>
                <h5 className="text-sm font-semibold text-slate-200">Kişiselleştirilebilir Deneyim</h5>
                <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">
                  İstediğiniz bölüme tıklayıp atlayabilir, parça listesinden üretim süreçlerini görebilir ve ses hızını dilediğiniz gibi ayarlayabilirsiniz.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div className="mt-8 p-4 bg-slate-900/60 border border-slate-800/80 rounded-xl">
          <p className="text-[10px] text-slate-500 leading-normal text-center font-normal">
            * Seslendirme kalitesi ve akıcılığı Gemini 3.1 TTS ses sentezleyici ve Gemini 3.5 Flash modeli tarafından optimize edilir.
          </p>
        </div>
      </div>

    </div>
  );
};
