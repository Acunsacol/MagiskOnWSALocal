'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { coursesAPI, aiAPI } from '@/lib/api';
import { Sparkles, ArrowLeft, BookOpen, Loader2 } from 'lucide-react';

const schema = z.object({
  title: z.string().min(3, 'Mínimo 3 caracteres'),
  description: z.string().optional(),
  subject: z.string().optional(),
  grade_level: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

const SUBJECTS = ['Matemática','Lengua','Historia','Geografía','Ciencias Naturales',
  'Inglés','Educación Física','Música','Arte','Tecnología','Filosofía','Química','Física','Biología','Otra'];
const GRADES = ['1° Primaria','2° Primaria','3° Primaria','4° Primaria','5° Primaria','6° Primaria',
  '1° Secundaria','2° Secundaria','3° Secundaria','4° Secundaria','5° Secundaria',
  '1° año Universitario','Adultos','Mixto'];

export default function NewCoursePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState('');

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const values = watch();

  const generateAISuggestion = async () => {
    if (!values.title) { toast.error('Ingresá el título primero'); return; }
    setAiLoading(true);
    try {
      const res = await aiAPI.generatePlan({
        topic: values.title,
        subject: values.subject,
        grade_level: values.grade_level,
        num_lessons: 6
      });
      const plan = res.data.plan;
      if (plan?.weeks || plan?.lessons) {
        setAiSuggestion(JSON.stringify(plan?.lessons || plan?.weeks, null, 2));
        toast.success('¡IA generó el currículum!');
      }
    } catch { toast.error('IA no disponible'); }
    finally { setAiLoading(false); }
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const res = await coursesAPI.create(data);
      toast.success('Curso creado. La IA está generando el currículum...');
      router.push(`/courses/${res.data.course.id}`);
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Error al crear');
    } finally { setLoading(false); }
  };

  return (
    <Layout>
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="btn-ghost p-2"><ArrowLeft size={18} /></button>
          <div>
            <h1 className="text-2xl font-bold text-white">Nuevo Curso</h1>
            <p className="text-slate-400 text-sm">La IA generará el currículum automáticamente</p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div className="card p-6 space-y-5">
            <div>
              <label className="label">Título del curso *</label>
              <input {...register('title')} placeholder="Ej: Álgebra Lineal para 3° Secundaria" className="input" autoFocus />
              {errors.title && <p className="text-red-400 text-xs mt-1">{errors.title.message}</p>}
            </div>

            <div>
              <label className="label">Descripción</label>
              <textarea {...register('description')} rows={3}
                placeholder="¿De qué trata el curso? ¿Qué van a aprender?" className="input resize-none" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Materia</label>
                <select {...register('subject')} className="input">
                  <option value="">Seleccionar</option>
                  {SUBJECTS.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Nivel / Grado</label>
                <select {...register('grade_level')} className="input">
                  <option value="">Seleccionar</option>
                  {GRADES.map(g => <option key={g}>{g}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* AI Preview */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
                <Sparkles size={15} className="text-brand-400" />
                Vista previa del currículum IA
              </div>
              <button type="button" onClick={generateAISuggestion} disabled={aiLoading || !values.title}
                className="btn-ghost text-xs flex items-center gap-1.5 py-1.5 text-brand-400 hover:text-brand-300">
                {aiLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {aiLoading ? 'Generando...' : 'Generar con IA'}
              </button>
            </div>
            {aiSuggestion ? (
              <pre className="text-xs text-slate-400 bg-slate-800/50 rounded-lg p-3 overflow-auto max-h-48 font-mono">
                {aiSuggestion}
              </pre>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">
                Completá el título y hacé clic en "Generar con IA" para ver el currículum sugerido.
              </p>
            )}
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={() => router.back()} className="btn-secondary flex-1">Cancelar</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <BookOpen size={16} />}
              {loading ? 'Creando...' : 'Crear Curso'}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
