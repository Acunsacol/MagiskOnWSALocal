const Minio  = require('minio');
const logger = require('./logger');

let minioClient;

const BUCKETS = ['educaai-avatars', 'educaai-assets', 'educaai-games', 'educaai-documents'];

async function initMinio() {
    minioClient = new Minio.Client({
        endPoint:  process.env.MINIO_ENDPOINT || 'educaai-minio',
        port:      parseInt(process.env.MINIO_PORT || '9000'),
        useSSL:    false,
        accessKey: process.env.MINIO_ACCESS_KEY || 'educaai_admin',
        secretKey: process.env.MINIO_SECRET_KEY || 'educaai_minio_2024',
    });

    try {
        for (const bucket of BUCKETS) {
            const exists = await minioClient.bucketExists(bucket);
            if (!exists) {
                await minioClient.makeBucket(bucket, 'us-east-1');
                if (bucket === 'educaai-assets' || bucket === 'educaai-games') {
                    const policy = JSON.stringify({
                        Version: '2012-10-17',
                        Statement: [{
                            Effect: 'Allow',
                            Principal: { AWS: ['*'] },
                            Action: ['s3:GetObject'],
                            Resource: [`arn:aws:s3:::${bucket}/*`]
                        }]
                    });
                    await minioClient.setBucketPolicy(bucket, policy);
                }
                logger.info(`✅ MinIO bucket '${bucket}' created`);
            }
        }
        logger.info('✅ MinIO initialized');
    } catch (err) {
        logger.warn(`⚠️  MinIO not available (${err.message}) — file uploads disabled. Start MinIO to enable.`);
        minioClient = null;
    }

    return minioClient;
}

function getMinio() {
    if (!minioClient) throw new Error('MinIO no disponible — iniciá MinIO para habilitar subida de archivos');
    return minioClient;
}

async function uploadFile(bucket, objectName, buffer, mimeType) {
    const client = getMinio();
    await client.putObject(bucket, objectName, buffer, buffer.length, { 'Content-Type': mimeType });
    return `/${bucket}/${objectName}`;
}

async function getPresignedUrl(bucket, objectName, expiry = 3600) {
    return getMinio().presignedGetObject(bucket, objectName, expiry);
}

module.exports = { initMinio, getMinio, uploadFile, getPresignedUrl };
