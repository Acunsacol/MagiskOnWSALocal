<?php

namespace EducaAI;

use PDO;

/**
 * InstitutionAgent — RAG-based Q&A over institutional documents
 * Answers parent/student questions using institution knowledge base
 */
class InstitutionAgent {
    private PDO $db;
    private $redis;
    private string $ollamaUrl;
    private string $model;
    private string $slug;
    private string $schema;

    public function __construct(PDO $db, $redis, string $slug) {
        $this->db       = $db;
        $this->redis    = $redis;
        $this->ollamaUrl = getenv('OLLAMA_URL') ?: 'http://ollama:11434';
        $this->model    = getenv('OLLAMA_MODEL') ?: 'llama3.2:3b';
        $this->slug     = $slug;
        $this->schema   = 'inst_' . str_replace('-', '_', $slug);
    }

    /**
     * Answer a question using RAG over institution documents
     */
    public function answerQuestion(string $question, string $userId, string $userRole): string {
        $context = $this->retrieveContext($question);
        $institutionInfo = $this->getInstitutionInfo();

        $systemPrompt = "Sos el asistente IA de la institución educativa {$institutionInfo['name']}. " .
            "Respondés en español argentino, de forma amable y precisa. " .
            "Usá exclusivamente la información del contexto institucional para responder. " .
            "Si no encontrás la respuesta en el contexto, decí que no disponés de esa información y sugerí contactar a secretaría.";

        $contextStr = empty($context)
            ? "No hay documentos institucionales cargados aún."
            : implode("\n---\n", array_map(fn($d) => "Documento: {$d['title']}\n{$d['excerpt']}", $context));

        $prompt = "{$systemPrompt}\n\n=== CONTEXTO INSTITUCIONAL ===\n{$contextStr}\n\n=== PREGUNTA ===\n{$question}\n\nRespuesta:";

        $answer = $this->callOllama($prompt, 0.3, 512);

        // Log to student/parent bitácora
        $this->logInteraction($userId, $question, $answer);

        return $answer;
    }

    /**
     * Retrieve relevant document chunks via keyword matching (simplified RAG)
     * In production: use pgvector for semantic search
     */
    private function retrieveContext(string $question): array {
        // Extract keywords from question
        $keywords = $this->extractKeywords($question);
        if (empty($keywords)) return [];

        try {
            $this->db->exec("SET search_path TO {$this->schema}, public");

            // Check if files table exists
            $check = $this->db->query("SELECT to_regclass('{$this->schema}.files') AS tbl");
            $row   = $check->fetch(PDO::FETCH_ASSOC);
            if (!$row['tbl']) return [];

            $conditions = [];
            $params     = [];
            foreach ($keywords as $i => $kw) {
                $conditions[] = "(LOWER(title) LIKE :kw{$i} OR LOWER(description) LIKE :kw{$i})";
                $params[":kw{$i}"] = '%' . strtolower($kw) . '%';
            }
            $where = implode(' OR ', $conditions);

            $stmt = $this->db->prepare("
                SELECT id, title, description, file_type, tags
                FROM files
                WHERE is_public = true AND ({$where})
                ORDER BY created_at DESC LIMIT 5
            ");
            $stmt->execute($params);
            $docs = $stmt->fetchAll(PDO::FETCH_ASSOC);

            return array_map(fn($d) => [
                'title'   => $d['title'],
                'excerpt' => substr($d['description'] ?? '', 0, 400),
            ], $docs);
        } catch (Exception $e) {
            return [];
        }
    }

    /**
     * Generate a summary of all institution documents (for director)
     */
    public function generateKnowledgeSummary(): string {
        try {
            $this->db->exec("SET search_path TO {$this->schema}, public");
            $stmt = $this->db->query("SELECT title, description, file_type FROM files WHERE is_public = true ORDER BY created_at DESC LIMIT 20");
            $docs = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return "Error al acceder a documentos: " . $e->getMessage();
        }

        if (empty($docs)) {
            return "No hay documentos institucionales cargados en la base de conocimiento.";
        }

        $docList = implode("\n", array_map(fn($d, $i) => ($i+1) . ". {$d['title']} ({$d['file_type']}): " . substr($d['description']??'',0,100), $docs, array_keys($docs)));
        $prompt = "Resumí en 3-5 oraciones la siguiente base de conocimiento institucional para un director escolar:\n\n{$docList}";

        return $this->callOllama($prompt, 0.4, 256);
    }

    /**
     * Generate monthly institutional report for director
     */
    public function generateMonthlyReport(string $directorId): array {
        $info    = $this->getInstitutionInfo();
        $metrics = $this->getMonthlyMetrics();
        $alerts  = $this->getMonthlyAlerts();

        $metricsText = "Alumnos activos: {$metrics['active_students']}\n" .
            "Sesiones de juego: {$metrics['total_sessions']}\n" .
            "Promedio general: {$metrics['avg_score']}%\n" .
            "Alumnos en racha: {$metrics['streak_students']}\n" .
            "Alumnos en riesgo: {$metrics['at_risk']}";

        $prompt = "Sos un analista pedagógico experto. Generá un informe ejecutivo mensual para el director de la institución '{$info['name']}'.

MÉTRICAS DEL MES:
{$metricsText}

ALERTAS:
{$alerts}

El informe debe incluir:
1. Resumen ejecutivo (2-3 oraciones)
2. Logros del mes
3. Áreas de mejora
4. Recomendaciones estratégicas (3 puntos)
5. Outlook próximo mes

Formato: texto estructurado, profesional, en español argentino.";

        $reportText = $this->callOllama($prompt, 0.5, 800);

        $report = [
            'month'           => date('Y-m'),
            'institution'     => $info['name'],
            'metrics'         => $metrics,
            'ai_analysis'     => $reportText,
            'generated_at'    => date('c'),
        ];

        // Cache report in Redis for 24h
        $cacheKey = "monthly_report:{$this->slug}:" . date('Y-m');
        $this->redis->setex($cacheKey, 86400, json_encode($report));

        // Email director
        $this->emailMonthlyReport($directorId, $report);

        return $report;
    }

    /**
     * Index a new uploaded document into the knowledge base
     */
    public function indexDocument(string $fileId, string $title, string $content): void {
        // Generate a description/summary using AI for better retrieval
        $prompt = "Resumí el siguiente documento educativo en máximo 300 palabras, destacando los puntos clave para facilitar búsquedas futuras:\n\n{$content}";
        $summary = $this->callOllama($prompt, 0.3, 300);

        try {
            $this->db->exec("SET search_path TO {$this->schema}, public");
            $stmt = $this->db->prepare("
                UPDATE files SET description = :desc WHERE id = :id
            ");
            $stmt->execute([':desc' => $summary, ':id' => $fileId]);
        } catch (Exception $e) {
            error_log("InstitutionAgent::indexDocument error: " . $e->getMessage());
        }
    }

    // ─── Private helpers ─────────────────────────────────────────────────────

    private function callOllama(string $prompt, float $temperature = 0.5, int $maxTokens = 512): string {
        $payload = json_encode([
            'model'   => $this->model,
            'prompt'  => $prompt,
            'stream'  => false,
            'options' => ['temperature' => $temperature, 'num_predict' => $maxTokens],
        ]);

        $ch = curl_init("{$this->ollamaUrl}/api/generate");
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $payload,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 60,
        ]);
        $response = curl_exec($ch);
        $err      = curl_error($ch);
        curl_close($ch);

        if ($err || !$response) return "Error al conectar con la IA.";
        $data = json_decode($response, true);
        return trim($data['response'] ?? 'Sin respuesta de la IA.');
    }

    private function getInstitutionInfo(): array {
        try {
            $stmt = $this->db->prepare("SELECT name, city, modality FROM institutions WHERE slug = :slug");
            $stmt->execute([':slug' => $this->slug]);
            return $stmt->fetch(PDO::FETCH_ASSOC) ?: ['name' => $this->slug, 'city' => '', 'modality' => ''];
        } catch (Exception $e) {
            return ['name' => $this->slug, 'city' => '', 'modality' => ''];
        }
    }

    private function getMonthlyMetrics(): array {
        $schema = $this->schema;
        $monthStart = date('Y-m-01');
        try {
            $this->db->exec("SET search_path TO {$schema}, public");

            $metrics = [];

            // Active students this month
            $r = $this->db->query("SELECT COUNT(DISTINCT student_id) as cnt FROM game_sessions WHERE completed_at >= '{$monthStart}'")->fetch();
            $metrics['active_students'] = (int)($r['cnt'] ?? 0);

            // Total sessions
            $r = $this->db->query("SELECT COUNT(*) as cnt FROM game_sessions WHERE completed_at >= '{$monthStart}'")->fetch();
            $metrics['total_sessions'] = (int)($r['cnt'] ?? 0);

            // Avg score
            $r = $this->db->query("SELECT ROUND(AVG(score::numeric/NULLIF(max_score,0)*100),1) as avg FROM game_sessions WHERE completed_at >= '{$monthStart}' AND max_score > 0")->fetch();
            $metrics['avg_score'] = (float)($r['avg'] ?? 0);

            // Students on streak
            $r = $this->db->query("SELECT COUNT(*) as cnt FROM student_stats WHERE streak_days >= 3")->fetch();
            $metrics['streak_students'] = (int)($r['cnt'] ?? 0);

            // At risk
            $r = $this->db->query("SELECT COUNT(*) as cnt FROM student_stats WHERE avg_score < 50 OR last_activity_at < NOW() - INTERVAL '5 days'")->fetch();
            $metrics['at_risk'] = (int)($r['cnt'] ?? 0);

        } catch (Exception $e) {
            $metrics = ['active_students'=>0,'total_sessions'=>0,'avg_score'=>0,'streak_students'=>0,'at_risk'=>0];
        }

        return $metrics;
    }

    private function getMonthlyAlerts(): string {
        try {
            $this->db->exec("SET search_path TO {$this->schema}, public");
            $stmt = $this->db->query("
                SELECT u.first_name, u.last_name, ss.avg_score, ss.last_activity_at
                FROM student_stats ss
                JOIN users u ON ss.student_id = u.id
                WHERE ss.avg_score < 40 OR ss.last_activity_at < NOW() - INTERVAL '7 days'
                LIMIT 5
            ");
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            if (empty($rows)) return "Sin alertas críticas este mes.";
            return implode("\n", array_map(fn($r) => "- {$r['first_name']} {$r['last_name']}: promedio {$r['avg_score']}%", $rows));
        } catch (Exception $e) {
            return "No se pudieron obtener alertas.";
        }
    }

    private function extractKeywords(string $text): array {
        // Simple keyword extraction: remove stop words, return unique tokens > 3 chars
        $stopWords = ['que', 'como', 'cual', 'cuando', 'donde', 'para', 'por', 'con', 'una', 'uno', 'los', 'las', 'del', 'son', 'hay', 'cuál', 'tiene', 'puede', 'está', 'este', 'esta'];
        $words     = preg_split('/\s+/', strtolower(preg_replace('/[^a-záéíóúüñ\s]/i', '', $text)));
        return array_unique(array_filter($words, fn($w) => strlen($w) > 3 && !in_array($w, $stopWords)));
    }

    private function logInteraction(string $userId, string $question, string $answer): void {
        try {
            $this->db->exec("SET search_path TO {$this->schema}, public");
            $stmt = $this->db->prepare("
                INSERT INTO logs_students (student_id, event_type, entity_type, data)
                VALUES (:uid, 'institution_rag_query', 'institution_agent', :data)
            ");
            $stmt->execute([
                ':uid'  => $userId,
                ':data' => json_encode(['question' => $question, 'answer' => substr($answer, 0, 500)]),
            ]);
        } catch (Exception $e) { /* non-fatal */ }
    }

    private function emailMonthlyReport(string $directorId, array $report): void {
        try {
            $this->db->exec("SET search_path TO {$this->schema}, public");
            $stmt = $this->db->prepare("SELECT email, first_name FROM users WHERE id = :id");
            $stmt->execute([':id' => $directorId]);
            $director = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$director) return;

            $emailJob = json_encode([
                'to'       => $director['email'],
                'template' => 'monthly_report',
                'data'     => [
                    'name'     => $director['first_name'],
                    'month'    => date('F Y'),
                    'report'   => $report['ai_analysis'],
                    'metrics'  => $report['metrics'],
                ],
            ]);
            $this->redis->lpush('educaai:email_queue', $emailJob);
        } catch (Exception $e) {
            error_log("emailMonthlyReport error: " . $e->getMessage());
        }
    }
}
