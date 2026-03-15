<?php

namespace EducaAI;

class Config
{
    public static function db(): array
    {
        return [
            'host'   => getenv('DB_HOST')   ?: 'educaai-postgres',
            'port'   => getenv('DB_PORT')   ?: '5432',
            'dbname' => getenv('DB_NAME')   ?: 'educaai',
            'user'   => getenv('DB_USER')   ?: 'educaai',
            'pass'   => getenv('DB_PASS')   ?: 'educaai_secret_2024',
        ];
    }

    public static function redis(): array
    {
        return [
            'host' => getenv('REDIS_HOST') ?: 'educaai-redis',
            'port' => (int)(getenv('REDIS_PORT') ?: 6379),
        ];
    }

    public static function ollama(): array
    {
        return [
            'url'   => getenv('OLLAMA_URL')   ?: 'http://ollama:11434',
            'model' => getenv('OLLAMA_MODEL') ?: 'llama3.2:3b',
        ];
    }

    public static function smtp(): array
    {
        return [
            'host'     => getenv('SMTP_HOST') ?: 'smtp.gmail.com',
            'port'     => (int)(getenv('SMTP_PORT') ?: 587),
            'user'     => getenv('SMTP_USER') ?: '',
            'pass'     => getenv('SMTP_PASS') ?: '',
            'from'     => getenv('SMTP_FROM') ?: 'noreply@educaai.io',
            'from_name'=> 'EDUCA.AI',
        ];
    }

    public static function appUrl(): string
    {
        return getenv('APP_URL') ?: 'http://localhost:3000';
    }

    public static function tenantSchema(string $slug): string
    {
        return 'inst_' . str_replace('-', '_', $slug);
    }
}
