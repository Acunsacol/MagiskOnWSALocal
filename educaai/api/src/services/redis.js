const Redis  = require('ioredis');
const logger = require('./logger');

let client;

async function initRedis() {
    client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
        maxRetriesPerRequest: 3,
        retryStrategy: (times) => Math.min(times * 100, 3000),
        enableReadyCheck: true,
    });

    await new Promise((resolve, reject) => {
        client.once('ready', () => {
            logger.info('✅ Redis connected');
            resolve();
        });
        client.once('error', reject);
    });

    return client;
}

function getRedis() {
    if (!client) throw new Error('Redis not initialized — call initRedis() first');
    return client;
}

// Push job to AI queue
async function enqueueAIJob(institutionSlug, jobType, payload, priority = 5) {
    const job = {
        institution_slug: institutionSlug,
        job_type: jobType,
        payload,
        priority,
        created_at: new Date().toISOString()
    };
    await getRedis().rpush('educaai:ai_queue', JSON.stringify(job));
    return job;
}

// Push email job
async function enqueueEmail(to, subject, body, templateData = {}) {
    const job = { to, subject, body, templateData, created_at: new Date().toISOString() };
    await getRedis().rpush('educaai:email_queue', JSON.stringify(job));
    return job;
}

// Cache helpers
async function cacheSet(key, value, ttlSeconds = 300) {
    await getRedis().setex(`educaai:${key}`, ttlSeconds, JSON.stringify(value));
}

async function cacheGet(key) {
    const val = await getRedis().get(`educaai:${key}`);
    return val ? JSON.parse(val) : null;
}

async function cacheDel(key) {
    await getRedis().del(`educaai:${key}`);
}

module.exports = { initRedis, getRedis, enqueueAIJob, enqueueEmail, cacheSet, cacheGet, cacheDel };
