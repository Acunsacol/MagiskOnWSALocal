<?php

namespace EducaAI;

/**
 * AGENTE DOCENTE — Corre desatendido.
 * Genera planificaciones, sugiere técnicas didácticas,
 * analiza el grupo y propone juegos 3D.
 */
class TeacherAgent
{
    private OllamaClient $ollama;
    private EmailQueue   $email;

    public function __construct()
    {
        $this->ollama = new OllamaClient();
        $this->email  = new EmailQueue();
    }

    // ─────────────────────────────────────────────────────────────
    // Sugerencia didáctica semanal para cada docente
    // ─────────────────────────────────────────────────────────────
    public function sendWeeklyTip(string $institutionSlug): void
    {
        $schema = Config::tenantSchema($institutionSlug);
        $pdo    = Database::schema($schema);

        $stmt = $pdo->query("
            SELECT u.id, u.email, u.first_name, u.last_name,
                   COUNT(c.id) as course_count,
                   string_agg(DISTINCT c.subject, ', ') as subjects
            FROM users u
            LEFT JOIN courses c ON c.teacher_id = u.id
            WHERE u.role = 'teacher' AND u.status = 'active'
            GROUP BY u.id, u.email, u.first_name, u.last_name
        ");
        $teachers = $stmt->fetchAll();

        foreach ($teachers as $teacher) {
            $this->generateAndSendTip($pdo, $institutionSlug, $teacher);
        }
    }

    private function generateAndSendTip(\PDO $pdo, string $institutionSlug, array $teacher): void
    {
        Logger::info("Generating tip for teacher {$teacher['email']}");

        $subjects = $teacher['subjects'] ?: 'materias diversas';

        $prompt = "Sos un experto en neurociencia educativa y pedagogía activa.
Generá una técnica didáctica innovadora y práctica para un docente que enseña: {$subjects}.

La técnica debe:
- Basarse en evidencia científica reciente (2020-2024)
- Ser implementable en la próxima clase
- Durar máximo 15 minutos
- Ser atractiva para estudiantes digitales

Formato:
TÉCNICA: [nombre]
FUNDAMENTO NEUROCIENTÍFICO: [1 oración]
CÓMO IMPLEMENTARLA: [3 pasos numerados]
TIEMPO ESTIMADO: [minutos]
RECURSOS: [qué necesitás]";

        $tip = $this->ollama->generate($prompt);
        if (empty($tip)) return;

        $this->email->enqueue(
            $teacher['email'],
            "💡 Tu técnica didáctica de la semana — EDUCA.AI",
            "Hola {$teacher['first_name']},\n\n" .
            "Esta semana, EDUCA.AI seleccionó una técnica especialmente para vos:\n\n" .
            "─────────────────\n\n" .
            $tip . "\n\n" .
            "─────────────────\n\n" .
            "¡Que tengas una semana de aprendizaje increíble!\n\nEquipo EDUCA.AI",
            ['template' => 'teacher_tip']
        );

        // Log to teacher bitácora
        $pdo->prepare("
            INSERT INTO logs_teachers (teacher_id, event_type, data, ai_summary)
            VALUES (?, 'weekly_tip_sent', ?, 'Sugerencia didáctica semanal enviada')
        ")->execute([$teacher['id'], json_encode(['tip' => $tip])]);
    }

    // ─────────────────────────────────────────────────────────────
    // Generar configuración de juego 3D para una lección
    // ─────────────────────────────────────────────────────────────
    public function generateGameConfig(string $institutionSlug, array $data): void
    {
        $schema   = Config::tenantSchema($institutionSlug);
        $pdo      = Database::schema($schema);
        $lessonId = $data['lesson_id'];

        Logger::info("Generating game config for lesson {$lessonId}");

        // Get lesson and course info
        $stmt = $pdo->prepare("
            SELECT l.*, c.title as course_title, c.subject, c.grade_level
            FROM lessons l JOIN courses c ON c.id = l.course_id
            WHERE l.id = ?
        ");
        $stmt->execute([$lessonId]);
        $lesson = $stmt->fetch();
        if (!$lesson) return;

        $prompt = "Sos un diseñador de videojuegos educativos experto en Three.js y gamificación.
Diseñá la configuración de un juego 3D educativo para esta lección.

Lección: \"{$lesson['title']}\"
Materia: " . ($lesson['subject'] ?? 'General') . "
Nivel: " . ($lesson['grade_level'] ?? 'Secundario') . "

Generá un JSON con la configuración del juego:
{
  \"game_type\": \"runner_3d|puzzle_3d|battle_royale|tower_defense|simulator\",
  \"theme\": \"descripción visual del mundo 3D\",
  \"questions\": [
    {
      \"text\": \"pregunta\",
      \"correct\": \"respuesta correcta\",
      \"wrong\": [\"respuesta falsa 1\", \"respuesta falsa 2\"],
      \"in_game_object\": \"objeto 3D que representa la respuesta correcta\"
    }
  ],
  \"difficulty_curve\": \"easy_to_hard|constant|adaptive\",
  \"reward_mechanic\": \"descripción del sistema de recompensas\",
  \"time_limit_sec\": 180,
  \"min_pass_percentage\": 70,
  \"color_palette\": [\"#hex1\", \"#hex2\", \"#hex3\"],
  \"background_music_style\": \"upbeat|epic|calm|electronic\",
  \"neuroedu_principle\": \"principio neurocientífico aplicado\"
}

Incluí 5-8 preguntas relacionadas con el tema de la lección.";

        $config = $this->ollama->generateJSON($prompt);
        if (empty($config)) {
            $config = $this->defaultGameConfig($lesson['title']);
        }

        // Save game config to lesson content
        $pdo->prepare("
            UPDATE lessons SET content = ?, updated_at = NOW() WHERE id = ?
        ")->execute([json_encode(['game_config' => $config]), $lessonId]);

        Logger::info("Game config saved for lesson {$lessonId}");
    }

    // ─────────────────────────────────────────────────────────────
    // Generar sugerencias curriculares para un nuevo curso
    // ─────────────────────────────────────────────────────────────
    public function generateCurriculumSuggestions(string $institutionSlug, array $data): void
    {
        $schema   = Config::tenantSchema($institutionSlug);
        $pdo      = Database::schema($schema);
        $courseId = $data['course_id'];

        Logger::info("Generating curriculum for course {$courseId}");

        $prompt = "Diseñá un currículum de 8 semanas para el curso: \"{$data['title']}\"
Materia: " . ($data['subject'] ?? 'General') . ", Nivel: " . ($data['grade_level'] ?? 'Secundario') . "

Cada semana debe tener:
- Tema principal
- 2 objetivos de aprendizaje (taxonomía de Bloom)
- Tipo de juego 3D sugerido

Formato JSON: {\"weeks\": [{\"week\": 1, \"topic\": \"\", \"objectives\": [], \"game_type\": \"\"}]}";

        $curriculum = $this->ollama->generateJSON($prompt);
        if (empty($curriculum)) return;

        $pdo->prepare("
            UPDATE courses SET curriculum_json = ?, updated_at = NOW() WHERE id = ?
        ")->execute([json_encode($curriculum), $courseId]);

        Logger::info("Curriculum saved for course {$courseId}");
    }

    private function defaultGameConfig(string $lessonTitle): array
    {
        return [
            'game_type'          => 'runner_3d',
            'theme'              => 'Mundo galáctico educativo',
            'time_limit_sec'     => 180,
            'min_pass_percentage'=> 70,
            'difficulty_curve'   => 'easy_to_hard',
            'neuroedu_principle' => 'Gamificación intrínseca con feedback inmediato',
            'color_palette'      => ['#3B82F6', '#10B981', '#8B5CF6'],
            'background_music_style' => 'upbeat',
            'questions'          => [],
        ];
    }
}
