const router = require('express').Router();
const { query } = require('../services/db');
const { authenticate, requireInstitution } = require('../middleware/auth');
const { enqueueAIJob } = require('../services/redis');
const logger = require('../services/logger');

// POST /api/games/start — Start a game session
router.post('/start', authenticate, requireInstitution, async (req, res) => {
    const { lesson_id, game_type = 'runner_3d' } = req.body;
    if (!lesson_id) return res.status(400).json({ error: 'lesson_id requerido' });

    try {
        const { rows: [session] } = await query(`
            INSERT INTO game_sessions (lesson_id, student_id, game_type)
            VALUES ($1, $2, $3)
            RETURNING *
        `, [lesson_id, req.user.sub, game_type], req.schema);

        // Log event
        await query(`
            INSERT INTO logs_students (student_id, event_type, entity_type, entity_id, data)
            VALUES ($1, 'game_started', 'lesson', $2, $3)
        `, [req.user.sub, lesson_id, JSON.stringify({ session_id: session.id, game_type })], req.schema);

        res.status(201).json({ session });
    } catch (err) {
        logger.error('start game:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/games/:sessionId/complete — Complete game session
router.post('/:sessionId/complete', authenticate, requireInstitution, async (req, res) => {
    const { score, max_score = 100, duration_sec, answers = [] } = req.body;

    try {
        const { rows: [session] } = await query(`
            UPDATE game_sessions
            SET score = $2, max_score = $3, duration_sec = $4, answers = $5,
                completed = true, completed_at = NOW()
            WHERE id = $1 AND student_id = $6
            RETURNING *
        `, [req.params.sessionId, score, max_score, duration_sec,
            JSON.stringify(answers), req.user.sub], req.schema);

        if (!session) return res.status(404).json({ error: 'Sesión no encontrada' });

        const percentage = max_score > 0 ? Math.round((score / max_score) * 100) : 0;

        // Update student stats
        await query(`
            INSERT INTO student_stats (student_id, total_sessions, total_game_time_sec, avg_score, last_activity_at)
            VALUES ($1, 1, $2, $3, NOW())
            ON CONFLICT (student_id) DO UPDATE SET
                total_sessions      = student_stats.total_sessions + 1,
                total_game_time_sec = student_stats.total_game_time_sec + $2,
                avg_score           = (student_stats.avg_score * student_stats.total_sessions + $3) / (student_stats.total_sessions + 1),
                last_activity_at    = NOW(),
                updated_at          = NOW()
        `, [req.user.sub, duration_sec, percentage], req.schema);

        // Auto-log to bitácora
        await query(`
            INSERT INTO logs_students (student_id, event_type, entity_type, entity_id, data)
            VALUES ($1, 'game_completed', 'game_session', $2, $3)
        `, [req.user.sub, session.id, JSON.stringify({
            score, max_score, percentage, duration_sec, lesson_id: session.lesson_id
        })], req.schema);

        // Enqueue AI analysis of performance
        await enqueueAIJob(req.institutionSlug, 'analyze_game_performance', {
            student_id: req.user.sub,
            session_id: session.id,
            lesson_id: session.lesson_id,
            score, max_score, percentage, answers
        }, percentage < 50 ? 9 : 5); // High priority if score < 50%

        // Achievement check
        const achievements = [];
        if (percentage >= 90) achievements.push('perfect_score');
        if (percentage >= 70) achievements.push('passed');

        res.json({ session, percentage, achievements });
    } catch (err) {
        logger.error('complete game:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/games/history — Student's game history
router.get('/history', authenticate, requireInstitution, async (req, res) => {
    const studentId = req.query.student_id || req.user.sub;

    // Only admins/teachers can view other students' history
    if (studentId !== req.user.sub && !['super_director', 'director', 'teacher'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Sin permisos' });
    }

    try {
        const { rows } = await query(`
            SELECT gs.*, l.title as lesson_title, l.type as lesson_type
            FROM game_sessions gs
            LEFT JOIN lessons l ON l.id = gs.lesson_id
            WHERE gs.student_id = $1
            ORDER BY gs.started_at DESC
            LIMIT 100
        `, [studentId], req.schema);
        res.json({ sessions: rows });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/games/leaderboard/:lessonId
router.get('/leaderboard/:lessonId', authenticate, requireInstitution, async (req, res) => {
    try {
        const { rows } = await query(`
            SELECT u.first_name, u.last_name, u.avatar_url,
                   MAX(gs.score) as best_score,
                   COUNT(*) as attempts,
                   MIN(gs.duration_sec) as best_time
            FROM game_sessions gs
            JOIN users u ON u.id = gs.student_id
            WHERE gs.lesson_id = $1 AND gs.completed = true
            GROUP BY u.id, u.first_name, u.last_name, u.avatar_url
            ORDER BY best_score DESC, best_time ASC
            LIMIT 20
        `, [req.params.lessonId], req.schema);
        res.json({ leaderboard: rows });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
