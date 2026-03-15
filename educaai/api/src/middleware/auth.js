const jwt    = require('jsonwebtoken');
const { query, tenantSchema } = require('../services/db');

// Verify JWT and attach user to req
async function authenticate(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token requerido' });
    }

    const token = header.slice(7);
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;

        // If tenant user, verify still active
        if (decoded.institution_slug) {
            const schema = tenantSchema(decoded.institution_slug);
            const { rows } = await query(
                'SELECT id, status, role FROM users WHERE id = $1',
                [decoded.sub],
                schema
            );
            if (!rows.length || rows[0].status !== 'active') {
                return res.status(401).json({ error: 'Usuario inactivo o no encontrado' });
            }
        }

        next();
    } catch (err) {
        return res.status(401).json({ error: 'Token inválido o expirado' });
    }
}

// Role-based authorization
function authorize(...roles) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ error: 'No autenticado' });
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Sin permisos para esta acción' });
        }
        next();
    };
}

// Super admin only
function superAdminOnly(req, res, next) {
    if (!req.user || req.user.role !== 'super_admin') {
        return res.status(403).json({ error: 'Solo para super administradores' });
    }
    next();
}

// Attach institution context to request
function requireInstitution(req, res, next) {
    const slug = req.headers['x-institution'] || req.params.institutionSlug;
    if (!slug) return res.status(400).json({ error: 'Institución no especificada' });

    if (req.user.institution_slug && req.user.institution_slug !== slug) {
        return res.status(403).json({ error: 'Sin acceso a esta institución' });
    }

    req.institutionSlug = slug;
    req.schema = tenantSchema(slug);
    next();
}

module.exports = { authenticate, authorize, superAdminOnly, requireInstitution };
