<?php

namespace EducaAI;

/**
 * AGENTE ALUMNO — Corre desatendido.
 * Analiza el rendimiento, detecta dificultades, genera recomendaciones,
 * alimenta la bitácora automáticamente, envía mails motivacionales.
 */
class StudentAgent
{
    private OllamaClient $ollama;
    private EmailQueue   $email;

    public function __construct()
    {
        $this->ollama = new OllamaClient();
        $this->email  = new EmailQueue();
    }

    // ─────────────────────────────────────────────────────────────
    // Análisis de rendimiento post-juego
    // ─────────────────────────────────────────────────────────────
    public function analyzeGamePerformance(string $institutionSlug, array $data): void
    {
        $schema   = Config::tenantSchema($institutionSlug);
        $pdo      = Database::schema($schema);
        $studentId = $data['student_id'];
        $percentage = $data['percentage'];

        Logger::info("Analyzing game performance", ['student' => $studentId, 'score' => $percentage]);

        // Get student profile
        $student = $this->getStudent($pdo, $studentId);
        if (!$student) return;

        // Get recent sessions (last 10)
        $stmt = $pdo->prepare("
            SELECT gs.score, gs.max_score, gs.duration_sec, gs.answers,
                   l.title as lesson_title, l.type
            FROM game_sessions gs
            LEFT JOIN lessons l ON l.id = gs.lesson_id
            WHERE gs.student_id = ? AND gs.completed = true
            ORDER BY gs.completed_at DESC LIMIT 10
        ");
        $stmt->execute([$studentId]);
        $recentSessions = $stmt->fetchAll();

        $avgScore = count($recentSessions) > 0
            ? array_sum(array_map(fn($s) => $s['max_score'] > 0 ? ($s['score'] / $s['max_score']) * 100 : 0, $recentSessions)) / count($recentSessions)
            : 0;

        $prompt = "Sos un experto en neurociencia educativa y análisis pedagógico.
Analizá el rendimiento de este alumno y generá una evaluación concisa.

Alumno: {$student['first_name']} {$student['last_name']}
Puntaje en la última sesión: {$percentage}%
Promedio de últimas 10 sesiones: " . round($avgScore) . "%
Cantidad de sesiones recientes: " . count($recentSessions) . "

Generá un JSON con exactamente esta estructura:
{
  \"difficulty_detected\": true|false,
  \"difficulty_level\": \"none|mild|moderate|severe\",
  \"strengths\": [\"fortaleza1\", \"fortaleza2\"],
  \"areas_to_improve\": [\"area1\", \"area2\"],
  \"recommendation\": \"recomendación pedagógica concisa en español\",
  \"alert_teacher\": true|false,
  \"motivational_message\": \"mensaje motivador corto para el alumno\"
}";

        $analysis = $this->ollama->generateJSON($prompt);
        if (empty($analysis)) {
            Logger::warn("Could not generate analysis for student {$studentId}");
            return;
        }

        // Update AI profile in student stats
        $pdo->prepare("
            UPDATE student_stats
            SET ai_profile = ?,
                updated_at = NOW()
            WHERE student_id = ?
        ")->execute([json_encode($analysis), $studentId]);

        // Log to bitácora
        $pdo->prepare("
            INSERT INTO logs_students (student_id, event_type, entity_type, entity_id, data, ai_summary)
            VALUES (?, 'ai_analysis', 'game_session', ?, ?, ?)
        ")->execute([
            $studentId,
            $data['session_id'],
            json_encode($data),
            $analysis['recommendation'] ?? ''
        ]);

        // Alert teacher if difficulty detected
        if (!empty($analysis['alert_teacher']) && $analysis['alert_teacher'] === true) {
            $this->alertTeacher($pdo, $institutionSlug, $student, $analysis);
        }

        // Send motivational mail if high score
        if ($percentage >= 80 && !empty($analysis['motivational_message'])) {
            $this->sendAchievementMail($student, $analysis['motivational_message'], $percentage);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // Análisis completo del alumno (semanal / bajo demanda)
    // ─────────────────────────────────────────────────────────────
    public function analyzeStudentFull(string $institutionSlug, array $data): void
    {
        $schema    = Config::tenantSchema($institutionSlug);
        $pdo       = Database::schema($schema);
        $studentId = $data['student_id'];

        Logger::info("Full student analysis", ['student' => $studentId]);

        $student = $this->getStudent($pdo, $studentId);
        if (!$student) return;

        // Get comprehensive data
        $stmt = $pdo->prepare("
            SELECT event_type, data, ai_summary, created_at
            FROM logs_students
            WHERE student_id = ?
            ORDER BY created_at DESC LIMIT 50
        ");
        $stmt->execute([$studentId]);
        $logs = $stmt->fetchAll();

        $stmt = $pdo->prepare("
            SELECT total_sessions, avg_score, streak_days, last_activity_at
            FROM student_stats WHERE student_id = ?
        ");
        $stmt->execute([$studentId]);
        $stats = $stmt->fetch();

        $lastActivity = $stats['last_activity_at']
            ? (new \DateTime($stats['last_activity_at']))->diff(new \DateTime())->days
            : 999;

        $prompt = "Analizá integralmente a este alumno y generá su perfil de aprendizaje.

Alumno: {$student['first_name']} {$student['last_name']}
Total sesiones: " . ($stats['total_sessions'] ?? 0) . "
Promedio general: " . round($stats['avg_score'] ?? 0) . "%
Racha actual: " . ($stats['streak_days'] ?? 0) . " días
Días sin actividad: {$lastActivity}
Eventos recientes: " . count($logs) . " registros

Generá un JSON con:
{
  \"learning_style\": \"visual|auditivo|kinestésico|lector\",
  \"engagement_level\": \"alto|medio|bajo\",
  \"at_risk_of_dropout\": true|false,
  \"cognitive_pattern\": \"descripción breve del patrón cognitivo\",
  \"weekly_report\": {
    \"summary\": \"resumen semanal en 2 oraciones\",
    \"achievements\": [\"logro1\"],
    \"next_steps\": [\"paso1\", \"paso2\"]
  },
  \"parent_message\": \"mensaje para los padres sobre el progreso\"
}";

        $profile = $this->ollama->generateJSON($prompt);
        if (empty($profile)) return;

        // Save full profile and weekly report
        $pdo->prepare("
            UPDATE student_stats
            SET ai_profile    = ?,
                weekly_report = ?,
                updated_at    = NOW()
            WHERE student_id = ?
        ")->execute([
            json_encode($profile),
            json_encode($profile['weekly_report'] ?? []),
            $studentId
        ]);

        // Log analysis
        $pdo->prepare("
            INSERT INTO logs_students (student_id, event_type, data, ai_summary)
            VALUES (?, 'ai_full_analysis', ?, ?)
        ")->execute([
            $studentId,
            json_encode($profile),
            $profile['weekly_report']['summary'] ?? ''
        ]);

        // Dropout risk alert
        if (!empty($profile['at_risk_of_dropout'])) {
            $this->sendDropoutAlert($pdo, $institutionSlug, $student);
        }

        // Inactivity mail if > 3 days
        if ($lastActivity >= 3) {
            $this->sendInactivityMail($student, $lastActivity);
        }

        Logger::info("Full analysis completed for student {$studentId}");
    }

    // ─────────────────────────────────────────────────────────────
    // Welcome new student
    // ─────────────────────────────────────────────────────────────
    public function welcomeStudent(string $institutionSlug, array $data): void
    {
        $schema = Config::tenantSchema($institutionSlug);
        $pdo    = Database::schema($schema);

        Logger::info("Welcoming student", ['email' => $data['student_email']]);

        $prompt = "Escribí un mensaje de bienvenida cálido, motivador y breve (máximo 3 párrafos) para un nuevo estudiante.
Nombre: {$data['student_name']}
Plataforma: EDUCA.AI
Incluí: bienvenida entusiasta, qué va a encontrar (cursos con juegos 3D, IA personalizada), y una frase motivadora final.
Escribí en español argentino, informal pero respetuoso.";

        $welcomeText = $this->ollama->generate($prompt);
        if (empty($welcomeText)) {
            $welcomeText = "¡Bienvenido/a a EDUCA.AI, {$data['student_name']}! Estamos muy felices de que estés acá. Tu aventura de aprendizaje comienza ahora.";
        }

        $this->email->enqueue(
            $data['student_email'],
            "¡Bienvenido/a a EDUCA.AI, {$data['student_name']}!",
            $welcomeText,
            ['template' => 'welcome_student', 'student_name' => $data['student_name']]
        );

        // Log it
        $pdo->prepare("
            INSERT INTO logs_students (student_id, event_type, data, ai_summary)
            VALUES (?, 'welcome_sent', ?, 'Mensaje de bienvenida enviado por IA')
        ")->execute([$data['student_id'], json_encode($data)]);
    }

    // ─────────────────────────────────────────────────────────────
    // Private helpers
    // ─────────────────────────────────────────────────────────────
    private function getStudent(\PDO $pdo, string $studentId): ?array
    {
        $stmt = $pdo->prepare("SELECT id, email, first_name, last_name FROM users WHERE id = ?");
        $stmt->execute([$studentId]);
        return $stmt->fetch() ?: null;
    }

    private function alertTeacher(\PDO $pdo, string $institutionSlug, array $student, array $analysis): void
    {
        // Find the teacher(s) of this student's active courses
        $stmt = $pdo->prepare("
            SELECT DISTINCT u.email, u.first_name
            FROM enrollments e
            JOIN courses c ON c.id = e.course_id
            JOIN users u ON u.id = c.teacher_id
            WHERE e.student_id = ? AND e.status = 'active'
        ");
        $stmt->execute([$student['id']]);
        $teachers = $stmt->fetchAll();

        foreach ($teachers as $teacher) {
            $this->email->enqueue(
                $teacher['email'],
                "Alerta pedagógica: {$student['first_name']} {$student['last_name']} necesita atención",
                "Hola {$teacher['first_name']},\n\nEl alumno {$student['first_name']} {$student['last_name']} " .
                "presenta dificultades (nivel: {$analysis['difficulty_level']}).\n\n" .
                "Áreas a mejorar: " . implode(', ', $analysis['areas_to_improve'] ?? []) . "\n\n" .
                "Recomendación: {$analysis['recommendation']}\n\nEDUCA.AI",
                ['template' => 'teacher_alert']
            );
        }
    }

    private function sendAchievementMail(array $student, string $message, int $percentage): void
    {
        $this->email->enqueue(
            $student['email'],
            "🎮 ¡Excelente resultado, {$student['first_name']}! ({$percentage}%)",
            $message . "\n\nSeguí así, ¡vas camino a la cima!\n\nEquipo EDUCA.AI",
            ['template' => 'achievement', 'percentage' => $percentage]
        );
    }

    private function sendInactivityMail(array $student, int $days): void
    {
        $this->email->enqueue(
            $student['email'],
            "{$student['first_name']}, ¡te extrañamos! Volvé a aprender",
            "Hola {$student['first_name']},\n\nHacé {$days} días que no entrás a EDUCA.AI. " .
            "Tus juegos y cursos te esperan. ¡Solo 15 minutos hoy hacen una gran diferencia!\n\nEquipo EDUCA.AI",
            ['template' => 'inactivity', 'days' => $days]
        );
    }

    private function sendDropoutAlert(\PDO $pdo, string $institutionSlug, array $student): void
    {
        $stmt = $pdo->prepare("SELECT email, first_name FROM users WHERE role = 'director' LIMIT 1");
        $stmt->execute();
        $director = $stmt->fetch();
        if (!$director) return;

        $this->email->enqueue(
            $director['email'],
            "Riesgo de deserción detectado: {$student['first_name']} {$student['last_name']}",
            "Hola {$director['first_name']},\n\nLa IA detectó riesgo de deserción en {$student['first_name']} {$student['last_name']}. " .
            "Se recomienda intervención pedagógica inmediata.\n\nEDUCA.AI",
            ['template' => 'dropout_alert']
        );
    }
}
