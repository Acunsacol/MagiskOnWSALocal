'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { lessonsAPI } from '@/lib/api';
import { X, Gamepad2, Video, FileText, ClipboardList, Radio, Sparkles } from 'lucide-react';

const schema = z.object({
  title: z.string().min(3),
  type: z.enum(['game_3d','video','text','quiz','live']),
  duration_min: z.coerce.number().min(1).max(120).default(12),
});
type FormData = z.infer<typeof schema>;

const TYPES = [
  { value: 'game_3d', label: 'Juego 3D', icon: Gamepad2,     color: 'text-purple-400', desc: 'IA genera el juego automáticamente' },
  { value: 'video',   label: 'Video',    icon: Video,         color: 'text-red-400',    desc: 'Subí o linkea un video' },
  { value: 'text',    label: 'Texto',    icon: FileText,      color: 'text-blue-400',   desc: 'Contenido escrito + multimedia' },
  { value: 'quiz',    label: 'Quiz',     icon: ClipboardList, color: 'text-yellow-400', desc: 'Evaluación con preguntas' },
  { value: 'live',    label: 'En vivo',  icon: Radio,         color: 'text-green-400',  desc: 'Clase en tiempo real' },
];

export default function AddLessonModal({
  courseId, onClose, onSuccess
}: { courseId: string; onClose: () => void; onSuccess: () => void }) {
  const [loading, setLoading] = useState(false);
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'game_3d', duration_min: 12 }
  });
  const selectedType = watch('type');

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await lessonsAPI.create({ ...data, course_id: courseId });
      toast.success(data.type === 'game_3d'
        ? '¡Lección creada! La IA está configurando el juego 3D...'
        : 'Lección creada');
      onSuccess();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Error');
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="card w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Nueva Lección</h2>
          <button onClick={onClose} className="btn-ghost p-1.5"><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          <div>
            <label className="label">Título *</label>
            <input {...register('title')} placeholder="Ej: Introducción a las fracciones" className="input" autoFocus />
            {errors.title && <p className="text-red-400 text-xs mt-1">Mínimo 3 caracteres</p>}
          </div>

          <div>
            <label className="label">Tipo de lección</label>
            <div className="grid grid-cols-1 gap-2">
              {TYPES.map(t => (
                <button key={t.value} type="button"
                  onClick={() => setValue('type', t.value as FormData['type'])}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all
                    ${selectedType === t.value ? 'border-brand-500 bg-brand-600/10' : 'border-slate-700 hover:border-slate-600'}`}>
                  <t.icon size={16} className={t.color} />
                  <div>
                    <div className="text-sm font-medium text-white">{t.label}</div>
                    <div className="text-xs text-slate-500">{t.desc}</div>
                  </div>
                  {selectedType === t.value && t.value === 'game_3d' && (
                    <div className="ml-auto flex items-center gap-1 text-xs text-brand-400">
                      <Sparkles size={12} /> IA automática
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Duración estimada (minutos)</label>
            <input {...register('duration_min')} type="number" min={1} max={120} className="input" />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1">
              {loading ? 'Creando...' : 'Crear Lección'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
