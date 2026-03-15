'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { Wrench, Plus, CheckCircle, Clock, AlertTriangle, X, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';

type Priority = 'low' | 'medium' | 'high' | 'urgent';
type Status = 'pending' | 'in_progress' | 'done';

interface Task {
  id: string;
  title: string;
  description: string;
  location: string;
  priority: Priority;
  status: Status;
  assigned_to?: string;
  created_at: string;
  updated_at?: string;
}

const PRIORITY_COLORS: Record<Priority, string> = {
  low:    'badge text-xs border',
  medium: 'badge-yellow text-xs border border-yellow-500/30',
  high:   'badge-red text-xs border border-red-500/30',
  urgent: 'bg-red-600 text-white text-xs px-2 py-0.5 rounded-full',
};
const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Baja', medium: 'Media', high: 'Alta', urgent: 'Urgente'
};
const STATUS_ICONS: Record<Status, React.ReactNode> = {
  pending:     <Clock size={12} className="text-slate-400" />,
  in_progress: <Loader2 size={12} className="text-yellow-400 animate-spin" />,
  done:        <CheckCircle size={12} className="text-green-400" />,
};
const STATUS_LABELS: Record<Status, string> = {
  pending: 'Pendiente', in_progress: 'En curso', done: 'Completado'
};

// Demo data — in production these come from the API
const DEMO_TASKS: Task[] = [
  { id: '1', title: 'Cambio de luminaria Aula 3', description: 'Tres tubos fluorescentes fundidos', location: 'Ala B - Aula 3', priority: 'medium', status: 'pending', created_at: new Date(Date.now() - 2*86400000).toISOString() },
  { id: '2', title: 'Fuga de agua baño planta baja', description: 'Caño roto cerca de lavatorio', location: 'Baños PB', priority: 'urgent', status: 'in_progress', assigned_to: 'Carlos G.', created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: '3', title: 'Pintura corredor norte', description: 'Repintar paredes corredor ala norte', location: 'Corredor Norte', priority: 'low', status: 'pending', created_at: new Date(Date.now() - 5*86400000).toISOString() },
  { id: '4', title: 'Reparación puerta laboratorio', description: 'Cerradura rota, no cierra bien', location: 'Laboratorio de Ciencias', priority: 'high', status: 'done', created_at: new Date(Date.now() - 7*86400000).toISOString() },
];

export default function MaintenancePage() {
  const [tasks, setTasks] = useState<Task[]>(DEMO_TASKS);
  const [showNew, setShowNew] = useState(false);
  const [filter, setFilter] = useState<Status | ''>('');
  const [form, setForm] = useState({ title: '', description: '', location: '', priority: 'medium' as Priority });
  const [saving, setSaving] = useState(false);

  const filtered = filter ? tasks.filter(t => t.status === filter) : tasks;
  const counts = {
    pending:     tasks.filter(t => t.status === 'pending').length,
    in_progress: tasks.filter(t => t.status === 'in_progress').length,
    done:        tasks.filter(t => t.status === 'done').length,
    urgent:      tasks.filter(t => t.priority === 'urgent').length,
  };

  const createTask = async () => {
    if (!form.title || !form.location) { toast.error('Título y ubicación requeridos'); return; }
    setSaving(true);
    await new Promise(r => setTimeout(r, 400)); // simulate API
    const newTask: Task = {
      id: Date.now().toString(),
      ...form,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    setTasks(prev => [newTask, ...prev]);
    setShowNew(false);
    setForm({ title: '', description: '', location: '', priority: 'medium' });
    toast.success('Tarea creada');
    setSaving(false);
  };

  const advanceStatus = (id: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id !== id) return t;
      const next: Status = t.status === 'pending' ? 'in_progress' : t.status === 'in_progress' ? 'done' : 'pending';
      toast.success(`Estado: ${STATUS_LABELS[next]}`);
      return { ...t, status: next };
    }));
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Wrench size={20} className="text-slate-400" />
            <div>
              <h1 className="text-2xl font-bold text-white">Maestranza</h1>
              <p className="text-slate-400 text-sm">Gestión de mantenimiento y reparaciones</p>
            </div>
          </div>
          <button onClick={() => setShowNew(true)} className="btn-primary flex items-center gap-2">
            <Plus size={15} />Nueva tarea
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: 'Pendientes',   value: counts.pending,     color: 'text-slate-400', filter: 'pending' as Status },
            { label: 'En curso',     value: counts.in_progress, color: 'text-yellow-400', filter: 'in_progress' as Status },
            { label: 'Completadas',  value: counts.done,        color: 'text-green-400', filter: 'done' as Status },
            { label: 'Urgentes',     value: counts.urgent,      color: 'text-red-400', filter: '' as '' },
          ].map(s => (
            <motion.button key={s.label} whileHover={{ scale: 1.02 }}
              onClick={() => setFilter(prev => prev === s.filter ? '' : s.filter)}
              className={`card p-4 text-center cursor-pointer transition-colors ${filter === s.filter && s.filter ? 'border-brand-500/40 bg-brand-600/5' : ''}`}>
              <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
            </motion.button>
          ))}
        </div>

        {/* Task list */}
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="card p-12 text-center">
              <CheckCircle size={32} className="text-green-500 mx-auto mb-3" />
              <p className="text-slate-400">¡Todo en orden! No hay tareas en esta categoría.</p>
            </div>
          )}
          {filtered.map((task, i) => (
            <motion.div key={task.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className="card p-4">
              <div className="flex items-start gap-4">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5
                  ${task.priority === 'urgent' ? 'bg-red-500/20' : task.priority === 'high' ? 'bg-orange-500/20' : 'bg-slate-800'}`}>
                  {task.priority === 'urgent' ? <AlertTriangle size={14} className="text-red-400" /> : <Wrench size={14} className="text-slate-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-white font-medium text-sm">{task.title}</span>
                    <span className={PRIORITY_COLORS[task.priority]}>{PRIORITY_LABELS[task.priority]}</span>
                  </div>
                  <p className="text-slate-400 text-xs mt-0.5">{task.description}</p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                    <span>📍 {task.location}</span>
                    {task.assigned_to && <span>👤 {task.assigned_to}</span>}
                    <span>{new Date(task.created_at).toLocaleDateString('es-AR')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    {STATUS_ICONS[task.status]}
                    {STATUS_LABELS[task.status]}
                  </div>
                  {task.status !== 'done' && (
                    <button onClick={() => advanceStatus(task.id)}
                      className="text-xs text-brand-400 hover:text-brand-300 border border-brand-500/30 rounded-lg px-2 py-1 transition-colors">
                      Avanzar
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* New task modal */}
      <AnimatePresence>
        {showNew && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="card w-full max-w-md">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
                <h2 className="font-semibold text-white flex items-center gap-2"><Wrench size={14} />Nueva tarea</h2>
                <button onClick={() => setShowNew(false)} className="btn-ghost p-1.5"><X size={14} /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="label">Título *</label>
                  <input value={form.title} onChange={e => setForm(p => ({...p, title: e.target.value}))} placeholder="Ej: Cambio luminaria aula 5" className="input" autoFocus />
                </div>
                <div>
                  <label className="label">Ubicación *</label>
                  <input value={form.location} onChange={e => setForm(p => ({...p, location: e.target.value}))} placeholder="Ej: Ala B - Aula 5" className="input" />
                </div>
                <div>
                  <label className="label">Descripción</label>
                  <textarea value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} placeholder="Detalles adicionales..." className="input min-h-[80px] resize-none" />
                </div>
                <div>
                  <label className="label">Prioridad</label>
                  <select value={form.priority} onChange={e => setForm(p => ({...p, priority: e.target.value as Priority}))} className="input">
                    <option value="low">Baja</option>
                    <option value="medium">Media</option>
                    <option value="high">Alta</option>
                    <option value="urgent">Urgente</option>
                  </select>
                </div>
                <div className="flex gap-3 pt-2">
                  <button onClick={() => setShowNew(false)} className="btn-secondary flex-1">Cancelar</button>
                  <button onClick={createTask} disabled={saving} className="btn-primary flex-1">
                    {saving ? <Loader2 size={14} className="animate-spin inline mr-1" /> : null}
                    Crear tarea
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
