const router  = require('express').Router();
const { query, tenantSchema } = require('../services/db');
const { authenticate, authorize, requireInstitution } = require('../middleware/auth');
const { cacheSet, cacheGet } = require('../services/redis');
const logger = require('../services/logger');

// GET /api/stats/director — Director dashboard metrics
router.get('/director', authenticate, requireInstitution,
  authorize('super_director','director','pedagogical_coordinator'), async (req, res) => {

  const cacheKey = `stats:director:${req.institutionSlug}`;
  const cached   = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  try {
    const [
      overview,
      gamesByDay,
      topStudents,
      atRiskStudents,
      subjectPerformance,
      recentActivity,
      weeklyEngagement
    ] = await Promise.all([
      // Overview counts
      query(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE role = 'student' AND status = 'active') as total_students,
          (SELECT COUNT(*) FROM users WHERE role = 'teacher' AND status = 'active') as total_teachers,
          (SELECT COUNT(*) FROM courses WHERE is_published = true) as total_courses,
          (SELECT COUNT(*) FROM game_sessions WHERE completed = true) as total_sessions,
          (SELECT COALESCE(AVG(score::float / NULLIF(max_score,0) * 100), 0) FROM game_sessions WHERE completed = true) as avg_score,
          (SELECT COUNT(*) FROM student_stats WHERE streak_days >= 3) as students_on_streak,
          (SELECT COUNT(*) FROM student_stats WHERE last_activity_at < NOW() - INTERVAL '7 days' OR last_activity_at IS NULL) as inactive_students
      `, [], req.schema),

      // Game sessions by day (last 14 days)
      query(`
        SELECT DATE(started_at) as date, COUNT(*) as sessions,
               AVG(score::float / NULLIF(max_score,0) * 100) as avg_score
        FROM game_sessions
        WHERE started_at >= NOW() - INTERVAL '14 days'
        GROUP BY DATE(started_at)
        ORDER BY date
      `, [], req.schema),

      // Top performing students
      query(`
        SELECT u.first_name, u.last_name, u.avatar_url,
               ss.avg_score, ss.total_sessions, ss.streak_days
        FROM student_stats ss
        JOIN users u ON u.id = ss.student_id
        WHERE u.status = 'active'
        ORDER BY ss.avg_score DESC, ss.total_sessions DESC
        LIMIT 8
      `, [], req.schema),

      // At-risk students (low score OR inactive)
      query(`
        SELECT u.first_name, u.last_name, u.id,
               ss.avg_score, ss.last_activity_at, ss.ai_profile
        FROM student_stats ss
        JOIN users u ON u.id = ss.student_id
        WHERE u.status = 'active'
          AND (ss.avg_score < 50 OR ss.last_activity_at < NOW() - INTERVAL '5 days' OR ss.last_activity_at IS NULL)
        ORDER BY ss.last_activity_at NULLS FIRST
        LIMIT 6
      `, [], req.schema),

      // Performance by subject
      query(`
        SELECT c.subject,
               COUNT(DISTINCT gs.id) as sessions,
               AVG(gs.score::float / NULLIF(gs.max_score,0) * 100) as avg_score
        FROM game_sessions gs
        JOIN lessons l ON l.id = gs.lesson_id
        JOIN courses c ON c.id = l.course_id
        WHERE gs.completed = true AND c.subject IS NOT NULL
        GROUP BY c.subject
        ORDER BY avg_score DESC
      `, [], req.schema),

      // Recent activity log
      query(`
        SELECT ls.event_type, ls.ai_summary, ls.created_at,
               u.first_name, u.last_name
        FROM logs_students ls
        JOIN users u ON u.id = ls.student_id
        ORDER BY ls.created_at DESC LIMIT 20
      `, [], req.schema),

      // Weekly engagement (sessions per day of week, last 4 weeks)
      query(`
        SELECT EXTRACT(DOW FROM started_at) as dow,
               COUNT(*) as sessions
        FROM game_sessions
        WHERE started_at >= NOW() - INTERVAL '28 days'
        GROUP BY dow ORDER BY dow
      `, [], req.schema),
    ]);

    const result = {
      overview: overview.rows[0],
      games_by_day: gamesByDay.rows,
      top_students: topStudents.rows,
      at_risk_students: atRiskStudents.rows,
      subject_performance: subjectPerformance.rows,
      recent_activity: recentActivity.rows,
      weekly_engagement: weeklyEngagement.rows,
      generated_at: new Date().toISOString()
    };

    await cacheSet(cacheKey, result, 300); // Cache 5 min
    res.json(result);
  } catch (err) {
    logger.error('director stats:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// GET /api/stats/teacher — Teacher's group metrics
router.get('/teacher', authenticate, requireInstitution, authorize('teacher','super_director','director'), async (req, res) => {
  const teacherId = req.query.teacher_id || req.user.sub;
  try {
    const [courses, studentPerf, recentGames] = await Promise.all([
      query(`
        SELECT c.id, c.title, c.subject,
               COUNT(DISTINCT e.student_id) as enrolled,
               COUNT(DISTINCT l.id) as lessons,
               AVG(gs.score::float / NULLIF(gs.max_score,0) * 100) as avg_score
        FROM courses c
        LEFT JOIN enrollments e ON e.course_id = c.id
        LEFT JOIN lessons l ON l.course_id = c.id
        LEFT JOIN game_sessions gs ON gs.lesson_id = l.id AND gs.completed = true
        WHERE c.teacher_id = ?
        GROUP BY c.id, c.title, c.subject
      `.replace('?', `$1`), [teacherId], req.schema),

      query(`
        SELECT u.first_name, u.last_name, u.id as student_id,
               ss.avg_score, ss.streak_days, ss.last_activity_at, ss.ai_profile
        FROM enrollments e
        JOIN users u ON u.id = e.student_id
        LEFT JOIN student_stats ss ON ss.student_id = u.id
        JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = $1 AND e.status = 'active'
        ORDER BY ss.avg_score DESC NULLS LAST
      `, [teacherId], req.schema),

      query(`
        SELECT gs.score, gs.max_score, gs.completed_at,
               u.first_name, l.title as lesson_title
        FROM game_sessions gs
        JOIN users u ON u.id = gs.student_id
        JOIN lessons l ON l.id = gs.lesson_id
        JOIN courses c ON c.id = l.course_id
        WHERE c.teacher_id = $1 AND gs.completed = true
        ORDER BY gs.completed_at DESC LIMIT 15
      `, [teacherId], req.schema),
    ]);

    res.json({
      courses: courses.rows,
      students: studentPerf.rows,
      recent_games: recentGames.rows
    });
  } catch (err) {
    logger.error('teacher stats:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// GET /api/stats/student/:id — Student's own stats
router.get('/student/:id', authenticate, requireInstitution, async (req, res) => {
  const sid = req.params.id;
  if (req.user.sub !== sid && !['super_director','director','teacher','pedagogical_coordinator'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Sin permisos' });
  }

  try {
    const [stats, history, perCourse] = await Promise.all([
      query('SELECT * FROM student_stats WHERE student_id = $1', [sid], req.schema),
      query(`
        SELECT gs.score, gs.max_score, gs.duration_sec, gs.started_at,
               l.title, l.type, c.subject
        FROM game_sessions gs
        JOIN lessons l ON l.id = gs.lesson_id
        JOIN courses c ON c.id = l.course_id
        WHERE gs.student_id = $1 AND gs.completed = true
        ORDER BY gs.started_at DESC LIMIT 30
      `, [sid], req.schema),
      query(`
        SELECT c.title, c.subject, e.progress,
               COUNT(gs.id) as sessions,
               AVG(gs.score::float / NULLIF(gs.max_score,0) * 100) as avg_score
        FROM enrollments e
        JOIN courses c ON c.id = e.course_id
        LEFT JOIN lessons l ON l.course_id = c.id
        LEFT JOIN game_sessions gs ON gs.lesson_id = l.id AND gs.student_id = $1
        WHERE e.student_id = $1
        GROUP BY c.id, c.title, c.subject, e.progress
      `, [sid], req.schema),
    ]);

    res.json({
      stats: stats.rows[0] || {},
      history: history.rows,
      per_course: perCourse.rows
    });
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// POST /api/stats/file — Upload file (documents, avatars)
router.post('/upload', authenticate, requireInstitution, async (req, res) => {
  res.json({ message: 'Upload endpoint — configure multer + MinIO en producción' });
});

module.exports = router;
