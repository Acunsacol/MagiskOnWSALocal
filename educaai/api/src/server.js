require('dotenv').config();
const express    = require('express');
const helmet     = require('helmet');
const cors       = require('cors');
const compression = require('compression');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');

const { initDB }    = require('./services/db');
const { initRedis } = require('./services/redis');
const { initMinio } = require('./services/minio');
const logger        = require('./services/logger');

const authRoutes        = require('./routes/auth');
const institutionRoutes = require('./routes/institutions');
const userRoutes        = require('./routes/users');
const courseRoutes      = require('./routes/courses');
const lessonRoutes      = require('./routes/lessons');
const gameRoutes        = require('./routes/games');
const logRoutes         = require('./routes/logs');
const aiRoutes          = require('./routes/ai');
const statsRoutes       = require('./routes/stats');
const adminRoutes       = require('./routes/admin');
const fileRoutes        = require('./routes/files');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Security ─────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
    origin: process.env.APP_URL || 'http://localhost:3000',
    credentials: true
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

// ── Global rate limit ─────────────────────────
app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes, intentá en 15 minutos.' }
}));

// ── Health check ──────────────────────────────
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// ── Routes ────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/admin',        adminRoutes);
app.use('/api/institutions', institutionRoutes);
app.use('/api/users',        userRoutes);
app.use('/api/courses',      courseRoutes);
app.use('/api/lessons',      lessonRoutes);
app.use('/api/games',        gameRoutes);
app.use('/api/logs',         logRoutes);
app.use('/api/ai',           aiRoutes);
app.use('/api/stats',        statsRoutes);
app.use('/api/files',        fileRoutes);

// ── 404 ───────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
});

// ── Error handler ─────────────────────────────
app.use((err, req, res, next) => {
    logger.error('Unhandled error:', err);
    const status = err.status || 500;
    res.status(status).json({
        error: status === 500 ? 'Error interno del servidor' : err.message
    });
});

// ── Startup ───────────────────────────────────
async function start() {
    try {
        await initDB();
        await initRedis();
        await initMinio();
        app.listen(PORT, () => {
            logger.info(`🚀 EDUCA.AI API running on port ${PORT}`);
        });
    } catch (err) {
        logger.error('Fatal startup error:', err);
        process.exit(1);
    }
}

start();
