'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import toast from 'react-hot-toast';

interface Question {
  text: string;
  correct: string;
  wrong: string[];
  in_game_object?: string;
}

interface GameConfig {
  game_type?: string;
  theme?: string;
  questions?: Question[];
  time_limit_sec?: number;
  min_pass_percentage?: number;
  color_palette?: string[];
  background_music_style?: string;
}

interface Props {
  lessonId: string;
  config: GameConfig;
  onComplete: (score: number, maxScore: number, durationSec: number, answers: unknown[]) => void;
  onExit: () => void;
}

interface AnswerRecord {
  question_text: string;
  selected: string;
  correct: string;
  is_correct: boolean;
  time_ms: number;
}

export default function EducationalRunner3D({ lessonId, config, onComplete, onExit }: Props) {
  const mountRef  = useRef<HTMLDivElement>(null);
  const gameRef   = useRef<GameEngine | null>(null);
  const [phase, setPhase]     = useState<'ready' | 'playing' | 'question' | 'result'>('ready');
  const [question, setQuestion] = useState<Question | null>(null);
  const [score, setScore]     = useState(0);
  const [timeLeft, setTimeLeft] = useState(config.time_limit_sec || 180);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [questionStart, setQuestionStart] = useState(0);
  const startTime = useRef(Date.now());

  const questions = config.questions || generateDefaultQuestions();

  const handleAnswer = useCallback((answer: string) => {
    if (!question) return;
    const timeTaken = Date.now() - questionStart;
    const isCorrect = answer === question.correct;

    const record: AnswerRecord = {
      question_text: question.text,
      selected: answer,
      correct: question.correct,
      is_correct: isCorrect,
      time_ms: timeTaken
    };

    setAnswers(prev => [...prev, record]);
    if (isCorrect) {
      setScore(s => s + 10);
      toast.success('¡Correcto! +10 puntos', { duration: 1500 });
    } else {
      toast.error(`Incorrecto. Era: ${question.correct}`, { duration: 2000 });
    }

    setQuestion(null);
    setPhase('playing');
    gameRef.current?.resume();
  }, [question, questionStart]);

  const triggerQuestion = useCallback(() => {
    const remaining = questions.filter((_, i) => {
      const asked = answers.map(a => a.question_text);
      return !asked.includes(questions[i]?.text || '');
    });
    if (!remaining.length) return;

    const q = remaining[Math.floor(Math.random() * remaining.length)];
    setQuestion(q);
    setPhase('question');
    setQuestionStart(Date.now());
    gameRef.current?.pause();
  }, [questions, answers]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = setInterval(triggerQuestion, 8000 + Math.random() * 4000);
    return () => clearInterval(interval);
  }, [phase, triggerQuestion]);

  // Timer
  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(interval);
          endGame();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  const endGame = useCallback(() => {
    setPhase('result');
    gameRef.current?.stop();
    const duration = Math.round((Date.now() - startTime.current) / 1000);
    const maxScore = questions.length * 10;
    setTimeout(() => onComplete(score, maxScore, duration, answers), 500);
  }, [score, answers, questions, onComplete]);

  const startGame = () => {
    setPhase('playing');
    startTime.current = Date.now();
    gameRef.current?.start();
  };

  // Initialize Three.js
  useEffect(() => {
    if (!mountRef.current || phase === 'ready') return;

    const engine = new GameEngine(mountRef.current, config);
    gameRef.current = engine;

    return () => {
      engine.dispose();
      gameRef.current = null;
    };
  }, [phase === 'playing' || phase === 'question']);

  if (phase === 'ready') {
    return (
      <div className="fixed inset-0 bg-slate-950 flex items-center justify-center z-50">
        <div className="card p-8 max-w-md w-full text-center space-y-6">
          <div className="text-4xl">🎮</div>
          <h2 className="text-2xl font-bold text-white">Runner Educativo 3D</h2>
          <p className="text-slate-400">
            Corré, esquivá los obstáculos y respondé preguntas del tema para ganar puntos.
            Tenés {config.time_limit_sec || 180} segundos.
          </p>
          <div className="bg-slate-800/50 rounded-xl p-4 text-sm text-slate-300 space-y-2">
            <div className="flex justify-between"><span>Preguntas</span><span>{questions.length}</span></div>
            <div className="flex justify-between"><span>Puntaje máx</span><span>{questions.length * 10}</span></div>
            <div className="flex justify-between"><span>Para aprobar</span><span>{config.min_pass_percentage || 70}%</span></div>
          </div>
          <div className="flex gap-3">
            <button onClick={onExit} className="btn-secondary flex-1">Salir</button>
            <button onClick={startGame} className="btn-primary flex-1">¡Jugar!</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black z-50">
      {/* Game canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* HUD */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        <div className="card px-4 py-2 text-sm">
          <span className="text-slate-400">Puntos: </span>
          <span className="text-white font-bold">{score}</span>
        </div>
        <div className={`card px-4 py-2 text-sm ${timeLeft <= 30 ? 'border-red-500' : ''}`}>
          <span className="text-slate-400">⏱ </span>
          <span className={`font-bold ${timeLeft <= 30 ? 'text-red-400' : 'text-white'}`}>
            {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
          </span>
        </div>
        <button onClick={endGame} className="card px-4 py-2 text-xs text-slate-400 pointer-events-auto hover:text-white">
          Terminar
        </button>
      </div>

      {/* Question overlay */}
      {phase === 'question' && question && (
        <div className="absolute inset-0 bg-black/70 flex items-center justify-center p-4">
          <div className="card p-6 max-w-lg w-full space-y-5">
            <div className="text-center">
              <div className="text-xs text-slate-500 mb-2">PREGUNTA</div>
              <h3 className="text-lg font-semibold text-white">{question.text}</h3>
            </div>
            <div className="grid grid-cols-1 gap-3">
              {shuffle([question.correct, ...question.wrong]).map((opt, i) => (
                <button
                  key={i}
                  onClick={() => handleAnswer(opt)}
                  className="p-3 bg-slate-800 hover:bg-brand-600/20 hover:border-brand-500 border border-slate-700 rounded-xl text-left text-sm text-white transition-all"
                >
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

// ─────────────────────────────────────────────────────────────────────────────
// Three.js Game Engine
// ─────────────────────────────────────────────────────────────────────────────
class GameEngine {
  private scene:    THREE.Scene;
  private camera:   THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private player:   THREE.Mesh;
  private obstacles: THREE.Mesh[] = [];
  private coins:    THREE.Mesh[]  = [];
  private running   = false;
  private paused    = false;
  private frameId   = 0;
  private speed     = 0.15;
  private lane      = 0; // -1, 0, 1
  private keys      = new Set<string>();
  private floor:    THREE.Mesh[] = [];
  private particles: THREE.Points[] = [];

  constructor(private container: HTMLElement, private config: GameConfig) {
    this.scene    = new THREE.Scene();
    this.camera   = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    this.buildScene();
    this.player = this.createPlayer();
    this.setupLighting();
    this.setupControls();
    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
  }

  private buildScene(): void {
    // Sky background
    this.scene.background = new THREE.Color(0x0a0a1a);
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.02);

    // Stars particle system
    const starGeo = new THREE.BufferGeometry();
    const starPositions: number[] = [];
    for (let i = 0; i < 2000; i++) {
      starPositions.push((Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, -Math.random() * 100);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1 });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // Floor tiles (infinite scroll)
    for (let i = 0; i < 20; i++) {
      const tile = this.createFloorTile(-i * 4);
      this.floor.push(tile);
    }

    // Lane guides
    [-2, 0, 2].forEach(x => {
      const geo = new THREE.BoxGeometry(0.05, 0.02, 1000);
      const mat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.3 });
      const line = new THREE.Mesh(geo, mat);
      line.position.set(x, 0.01, -500);
      this.scene.add(line);
    });
  }

  private createFloorTile(z: number): THREE.Mesh {
    const geo = new THREE.BoxGeometry(7, 0.2, 4);
    const mat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const tile = new THREE.Mesh(geo, mat);
    tile.position.set(0, -0.5, z);
    tile.receiveShadow = true;
    this.scene.add(tile);
    return tile;
  }

  private createPlayer(): THREE.Mesh {
    const group = new THREE.Group() as unknown as THREE.Mesh;
    // Body
    const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.6, 4, 8);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b82f6 });
    const body    = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;

    // Glow effect
    const glowGeo = new THREE.SphereGeometry(0.5, 8, 8);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.15 });
    const glow    = new THREE.Mesh(glowGeo, glowMat);

    group.add(body);
    group.add(glow);
    group.position.set(0, 0.4, 2);
    this.scene.add(group);

    this.camera.position.set(0, 3, 6);
    this.camera.lookAt(0, 0, 0);

    return group;
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0x404040, 2);
    this.scene.add(ambient);

    const directional = new THREE.DirectionalLight(0xffffff, 1.5);
    directional.position.set(5, 10, 5);
    directional.castShadow = true;
    this.scene.add(directional);

    // Brand color point lights
    const light1 = new THREE.PointLight(0x3b82f6, 2, 20);
    light1.position.set(0, 5, 0);
    this.scene.add(light1);
  }

  private setupControls(): void {
    const colors = [0xef4444, 0xf97316, 0xa855f7, 0xec4899];

    document.addEventListener('keydown', (e) => {
      if (!this.running || this.paused) return;
      if (e.key === 'ArrowLeft'  || e.key === 'a') this.moveLane(-1);
      if (e.key === 'ArrowRight' || e.key === 'd') this.moveLane(1);
    });

    // Touch/swipe support
    let touchStartX = 0;
    this.container.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; });
    this.container.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 40) this.moveLane(dx > 0 ? 1 : -1);
    });

    // Spawn obstacles periodically
    setInterval(() => {
      if (!this.running || this.paused) return;
      const obsLane = [-2, 0, 2][Math.floor(Math.random() * 3)];
      const geo = new THREE.BoxGeometry(1.2, 1.5, 1.2);
      const mat = new THREE.MeshLambertMaterial({ color: colors[Math.floor(Math.random() * colors.length)] });
      const obs = new THREE.Mesh(geo, mat);
      obs.position.set(obsLane, 0.75, -20);
      obs.castShadow = true;
      this.scene.add(obs);
      this.obstacles.push(obs);
    }, 1500);

    // Spawn coins
    setInterval(() => {
      if (!this.running || this.paused) return;
      const coinLane = [-2, 0, 2][Math.floor(Math.random() * 3)];
      const geo = new THREE.TorusGeometry(0.25, 0.08, 8, 16);
      const mat = new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0xfbbf24, emissiveIntensity: 0.3 });
      const coin = new THREE.Mesh(geo, mat);
      coin.position.set(coinLane, 0.8, -15);
      coin.rotation.x = Math.PI / 2;
      this.scene.add(coin);
      this.coins.push(coin);
    }, 2000);
  }

  private moveLane(dir: number): void {
    const newLane = Math.max(-1, Math.min(1, this.lane + dir));
    if (newLane === this.lane) return;
    this.lane = newLane;
    this.player.position.x = newLane * 2;
  }

  start(): void {
    this.running = true;
    this.animate();
  }

  pause(): void { this.paused = true; }
  resume(): void { this.paused = false; }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frameId);
  }

  private animate(): void {
    this.frameId = requestAnimationFrame(() => this.animate());
    if (!this.paused && this.running) this.update();
    this.renderer.render(this.scene, this.camera);
  }

  private update(): void {
    this.speed = Math.min(0.35, this.speed + 0.00005);

    // Scroll floor
    this.floor.forEach(tile => {
      tile.position.z += this.speed;
      if (tile.position.z > 5) tile.position.z -= 80;
    });

    // Move obstacles toward player
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.position.z += this.speed;
      obs.rotation.y += 0.02;

      // Collision
      if (obs.position.z > 1.5 && obs.position.z < 3.5 && Math.abs(obs.position.x - this.player.position.x) < 1.2) {
        // Flash effect
        (obs.material as THREE.MeshLambertMaterial).color.setHex(0xffffff);
        this.scene.remove(obs);
        this.obstacles.splice(i, 1);
        continue;
      }

      if (obs.position.z > 6) {
        this.scene.remove(obs);
        this.obstacles.splice(i, 1);
      }
    }

    // Collect coins
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.position.z += this.speed;
      coin.rotation.z += 0.05;

      if (coin.position.z > 1.5 && coin.position.z < 3.5 && Math.abs(coin.position.x - this.player.position.x) < 1) {
        this.scene.remove(coin);
        this.coins.splice(i, 1);
        continue;
      }

      if (coin.position.z > 6) {
        this.scene.remove(coin);
        this.coins.splice(i, 1);
      }
    }

    // Player bob animation
    this.player.position.y = 0.4 + Math.sin(Date.now() * 0.005) * 0.05;
  }

  private onResize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose(): void {
    this.stop();
    window.removeEventListener('resize', this.onResize);
    this.container.removeChild(this.renderer.domElement);
    this.renderer.dispose();
  }
}

// Utils
function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

function generateDefaultQuestions(): Question[] {
  return [
    { text: '¿Cuál es la capital de Argentina?', correct: 'Buenos Aires', wrong: ['Córdoba', 'Rosario'] },
    { text: '¿Cuánto es 7 × 8?', correct: '56', wrong: ['54', '63'] },
    { text: '¿En qué año fue la Revolución de Mayo?', correct: '1810', wrong: ['1816', '1820'] },
    { text: '¿Qué es la fotosíntesis?', correct: 'Proceso que usan las plantas para crear energía', wrong: ['La respiración celular', 'La digestión animal'] },
    { text: '¿Cuál es el elemento más abundante en el universo?', correct: 'Hidrógeno', wrong: ['Oxígeno', 'Helio'] },
  ];
}
