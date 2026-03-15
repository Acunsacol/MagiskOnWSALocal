'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { coursesAPI, lessonsAPI, usersAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import {
  ArrowLeft, Plus, Gamepad2, BookOpen, Clock, Eye, EyeOff,
  ChevronRight, Sparkles, Users, Edit, CheckCircle, PlayCircle
} from 'lucide-react';
import AddLessonModal from '@/components/dashboard/AddLessonModal';

interface Course {
  id: string;
  title: string;
  description: string;
  subject: string;
  grade_level: string;
  teacher_name: string;
  is_published: boolean;
  curriculum_json: unknown;
}

interface Lesson {
  id: string;
  title: string;
  type: string;
  duration_min: number;
  is_published: boolean;
  order_index: number;
  completed_by_me: boolean;
  my_best_score: number;
}

const LESSON_ICONS: Record<string, string> = {
  game_3d: '🎮',
  video: '🎥',
  text: '📄',
  quiz: '📝',
  live: '🔴',
};

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router  = useRouter();
  const { user } = useAuthStore();
  const [course, setCourse]   = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddLesson, setShowAddLesson] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const canManage = ['super_director','director','pedagogical_coordinator','teacher'].includes(user?.role || '');
  const isStudent = user?.role === 'student';

  useEffect(() => { load(); }, [id]);

  const load = async () => {
    try {
      const [courseRes, lessonsRes] = await Promise.all([
        coursesAPI.get(id),
        lessonsAPI.list(id)
      ]);
      setCourse(courseRes.data.course);
      setLessons(lessonsRes.data.lessons || []);
    } catch { toast.error('Error al cargar el curso'); }
    finally { setLoading(false); }
  };

  const togglePublish = async () => {
    if (!course) return;
    setPublishing(true);
    try {
      await coursesAPI.publish(course.id, !course.is_published);
      setCourse({ ...course, is_published: !course.is_published });
      toast.success(course.is_published ? 'Curso despublicado' : 'Curso publicado');
    } catch { toast.error('Error'); }
    finally { setPublishing(false); }
  };

  const completedLessons = lessons.filter(l => l.completed_by_me).length;
  const progress = lessons.length > 0 ? Math.round((completedLessons / lessons.length) * 100) : 0;

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    </Layout>
  );

  if (!course) return (
    <Layout>
      <div className="text-center py-20 text-slate-400">Curso no encontrado</div>
    </Layout>
  );

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Back + actions */}
        <div className="flex items-start justify-between gap-4">
          <button onClick={() => router.back()} className="btn-ghost p-2 mt-0.5 flex-shrink-0">
            <ArrowLeft size={18} />
          </button>
          {canManage && (
            <div className="flex items-center gap-2">
              <button onClick={togglePublish} disabled={publishing}
                className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border transition-colors
                  ${course.is_published
                    ? 'border-slate-600 text-slate-400 hover:text-red-400 hover:border-red-500/40'
                    : 'border-green-500/40 text-green-400 hover:bg-green-500/10'}`}>
                {course.is_published ? <><EyeOff size={14} />Despublicar</> : <><Eye size={14} />Publicar</>}
              </button>
              <button onClick={() => setShowAddLesson(true)} className="btn-primary text-sm py-2 flex items-center gap-1.5">
                <Plus size={14} /> Añadir lección
              </button>
            </div>
          )}
        </div>

        {/* Course header */}
        <div className="card p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-600/20 flex items-center justify-center flex-shrink-0">
              <BookOpen size={24} className="text-brand-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                {course.subject && <span className="badge-blue text-xs">{course.subject}</span>}
                {course.grade_level && <span className="badge text-xs bg-slate-700 text-slate-400">{course.grade_level}</span>}
                {!course.is_published && <span className="badge text-xs bg-slate-700 text-slate-500">Borrador</span>}
              </div>
              <h1 className="text-2xl font-bold text-white">{course.title}</h1>
              {course.description && <p className="text-slate-400 text-sm mt-1">{course.description}</p>}
              <p className="text-slate-500 text-xs mt-2">Docente: {course.teacher_name || '—'}</p>
            </div>
          </div>

          {/* Student progress bar */}
          {isStudent && lessons.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-800">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-slate-400">Tu progreso</span>
                <span className="text-white font-medium">{completedLessons}/{lessons.length} lecciones</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-brand-500 to-accent-500 rounded-full"
                />
              </div>
              <div className="text-right text-xs text-slate-500 mt-1">{progress}%</div>
            </div>
          )}
        </div>

        {/* Lessons */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-white">
              Lecciones <span className="text-slate-500 font-normal">({lessons.length})</span>
            </h2>
            {canManage && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Sparkles size={12} className="text-brand-400" />
                IA genera los juegos automáticamente
              </div>
            )}
          </div>

          {!lessons.length ? (
            <div className="card p-12 text-center">
              <BookOpen size={36} className="text-slate-700 mx-auto mb-3" />
              <p className="text-slate-400">No hay lecciones aún</p>
              {canManage && (
                <button onClick={() => setShowAddLesson(true)} className="btn-primary mt-4 text-sm">
                  + Añadir primera lección
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {lessons.map((lesson, i) => (
                <motion.div key={lesson.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  onClick={() => router.push(`/lessons/${lesson.id}`)}
                  className="card px-5 py-4 cursor-pointer hover:border-slate-600 transition-all group flex items-center gap-4">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0
                    ${lesson.completed_by_me ? 'bg-green-500/20' : 'bg-slate-800'}`}>
                    {lesson.completed_by_me ? <CheckCircle size={18} className="text-green-400" /> : LESSON_ICONS[lesson.type] || '📄'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white text-sm">{lesson.title}</span>
                      {!lesson.is_published && <span className="badge text-xs bg-slate-700 text-slate-500">Borrador</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-0.5 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Clock size={11} />{lesson.duration_min} min</span>
                      <span className="capitalize">{lesson.type.replace('_', ' ')}</span>
                      {isStudent && lesson.my_best_score > 0 && (
                        <span className="text-green-400">Mejor: {lesson.my_best_score}%</span>
                      )}
                    </div>
                  </div>
                  {lesson.type === 'game_3d' && (
                    <div className="flex items-center gap-1.5 text-xs text-purple-400 flex-shrink-0">
                      <Gamepad2 size={13} />
                      <span className="hidden sm:block">Juego 3D</span>
                    </div>
                  )}
                  <ChevronRight size={14} className="text-slate-600 group-hover:text-slate-400 transition-colors flex-shrink-0" />
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showAddLesson && (
        <AddLessonModal
          courseId={id}
          onClose={() => setShowAddLesson(false)}
          onSuccess={() => { setShowAddLesson(false); load(); }}
        />
      )}
    </Layout>
  );
}
