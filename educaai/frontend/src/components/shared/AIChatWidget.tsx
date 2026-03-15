'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Loader2, Bot, User, Sparkles } from 'lucide-react';
import { aiAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export default function AIChatWidget() {
  const { user } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{
        role: 'assistant',
        content: `¡Hola${user?.first_name ? ` ${user.first_name}` : ''}! Soy tu asistente IA de EDUCA.AI. ¿En qué puedo ayudarte hoy?`
      }]);
    }
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    const newMessages: Message[] = [...messages, { role: 'user', content: text }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const history = newMessages.slice(-10).map(m => ({ role: m.role, content: m.content }));
      const res = await aiAPI.chat({ messages: history });
      setMessages(prev => [...prev, { role: 'assistant', content: res.data.message || res.data.content || 'Sin respuesta' }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Lo siento, no pude conectarme con la IA en este momento. Intentá de nuevo.' }]);
    } finally {
      setLoading(false);
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  return (
    <>
      {/* Floating button */}
      <motion.button
        onClick={() => setOpen(o => !o)}
        className="fixed bottom-6 right-6 z-50 w-13 h-13 rounded-full bg-gradient-to-br from-brand-600 to-accent-500 shadow-lg shadow-brand-900/40 flex items-center justify-center text-white hover:scale-105 transition-transform"
        style={{ width: 52, height: 52 }}
        whileTap={{ scale: 0.95 }}
        title="Asistente IA"
      >
        <AnimatePresence mode="wait">
          {open ? (
            <motion.span key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }}>
              <X size={20} />
            </motion.span>
          ) : (
            <motion.span key="open" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }}>
              <MessageCircle size={20} />
            </motion.span>
          )}
        </AnimatePresence>
        {/* pulse ring */}
        {!open && (
          <span className="absolute inset-0 rounded-full bg-brand-500 animate-ping opacity-20 pointer-events-none" />
        )}
      </motion.button>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="fixed bottom-[72px] right-6 z-50 w-[360px] max-h-[520px] flex flex-col rounded-2xl overflow-hidden shadow-2xl border border-slate-700/50"
            style={{ background: '#0f172a' }}
          >
            {/* Header */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800 bg-slate-900/80">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-600 to-accent-500 flex items-center justify-center flex-shrink-0">
                <Sparkles size={14} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-white">Asistente EDUCA.AI</div>
                <div className="text-xs text-green-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block" />
                  En línea · llama3.2
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="btn-ghost p-1.5 text-slate-400 hover:text-white">
                <X size={14} />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-0" style={{ maxHeight: 380 }}>
              {messages.map((m, i) => (
                <div key={i} className={`flex items-start gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs
                    ${m.role === 'assistant' ? 'bg-brand-600/30 text-brand-400' : 'bg-slate-700 text-slate-300'}`}>
                    {m.role === 'assistant' ? <Bot size={12} /> : <User size={12} />}
                  </div>
                  <div className={`max-w-[78%] rounded-xl px-3 py-2 text-sm leading-relaxed
                    ${m.role === 'assistant'
                      ? 'bg-slate-800 text-slate-200 rounded-tl-none'
                      : 'bg-brand-600 text-white rounded-tr-none'}`}>
                    {m.content}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 rounded-full bg-brand-600/30 flex items-center justify-center flex-shrink-0">
                    <Bot size={12} className="text-brand-400" />
                  </div>
                  <div className="bg-slate-800 rounded-xl rounded-tl-none px-3 py-2">
                    <Loader2 size={14} className="text-slate-400 animate-spin" />
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="px-3 py-3 border-t border-slate-800 bg-slate-900/50">
              <div className="flex items-center gap-2 bg-slate-800 rounded-xl px-3 py-2">
                <input
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={onKey}
                  placeholder="Escribí tu consulta..."
                  className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
                  disabled={loading}
                />
                <button
                  onClick={send}
                  disabled={!input.trim() || loading}
                  className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center text-white hover:bg-brand-500 disabled:opacity-40 transition-colors flex-shrink-0"
                >
                  <Send size={12} />
                </button>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 text-center">Powered by llama3.2 · EDUCA.AI</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
