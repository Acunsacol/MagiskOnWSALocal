'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { statsAPI, logsAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { formatDistanceToNow, format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { Gamepad2, Flame, TrendingUp, Brain, Star, Calendar, Clock, Award, Sparkles } from 'lucide-react';

export default function StudentProfilePage() {
  const { user } = useAuthStore();
  const [stats, setStats]     = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<unknown[]>([]);
  const [perCourse, setPerCourse] = useState<unknown[]>([]);
  const [logs, setLogs]       = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([
      statsAPI.student(user.id),
      logsAPI.student(user.id, { limit: 20 })
    ]).then(([statsRes, logsRes]) => {
      setStats(statsRes.data.stats || {});
      setHistory(statsRes.data.history || []);
      setPerCourse(statsRes.data.per_course || []);
      setLogs(logsRes.data.logs || []);
    }).catch(() => toast.error('Error al cargar perfil'))
      .finally(() => setLoading(false));
  }, [user?.id]);

  const aiProfile = (stats?.ai_profile as Record<string, unknown>) || {};
  const weeklyReport = (stats?.weekly_report as Record<string, unknown>) || {};

  // Chart data — score over time
  const chartData = (history as Array<Record<string, unknown>>)
    .slice(0, 20).reverse()
    .map((h, i) => ({
      i: i + 1,
      score: h.max_score ? Math.round(Number(h.score) / Number(h.max_score) * 100) : 0,
      subject: h.subject || ''
    }));

  if (loading) return (
    <Layout>
      <div className="animate-pulse space-y-4">
        <div className="h-32 bg-slate-800 rounded-2xl" />
        <div className="grid grid-cols-3 gap-4">{[...Array(3)].map((_,i)=><div key={i} className="h-24 bg-slate-800 rounded-2xl"/>)}</div>
      </div>
    </Layout>
  );

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Hero profile */}
        <div className="card p-6">
          <div className="flex items-start gap-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 flex items-center justify-center text-2xl font-bold text-white flex-shrink-0">
              {user?.first_name?.[0]}{user?.last_name?.[0]}
            </div>
            <div className="flex-1">
              <h1 className="text-xl font-bold text-white">{user?.first_name} {user?.last_name}</h1>
              <p className="text-slate-400 text-sm">{user?.email}</p>
              {!!aiProfile.learning_style && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="badge-blue text-xs">Estilo: {aiProfile.learning_style as string}</span>
                  <span className={`text-xs badge ${aiProfile.engagement_level === 'alto' ? 'badge-green' : aiProfile.engagement_level === 'medio' ? 'badge-yellow' : 'badge-red'} border`}>
                    Engagement: {aiProfile.engagement_level as string}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {([
            { label: 'Sesiones',   value: String(stats?.total_sessions ?? '—'),   icon: Gamepad2,   color: 'text-purple-400' },
            { label: 'Promedio',   value: `${Math.round(Number(stats?.avg_score||0))}%`, icon: TrendingUp, color: 'text-green-400' },
            { label: 'Racha',      value: `${stats?.streak_days||0}d`, icon: Flame,  color: 'text-orange-400' },
            { label: 'Tiempo total', value: `${Math.round(Number(stats?.total_game_time_sec||0)/60)}m`, icon: Clock, color: 'text-blue-400' },
          ] as Array<{label:string;value:string;icon:React.ElementType;color:string}>).map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i*.07 }}
              className="card p-4 text-center">
              <s.icon size={18} className={`${s.color} mx-auto mb-2`} />
              <div className="text-xl font-bold text-white">{s.value ?? '—'}</div>
              <div className="text-xs text-slate-500">{s.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Score over time */}
        {chartData.length > 2 && (
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <TrendingUp size={14} className="text-brand-400" />Tu progreso en el tiempo
            </h3>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="i" tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                  formatter={(v: unknown) => [`${v}%`, 'Puntaje']} />
                <Area type="monotone" dataKey="score" stroke="#3b82f6" fill="url(#scoreGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* AI Profile */}
        {!!aiProfile.cognitive_pattern && (
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <Brain size={14} className="text-purple-400" />Perfil de Aprendizaje IA
            </h3>
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div className="bg-slate-800/50 rounded-xl p-4">
                <div className="text-xs text-slate-500 mb-1">Patrón Cognitivo</div>
                <p className="text-slate-200">{aiProfile.cognitive_pattern as string}</p>
              </div>
              {(weeklyReport as { summary?: string }).summary && (
                <div className="bg-slate-800/50 rounded-xl p-4">
                  <div className="text-xs text-slate-500 mb-1">Reporte Semanal IA</div>
                  <p className="text-slate-200">{(weeklyReport as { summary: string }).summary}</p>
                </div>
              )}
            </div>
            {(weeklyReport as { next_steps?: string[] }).next_steps?.length && (
              <div className="mt-3">
                <div className="text-xs text-slate-500 mb-2">Próximos pasos recomendados:</div>
                <div className="flex flex-wrap gap-2">
                  {((weeklyReport as { next_steps: string[] }).next_steps || []).map((step, i) => (
                    <span key={i} className="badge-blue text-xs border border-blue-500/30 px-3 py-1">{step}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Per-course progress */}
        {perCourse.length > 0 && (
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <Award size={14} className="text-yellow-400" />Progreso por Curso
            </h3>
            <div className="space-y-3">
              {(perCourse as Array<Record<string, unknown>>).map((c, i) => (
                <div key={i}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-white truncate">{c.title as string}</span>
                    <span className="text-slate-400 flex-shrink-0 ml-2">{Math.round(Number(c.avg_score||0))}%</span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(Number(c.avg_score||0),100)}%` }}
                      transition={{ duration: 0.8, delay: i * 0.1 }}
                      className={`h-full rounded-full ${Number(c.avg_score||0) >= 70 ? 'bg-green-500' : Number(c.avg_score||0) >= 40 ? 'bg-yellow-500' : 'bg-red-500'}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent logs */}
        <div className="card p-5">
          <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
            <Calendar size={14} className="text-slate-400" />Bitácora reciente
          </h3>
          <div className="space-y-2">
            {(logs as Array<Record<string, unknown>>).slice(0,10).map((log, i) => (
              <div key={i} className="flex items-start gap-3 py-2 border-b border-slate-800/50 last:border-0 text-sm">
                <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-xs flex-shrink-0 mt-0.5">
                  {String(log.event_type) === 'game_completed' ? '🎮' : String(log.event_type) === 'ai_analysis' ? '🤖' : '📝'}
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-slate-300 capitalize">{String(log.event_type).replace(/_/g,' ')}</span>
                  {!!log.ai_summary && <p className="text-xs text-slate-500 mt-0.5">{String(log.ai_summary)}</p>}
                </div>
                <span className="text-xs text-slate-600 flex-shrink-0">
                  {formatDistanceToNow(new Date(log.created_at as string), { locale: es, addSuffix: true })}
                </span>
              </div>
            ))}
            {!logs.length && <p className="text-slate-500 text-xs text-center py-8">No hay actividad registrada aún</p>}
          </div>
        </div>
      </div>
    </Layout>
  );
}
