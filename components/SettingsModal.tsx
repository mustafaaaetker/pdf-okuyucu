import React, { useState, useEffect } from 'react';
import { X, Key, Eye, EyeOff, Check, Shield, AlertTriangle, Disc, Volume2 } from 'lucide-react';
import { getApiKey, setApiKey, hasCustomApiKey, getTtsModel, setTtsModel, getTtsVoice, setTtsVoice } from '../services/geminiService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [useCustom, setUseCustom] = useState(false);
  const [selectedModel, setSelectedModel] = useState('gemini-3.1-flash-tts-preview');
  const [selectedVoice, setSelectedVoice] = useState('Kore');

  useEffect(() => {
    if (isOpen) {
      const customKeyExists = hasCustomApiKey();
      setUseCustom(customKeyExists);
      // Retrieve target API key
      if (customKeyExists) {
        setApiKeyInput(localStorage.getItem("USER_GEMINI_API_KEY") || '');
      } else {
        setApiKeyInput('');
      }
      setSelectedModel(getTtsModel());
      setSelectedVoice(getTtsVoice());
      setIsSaved(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = apiKeyInput.trim();
    if (cleanKey) {
      setApiKey(cleanKey);
      setUseCustom(true);
    } else {
      localStorage.removeItem("USER_GEMINI_API_KEY");
      setUseCustom(false);
    }
    
    // Save TTS configs
    setTtsModel(selectedModel);
    setTtsVoice(selectedVoice);

    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 1000);
  };

  const handleClear = () => {
    localStorage.removeItem("USER_GEMINI_API_KEY");
    setApiKeyInput('');
    setUseCustom(false);
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
      onClose();
    }, 1000);
  };

  return (
    <div 
      id="settings-modal-backdrop"
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div 
        id="settings-modal-container"
        className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl relative my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header decoration bar */}
        <div className="h-1 bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500" />
        
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/10 rounded-lg text-sky-450 border border-sky-500/20">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">Ayarlar &amp; API Yapılandırması</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Gemini 3.5 &amp; 3.1 TTS Modelleri İçin</p>
            </div>
          </div>
          <button 
            id="close-settings-modal-btn"
            onClick={onClose}
            className="p-1 px-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors border border-transparent hover:border-slate-705"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form Content */}
        <form onSubmit={handleSave} className="p-6 space-y-6">
          {/* API Keys Panel */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Google Gemini API Key</span>
              {useCustom && (
                <span className="text-[10px] normal-case px-1.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-450 rounded-full font-medium">
                  Özel Key Aktif
                </span>
              )}
            </label>
            
            <div className="relative">
              <input
                id="api-key-input-field"
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 outline-none focus:border-sky-500/50 focus:ring-1 focus:ring-sky-500/20 transition-all font-mono tracking-wider placeholder:text-slate-700 pr-10"
              />
              <button
                type="button"
                id="toggle-apikey-visibility-btn"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-350 transition-colors"
                title={showKey ? "Gizle" : "Göster"}
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            
            <p className="text-[10px] text-slate-500 leading-normal pt-1 flex items-start gap-1.5">
              <Shield className="w-3.5 h-3.5 text-sky-400/70 flex-shrink-0 mt-0.5" />
              <span>
                API anahtarınız <strong>güvenli bir şekilde</strong> tarayıcıda saklanır ve doğrudan Google servislerine istek göndermek için kullanılır.
              </span>
            </p>
          </div>

          {/* Model Selection Option Panel */}
          <div className="space-y-3 pt-2 border-t border-slate-800/60">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Disc className="w-3.5 h-3.5 text-sky-400" />
              <span>Seslendirme Modeli (TTS Model)</span>
            </label>
            
            <div className="grid grid-cols-1 gap-2.5">
              {[
                {
                  id: 'gemini-3.1-flash-tts-preview',
                  name: 'Gemini 3.1 TTS (Standart Net Ses)',
                  desc: 'Hızlı, temiz ve pürüzsüz standart kaliteli seslendirme modeli. Kitap okuma için en dengeli seçenektir.',
                  badge: 'Standart',
                  badgeColor: 'bg-sky-500/10 border-sky-500/20 text-sky-400'
                },
                {
                  id: 'gemini-3.1-flash-tts-premium',
                  name: 'Gemini 3.1 TTS (Premium Pro Motoru)',
                  desc: 'Kitap okuma ve hikaye anlatımları için optimize edilmiş derin tonlama ve doğal nefes akışı sunan premium ses motoru.',
                  badge: 'Yüksek Kalite',
                  badgeColor: 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                },
                {
                  id: 'gemini-3.1-flash-tts-drama',
                  name: 'Gemini 3.1 TTS (Dramatik & Akıcı)',
                  desc: 'Vurguları ve duraklamaları en üst seviyeye çıkaran, karakter konuşmalarını canlandıran dramatik ekspresif motor.',
                  badge: 'Ekspresif',
                  badgeColor: 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                }
              ].map((model) => (
                <button
                  key={model.id}
                  type="button"
                  id={`model-option-${model.id}`}
                  onClick={() => setSelectedModel(model.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all duration-200 cursor-pointer flex items-start gap-3 ${
                    selectedModel === model.id
                      ? 'border-sky-500 bg-sky-950/20 text-white shadow-md shadow-sky-500/5'
                      : 'border-slate-800 bg-slate-950/40 text-slate-400 hover:border-slate-700 hover:bg-slate-900/30'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-200">{model.name}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold border ${model.badgeColor}`}>
                        {model.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {model.desc}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Voice Character Picker */}
          <div className="space-y-3 pt-2 border-t border-slate-800/60">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-indigo-405" />
              <span>Seslendiren Ses Karakteri</span>
            </label>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'Kore', label: 'Kore (Kadın)', desc: 'Net ve sakin female ses' },
                { id: 'Puck', label: 'Puck (Erkek)', desc: 'Sıcak ve tok male ses' },
                { id: 'Charon', label: 'Charon (Drama)', desc: 'Anlatıcı nitelikli vurgu' },
                { id: 'Fenrir', label: 'Fenrir (Güçlü)', desc: 'Belirgin ve kalın erkek' },
                { id: 'Zephyr', label: 'Zephyr (Samimi)', desc: 'Enerjik ve dinamik ton' },
              ].map((voice) => (
                <button
                  key={voice.id}
                  type="button"
                  id={`voice-option-${voice.id}`}
                  onClick={() => setSelectedVoice(voice.id)}
                  className={`text-left p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
                    selectedVoice === voice.id
                      ? 'border-indigo-500 bg-indigo-950/20 text-white'
                      : 'border-slate-800/80 bg-slate-950/30 text-slate-400 hover:border-slate-700 hover:bg-slate-900/20'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    {selectedVoice === voice.id && <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />}
                    <span>{voice.label}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 leading-normal truncate">
                    {voice.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Action layout */}
          <div className="space-y-3 pt-4 border-t border-slate-800/60">
            <button
              type="submit"
              id="save-settings-btn"
              disabled={isSaved}
              className={`w-full flex items-center justify-center py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm ${
                isSaved 
                  ? 'bg-emerald-500 text-slate-950 cursor-default' 
                  : 'bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-slate-950 active:scale-95 cursor-pointer'
              }`}
            >
              {isSaved ? (
                <>
                  <Check className="w-4 h-4 mr-1.5 animate-bounce" />
                  Ayarlar ve Modellere Kaydedildi!
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-1.5" />
                  Kaydet ve Kapat
                </>
              )}
            </button>

            {useCustom && (
              <button
                type="button"
                id="clear-settings-btn"
                onClick={handleClear}
                disabled={isSaved}
                className="w-full flex items-center justify-center py-2 px-3 bg-slate-850 hover:bg-slate-800 text-rose-400 border border-slate-800/80 hover:border-rose-500/30 rounded-lg font-bold text-xs uppercase tracking-wider transition-all duration-200 cursor-pointer"
              >
                Kullanıcı Anahtarını Sil (Sıfırla)
              </button>
            )}
          </div>
        </form>

        {/* Secondary information banner */}
        <div className="bg-slate-950 p-4 border-t border-slate-800/70 text-[10px] text-slate-500 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500/80 flex-shrink-0 mt-0.5" />
          <p className="leading-normal">
            Eğer bir API anahtarı girmezseniz, sistem varsayılan arka plan sunucu anahtarlarını dener. Kendi anahtarınızla limit engellerine takılmadan daha büyük PDF dosyalarını sesli kitaba dönüştürebilirsiniz.
          </p>
        </div>
      </div>
    </div>
  );
};
