'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useAuthStore } from '@/lib/store';
import { coursesAPI, logsAPI } from '@/lib/api';
import { BookOpen, Gamepad2, TrendingUp, Star, Flame, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';

interface Course {
  id: string;
  title: string;
  subject: string;
  teacher_name: string;
  lesson_count: string;
  enrolled_count: string;
}

export default function Dashboard() {
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuthStore();
  const [courses, setCourses] = useState<Course[]>([]);
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) { router.replace('/login'); return; }
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [coursesRes] = await Promise.all([coursesAPI.list({ published: true })]);
      setCourses(coursesRes.data.courses || []);

      if (user?.role === 'student') {
        const statsRes = await logsAPI.summary(user.id).catch(() => null);
        if (statsRes) setStats(statsRes.data);
      }
    } catch (err) {
      toast.error('Error al cargar datos');
    } finally {
      setLoading(false);
    }
  };

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días';
    if (h < 18) return 'Buenas tardes';
    return 'Buenas noches';
  };

  const name = user?.first_name || user?.name?.split(' ')[0] || 'Usuario';

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Header */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="font-bold text-white gradient-text">{greeting()}, {name}</h1>
          <p className="text-xs text-slate-500 capitalize">{user?.role} — {user?.institution_name}</p>
        </div>
        <button onClick={logout} className="btn-ghost p-2 text-slate-400">
          <LogOut size={18} />
        </button>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Student stats */}
        {user?.role === 'student' && stats && (
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: 'Sesiones', value: (stats as Record<string, unknown>).total_sessions as string || '0', icon: Gamepad2, color: 'text-purple-400' },
              { label: 'Promedio', value: `${Math.round(Number((stats as Record<string, unknown>).avg_score) || 0)}%`, icon: TrendingUp, color: 'text-green-400' },
              { label: 'Racha',   value: `${(stats as Record<string, unknown>).streak_days as string || '0'}d`, icon: Flame, color: 'text-orange-400' },
            ].map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className="card p-4 text-center">
                <s.icon size={20} className={`${s.color} mx-auto mb-2`} />
                <div className="text-xl font-bold text-white">{s.value}</div>
                <div className="text-xs text-slate-500">{s.label}</div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Courses */}
        <div>
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <BookOpen size={18} className="text-brand-400" />
              {user?.role === 'student' ? 'Mis Cursos' : 'Cursos'}
            </h2>
            {['teacher', 'director', 'super_director', 'pedagogical_coordinator'].includes(user?.role || '') && (
              <button onClick={() => router.push('/courses/new')} className="btn-primary text-sm py-2">
                + Nuevo Curso
              </button>
            )}
          </div>

          {!courses.length ? (
            <div className="card p-12 text-center">
              <BookOpen size={40} className="text-slate-700 mx-auto mb-3" />
              <p className="text-slate-500">No hay cursos disponibles aún</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {courses.map((course, i) => (
                <motion.div
                  key={course.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => router.push(`/courses/${course.id}`)}
                  className="card p-5 cursor-pointer hover:border-slate-600 transition-colors group"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-600/20 flex items-center justify-center group-hover:bg-brand-600/30 transition-colors">
                      <BookOpen size={18} className="text-brand-400" />
                    </div>
                    <span className="badge-blue text-xs">{course.subject || 'General'}</span>
                  </div>
                  <h3 className="font-semibold text-white mb-1 line-clamp-2">{course.title}</h3>
                  <p className="text-slate-500 text-xs mb-3">{course.teacher_name}</p>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{course.lesson_count || 0} lecciones</span>
                    <span className="flex items-center gap-1">
                      <Gamepad2 size={12} className="text-purple-400" />
                      Juegos 3D
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
