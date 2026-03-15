'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { lessonsAPI, gamesAPI, logsAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import dynamic from 'next/dynamic';
import { ArrowLeft, Gamepad2, Clock, Trophy, Star, Loader2, PlayCircle, BarChart2 } from 'lucide-react';

const EducationalRunner3D = dynamic(() => import('@/components/game/EducationalRunner3D'), { ssr: false });
const EducationalPuzzle3D  = dynamic(() => import('@/components/game/EducationalPuzzle3D'),  { ssr: false });

interface Lesson {
  id: string;
  title: string;
  type: string;
  duration_min: number;
  content: {
    game_config?: Record<string, unknown>;
    video_url?: string;
    body?: string;
  };
  course_id: string;
}

export default function LessonPage() {
  const { id }  = useParams<{ id: string }>();
  const router  = useRouter();
  const { user } = useAuthStore();
  const [lesson, setLesson]       = useState<Lesson | null>(null);
  const [loading, setLoading]     = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [gameActive, setGameActive] = useState(false);
  const [result, setResult]       = useState<{ score: number; max: number; pct: number } | null>(null);

  useEffect(() => {
    lessonsAPI.get(id)
      .then(r => setLesson(r.data.lesson))
      .catch(() => toast.error('Lección no encontrada'))
      .finally(() => setLoading(false));
  }, [id]);

  const startGame = async () => {
    if (!lesson) return;
    try {
      const res = await gamesAPI.start(lesson.id, lesson.content?.game_config?.game_type as string || 'runner_3d');
      setSessionId(res.data.session.id);
      setGameActive(true);
      await logsAPI.logEvent({ event_type: 'lesson_started', entity_type: 'lesson', entity_id: lesson.id });
    } catch { toast.error('Error al iniciar'); }
  };

  const onGameComplete = async (score: number, maxScore: number, durationSec: number, answers: unknown[]) => {
    setGameActive(false);
    const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    setResult({ score, max: maxScore, pct });

    if (!sessionId) return;
    try {
      await gamesAPI.complete(sessionId, { score, max_score: maxScore, duration_sec: durationSec, answers });
    } catch { /* silently fail, result already shown */ }
  };

  const getGameComponent = () => {
    const cfg = lesson?.content?.game_config || {};
    const type = (cfg.game_type as string) || 'runner_3d';

    const commonProps = {
      lessonId: lesson!.id,
      config: cfg as Record<string, unknown>,
      onComplete: onGameComplete,
      onExit: () => setGameActive(false),
    };

    if (type === 'puzzle_3d') return <EducationalPuzzle3D {...commonProps} />;
    return <EducationalRunner3D {...commonProps} />;
  };

  if (loading) return (
    <Layout>
      <div className="flex items-center justify-center h-64">
        <Loader2 size={28} className="text-brand-400 animate-spin" />
      </div>
    </Layout>
  );

  if (!lesson) return (
    <Layout><div className="text-center py-20 text-slate-400">Lección no encontrada</div></Layout>
  );

  // Active game — fullscreen
  if (gameActive) {
    return getGameComponent();
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <button onClick={() => router.back()} className="btn-ghost p-2 flex items-center gap-2 text-slate-400">
          <ArrowLeft size={16} /> Volver al curso
        </button>

        {/* Lesson header */}
        <div className="card p-6">
          <div className="flex items-start gap-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0
              ${lesson.type === 'game_3d' ? 'bg-purple-500/20' : 'bg-brand-600/20'}`}>
              {lesson.type === 'game_3d' ? '🎮' : lesson.type === 'video' ? '🎥' : '📄'}
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{lesson.title}</h1>
              <div className="flex items-center gap-3 mt-1 text-sm text-slate-400">
                <span className="flex items-center gap-1"><Clock size={13} />{lesson.duration_min} min</span>
                <span className="capitalize badge bg-slate-800 text-slate-300 text-xs">
                  {lesson.type.replace('_', ' ')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Result screen */}
        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
              className={`card p-6 border-2 ${result.pct >= 70 ? 'border-green-500/40 bg-green-500/5' : 'border-yellow-500/40 bg-yellow-500/5'}`}>
              <div className="text-center">
                <div className="text-4xl mb-3">{result.pct >= 90 ? '🏆' : result.pct >= 70 ? '⭐' : '💪'}</div>
                <div className="text-3xl font-bold text-white">{result.pct}%</div>
                <div className="text-slate-400 text-sm mt-1">{result.score}/{result.max} puntos</div>
                <div className={`text-sm font-medium mt-2 ${result.pct >= 70 ? 'text-green-400' : 'text-yellow-400'}`}>
                  {result.pct >= 90 ? '¡Excelente! Dominás el tema.' : result.pct >= 70 ? '¡Aprobado! Muy buen trabajo.' : 'Seguí practicando, vas a mejorar.'}
                </div>
              </div>
              <div className="flex gap-3 mt-5">
                <button onClick={() => setResult(null)} className="btn-secondary flex-1 text-sm">
                  Ver lección
                </button>
                <button onClick={startGame} className="btn-primary flex-1 text-sm flex items-center justify-center gap-2">
                  <Gamepad2 size={14} /> Jugar de nuevo
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content */}
        {lesson.type === 'game_3d' && !result && (
          <div className="card p-8 text-center space-y-5">
            <div className="w-20 h-20 rounded-2xl bg-purple-500/20 flex items-center justify-center text-4xl mx-auto">🎮</div>
            <div>
              <h2 className="text-lg font-bold text-white">Juego 3D — {lesson.title}</h2>
              <p className="text-slate-400 text-sm mt-1 max-w-sm mx-auto">
                Jugá el juego 3D para aprender el tema y ser evaluado. ¡La dificultad se adapta a vos!
              </p>
            </div>
            <div className="flex items-center justify-center gap-6 text-sm text-slate-400">
              <span className="flex items-center gap-1.5"><Clock size={14} />{lesson.duration_min} min</span>
              <span className="flex items-center gap-1.5"><Trophy size={14} />Para aprobar: 70%</span>
              <span className="flex items-center gap-1.5"><Star size={14} />Excelente: 90%+</span>
            </div>
            <button onClick={startGame} className="btn-primary text-base px-10 py-3 flex items-center gap-2 mx-auto">
              <PlayCircle size={20} /> Comenzar Juego
            </button>
          </div>
        )}

        {lesson.type === 'video' && lesson.content?.video_url && (
          <div className="card p-0 overflow-hidden aspect-video">
            <iframe src={lesson.content.video_url} className="w-full h-full" allowFullScreen />
          </div>
        )}

        {lesson.type === 'text' && (
          <div className="card p-6 prose prose-invert prose-sm max-w-none">
            <div dangerouslySetInnerHTML={{ __html: lesson.content?.body || '<p>Contenido próximamente...</p>' }} />
          </div>
        )}

        {lesson.type === 'live' && (
          <div className="card p-8 text-center">
            <div className="text-4xl mb-4">🔴</div>
            <h2 className="font-bold text-white mb-2">Clase en vivo</h2>
            <p className="text-slate-400 text-sm">El docente activará el enlace cuando comience la clase.</p>
          </div>
        )}
      </div>
    </Layout>
  );
}
