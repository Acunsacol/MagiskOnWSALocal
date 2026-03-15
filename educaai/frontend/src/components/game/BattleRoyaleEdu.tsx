'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import toast from 'react-hot-toast';

interface Question { text: string; correct: string; wrong: string[]; }
interface Props { lessonId: string; config: Record<string, unknown>; onComplete: (score: number, maxScore: number, durationSec: number, answers: unknown[]) => void; onExit: () => void; }

const ZONES = [
  { label: 'A', color: 0x3b82f6, pos: [-3, 0, -3] as [number, number, number] },
  { label: 'B', color: 0x10b981, pos: [3, 0, -3]  as [number, number, number] },
  { label: 'C', color: 0xf59e0b, pos: [-3, 0, 3]  as [number, number, number] },
  { label: 'D', color: 0xef4444, pos: [3, 0, 3]   as [number, number, number] },
];

export default function BattleRoyaleEdu({ config, onComplete, onExit }: Props) {
  const mountRef  = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BREngine | null>(null);
  const [phase, setPhase]   = useState<'ready' | 'playing'>('ready');
  const [question, setQuestion] = useState<Question | null>(null);
  const [score, setScore]   = useState(0);
  const [lives, setLives]   = useState(3);
  const [answered, setAnswered] = useState<string[]>([]);
  const [timeLeft, setTimeLeft] = useState(10);
  const [answers, setAnswers] = useState<unknown[]>([]);
  const startTime = useRef(Date.now());
  const timerRef  = useRef<ReturnType<typeof setInterval>>();

  const cfg = config as { questions?: Question[]; time_limit_sec?: number };
  const questions = cfg.questions || defaultBRQuestions();

  const nextQuestion = useCallback(() => {
    const remaining = questions.filter(q => !answered.includes(q.text));
    if (!remaining.length || lives <= 0) {
      const dur = Math.round((Date.now() - startTime.current) / 1000);
      onComplete(score, questions.length * 10, dur, answers);
      return;
    }
    const q = remaining[Math.floor(Math.random() * remaining.length)];
    setQuestion(q);
    setTimeLeft(10);
    // Assign options to zones
    const opts = shuffle([q.correct, ...q.wrong.slice(0, 3)]);
    engineRef.current?.assignZoneLabels(opts);
  }, [questions, answered, lives, score, answers, onComplete]);

  const handleZone = useCallback((zoneIdx: number) => {
    if (!question) return;
    clearInterval(timerRef.current);
    const opts = shuffle([question.correct, ...question.wrong.slice(0, 3)]);
    const chosen = opts[zoneIdx] || '';
    const correct = chosen === question.correct;
    const rec = { question_text: question.text, selected: chosen, correct: question.correct, is_correct: correct };
    setAnswers(prev => [...prev, rec]);
    setAnswered(prev => [...prev, question.text]);

    if (correct) {
      setScore(s => s + 10);
      toast.success('¡Zona correcta! +10', { duration: 1000 });
      engineRef.current?.celebrateZone(zoneIdx);
    } else {
      setLives(l => l - 1);
      toast.error(`¡Zona incorrecta! Era: ${question.correct}`, { duration: 2000 });
      engineRef.current?.eliminateZone(zoneIdx);
    }
    setQuestion(null);
    setTimeout(nextQuestion, 1500);
  }, [question, nextQuestion]);

  // Question timer
  useEffect(() => {
    if (!question) return;
    timerRef.current = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(timerRef.current);
          setLives(l => l - 1);
          toast.error('¡Tiempo! -1 vida', { duration: 1500 });
          setQuestion(null);
          setTimeout(nextQuestion, 1000);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [question, nextQuestion]);

  const startGame = () => {
    setPhase('playing');
    startTime.current = Date.now();
    setTimeout(nextQuestion, 800);
  };

  useEffect(() => {
    if (phase !== 'playing' || !mountRef.current) return;
    const eng = new BREngine(mountRef.current, ZONES, (idx) => handleZone(idx));
    engineRef.current = eng;
    return () => { eng.dispose(); engineRef.current = null; };
  }, [phase, handleZone]);

  if (phase === 'ready') return (
    <div className="fixed inset-0 bg-slate-950 flex items-center justify-center z-50">
      <div className="card p-8 max-w-md w-full text-center space-y-5">
        <div className="text-4xl">⚔️</div>
        <h2 className="text-2xl font-bold text-white">Battle Royale Educativo</h2>
        <p className="text-slate-400 text-sm">Elegí la zona correcta antes de que termine el tiempo. ¡Tenés 3 vidas!</p>
        <div className="grid grid-cols-2 gap-2">
          {ZONES.map((z, i) => (
            <div key={i} className="rounded-xl p-3 text-center text-white text-sm font-bold"
              style={{ background: `#${z.color.toString(16).padStart(6,'0')}33`, border: `1px solid #${z.color.toString(16).padStart(6,'0')}55` }}>
              Zona {z.label}
            </div>
          ))}
        </div>
        <div className="flex gap-3">
          <button onClick={onExit} className="btn-secondary flex-1">Salir</button>
          <button onClick={startGame} className="btn-primary flex-1">¡Entrar!</button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black z-50">
      <div ref={mountRef} className="w-full h-full" />

      {/* Lives + score */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
        <div className="card px-4 py-2 text-sm">
          <span className="text-slate-400">Vidas: </span>
          <span className="text-red-400 font-bold">{'❤️'.repeat(lives)}</span>
        </div>
        <div className="card px-4 py-2 text-sm">
          <span className="text-slate-400">Puntos: </span>
          <span className="text-white font-bold">{score}</span>
        </div>
        <button onClick={() => { const d = Math.round((Date.now()-startTime.current)/1000); onComplete(score, questions.length*10, d, answers); }}
          className="card px-4 py-2 text-xs text-slate-400 hover:text-white">Terminar</button>
      </div>

      {/* Question */}
      {question && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-full max-w-lg px-4">
          <div className="card p-5 text-center">
            <div className={`text-2xl font-bold mb-2 ${timeLeft <= 3 ? 'text-red-400 animate-pulse' : 'text-white'}`}>
              {timeLeft}s
            </div>
            <p className="text-white font-semibold">{question.text}</p>
            <p className="text-slate-400 text-xs mt-2">Elegí la zona correspondiente a la respuesta correcta</p>
          </div>
        </div>
      )}

      {/* Zone labels bottom */}
      <div className="absolute bottom-6 left-0 right-0 flex justify-center gap-3">
        {ZONES.map((z, i) => (
          <button key={i} onClick={() => question && handleZone(i)}
            className="w-16 h-16 rounded-2xl font-bold text-xl text-white transition-transform hover:scale-110 active:scale-95"
            style={{ background: `#${z.color.toString(16).padStart(6,'0')}66`, border: `2px solid #${z.color.toString(16).padStart(6,'0')}` }}>
            {z.label}
          </button>
        ))}
      </div>
    </div>
  );
}

class BREngine {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private frameId = 0;
  private zoneMeshes: THREE.Mesh[] = [];
  private labels: THREE.Mesh[] = [];
  private t = 0;
  private onZoneClick: (idx: number) => void;

  constructor(private container: HTMLElement, zones: typeof ZONES, onZoneClick: (idx: number) => void) {
    this.onZoneClick = onZoneClick;
    this.scene    = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0014);
    this.scene.fog = new THREE.FogExp2(0x0a0014, 0.03);
    this.camera   = new THREE.PerspectiveCamera(65, container.clientWidth / container.clientHeight, 0.1, 100);
    this.camera.position.set(0, 8, 12);
    this.camera.lookAt(0, 0, 0);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0x330033, 3));
    const dl = new THREE.DirectionalLight(0xffffff, 1.5);
    dl.position.set(0, 15, 5);
    this.scene.add(dl);

    // Ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20, 10, 10),
      new THREE.MeshLambertMaterial({ color: 0x0d001a, wireframe: true })
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Zone platforms
    zones.forEach((z, i) => {
      const platform = new THREE.Mesh(
        new THREE.CylinderGeometry(2, 2, 0.3, 16),
        new THREE.MeshLambertMaterial({ color: z.color, transparent: true, opacity: 0.7 })
      );
      platform.position.set(...z.pos);
      this.scene.add(platform);
      this.zoneMeshes.push(platform);

      // Zone light
      const light = new THREE.PointLight(z.color, 2, 6);
      light.position.set(z.pos[0], z.pos[1] + 2, z.pos[2]);
      this.scene.add(light);
    });

    this.animate();
  }

  assignZoneLabels(options: string[]) {
    // Visual pulse on all zones
    this.zoneMeshes.forEach(m => {
      (m.material as THREE.MeshLambertMaterial).opacity = 0.9;
    });
  }

  celebrateZone(idx: number) {
    const mesh = this.zoneMeshes[idx];
    if (!mesh) return;
    (mesh.material as THREE.MeshLambertMaterial).emissive = new THREE.Color(0x10b981);
    (mesh.material as THREE.MeshLambertMaterial).emissiveIntensity = 1;
    setTimeout(() => {
      (mesh.material as THREE.MeshLambertMaterial).emissiveIntensity = 0;
    }, 1000);
  }

  eliminateZone(idx: number) {
    const mesh = this.zoneMeshes[idx];
    if (!mesh) return;
    (mesh.material as THREE.MeshLambertMaterial).color.setHex(0x333333);
    (mesh.material as THREE.MeshLambertMaterial).opacity = 0.3;
  }

  private animate() {
    this.frameId = requestAnimationFrame(() => this.animate());
    this.t += 0.01;
    this.camera.position.x = Math.sin(this.t * 0.1) * 3;
    this.camera.lookAt(0, 0, 0);
    this.zoneMeshes.forEach((m, i) => { m.rotation.y += 0.01; });
    this.renderer.render(this.scene, this.camera);
  }

  stop() { cancelAnimationFrame(this.frameId); }

  private onResize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.stop();
    this.container.removeChild(this.renderer.domElement);
    this.renderer.dispose();
  }
}

function shuffle<T>(arr: T[]): T[] { return [...arr].sort(() => Math.random() - 0.5); }

function defaultBRQuestions(): Question[] {
  return [
    { text: '¿Cuál es la raíz cuadrada de 144?', correct: '12', wrong: ['11','13','14'] },
    { text: '¿Qué gas respiramos principalmente?', correct: 'Oxígeno', wrong: ['Nitrógeno','CO2','Hidrógeno'] },
    { text: 'Autor de "Don Quijote"', correct: 'Cervantes', wrong: ['Shakespeare','Borges','García Márquez'] },
  ];
}
