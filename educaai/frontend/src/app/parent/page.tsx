'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { usersAPI, statsAPI, logsAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Heart, TrendingUp, Flame, Clock, Brain, Gamepad2, AlertTriangle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

// Parent sees their linked children's stats
export default function ParentPage() {
  const { user } = useAuthStore();
  const [children, setChildren] = useState<unknown[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [childStats, setChildStats] = useState<Record<string, unknown> | null>(null);
  const [childLogs, setChildLogs]   = useState<unknown[]>([]);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    // Get children linked to this parent (via metadata or parent_id field)
    // For demo, we load students with matching parent info
    usersAPI.list({ role: 'student' })
      .then(res => {
        setChildren(res.data.users || []);
        if (res.data.users?.length) {
          setSelected(res.data.users[0].id);
        }
      })
      .catch(() => toast.error('Error al cargar datos'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selected) return;
    Promise.all([
      statsAPI.student(selected),
      logsAPI.student(selected, { limit: 15 })
    ]).then(([sRes, lRes]) => {
      setChildStats(sRes.data.stats || {});
      setChildLogs(lRes.data.logs || []);
    }).catch(() => {});
  }, [selected]);

  const aiProfile    = (childStats?.ai_profile    as Record<string, unknown>) || {};
  const weeklyReport = (childStats?.weekly_report as Record<string, unknown>) || {};

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Heart size={20} className="text-pink-400" />
          <div>
            <h1 className="text-2xl font-bold text-white">Mis Hijos</h1>
            <p className="text-slate-400 text-sm">Seguimiento del progreso educativo</p>
          </div>
        </div>

        {children.length === 0 ? (
          <div className="card p-12 text-center">
            <Heart size={40} className="text-slate-700 mx-auto mb-3" />
            <p className="text-slate-400">No hay alumnos vinculados a tu cuenta</p>
            <p className="text-slate-500 text-sm mt-2">Contactá a la secretaría para vincular a tus hijos.</p>
          </div>
        ) : (
          <>
            {/* Child selector */}
            {children.length > 1 && (
              <div className="flex gap-2 flex-wrap">
                {(children as Array<{ id: string; first_name: string; last_name: string }>).map(c => (
                  <button key={c.id} onClick={() => setSelected(c.id)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${selected === c.id ? 'bg-pink-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>
                    {c.first_name} {c.last_name}
                  </button>
                ))}
              </div>
            )}

            {childStats && (
              <>
                {/* Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {([
                    { label: 'Sesiones',  value: String(childStats.total_sessions ?? '—'),  icon: Gamepad2,   color: 'text-purple-400' },
                    { label: 'Promedio',  value: `${Math.round(Number(childStats.avg_score||0))}%`, icon: TrendingUp, color: 'text-green-400' },
                    { label: 'Racha',     value: `${childStats.streak_days||0}d`, icon: Flame, color: 'text-orange-400' },
                    { label: 'Últ. actividad', value: childStats.last_activity_at
                        ? formatDistanceToNow(new Date(childStats.last_activity_at as string), { locale: es, addSuffix: true })
                        : 'Nunca',
                      icon: Clock, color: Number(childStats.avg_score||0) < 50 ? 'text-red-400' : 'text-blue-400' },
                  ] as Array<{label:string;value:string;icon:React.ElementType;color:string}>).map((s, i) => (
                    <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i*.07 }}
                      className="card p-4 text-center">
                      <s.icon size={16} className={`${s.color} mx-auto mb-2`} />
                      <div className="text-lg font-bold text-white truncate">{s.value ?? '—'}</div>
                      <div className="text-xs text-slate-500">{s.label}</div>
                    </motion.div>
                  ))}
                </div>

                {/* AI Report for parents */}
                {aiProfile.parent_message && (
                  <div className="card p-5 border-pink-500/20 bg-pink-500/5">
                    <div className="flex items-start gap-3">
                      <Brain size={16} className="text-pink-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <div className="text-sm font-medium text-white mb-1">Mensaje de la IA para vos</div>
                        <p className="text-slate-300 text-sm">{aiProfile.parent_message as string}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Weekly report */}
                {(weeklyReport as { summary?: string }).summary && (
                  <div className="card p-5">
                    <h3 className="font-medium text-white mb-3 text-sm flex items-center gap-2">
                      <Brain size={13} className="text-purple-400" />Reporte semanal automático
                    </h3>
                    <p className="text-slate-300 text-sm">{(weeklyReport as { summary: string }).summary}</p>
                    {(weeklyReport as { achievements?: string[] }).achievements?.length && (
                      <div className="mt-3">
                        <div className="text-xs text-slate-500 mb-2">Logros esta semana:</div>
                        <div className="flex flex-wrap gap-2">
                          {((weeklyReport as { achievements: string[] }).achievements || []).map((a, i) => (
                            <span key={i} className="badge-green text-xs border border-green-500/30 px-2 py-1">✓ {a}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* At-risk warning */}
                {aiProfile.at_risk_of_dropout && (
                  <div className="card p-4 border-red-500/30 bg-red-500/5">
                    <div className="flex items-center gap-3">
                      <AlertTriangle size={16} className="text-red-400 flex-shrink-0" />
                      <div>
                        <div className="text-sm font-medium text-red-400">Atención requerida</div>
                        <p className="text-slate-400 text-xs mt-0.5">La IA detectó señales de riesgo. Te recomendamos hablar con el docente.</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Activity log */}
                <div className="card p-5">
                  <h3 className="font-medium text-white mb-4 text-sm">Actividad reciente</h3>
                  <div className="space-y-2">
                    {(childLogs as Array<Record<string, unknown>>).map((log, i) => (
                      <div key={i} className="flex items-start gap-3 py-2 border-b border-slate-800/40 last:border-0 text-sm">
                        <span className="text-lg flex-shrink-0">
                          {String(log.event_type) === 'game_completed' ? '🎮' : String(log.event_type) === 'ai_analysis' ? '🤖' : '📚'}
                        </span>
                        <div className="flex-1 min-w-0">
                          <span className="text-slate-300 capitalize">{String(log.event_type).replace(/_/g,' ')}</span>
                          {!!log.ai_summary && <p className="text-xs text-slate-500 mt-0.5">{String(log.ai_summary)}</p>}
                        </div>
                        <span className="text-xs text-slate-600 flex-shrink-0">
                          {formatDistanceToNow(new Date(log.created_at as string), { locale: es, addSuffix: true })}
                        </span>
                      </div>
                    ))}
                    {!childLogs.length && <p className="text-slate-500 text-xs text-center py-6">Sin actividad registrada</p>}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
