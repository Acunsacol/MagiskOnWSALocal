'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import toast from 'react-hot-toast';

interface Question { text: string; correct: string; wrong: string[]; }
interface GameConfig { questions?: Question[]; time_limit_sec?: number; min_pass_percentage?: number; color_palette?: string[]; theme?: string; }
interface Props { lessonId: string; config: Record<string, unknown>; onComplete: (score: number, maxScore: number, durationSec: number, answers: unknown[]) => void; onExit: () => void; }

export default function EducationalPuzzle3D({ lessonId, config, onComplete, onExit }: Props) {
  const mountRef    = useRef<HTMLDivElement>(null);
  const engineRef   = useRef<PuzzleEngine | null>(null);
  const [phase, setPhase]   = useState<'ready' | 'playing' | 'result'>('ready');
  const [score, setScore]   = useState(0);
  const [current, setCurrent] = useState(0);
  const [timeLeft, setTimeLeft] = useState((config.time_limit_sec as number) || 120);
  const [answers, setAnswers] = useState<unknown[]>([]);
  const [options, setOptions] = useState<string[]>([]);
  const [questionText, setQuestionText] = useState('');
  const startTime = useRef(Date.now());
  const cfg = config as GameConfig;
  const questions = cfg.questions || defaultQuestions();
  const maxScore  = questions.length * 10;

  const showQuestion = useCallback((idx: number) => {
    if (idx >= questions.length) {
      endGame(); return;
    }
    const q = questions[idx];
    setQuestionText(q.text);
    setOptions(shuffle([q.correct, ...q.wrong.slice(0, 2)]));
    engineRef.current?.highlightNext();
  }, [questions]);

  const handleAnswer = useCallback((answer: string) => {
    const q = questions[current];
    const correct = answer === q.correct;
    const rec = { question_text: q.text, selected: answer, correct: q.correct, is_correct: correct };
    setAnswers(prev => [...prev, rec]);
    if (correct) {
      setScore(s => s + 10);
      toast.success('+10 puntos!', { duration: 1000 });
      engineRef.current?.celebrate();
    } else {
      toast.error(`Era: ${q.correct}`, { duration: 1500 });
      engineRef.current?.shake();
    }
    const next = current + 1;
    setCurrent(next);
    setTimeout(() => showQuestion(next), 600);
  }, [current, questions, showQuestion]);

  const endGame = useCallback(() => {
    setPhase('result');
    engineRef.current?.stop();
    const dur = Math.round((Date.now() - startTime.current) / 1000);
    setTimeout(() => onComplete(score, maxScore, dur, answers), 400);
  }, [score, maxScore, answers, onComplete]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const t = setInterval(() => setTimeLeft(tt => { if (tt <= 1) { endGame(); return 0; } return tt - 1; }), 1000);
    return () => clearInterval(t);
  }, [phase, endGame]);

  const startGame = () => {
    setPhase('playing');
    startTime.current = Date.now();
    showQuestion(0);
  };

  useEffect(() => {
    if (phase !== 'playing' || !mountRef.current) return;
    const eng = new PuzzleEngine(mountRef.current);
    engineRef.current = eng;
    return () => { eng.dispose(); engineRef.current = null; };
  }, [phase]);

  if (phase === 'ready') return (
    <div className="fixed inset-0 bg-slate-950 flex items-center justify-center z-50">
      <div className="card p-8 max-w-md w-full text-center space-y-6">
        <div className="text-4xl">🧩</div>
        <h2 className="text-2xl font-bold text-white">Puzzle 3D Educativo</h2>
        <p className="text-slate-400">Respondé preguntas para construir el puzzle 3D. ¡Cada respuesta correcta añade una pieza!</p>
        <div className="flex gap-3">
          <button onClick={onExit} className="btn-secondary flex-1">Salir</button>
          <button onClick={startGame} className="btn-primary flex-1">¡Jugar!</button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black z-50">
      <div ref={mountRef} className="w-full h-full" />

      {/* HUD */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        <div className="card px-4 py-2 text-sm">
          <span className="text-slate-400">Puntos: </span><span className="text-white font-bold">{score}</span>
        </div>
        <div className="card px-4 py-2 text-sm">
          <span className="text-slate-400">⏱ </span>
          <span className={`font-bold ${timeLeft <= 20 ? 'text-red-400' : 'text-white'}`}>
            {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
          </span>
        </div>
        <button onClick={endGame} className="card px-4 py-2 text-xs text-slate-400 pointer-events-auto hover:text-white">Terminar</button>
      </div>

      {/* Question panel */}
      {phase === 'playing' && questionText && (
        <div className="absolute bottom-0 left-0 right-0 p-4">
          <div className="card p-5 max-w-2xl mx-auto">
            <div className="text-xs text-slate-500 mb-2 text-center">
              Pregunta {Math.min(current + 1, questions.length)}/{questions.length}
            </div>
            <h3 className="text-white font-semibold text-center mb-4">{questionText}</h3>
            <div className="grid grid-cols-3 gap-3">
              {options.map((opt, i) => (
                <button key={i} onClick={() => handleAnswer(opt)}
                  className="p-3 bg-slate-800 hover:bg-brand-600/30 hover:border-brand-500 border border-slate-700 rounded-xl text-sm text-white transition-all text-center">
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Three.js Puzzle Engine
// ─────────────────────────────────────────────
class PuzzleEngine {
  private scene:    THREE.Scene;
  private camera:   THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private pieces:   THREE.Mesh[] = [];
  private built:    THREE.Mesh[] = [];
  private frameId = 0;
  private t = 0;

  constructor(private container: HTMLElement) {
    this.scene    = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080818);
    this.camera   = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 100);
    this.camera.position.set(0, 4, 10);
    this.camera.lookAt(0, 0, 0);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    // Lights
    this.scene.add(new THREE.AmbientLight(0x404060, 2));
    const dl = new THREE.DirectionalLight(0xffffff, 2);
    dl.position.set(5, 10, 5);
    this.scene.add(dl);
    const pl = new THREE.PointLight(0x3b82f6, 3, 20);
    pl.position.set(0, 5, 0);
    this.scene.add(pl);

    // Base platform
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(4, 4, 0.2, 32),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    base.position.y = -0.5;
    this.scene.add(base);

    // Floating scattered pieces
    const colors = [0x3b82f6, 0x10b981, 0x8b5cf6, 0xf59e0b, 0xef4444];
    for (let i = 0; i < 12; i++) {
      const geo = [
        new THREE.BoxGeometry(0.8, 0.8, 0.8),
        new THREE.TetrahedronGeometry(0.5),
        new THREE.OctahedronGeometry(0.5),
      ][i % 3];
      const mat = new THREE.MeshLambertMaterial({ color: colors[i % colors.length], transparent: true, opacity: 0.4 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((Math.random() - 0.5) * 8, Math.random() * 3 + 0.5, (Math.random() - 0.5) * 8);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);
      this.pieces.push(mesh);
    }

    this.animate();
    window.addEventListener('resize', this.onResize.bind(this));
  }

  highlightNext() {
    this.pieces.forEach((p, i) => {
      (p.material as THREE.MeshLambertMaterial).emissive = new THREE.Color(i < 3 ? 0x3b82f6 : 0x000000);
    });
  }

  celebrate() {
    // Move a piece to the center structure
    const piece = this.pieces.pop();
    if (!piece) return;
    const y = this.built.length * 0.9;
    piece.position.set((Math.random() - 0.5) * 2, y + 0.5, (Math.random() - 0.5) * 2);
    (piece.material as THREE.MeshLambertMaterial).opacity = 1;
    (piece.material as THREE.MeshLambertMaterial).emissive = new THREE.Color(0x10b981);
    this.built.push(piece);
  }

  shake() {
    // Quick camera shake
    const orig = this.camera.position.clone();
    let n = 0;
    const shakeInterval = setInterval(() => {
      this.camera.position.x = orig.x + (Math.random() - 0.5) * 0.2;
      if (++n > 8) { this.camera.position.copy(orig); clearInterval(shakeInterval); }
    }, 50);
  }

  private animate() {
    this.frameId = requestAnimationFrame(() => this.animate());
    this.t += 0.005;
    this.pieces.forEach((p, i) => {
      p.rotation.x += 0.005;
      p.rotation.y += 0.008;
      p.position.y = p.position.y + Math.sin(this.t + i) * 0.002;
    });
    this.built.forEach((p, i) => {
      p.rotation.y += 0.01;
    });
    this.camera.position.x = Math.sin(this.t * 0.3) * 2;
    this.camera.lookAt(0, 1, 0);
    this.renderer.render(this.scene, this.camera);
  }

  stop() { cancelAnimationFrame(this.frameId); }

  private onResize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this.onResize.bind(this));
    this.container.removeChild(this.renderer.domElement);
    this.renderer.dispose();
  }
}

function shuffle<T>(arr: T[]): T[] { return [...arr].sort(() => Math.random() - 0.5); }

function defaultQuestions(): Question[] {
  return [
    { text: '¿Cuántos lados tiene un hexágono?', correct: '6', wrong: ['5', '8'] },
    { text: '¿Cuál es el planeta más grande?', correct: 'Júpiter', wrong: ['Saturno', 'Neptuno'] },
    { text: '¿En qué continente está Argentina?', correct: 'América', wrong: ['Europa', 'Asia'] },
  ];
}
