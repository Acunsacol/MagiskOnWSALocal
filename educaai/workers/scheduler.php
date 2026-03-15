<?php

/**
 * SCHEDULER — Corre desatendido 24/7.
 * Dispara los agentes de IA en los momentos correctos:
 * - Análisis semanal de alumnos (lunes 8am)
 * - Sugerencias didácticas para docentes (lunes 7am)
 * - Detección de inactividad (diario 9am)
 * - Reportes de gestión para directores (primer lunes del mes)
 */

require_once __DIR__ . '/vendor/autoload.php';

use EducaAI\{Config, Database, Logger, TeacherAgent};
use Predis\Client as Redis;

Logger::info("Scheduler started");

$redis = new Redis([
    'scheme' => 'tcp',
    'host'   => Config::redis()['host'],
    'port'   => Config::redis()['port'],
]);

function getActiveInstitutions(): array
{
    try {
        $pdo = Database::get();
        $stmt = $pdo->query("SELECT slug FROM public.institutions WHERE status IN ('active', 'trial')");
        return $stmt->fetchAll(\PDO::FETCH_COLUMN);
    } catch (\Throwable $e) {
        Logger::error("Could not get institutions: " . $e->getMessage());
        return [];
    }
}

function enqueueJob(Redis $redis, string $slug, string $jobType, array $payload = [], int $priority = 5): void
{
    $job = json_encode([
        'institution_slug' => $slug,
        'job_type'         => $jobType,
        'payload'          => $payload,
        'priority'         => $priority,
        'created_at'       => date('c'),
    ]);
    $redis->rpush('educaai:ai_queue', [$job]);
}

function runInactivityCheck(Redis $redis): void
{
    Logger::info("Running inactivity check...");
    $institutions = getActiveInstitutions();

    foreach ($institutions as $slug) {
        $schema = Config::tenantSchema($slug);
        try {
            $pdo = Database::schema($schema);
            // Find students inactive for 3+ days
            $stmt = $pdo->query("
                SELECT student_id FROM student_stats
                WHERE last_activity_at < NOW() - INTERVAL '3 days'
                   OR last_activity_at IS NULL
            ");
            $inactive = $stmt->fetchAll(\PDO::FETCH_COLUMN);

            foreach ($inactive as $studentId) {
                enqueueJob($redis, $slug, 'analyze_student_full', ['student_id' => $studentId], 3);
            }

            if ($inactive) {
                Logger::info("Queued inactivity check for " . count($inactive) . " students in {$slug}");
            }
        } catch (\Throwable $e) {
            Logger::error("Inactivity check error for {$slug}: " . $e->getMessage());
        }
    }
}

function runWeeklyTeacherTips(Redis $redis): void
{
    Logger::info("Sending weekly teacher tips...");
    $institutions = getActiveInstitutions();

    foreach ($institutions as $slug) {
        // Use TeacherAgent directly for teacher tips (it handles emails internally)
        $agent = new TeacherAgent();
        try {
            $agent->sendWeeklyTip($slug);
        } catch (\Throwable $e) {
            Logger::error("Teacher tip error for {$slug}: " . $e->getMessage());
        }
    }
}

function runWeeklyStudentAnalysis(Redis $redis): void
{
    Logger::info("Running weekly student analysis...");
    $institutions = getActiveInstitutions();

    foreach ($institutions as $slug) {
        $schema = Config::tenantSchema($slug);
        try {
            $pdo = Database::schema($schema);
            $stmt = $pdo->query("SELECT id FROM users WHERE role = 'student' AND status = 'active'");
            $students = $stmt->fetchAll(\PDO::FETCH_COLUMN);

            foreach ($students as $studentId) {
                enqueueJob($redis, $slug, 'analyze_student_full', ['student_id' => $studentId], 2);
            }

            Logger::info("Queued weekly analysis for " . count($students) . " students in {$slug}");
        } catch (\Throwable $e) {
            Logger::error("Weekly analysis error for {$slug}: " . $e->getMessage());
        }
    }
}

function runMonthlyDirectorReport(Redis $redis): void
{
    Logger::info("Generating monthly director reports...");
    $institutions = getActiveInstitutions();

    foreach ($institutions as $slug) {
        $schema = Config::tenantSchema($slug);
        try {
            $pdo = Database::schema($schema);
            // Get director email
            $stmt = $pdo->prepare("SELECT email, first_name FROM users WHERE role IN ('director', 'super_director') LIMIT 1");
            $stmt->execute();
            $director = $stmt->fetch();
            if (!$director) continue;

            // Get stats
            $stats = $pdo->query("
                SELECT
                    (SELECT COUNT(*) FROM users WHERE role = 'student') as students,
                    (SELECT COUNT(*) FROM users WHERE role = 'teacher') as teachers,
                    (SELECT COUNT(*) FROM game_sessions WHERE completed = true AND started_at >= NOW() - INTERVAL '30 days') as games_last_month,
                    (SELECT AVG(score::float/NULLIF(max_score,0)*100) FROM game_sessions WHERE completed = true AND started_at >= NOW() - INTERVAL '30 days') as avg_score
            ")->fetch();

            $jobPayload = [
                'director_email'     => $director['email'],
                'director_name'      => $director['first_name'],
                'institution_slug'   => $slug,
                'stats'              => $stats,
            ];

            // Enqueue a report generation job (TeacherAgent will handle it)
            enqueueJob($redis, $slug, 'generate_monthly_report', $jobPayload, 1);
        } catch (\Throwable $e) {
            Logger::error("Monthly report error for {$slug}: " . $e->getMessage());
        }
    }
}

// ─────────────────────────────────────────────────────────────
// Main loop — runs tasks based on time
// ─────────────────────────────────────────────────────────────
$lastInactivityCheck  = 0;
$lastWeeklyTips       = 0;
$lastWeeklyAnalysis   = 0;
$lastMonthlyReport    = 0;
$checkInterval        = 60; // Check schedule every 60 seconds

Logger::info("Scheduler ready. Running checks every {$checkInterval}s");

while (true) {
    $now  = time();
    $hour = (int)date('G');
    $dow  = (int)date('N'); // 1=Mon, 7=Sun
    $dom  = (int)date('j'); // Day of month

    // Daily at 9:00 — inactivity check
    if ($hour === 9 && ($now - $lastInactivityCheck) > 3600) {
        runInactivityCheck($redis);
        $lastInactivityCheck = $now;
    }

    // Monday at 7:00 — weekly teacher tips
    if ($dow === 1 && $hour === 7 && ($now - $lastWeeklyTips) > 3600) {
        runWeeklyTeacherTips($redis);
        $lastWeeklyTips = $now;
    }

    // Monday at 8:00 — weekly student analysis
    if ($dow === 1 && $hour === 8 && ($now - $lastWeeklyAnalysis) > 3600) {
        runWeeklyStudentAnalysis($redis);
        $lastWeeklyAnalysis = $now;
    }

    // First Monday of month at 6:00 — monthly director report
    if ($dow === 1 && $dom <= 7 && $hour === 6 && ($now - $lastMonthlyReport) > 3600) {
        runMonthlyDirectorReport($redis);
        $lastMonthlyReport = $now;
    }

    sleep($checkInterval);
}
