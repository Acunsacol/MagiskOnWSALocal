'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { coursesAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { BookOpen, Plus, Gamepad2, Users, Search, Filter } from 'lucide-react';

interface Course {
  id: string;
  title: string;
  description: string;
  subject: string;
  grade_level: string;
  teacher_name: string;
  lesson_count: string;
  enrolled_count: string;
  is_published: boolean;
  cover_url: string;
}

const SUBJECT_COLORS: Record<string, string> = {
  'Matemática': 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  'Lengua': 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  'Historia': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  'Ciencias': 'bg-green-500/20 text-green-400 border-green-500/30',
  'Inglés': 'bg-pink-500/20 text-pink-400 border-pink-500/30',
  'default': 'bg-slate-500/20 text-slate-400 border-slate-500/30',
};

export default function CoursesPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('');

  const canCreate = ['super_director','director','pedagogical_coordinator','teacher'].includes(user?.role || '');

  useEffect(() => { loadCourses(); }, []);

  const loadCourses = async () => {
    try {
      const params: Record<string, unknown> = {};
      if (user?.role === 'student') params.published = true;
      const res = await coursesAPI.list(params);
      setCourses(res.data.courses || []);
    } catch { toast.error('Error al cargar cursos'); }
    finally { setLoading(false); }
  };

  const subjects = [...new Set(courses.map(c => c.subject).filter(Boolean))];

  const filtered = courses.filter(c => {
    const matchSearch = !search || c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.teacher_name?.toLowerCase().includes(search.toLowerCase());
    const matchSubject = !filterSubject || c.subject === filterSubject;
    return matchSearch && matchSubject;
  });

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Cursos</h1>
            <p className="text-slate-400 text-sm mt-1">{courses.length} cursos disponibles</p>
          </div>
          {canCreate && (
            <button onClick={() => router.push('/courses/new')} className="btn-primary flex items-center gap-2">
              <Plus size={16} /> Nuevo Curso
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar cursos..." className="input pl-9 py-2 text-sm" />
          </div>
          {subjects.length > 0 && (
            <select value={filterSubject} onChange={e => setFilterSubject(e.target.value)}
              className="input py-2 text-sm max-w-[180px]">
              <option value="">Todas las materias</option>
              {subjects.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_,i) => (
              <div key={i} className="card p-5 animate-pulse h-48">
                <div className="h-4 bg-slate-700 rounded w-3/4 mb-3" />
                <div className="h-3 bg-slate-800 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : !filtered.length ? (
          <div className="card p-16 text-center">
            <BookOpen size={48} className="text-slate-700 mx-auto mb-4" />
            <p className="text-slate-400 font-medium">No hay cursos{search ? ' que coincidan' : ' aún'}</p>
            {canCreate && !search && (
              <button onClick={() => router.push('/courses/new')} className="btn-primary mt-4 text-sm">
                Crear el primer curso
              </button>
            )}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((course, i) => {
              const subjectStyle = SUBJECT_COLORS[course.subject] || SUBJECT_COLORS.default;
              return (
                <motion.div key={course.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  onClick={() => router.push(`/courses/${course.id}`)}
                  className="card p-5 cursor-pointer hover:border-slate-600 transition-all group hover:-translate-y-0.5">
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-11 h-11 rounded-xl bg-brand-600/15 flex items-center justify-center group-hover:bg-brand-600/25 transition-colors">
                      <BookOpen size={20} className="text-brand-400" />
                    </div>
                    <div className="flex items-center gap-2">
                      {course.subject && (
                        <span className={`badge text-xs border ${subjectStyle}`}>{course.subject}</span>
                      )}
                      {!course.is_published && (
                        <span className="badge bg-slate-700 text-slate-400 text-xs">Borrador</span>
                      )}
                    </div>
                  </div>
                  <h3 className="font-semibold text-white mb-1 line-clamp-2 leading-snug">{course.title}</h3>
                  {course.grade_level && (
                    <p className="text-xs text-slate-500 mb-2">{course.grade_level}</p>
                  )}
                  {course.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 mb-3">{course.description}</p>
                  )}
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-800">
                    <span className="truncate">{course.teacher_name || 'Sin docente'}</span>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="flex items-center gap-1">
                        <BookOpen size={11} />{course.lesson_count || 0}
                      </span>
                      <span className="flex items-center gap-1 text-purple-400">
                        <Gamepad2 size={11} />3D
                      </span>
                      {course.enrolled_count && (
                        <span className="flex items-center gap-1">
                          <Users size={11} />{course.enrolled_count}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
