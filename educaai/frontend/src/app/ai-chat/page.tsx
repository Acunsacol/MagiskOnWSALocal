'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Layout from '@/components/shared/Layout';
import { aiAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { Bot, User, Send, Loader2, Sparkles, Trash2, Download } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  ts: number;
}

const SUGGESTIONS = [
  '¿Cómo puedo mejorar la comprensión lectora en primaria?',
  '¿Qué estrategias usar para alumnos con dificultades en matemáticas?',
  'Generá un plan de clase de 45 minutos sobre ecosistemas',
  '¿Cómo motivar a estudiantes desmotivados?',
  'Explicame la neurociencia del aprendizaje lúdico',
];

export default function AIChatPage() {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{
        role: 'assistant',
        content: `Hola${user?.first_name ? `, ${user.first_name}` : ''}! Soy tu asistente pedagógico IA de EDUCA.AI. Puedo ayudarte con planificación de clases, análisis pedagógico, recursos educativos y mucho más. ¿Por dónde empezamos?`,
        ts: Date.now()
      }]);
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput('');
    const newMessages: Message[] = [...messages, { role: 'user', content: msg, ts: Date.now() }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const history = newMessages.slice(-12).map(m => ({ role: m.role, content: m.content }));
      const res = await aiAPI.chat({ messages: history });
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: res.data.message || res.data.content || 'Sin respuesta',
        ts: Date.now()
      }]);
    } catch {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Lo siento, no pude conectarme con la IA. Verificá que Ollama esté corriendo e intentá de nuevo.',
        ts: Date.now()
      }]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const clearChat = () => {
    setMessages([{
      role: 'assistant',
      content: 'Conversación reiniciada. ¿En qué puedo ayudarte?',
      ts: Date.now()
    }]);
  };

  const exportChat = () => {
    const text = messages.map(m => `[${m.role === 'user' ? 'Yo' : 'IA'}]\n${m.content}\n`).join('\n---\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chat-educaai-${new Date().toISOString().slice(0,10)}.txt`;
    a.click();
  };

  return (
    <Layout>
      <div className="max-w-3xl mx-auto flex flex-col h-[calc(100vh-120px)]">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-600 to-accent-500 flex items-center justify-center">
              <Sparkles size={18} className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Asistente IA</h1>
              <p className="text-slate-400 text-xs flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block animate-pulse" />
                llama3.2 · Pedagogía avanzada
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={exportChat} disabled={messages.length <= 1} className="btn-ghost p-2 text-slate-400 hover:text-white disabled:opacity-30" title="Exportar chat">
              <Download size={15} />
            </button>
            <button onClick={clearChat} className="btn-ghost p-2 text-slate-400 hover:text-red-400" title="Limpiar chat">
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {messages.map((m, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`flex items-start gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-sm
                ${m.role === 'assistant' ? 'bg-brand-600/30 text-brand-400' : 'bg-slate-700 text-slate-200'}`}>
                {m.role === 'assistant' ? <Bot size={16} /> : <User size={16} />}
              </div>
              <div className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap
                ${m.role === 'assistant'
                  ? 'bg-slate-800 text-slate-200 rounded-tl-none'
                  : 'bg-brand-600 text-white rounded-tr-none'}`}>
                {m.content}
              </div>
            </motion.div>
          ))}

          {loading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-brand-600/30 flex items-center justify-center flex-shrink-0">
                <Bot size={16} className="text-brand-400" />
              </div>
              <div className="bg-slate-800 rounded-2xl rounded-tl-none px-4 py-3 flex items-center gap-2">
                <Loader2 size={14} className="text-slate-400 animate-spin" />
                <span className="text-slate-500 text-sm">Pensando...</span>
              </div>
            </motion.div>
          )}

          {/* Suggestions — shown only at start */}
          {messages.length === 1 && !loading && (
            <div className="space-y-2 pt-2">
              <p className="text-xs text-slate-500 px-1">Sugerencias:</p>
              {SUGGESTIONS.map((s, i) => (
                <motion.button key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => send(s)}
                  className="w-full text-left px-4 py-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-300 text-sm transition-colors border border-slate-700/50 hover:border-brand-500/30">
                  {s}
                </motion.button>
              ))}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="flex-shrink-0 mt-4">
          <div className="card p-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={onKey}
              placeholder="Escribí tu consulta pedagógica... (Enter para enviar, Shift+Enter para nueva línea)"
              rows={2}
              className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none resize-none leading-relaxed"
              disabled={loading}
              autoFocus
            />
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-slate-600">{input.length > 0 ? `${input.length} caracteres` : 'Enter para enviar'}</span>
              <button
                onClick={() => send()}
                disabled={!input.trim() || loading}
                className="btn-primary flex items-center gap-2 py-1.5 px-4 text-sm disabled:opacity-40"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Enviar
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
