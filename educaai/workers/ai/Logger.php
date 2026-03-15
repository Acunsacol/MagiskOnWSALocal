<?php

namespace EducaAI;

class Logger
{
    private static string $level = 'info';

    public static function info(string $msg, array $ctx = []): void
    {
        self::log('INFO', $msg, $ctx);
    }

    public static function error(string $msg, array $ctx = []): void
    {
        self::log('ERROR', $msg, $ctx);
    }

    public static function warn(string $msg, array $ctx = []): void
    {
        self::log('WARN', $msg, $ctx);
    }

    private static function log(string $level, string $msg, array $ctx): void
    {
        $ts   = date('Y-m-d H:i:s');
        $worker = getenv('WORKER_ID') ? '[W' . getenv('WORKER_ID') . ']' : '';
        $ctx  = $ctx ? ' ' . json_encode($ctx) : '';
        echo "[{$ts}] [{$level}]{$worker} {$msg}{$ctx}\n";
    }
}
