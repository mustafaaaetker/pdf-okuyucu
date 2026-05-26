import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { SentenceMarker } from '../types';
import { chatWithAssistant } from '../services/geminiService';
import { 
  MessageSquare, 
  Send, 
  Sparkles, 
  Volume2, 
  Play, 
  Compass, 
  Loader2, 
  Bot, 
  User,
  Zap
} from 'lucide-react';

interface BookAssistantProps {
  markers: SentenceMarker[];
  isPlayingCombined: boolean;
  onPlayFromMarker: (markerId: string) => void;
  currentChunkIndex: number;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  isSeekTriggered?: boolean;
  markerId?: string;
  reason?: string;
}

export const BookAssistant: React.FC<BookAssistantProps> = ({
  markers = [],
  isPlayingCombined,
  onPlayFromMarker,
  currentChunkIndex,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: 'Merhaba! Ben sizin kişisel Kitap Asistanınızım. Kitabın içeriği hakkında bana sorular sorabilir, bölümleri analiz etmemi isteyebilir veya "Daniel Levinson\'un kriz dönemlerini çal" gibi komutlarla doğrudan ilgili yere atlamamı isteyebilirsiniz.',
    },
  ]);
  const [inputText, setInputText] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isSearchingVectors, setIsSearchingVectors] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  // Handle Send Message
  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || isThinking) return;

    const userMsg: Message = { role: 'user', text: textToSend };
    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setIsThinking(true);
    setIsSearchingVectors(true);

    // Simulate small vector matching delay for gorgeous visual rhythm
    setTimeout(async () => {
      setIsSearchingVectors(false);
      try {
        const historyData = messages.map(m => ({ role: m.role, text: m.text }));
        
        // Call backend chat with active markers context
        const response = await chatWithAssistant(textToSend, historyData, markers, isPlayingCombined, currentChunkIndex);
        
        const assistantMsg: Message = {
          role: 'assistant',
          text: response.text,
        };

        // Check for playFromMarker function calling
        if (response.functionCalls && response.functionCalls.length > 0) {
          const call = response.functionCalls[0];
          if (call.name === 'playFromMarker' && call.args && call.args.markerId) {
            assistantMsg.isSeekTriggered = true;
            assistantMsg.markerId = call.args.markerId;
            assistantMsg.reason = call.args.reason || 'Kullanıcının isteğiyle bu kısım oynatılıyor.';
            
            // Trigger speech player to jump and play!
            onPlayFromMarker(call.args.markerId);
          }
        }

        setMessages(prev => [...prev, assistantMsg]);
      } catch (err: any) {
        console.error("Chat assistant communication error:", err);
        setMessages(prev => [...prev, {
          role: 'assistant',
          text: `Özür dilerim, yanıt üretirken bir hata oluştu: ${err.message || "Lütfen Ayarlar menüsünden API Anahtarınızı kontrol edin."}`
        }]);
      } finally {
        setIsThinking(false);
      }
    }, 850);
  };

  const handleQuickPrompt = (prompt: string) => {
    handleSendMessage(prompt);
  };

  // Safe sample quick prompts
  const quickPrompts = [
    { text: "Levinson kriz teorisini özetle", icon: Sparkles },
    { text: "Beni yaş dönemleri ile ilgili yere götür", icon: Volume2 },
    { text: "Sandviç kuşağı kısmını dinlet", icon: Play },
  ];

  return (
    <div id="book-assistant-container" className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-4 md:p-6 shadow-2xl relative overflow-hidden backdrop-blur-md flex flex-col h-[580px]">
      {/* Visual Ambience Glow */}
      <div className="absolute top-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-500/10 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-cyan-500/10 blur-[100px] pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-tr from-sky-500 to-indigo-500 rounded-xl shadow shadow-sky-500/20 text-slate-950">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-150 flex items-center gap-1.5 leading-none">
              Kitap Asistanı
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/10 text-emerald-450 uppercase tracking-widest">
                Aktif
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 font-semibold uppercase tracking-wider">
              Gemini 3.5 &amp; Vektör İşaretçileri
            </p>
          </div>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div id="assistant-chat-history" className="flex-1 overflow-y-auto space-y-4 pr-1 mb-4 custom-scrollbar">
        {messages.map((msg, idx) => {
          const isAssistant = msg.role === 'assistant';
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className={`flex gap-3 ${isAssistant ? 'justify-start' : 'justify-end'}`}
            >
              {isAssistant && (
                <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center flex-shrink-0 text-sky-400">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                isAssistant 
                  ? 'bg-slate-800/60 border border-slate-750/50 text-slate-200' 
                  : 'bg-gradient-to-r from-sky-500 to-indigo-500 text-slate-950 font-medium border border-sky-450/30'
              }`}>
                <p className="whitespace-pre-wrap">{msg.text}</p>
                
                {/* Function calling triggers visual feedback */}
                {msg.isSeekTriggered && (
                  <div className="mt-2.5 p-2 bg-slate-900/80 border border-emerald-500/30 rounded-xl flex items-center gap-2 self-start text-[11px] text-emerald-400">
                    <Zap className="w-3.5 h-3.5 text-yellow-400 animate-bounce" />
                    <span>
                      <strong>Otomatik Oynatma:</strong> {msg.reason}
                    </span>
                  </div>
                )}
              </div>
              {!isAssistant && (
                <div className="w-7 h-7 rounded-lg bg-gradient-to-r from-sky-400 to-indigo-400 flex items-center justify-center flex-shrink-0 text-slate-900 font-bold text-xs uppercase shadow shadow-sky-450/20">
                  <User className="w-4 h-4" />
                </div>
              )}
            </motion.div>
          );
        })}

        {/* Dynamic Vector Search and Thinking Loaders */}
        {isSearchingVectors && (
          <div className="flex gap-3 justify-start">
            <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center flex-shrink-0 text-sky-450">
              <Compass className="w-4 h-4 animate-spin" />
            </div>
            <div className="bg-slate-800/40 border border-slate-750 p-3 rounded-2xl text-[11px] text-slate-400 flex items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse [animation-delay:0.2s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse [animation-delay:0.4s]" />
              </div>
              Kitap işaretçileri arasında semantik vektör eşleşmesi aranıyor...
            </div>
          </div>
        )}

        {isThinking && !isSearchingVectors && (
          <div className="flex gap-3 justify-start">
            <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center flex-shrink-0 text-sky-450 animate-pulse">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <div className="bg-slate-800/40 border border-slate-750 p-3 rounded-2xl text-xs text-slate-450 flex items-center gap-2">
              Asistan yanıt üretiyor...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts */}
      {messages.length < 3 && markers.length > 0 && (
        <div className="mb-4 space-y-1.5">
          <p className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1 pl-1">
            <Compass className="w-3 h-3 text-sky-450" /> Önerilen Sorular
          </p>
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((p, idx) => {
              const Icon = p.icon;
              return (
                <button
                  key={idx}
                  id={`quick-prompt-btn-${idx}`}
                  onClick={() => handleQuickPrompt(p.text)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800/40 border border-slate-800 hover:border-sky-500/30 hover:bg-slate-800 rounded-xl text-[11px] text-slate-300 font-medium transition-all text-left shadow-sm active:scale-95 duration-150 cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
                  <span>{p.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage(inputText);
        }}
        className="flex gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-1.5 relative focus-within:border-sky-500/50 transition-all duration-200"
      >
        <input
          id="assistant-chat-input-field"
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isThinking}
          placeholder={markers.length > 0 ? "Asistanınızla konuşun veya 'Daniel kriz teorisi kısmından dinlet' yazın..." : "Lütfen asistanı kullanmak için önce bir PDF yükleyin..."}
          className="flex-1 bg-transparent px-3 py-2 text-xs text-white border-none outline-none focus:ring-0 placeholder:text-slate-600 disabled:opacity-50"
        />
        <button
          id="assistant-send-chat-btn"
          type="submit"
          disabled={!inputText.trim() || isThinking || markers.length === 0}
          className="p-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-30 disabled:hover:bg-sky-500 text-slate-950 hover:scale-105 active:scale-95 font-bold rounded-xl transition-all shadow cursor-pointer flex-shrink-0"
        >
          <Send className="w-4 h-4 fill-current" />
        </button>
      </form>
    </div>
  );
};
