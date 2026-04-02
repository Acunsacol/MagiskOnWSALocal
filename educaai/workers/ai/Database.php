<?php

namespace EducaAI;

use PDO;
use PDOException;

class Database
{
    private static ?PDO $pdo = null;

    public static function get(): PDO
    {
        if (self::$pdo === null) {
            $cfg = Config::db();
            $dsn = "pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['dbname']}";
            self::$pdo = new PDO($dsn, $cfg['user'], $cfg['pass'], [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_TIMEOUT            => 5,
            ]);
        }
        return self::$pdo;
    }

    public static function schema(string $schema): PDO
    {
        $pdo = self::get();
        $pdo->exec("SET search_path TO {$schema}, public");
        return $pdo;
    }

    public static function reconnect(): void
    {
        self::$pdo = null;
    }

    /**
     * Alias for get() — used by InstitutionAgent to get a PDO connection for a given slug
     */
    public static function getConnection(string $slug = ''): PDO
    {
        return self::get();
    }
}
