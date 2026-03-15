const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../services/db');
const { authenticate, authorize, requireInstitution } = require('../middleware/auth');
const { enqueueAIJob } = require('../services/redis');
const logger = require('../services/logger');

// GET /api/lessons?course_id=
router.get('/', authenticate, requireInstitution, async (req, res) => {
    const { course_id } = req.query;
    if (!course_id) return res.status(400).json({ error: 'course_id requerido' });

    let where = 'WHERE l.course_id = $1';
    const params = [course_id];

    // Students see only published lessons
    if (req.user.role === 'student') where += ' AND l.is_published = true';

    try {
        const { rows } = await query(`
            SELECT l.*,
                   CASE WHEN gs.student_id = $2 THEN true ELSE false END as completed_by_me,
                   COALESCE(gs.score, 0) as my_best_score
            FROM lessons l
            LEFT JOIN (
                SELECT DISTINCT ON (lesson_id) lesson_id, student_id, score
                FROM game_sessions WHERE student_id = $2 AND completed = true
                ORDER BY lesson_id, score DESC
            ) gs ON gs.lesson_id = l.id
            ${where}
            ORDER BY l.order_index
        `, [...params, req.user.sub], req.schema);
        res.json({ lessons: rows });
    } catch (err) {
        logger.error('list lessons:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/lessons
router.post('/', authenticate, requireInstitution,
    authorize('super_director', 'director', 'pedagogical_coordinator', 'teacher'), [
    body('course_id').isUUID(),
    body('title').trim().isLength({ min: 3 }),
    body('type').isIn(['video', 'text', 'game_3d', 'quiz', 'live'])
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { course_id, title, type, content = {}, duration_min = 12, order_index } = req.body;

    try {
        // Get next order_index if not provided
        let idx = order_index;
        if (idx === undefined) {
            const { rows } = await query(
                'SELECT COALESCE(MAX(order_index), -1) + 1 as next FROM lessons WHERE course_id = $1',
                [course_id], req.schema
            );
            idx = rows[0].next;
        }

        const { rows: [lesson] } = await query(`
            INSERT INTO lessons (course_id, title, type, content, duration_min, order_index)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [course_id, title, type, JSON.stringify(content), duration_min, idx], req.schema);

        // If game_3d type, enqueue AI to generate game config
        if (type === 'game_3d') {
            await enqueueAIJob(req.institutionSlug, 'generate_game_config', {
                lesson_id: lesson.id,
                title,
                course_id
            }, 6);
        }

        res.status(201).json({ lesson });
    } catch (err) {
        logger.error('create lesson:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/lessons/:id
router.get('/:id', authenticate, requireInstitution, async (req, res) => {
    try {
        const { rows } = await query(
            'SELECT * FROM lessons WHERE id = $1', [req.params.id], req.schema
        );
        if (!rows.length) return res.status(404).json({ error: 'Lección no encontrada' });
        res.json({ lesson: rows[0] });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// PATCH /api/lessons/:id
router.patch('/:id', authenticate, requireInstitution,
    authorize('super_director', 'director', 'pedagogical_coordinator', 'teacher'), async (req, res) => {
    const allowed = ['title', 'content', 'duration_min', 'order_index', 'is_published'];
    const updates = {};
    for (const k of allowed) if (req.body[k] !== undefined) updates[k] = req.body[k];
    if (!Object.keys(updates).length) return res.status(400).json({ error: 'Sin campos' });

    try {
        const sets = Object.keys(updates).map((k, i) => `${k} = $${i + 2}`).join(', ');
        await query(`UPDATE lessons SET ${sets}, updated_at = NOW() WHERE id = $1`,
            [req.params.id, ...Object.values(updates)], req.schema);
        res.json({ message: 'Lección actualizada' });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
