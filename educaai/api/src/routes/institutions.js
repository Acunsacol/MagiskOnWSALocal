const router   = require('express').Router();
const slugify  = require('slugify');
const bcrypt   = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { query, transaction, tenantSchema } = require('../services/db');
const { authenticate, superAdminOnly, authorize } = require('../middleware/auth');
const { enqueueEmail } = require('../services/redis');
const logger = require('../services/logger');

// GET /api/institutions — list all (super admin)
router.get('/', authenticate, superAdminOnly, async (req, res) => {
    try {
        const { rows } = await query(`
            SELECT i.*, p.display_name as plan_name,
                   sa.name as created_by_name
            FROM public.institutions i
            LEFT JOIN public.plans p ON i.plan_id = p.id
            LEFT JOIN public.super_admins sa ON i.created_by = sa.id
            ORDER BY i.created_at DESC
        `);
        res.json({ institutions: rows });
    } catch (err) {
        logger.error('list institutions:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/institutions — create new institution (super admin)
router.post('/', authenticate, superAdminOnly, [
    body('name').trim().isLength({ min: 3, max: 255 }),
    body('modality').isIn(['physical', 'virtual', 'hybrid']),
    body('director_email').isEmail().normalizeEmail(),
    body('director_name').trim().notEmpty(),
    body('director_password').isLength({ min: 8 }),
    body('plan').optional().isIn(['trial', 'starter', 'professional', 'enterprise'])
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const {
        name, modality, director_email, director_name, director_password,
        plan = 'trial', country = 'AR', timezone = 'America/Argentina/Buenos_Aires',
        primary_color, secondary_color
    } = req.body;

    const slug = slugify(name, { lower: true, strict: true, locale: 'es' });

    try {
        // Check slug uniqueness
        const { rows: existing } = await query(
            'SELECT id FROM public.institutions WHERE slug = $1', [slug]
        );
        if (existing.length) {
            return res.status(409).json({ error: 'Ya existe una institución con ese nombre' });
        }

        const { rows: plans } = await query(
            "SELECT id FROM public.plans WHERE name = $1", [plan]
        );
        const planId = plans[0]?.id;

        // Modules by modality
        const modules = {
            physical: modality === 'physical' || modality === 'hybrid',
            virtual: modality === 'virtual' || modality === 'hybrid',
            transport: modality === 'physical',
            streaming: modality === 'virtual' || modality === 'hybrid',
            access_control: modality === 'physical',
            maintenance: modality === 'physical',
            ai_agents: true,
            games_3d: true
        };

        const trialEndsAt = new Date();
        trialEndsAt.setDate(trialEndsAt.getDate() + 30);

        await transaction(async (client) => {
            // 1. Insert institution in public schema
            const { rows: [inst] } = await client.query(`
                INSERT INTO public.institutions
                    (slug, name, modality, plan_id, country, timezone, modules,
                     trial_ends_at, primary_color, secondary_color, created_by)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                RETURNING *
            `, [slug, name, modality, planId, country, timezone,
                JSON.stringify(modules), trialEndsAt,
                primary_color || '#3B82F6', secondary_color || '#10B981',
                req.user.sub]);

            // 2. Create tenant schema via stored procedure
            await client.query('SELECT public.create_institution_schema($1)', [slug]);

            // 3. Create super_director user in tenant schema
            const schema = tenantSchema(slug);
            await client.query(`SET search_path TO ${schema}, public`);

            const hashedPwd = await bcrypt.hash(director_password, 12);
            const [firstName, ...rest] = director_name.split(' ');
            const lastName = rest.join(' ') || '-';

            await client.query(`
                INSERT INTO users (email, password, role, first_name, last_name)
                VALUES ($1, $2, 'super_director', $3, $4)
            `, [director_email, hashedPwd, firstName, lastName]);

            return inst;
        });

        // Send welcome email to director
        await enqueueEmail(
            director_email,
            `Bienvenido a EDUCA.AI — ${name}`,
            null,
            {
                template: 'welcome_director',
                institution_name: name,
                director_name,
                login_url: `${process.env.APP_URL}/login?institution=${slug}`,
                email: director_email,
                password: director_password
            }
        );

        logger.info(`Institution created: ${slug}`);
        res.status(201).json({
            message: 'Institución creada exitosamente',
            slug,
            login_url: `${process.env.APP_URL}/login?institution=${slug}`
        });
    } catch (err) {
        logger.error('create institution:', err);
        res.status(500).json({ error: 'Error al crear la institución' });
    }
});

// GET /api/institutions/:slug — get institution details
router.get('/:slug', authenticate, async (req, res) => {
    const { slug } = req.params;

    if (req.user.role !== 'super_admin' && req.user.institution_slug !== slug) {
        return res.status(403).json({ error: 'Sin acceso' });
    }

    try {
        const { rows } = await query(
            `SELECT i.*, p.display_name as plan_name, p.features as plan_features,
                    p.max_students, p.max_teachers
             FROM public.institutions i
             LEFT JOIN public.plans p ON i.plan_id = p.id
             WHERE i.slug = $1`, [slug]
        );
        if (!rows.length) return res.status(404).json({ error: 'Institución no encontrada' });

        // Get stats from tenant schema
        const schema = tenantSchema(slug);
        const statsResult = await query(`
            SELECT
                (SELECT COUNT(*) FROM users WHERE role = 'student') as students,
                (SELECT COUNT(*) FROM users WHERE role = 'teacher') as teachers,
                (SELECT COUNT(*) FROM courses) as courses
        `, [], schema).catch(() => ({ rows: [{ students: 0, teachers: 0, courses: 0 }] }));

        res.json({ institution: rows[0], stats: statsResult.rows[0] });
    } catch (err) {
        logger.error('get institution:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// PATCH /api/institutions/:slug — update institution
router.patch('/:slug', authenticate, async (req, res) => {
    const { slug } = req.params;
    const allowed = ['name', 'primary_color', 'secondary_color', 'logo_url', 'ai_config'];

    if (req.user.role !== 'super_admin' &&
        (req.user.institution_slug !== slug || !['super_director', 'director', 'it_admin'].includes(req.user.role))) {
        return res.status(403).json({ error: 'Sin permisos' });
    }

    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (!Object.keys(updates).length) return res.status(400).json({ error: 'Sin campos para actualizar' });

    try {
        const sets = Object.keys(updates).map((k, i) => `${k} = $${i + 2}`).join(', ');
        await query(
            `UPDATE public.institutions SET ${sets}, updated_at = NOW() WHERE slug = $1`,
            [slug, ...Object.values(updates)]
        );
        res.json({ message: 'Institución actualizada' });
    } catch (err) {
        logger.error('update institution:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
