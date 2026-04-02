'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { statsAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, RadarChart,
  Radar, PolarGrid, PolarAngleAxis
} from 'recharts';
import {
  Users, TrendingUp, AlertTriangle, Flame, BookOpen,
  Gamepad2, RefreshCw, Clock, Star
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

const COLORS = ['#3b82f6','#10b981','#8b5cf6','#f59e0b','#ef4444','#06b6d4'];
const DOW    = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

export default function DirectorDashboard() {
  const { user } = useAuthStore();
  const [data, setData]     = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    try {
      const res = await statsAPI.director();
      setData(res.data);
    } catch { toast.error('Error al cargar métricas'); }
    finally { setLoading(false); setRefreshing(false); }
  };

  if (loading) return (
    <Layout>
      <div className="space-y-4 animate-pulse">
        <div className="h-8 bg-slate-800 rounded w-48" />
        <div className="grid grid-cols-4 gap-4">{[...Array(4)].map((_,i)=><div key={i} className="h-28 bg-slate-800 rounded-2xl"/>)}</div>
        <div className="grid grid-cols-2 gap-4">{[...Array(2)].map((_,i)=><div key={i} className="h-64 bg-slate-800 rounded-2xl"/>)}</div>
      </div>
    </Layout>
  );

  const ov = (data?.overview as Record<string, unknown>) || {};
  const gamesByDay   = (data?.games_by_day   as unknown[]) || [];
  const topStudents  = (data?.top_students   as unknown[]) || [];
  const atRisk       = (data?.at_risk_students as unknown[]) || [];
  const subjects     = (data?.subject_performance as unknown[]) || [];
  const recentAct    = (data?.recent_activity as unknown[]) || [];
  const weeklyEng    = (data?.weekly_engagement as unknown[]) || [];

  const weekData = Array.from({ length: 7 }, (_, i) => ({
    day: DOW[i],
    sessions: (weeklyEng.find((w: unknown) => parseInt((w as { dow: string }).dow) === i) as { sessions?: number })?.sessions || 0
  }));

  const statCards: Array<{ label: string; value: React.ReactNode; icon: React.ElementType; color: string; bg: string }> = [
    { label: 'Alumnos',      value: String(ov.total_students ?? '—'),   icon: Users,     color: 'text-brand-400',  bg: 'bg-brand-600/10' },
    { label: 'Docentes',     value: String(ov.total_teachers ?? '—'),   icon: BookOpen,  color: 'text-green-400',  bg: 'bg-green-600/10' },
    { label: 'Promedio',     value: `${Math.round(Number(ov.avg_score)||0)}%`, icon: TrendingUp, color: 'text-purple-400', bg: 'bg-purple-600/10' },
    { label: 'Con racha 3d+',value: String(ov.students_on_streak ?? '—'), icon: Flame,   color: 'text-orange-400', bg: 'bg-orange-600/10' },
    { label: 'En riesgo',    value: String(ov.inactive_students ?? '—'), icon: AlertTriangle, color: 'text-red-400', bg: 'bg-red-600/10' },
    { label: 'Sesiones tot.',value: String(ov.total_sessions ?? '—'),   icon: Gamepad2,  color: 'text-yellow-400', bg: 'bg-yellow-600/10' },
  ];

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Panel de Métricas</h1>
            <p className="text-slate-400 text-sm mt-0.5">{user?.institution_name}</p>
          </div>
          <button onClick={() => load(true)} disabled={refreshing}
            className="btn-ghost flex items-center gap-2 text-sm">
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {statCards.map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }} className="card p-4">
              <div className={`w-8 h-8 rounded-lg ${s.bg} flex items-center justify-center mb-3`}>
                <s.icon size={15} className={s.color} />
              </div>
              <div className="text-xl font-bold text-white">{s.value ?? '—'}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Charts row 1 */}
        <div className="grid md:grid-cols-2 gap-4">
          {/* Sessions by day */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm">Sesiones de juego — últimos 14 días</h3>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={gamesByDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(v) => v?.slice(5)} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                <Line type="monotone" dataKey="sessions" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="avg_score" stroke="#10b981" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Weekly engagement */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm">Actividad por día de semana</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={weekData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9' }} />
                <Bar dataKey="sessions" fill="#8b5cf6" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Charts row 2 */}
        <div className="grid md:grid-cols-3 gap-4">
          {/* Subject performance */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm">Rendimiento por materia</h3>
            {subjects.length ? (
              <ResponsiveContainer width="100%" height={200}>
                <RadarChart data={subjects.slice(0,6)}>
                  <PolarGrid stroke="#1e293b" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 10 }} />
                  <Radar dataKey="avg_score" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
                </RadarChart>
              </ResponsiveContainer>
            ) : <p className="text-slate-500 text-xs text-center py-16">Sin datos de materias aún</p>}
          </div>

          {/* Top students */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <Star size={13} className="text-yellow-400" />Top Alumnos
            </h3>
            <div className="space-y-2.5">
              {topStudents.slice(0,5).map((s: unknown, i) => {
                const st = s as { first_name: string; last_name: string; avg_score: number; streak_days: number };
                return (
                  <div key={i} className="flex items-center gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold
                      ${i === 0 ? 'bg-yellow-500 text-black' : i === 1 ? 'bg-slate-400 text-black' : 'bg-amber-700 text-white'}`}>
                      {i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-white truncate">{st.first_name} {st.last_name}</div>
                      <div className="h-1.5 bg-slate-800 rounded-full mt-1">
                        <div className="h-full bg-brand-500 rounded-full" style={{ width: `${Math.min(st.avg_score,100)}%` }} />
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex-shrink-0">{Math.round(st.avg_score||0)}%</div>
                  </div>
                );
              })}
              {!topStudents.length && <p className="text-slate-500 text-xs text-center py-8">Sin datos aún</p>}
            </div>
          </div>

          {/* At-risk students */}
          <div className="card p-5">
            <h3 className="font-medium text-white mb-4 text-sm flex items-center gap-2">
              <AlertTriangle size={13} className="text-red-400" />Alumnos en riesgo
            </h3>
            <div className="space-y-2.5">
              {atRisk.slice(0,5).map((s: unknown, i) => {
                const st = s as { first_name: string; last_name: string; avg_score: number; last_activity_at: string };
                const days = st.last_activity_at
                  ? formatDistanceToNow(new Date(st.last_activity_at), { locale: es, addSuffix: true })
                  : 'Nunca';
                return (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-red-500/20 flex items-center justify-center text-xs text-red-400 flex-shrink-0">
                      {st.first_name?.[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-white truncate">{st.first_name} {st.last_name}</div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500">
                        <Clock size={10} />{days}
                        {Number(st.avg_score||0) < 50 && <span className="text-red-400">· {Math.round(Number(st.avg_score||0))}%</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
              {!atRisk.length && <p className="text-slate-500 text-xs text-center py-8">¡Sin alumnos en riesgo!</p>}
            </div>
          </div>
        </div>

        {/* Recent activity */}
        <div className="card p-5">
          <h3 className="font-medium text-white mb-4 text-sm">Actividad reciente</h3>
          <div className="space-y-2">
            {recentAct.slice(0,10).map((a: unknown, i) => {
              const act = a as { first_name: string; last_name: string; event_type: string; ai_summary: string; created_at: string };
              return (
                <div key={i} className="flex items-start gap-3 py-2 border-b border-slate-800/60 last:border-0">
                  <div className="w-7 h-7 rounded-full bg-brand-600/20 flex items-center justify-center text-xs text-brand-400 flex-shrink-0 mt-0.5">
                    {act.first_name?.[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-sm text-white">{act.first_name} {act.last_name}</span>
                    <span className="text-slate-500 text-xs"> — {act.event_type?.replace(/_/g,' ')}</span>
                    {act.ai_summary && <p className="text-xs text-slate-400 mt-0.5 truncate">{act.ai_summary}</p>}
                  </div>
                  <span className="text-xs text-slate-600 flex-shrink-0">
                    {formatDistanceToNow(new Date(act.created_at), { locale: es, addSuffix: true })}
                  </span>
                </div>
              );
            })}
            {!recentAct.length && <p className="text-slate-500 text-xs text-center py-8">Sin actividad reciente</p>}
          </div>
        </div>
      </div>
    </Layout>
  );
}
