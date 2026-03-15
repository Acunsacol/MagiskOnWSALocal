'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { statsAPI, aiAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import {
  Users, BookOpen, TrendingUp, AlertTriangle, Sparkles, Send,
  Loader2, Clock, Flame, ChevronRight, Brain
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

export default function TeacherDashboard() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [data, setData]       = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiTopic, setAiTopic] = useState('');
  const [aiGrade, setAiGrade] = useState('');
  const [aiPlan, setAiPlan]   = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const res = await statsAPI.teacher();
      setData(res.data);
    } catch { toast.error('Error al cargar datos'); }
    finally { setLoading(false); }
  };

  const generatePlan = async () => {
    if (!aiTopic) { toast.error('Ingresá el tema'); return; }
    setAiLoading(true);
    try {
      const res = await aiAPI.generatePlan({ topic: aiTopic, grade_level: aiGrade, subject: '', num_lessons: 4 });
      const plan = res.data.plan;
      setAiPlan(typeof plan === 'string' ? plan : JSON.stringify(plan, null, 2));
    } catch { toast.error('IA no disponible'); }
    finally { setAiLoading(false); }
  };

  const courses = (data?.courses as unknown[]) || [];
  const students = (data?.students as unknown[]) || [];
  const recentGames = (data?.recent_games as unknown[]) || [];

  const atRisk = students.filter((s: unknown) => {
    const st = s as { avg_score?: number; last_activity_at?: string };
    return Number(st.avg_score||0) < 50 || (st.last_activity_at && new Date(st.last_activity_at) < new Date(Date.now() - 5*86400000));
  });

  if (loading) return (
    <Layout>
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-slate-800 rounded w-48" />
        <div className="grid grid-cols-3 gap-4">{[...Array(3)].map((_,i) => <div key={i} className="h-24 bg-slate-800 rounded-2xl" />)}</div>
      </div>
    </Layout>
  );

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Mi Aula</h1>
          <p className="text-slate-400 text-sm mt-0.5">{user?.first_name} {user?.last_name}</p>
        </div>

        {/* Overview */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Alumnos',    value: students.length,  icon: Users,     color: 'text-brand-400' },
            { label: 'Cursos',     value: courses.length,   icon: BookOpen,  color: 'text-green-400' },
            { label: 'En riesgo',  value: atRisk.length,    icon: AlertTriangle, color: 'text-red-400' },
          ].map((s,i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i*.08 }}
              className="card p-4 text-center">
              <s.icon size={18} className={`${s.color} mx-auto mb-2`} />
              <div className="text-2xl font-bold text-white">{s.value}</div>
              <div className="text-xs text-slate-500">{s.label}</div>
            </motion.div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {/* My courses */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <BookOpen size={14} className="text-brand-400" />Mis Cursos
            </h3>
            <div className="space-y-2">
              {courses.map((c: unknown, i) => {
                const course = c as { id: string; title: string; subject: string; enrolled: number; avg_score: number };
                return (
                  <div key={i} onClick={() => router.push(`/courses/${course.id}`)}
                    className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-xl cursor-pointer hover:bg-slate-800 transition-colors">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-white font-medium truncate">{course.title}</div>
                      <div className="text-xs text-slate-500">{course.enrolled} alumnos · {course.subject}</div>
                    </div>
                    <div className="text-xs text-slate-400">{Math.round(course.avg_score||0)}%</div>
                    <ChevronRight size={13} className="text-slate-600" />
                  </div>
                );
              })}
              {!courses.length && <p className="text-slate-500 text-xs text-center py-8">Sin cursos asignados</p>}
            </div>
          </div>

          {/* At-risk students */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <AlertTriangle size={14} className="text-red-400" />Alumnos que necesitan atención
            </h3>
            <div className="space-y-2">
              {atRisk.slice(0,6).map((s: unknown, i) => {
                const st = s as { first_name: string; last_name: string; student_id: string; avg_score: number; last_activity_at: string; streak_days: number };
                return (
                  <div key={i} onClick={() => router.push(`/users`)}
                    className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-xl cursor-pointer hover:bg-slate-800 transition-colors">
                    <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center text-xs text-red-400 font-bold flex-shrink-0">
                      {st.first_name?.[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-white truncate">{st.first_name} {st.last_name}</div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <Clock size={10} />
                        {st.last_activity_at
                          ? formatDistanceToNow(new Date(st.last_activity_at), { locale: es, addSuffix: true })
                          : 'Nunca activo'}
                      </div>
                    </div>
                    {Number(st.avg_score||0) < 50 && (
                      <span className="text-xs text-red-400 flex-shrink-0">{Math.round(Number(st.avg_score||0))}%</span>
                    )}
                  </div>
                );
              })}
              {!atRisk.length && (
                <div className="text-center py-8">
                  <div className="text-2xl mb-2">🎉</div>
                  <p className="text-slate-500 text-xs">¡Todos tus alumnos están al día!</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* AI Planning Tool */}
        <div className="card p-5">
          <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
            <Brain size={14} className="text-purple-400" />Generador de Planificación IA
          </h3>
          <div className="flex gap-3 mb-4">
            <input value={aiTopic} onChange={e => setAiTopic(e.target.value)}
              placeholder="Tema (ej: Fracciones, Segunda Guerra Mundial...)"
              className="input flex-1 text-sm" />
            <input value={aiGrade} onChange={e => setAiGrade(e.target.value)}
              placeholder="Grado/Nivel" className="input max-w-[160px] text-sm" />
            <button onClick={generatePlan} disabled={aiLoading || !aiTopic}
              className="btn-primary flex items-center gap-2 text-sm flex-shrink-0">
              {aiLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {aiLoading ? 'Generando...' : 'Generar'}
            </button>
          </div>
          {aiPlan && (
            <div className="bg-slate-800/50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-slate-500 flex items-center gap-1"><Sparkles size={11} />Plan generado por IA</span>
                <button onClick={() => { navigator.clipboard?.writeText(aiPlan); toast.success('Copiado!'); }}
                  className="text-xs text-brand-400 hover:text-brand-300">Copiar</button>
              </div>
              <pre className="text-xs text-slate-300 whitespace-pre-wrap font-mono overflow-auto max-h-64">{aiPlan}</pre>
            </div>
          )}
        </div>

        {/* Recent game sessions */}
        {recentGames.length > 0 && (
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm">Últimas sesiones de juego</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-800">
                    <th className="text-left pb-2 font-medium">Alumno</th>
                    <th className="text-left pb-2 font-medium">Lección</th>
                    <th className="text-left pb-2 font-medium">Puntaje</th>
                    <th className="text-left pb-2 font-medium">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {(recentGames as Array<Record<string, unknown>>).map((g, i) => {
                    const pct = g.max_score ? Math.round(Number(g.score) / Number(g.max_score) * 100) : 0;
                    return (
                      <tr key={i} className="border-b border-slate-800/50">
                        <td className="py-2 text-white">{g.first_name as string}</td>
                        <td className="py-2 text-slate-400 truncate max-w-[150px]">{g.lesson_title as string}</td>
                        <td className="py-2">
                          <span className={`font-medium ${pct>=70?'text-green-400':pct>=40?'text-yellow-400':'text-red-400'}`}>{pct}%</span>
                        </td>
                        <td className="py-2 text-slate-500">
                          {g.completed_at ? formatDistanceToNow(new Date(g.completed_at as string), { locale: es, addSuffix: true }) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
