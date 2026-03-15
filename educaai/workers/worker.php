<?php

require_once __DIR__ . '/vendor/autoload.php';

use EducaAI\{Config, Database, Logger, StudentAgent, TeacherAgent};
use Predis\Client as Redis;

$workerId = getenv('WORKER_ID') ?: '1';
Logger::info("AI Worker #{$workerId} started");

$redis = new Redis([
    'scheme' => 'tcp',
    'host'   => Config::redis()['host'],
    'port'   => Config::redis()['port'],
]);

$studentAgent = new StudentAgent();
$teacherAgent = new TeacherAgent();

$jobHandlers = [
    'analyze_game_performance'      => [$studentAgent, 'analyzeGamePerformance'],
    'analyze_student_full'          => [$studentAgent, 'analyzeStudentFull'],
    'student_welcome'               => [$studentAgent, 'welcomeStudent'],
    'generate_game_config'          => [$teacherAgent, 'generateGameConfig'],
    'generate_curriculum_suggestions' => [$teacherAgent, 'generateCurriculumSuggestions'],
];

Logger::info("Worker ready, listening for jobs...");

while (true) {
    try {
        // BLPOP with 5s timeout — blocks until a job arrives
        $result = $redis->blpop(['educaai:ai_queue'], 5);

        if (!$result) {
            continue; // Timeout, loop again
        }

        $rawJob = $result[1];
        $job    = json_decode($rawJob, true);

        if (!$job || !isset($job['job_type'])) {
            Logger::warn("Invalid job received: {$rawJob}");
            continue;
        }

        $jobType = $job['job_type'];
        $slug    = $job['institution_slug'] ?? 'unknown';
        $payload = $job['payload'] ?? [];

        Logger::info("Processing job: {$jobType}", ['institution' => $slug]);

        if (isset($jobHandlers[$jobType])) {
            try {
                call_user_func($jobHandlers[$jobType], $slug, $payload);
                Logger::info("Job completed: {$jobType}");
            } catch (\Throwable $e) {
                Logger::error("Job failed: {$jobType} — " . $e->getMessage());
                // Requeue with failure count if under limit
                $failCount = ($job['fail_count'] ?? 0) + 1;
                if ($failCount <= 3) {
                    $job['fail_count'] = $failCount;
                    $redis->rpush('educaai:ai_queue', [json_encode($job)]);
                    Logger::info("Job requeued (attempt {$failCount}/3)");
                }
            }
        } else {
            Logger::warn("Unknown job type: {$jobType}");
        }

    } catch (\Predis\Connection\ConnectionException $e) {
        Logger::error("Redis connection lost, reconnecting...");
        sleep(3);
        // Predis will reconnect automatically on next command
    } catch (\Throwable $e) {
        Logger::error("Worker error: " . $e->getMessage());
        // Reset DB connection on error
        Database::reconnect();
        sleep(1);
    }
}
