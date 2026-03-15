<?php

namespace EducaAI;

use Predis\Client as Redis;

class EmailQueue
{
    private Redis $redis;

    public function __construct()
    {
        $cfg = Config::redis();
        $this->redis = new Redis([
            'scheme' => 'tcp',
            'host'   => $cfg['host'],
            'port'   => $cfg['port'],
        ]);
    }

    public function enqueue(string $to, string $subject, string $body, array $templateData = []): void
    {
        $job = json_encode([
            'to'           => $to,
            'subject'      => $subject,
            'body'         => $body,
            'template_data'=> $templateData,
            'created_at'   => date('c'),
        ]);
        $this->redis->rpush('educaai:email_queue', [$job]);
        Logger::info("Email queued to {$to}: {$subject}");
    }
}
