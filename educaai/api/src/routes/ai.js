const router = require('express').Router();
const axios  = require('axios');
const { query } = require('../services/db');
const { authenticate, requireInstitution } = require('../middleware/auth');
const { enqueueAIJob } = require('../services/redis');
const logger = require('../services/logger');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const MODEL      = process.env.OLLAMA_MODEL || 'llama3.2:3b';

// POST /api/ai/chat — Direct chat with institutional AI assistant
// Accepts: { message: string } OR { messages: [{role, content}] }
router.post('/chat', authenticate, requireInstitution, async (req, res) => {
    const { message, messages, context = {} } = req.body;

    const systemPrompt = buildSystemPrompt(req.user.role, req.institutionSlug, context);

    let prompt;
    if (messages && Array.isArray(messages)) {
        // Build prompt from conversation history
        const history = messages.map(m => `${m.role === 'user' ? 'Usuario' : 'Asistente'}: ${m.content}`).join('\n');
        prompt = `${systemPrompt}\n\n${history}\nAsistente:`;
    } else if (message) {
        prompt = `${systemPrompt}\n\nUsuario: ${message}\nAsistente:`;
    } else {
        return res.status(400).json({ error: 'message o messages requerido' });
    }

    const lastUserMsg = messages ? messages.filter(m => m.role === 'user').pop()?.content : message;

    try {
        const response = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: MODEL,
            prompt,
            stream: false,
            options: { temperature: 0.7, num_predict: 512 }
        }, { timeout: 30000 });

        const answer = response.data.response?.trim() || 'No pude generar una respuesta.';

        // Log interaction
        if (req.user.role === 'student') {
            await query(`
                INSERT INTO logs_students (student_id, event_type, entity_type, data)
                VALUES ($1, 'ai_chat', 'ai_assistant', $2)
            `, [req.user.sub, JSON.stringify({ message: lastUserMsg, response: answer })], req.schema);
        }

        res.json({ message: answer, response: answer, model: MODEL });
    } catch (err) {
        logger.error('AI chat error:', err.message);
        res.status(503).json({ error: 'Servicio de IA temporalmente no disponible' });
    }
});

// POST /api/ai/generate-plan — Generate teaching plan for a topic
router.post('/generate-plan', authenticate, requireInstitution, async (req, res) => {
    const { topic, grade_level, subject, num_lessons = 5 } = req.body;
    if (!topic) return res.status(400).json({ error: 'topic requerido' });

    const prompt = `Eres un experto en diseño curricular y neurociencia educativa.
Genera una planificación de ${num_lessons} clases para enseñar el tema: "${topic}".
Materia: ${subject || 'no especificada'}, Nivel: ${grade_level || 'no especificado'}.

Para cada clase incluye:
1. Objetivo de aprendizaje (basado en taxonomía de Bloom)
2. Contenido clave (máximo 3 conceptos, respetando la carga cognitiva)
3. Actividad principal (duración máx 12 min)
4. Tipo de juego 3D sugerido (runner/puzzle/battle_royale/simulator/open_world)
5. Indicador de evaluación

Formato: JSON válido con array "lessons".`;

    try {
        const response = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: MODEL,
            prompt,
            stream: false,
            options: { temperature: 0.6, num_predict: 1500 }
        }, { timeout: 60000 });

        let plan = response.data.response?.trim() || '{}';
        // Try to extract JSON from response
        const jsonMatch = plan.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (jsonMatch) {
            try { plan = JSON.parse(jsonMatch[0]); } catch { plan = { raw: plan }; }
        } else {
            plan = { raw: plan };
        }

        res.json({ plan, model: MODEL });
    } catch (err) {
        logger.error('AI generate-plan error:', err.message);
        res.status(503).json({ error: 'Servicio de IA no disponible' });
    }
});

// POST /api/ai/analyze-student — Request AI analysis of a student
router.post('/analyze-student', authenticate, requireInstitution, async (req, res) => {
    const { student_id } = req.body;
    if (!student_id) return res.status(400).json({ error: 'student_id requerido' });

    try {
        const jobId = await enqueueAIJob(req.institutionSlug, 'analyze_student_full', {
            student_id,
            requested_by: req.user.sub
        }, 7);

        res.json({ message: 'Análisis encolado. Estará disponible en la bitácora en minutos.', job: jobId });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/ai/queue-status — Check AI queue size
router.get('/queue-status', authenticate, requireInstitution, async (req, res) => {
    try {
        const { rows } = await query(`
            SELECT status, COUNT(*) as count
            FROM ai_queue GROUP BY status
        `, [], req.schema);
        res.json({ queue: rows });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

function buildSystemPrompt(role, institutionSlug, context) {
    const basePrompt = `Sos el asistente educativo de EDUCA.AI para la institución ${institutionSlug}.
Respondés siempre en español argentino, de forma concisa y precisa.
Tu rol es asistir en el ámbito educativo.`;

    const rolePrompts = {
        student: `${basePrompt} Estás hablando con un alumno. Sé motivador, claro y pedagógico.`,
        teacher: `${basePrompt} Estás hablando con un docente. Proporcioná recursos pedagógicos y técnicas didácticas.`,
        director: `${basePrompt} Estás hablando con el director. Proporcioná información de gestión y métricas.`,
        parent: `${basePrompt} Estás hablando con un padre/tutor. Sé claro sobre el progreso del alumno.`,
    };

    return rolePrompts[role] || basePrompt;
}

module.exports = router;
