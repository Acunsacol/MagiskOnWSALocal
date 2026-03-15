const router  = require('express').Router();
const multer  = require('multer');
const crypto  = require('crypto');
const path    = require('path');
const { query } = require('../services/db');
const { authenticate, requireInstitution } = require('../middleware/auth');
const { uploadFile, getPresignedUrl, getMinio } = require('../services/minio');
const { enqueueAIJob } = require('../services/redis');
const logger  = require('../services/logger');

// Multer in-memory storage — files held in buffer before MinIO upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter: (req, file, cb) => {
    const allowed = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'video/mp4', 'video/webm',
      'text/plain', 'text/html',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Tipo de archivo no permitido: ${file.mimetype}`));
    }
  },
});

const BUCKET_MAP = {
  avatar:   'educaai-avatars',
  asset:    'educaai-assets',
  game:     'educaai-games',
  document: 'educaai-documents',
};

// POST /api/files/upload — Upload a file to MinIO
router.post('/upload', authenticate, requireInstitution, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No se recibió archivo' });

  const { type = 'document', title, is_public = 'false', tags = '' } = req.body;
  const bucket   = BUCKET_MAP[type] || 'educaai-documents';
  const ext      = path.extname(req.file.originalname) || '';
  const objectId = `${req.institutionSlug}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

  try {
    await uploadFile(bucket, objectId, req.file.buffer, req.file.mimetype);

    // Persist metadata in DB
    const { rows } = await query(`
      INSERT INTO files
        (title, file_type, bucket, object_key, size_bytes, mime_type, is_public, tags, uploaded_by)
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8::text[], $9)
      RETURNING id, title, bucket, object_key, created_at
    `, [
      title || req.file.originalname,
      type,
      bucket,
      objectId,
      req.file.size,
      req.file.mimetype,
      is_public === 'true',
      tags ? tags.split(',').map(t => t.trim()) : [],
      req.user.sub,
    ], req.schema);

    const file = rows[0];

    // Enqueue RAG indexing for documents
    if (type === 'document') {
      const textContent = req.file.mimetype === 'text/plain'
        ? req.file.buffer.toString('utf8').slice(0, 5000)
        : `Documento: ${title || req.file.originalname}`;

      await enqueueAIJob(req.institutionSlug, 'index_document', {
        file_id: file.id,
        title:   file.title,
        content: textContent,
      }, 3);
    }

    logger.info(`File uploaded: ${objectId} (${bucket})`);
    res.json({ file, path: `/${bucket}/${objectId}` });
  } catch (err) {
    logger.error('File upload error:', err.message);
    res.status(500).json({ error: 'Error al subir archivo: ' + err.message });
  }
});

// GET /api/files — List files for institution
router.get('/', authenticate, requireInstitution, async (req, res) => {
  const { type, limit = 50, offset = 0, search } = req.query;
  try {
    let whereClause = 'WHERE 1=1';
    const params    = [];
    let idx         = 1;

    if (type) { whereClause += ` AND file_type = $${idx++}`; params.push(type); }
    if (search) {
      whereClause += ` AND (LOWER(title) LIKE $${idx} OR $${idx} = ANY(tags))`;
      params.push(`%${search.toLowerCase()}%`);
      idx++;
    }

    const { rows } = await query(`
      SELECT f.*, u.first_name || ' ' || u.last_name AS uploader_name
      FROM files f
      LEFT JOIN users u ON f.uploaded_by = u.id
      ${whereClause}
      ORDER BY f.created_at DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `, [...params, parseInt(limit), parseInt(offset)], req.schema);

    const countRes = await query(`SELECT COUNT(*) FROM files ${whereClause}`, params, req.schema);
    res.json({ files: rows, total: parseInt(countRes.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// GET /api/files/:id/url — Get presigned download URL
router.get('/:id/url', authenticate, requireInstitution, async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT bucket, object_key, is_public FROM files WHERE id = $1',
      [req.params.id], req.schema
    );
    if (!rows.length) return res.status(404).json({ error: 'Archivo no encontrado' });

    const file = rows[0];
    const url  = await getPresignedUrl(file.bucket, file.object_key, 3600);
    res.json({ url, expires_in: 3600 });
  } catch (err) {
    res.status(500).json({ error: 'Error al generar URL' });
  }
});

// DELETE /api/files/:id — Delete file (admin/teacher only)
router.delete('/:id', authenticate, requireInstitution, async (req, res) => {
  const allowedRoles = ['super_director', 'director', 'teacher', 'it_admin'];
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Sin permisos' });
  }

  try {
    const { rows } = await query(
      'SELECT bucket, object_key FROM files WHERE id = $1',
      [req.params.id], req.schema
    );
    if (!rows.length) return res.status(404).json({ error: 'Archivo no encontrado' });

    const { bucket, object_key } = rows[0];

    // Delete from MinIO
    await getMinio().removeObject(bucket, object_key);

    // Delete from DB
    await query('DELETE FROM files WHERE id = $1', [req.params.id], req.schema);

    res.json({ success: true });
  } catch (err) {
    logger.error('File delete error:', err.message);
    res.status(500).json({ error: 'Error al eliminar archivo' });
  }
});

// Multer error handler
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Archivo demasiado grande (máx 50 MB)' });
    }
  }
  next(err);
});

module.exports = router;
