const { Pool } = require('pg');
const logger   = require('./logger');

let pool;

async function initDB() {
    pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
    });

    const client = await pool.connect();
    try {
        await client.query('SELECT 1');
        logger.info('✅ PostgreSQL connected');
    } finally {
        client.release();
    }

    return pool;
}

function getPool() {
    if (!pool) throw new Error('DB not initialized — call initDB() first');
    return pool;
}

async function query(text, params, schema) {
    const client = await getPool().connect();
    try {
        if (schema) {
            await client.query(`SET search_path TO ${schema}, public`);
        }
        return await client.query(text, params);
    } finally {
        client.release();
    }
}

async function transaction(callback, schema) {
    const client = await getPool().connect();
    try {
        await client.query('BEGIN');
        if (schema) {
            await client.query(`SET search_path TO ${schema}, public`);
        }
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

// Get tenant schema name from institution slug
function tenantSchema(slug) {
    return `inst_${slug.replace(/-/g, '_')}`;
}

module.exports = { initDB, getPool, query, transaction, tenantSchema };
