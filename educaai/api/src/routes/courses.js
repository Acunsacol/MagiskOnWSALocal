const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../services/db');
const { authenticate, authorize, requireInstitution } = require('../middleware/auth');
const { enqueueAIJob } = require('../services/redis');
const logger = require('../services/logger');

// GET /api/courses
router.get('/', authenticate, requireInstitution, async (req, res) => {
    const { teacher_id, published } = req.query;
    let where = 'WHERE 1=1';
    const params = [];
    let idx = 1;

    // Students only see published courses they're enrolled in
    if (req.user.role === 'student') {
        where += ` AND c.id IN (SELECT course_id FROM enrollments WHERE student_id = $${idx++} AND status = 'active')`;
        params.push(req.user.sub);
    }
    if (teacher_id) { where += ` AND c.teacher_id = $${idx++}`; params.push(teacher_id); }
    if (published !== undefined) { where += ` AND c.is_published = $${idx++}`; params.push(published === 'true'); }

    try {
        const { rows } = await query(`
            SELECT c.*,
                   u.first_name || ' ' || u.last_name as teacher_name,
                   COUNT(DISTINCT e.student_id) as enrolled_count,
                   COUNT(DISTINCT l.id) as lesson_count
            FROM courses c
            LEFT JOIN users u ON c.teacher_id = u.id
            LEFT JOIN enrollments e ON e.course_id = c.id AND e.status = 'active'
            LEFT JOIN lessons l ON l.course_id = c.id AND l.is_published = true
            ${where}
            GROUP BY c.id, u.first_name, u.last_name
            ORDER BY c.created_at DESC
        `, params, req.schema);
        res.json({ courses: rows });
    } catch (err) {
        logger.error('list courses:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/courses
router.post('/', authenticate, requireInstitution,
    authorize('super_director', 'director', 'pedagogical_coordinator', 'teacher'), [
    body('title').trim().isLength({ min: 3 }),
    body('subject').optional().trim(),
    body('grade_level').optional().trim()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { title, description, subject, grade_level, cover_url } = req.body;
    const teacherId = req.user.role === 'teacher' ? req.user.sub : (req.body.teacher_id || req.user.sub);

    try {
        const { rows: [course] } = await query(`
            INSERT INTO courses (title, description, subject, grade_level, teacher_id, cover_url)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [title, description || null, subject || null, grade_level || null, teacherId, cover_url || null],
        req.schema);

        // Enqueue AI to generate initial curriculum suggestions
        await enqueueAIJob(req.institutionSlug, 'generate_curriculum_suggestions', {
            course_id: course.id,
            title,
            subject,
            grade_level
        }, 4);

        res.status(201).json({ course });
    } catch (err) {
        logger.error('create course:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/courses/:id
router.get('/:id', authenticate, requireInstitution, async (req, res) => {
    try {
        const { rows } = await query(`
            SELECT c.*, u.first_name || ' ' || u.last_name as teacher_name
            FROM courses c LEFT JOIN users u ON c.teacher_id = u.id
            WHERE c.id = $1
        `, [req.params.id], req.schema);
        if (!rows.length) return res.status(404).json({ error: 'Curso no encontrado' });
        res.json({ course: rows[0] });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/courses/:id/enroll — enroll student
router.post('/:id/enroll', authenticate, requireInstitution,
    authorize('super_director', 'director', 'academic_secretary', 'teacher'), async (req, res) => {
    const { student_ids } = req.body;
    if (!Array.isArray(student_ids) || !student_ids.length) {
        return res.status(400).json({ error: 'student_ids requerido' });
    }

    try {
        for (const sid of student_ids) {
            await query(`
                INSERT INTO enrollments (course_id, student_id)
                VALUES ($1, $2)
                ON CONFLICT (course_id, student_id) DO UPDATE SET status = 'active'
            `, [req.params.id, sid], req.schema);
        }
        res.json({ message: `${student_ids.length} alumno(s) inscriptos` });
    } catch (err) {
        logger.error('enroll:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// PATCH /api/courses/:id/publish
router.patch('/:id/publish', authenticate, requireInstitution,
    authorize('super_director', 'director', 'pedagogical_coordinator', 'teacher'), async (req, res) => {
    try {
        await query('UPDATE courses SET is_published = $2, updated_at = NOW() WHERE id = $1',
            [req.params.id, req.body.published !== false], req.schema);
        res.json({ message: 'Curso actualizado' });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
