<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

function split_sql_statements(string $sql): array
{
    $statements = [];
    $statement = '';
    $quote = null;
    $inLineComment = false;
    $inBlockComment = false;
    $length = strlen($sql);

    for ($index = 0; $index < $length; $index++) {
        $character = $sql[$index];
        $next = $sql[$index + 1] ?? '';

        if ($inLineComment) {
            if ($character === "\n") {
                $inLineComment = false;
                $statement .= $character;
            }
            continue;
        }

        if ($inBlockComment) {
            if ($character === '*' && $next === '/') {
                $inBlockComment = false;
                $index++;
            }
            continue;
        }

        if ($quote !== null) {
            $statement .= $character;
            if ($character === '\\' && $quote !== '`' && $index + 1 < $length) {
                $statement .= $sql[++$index];
            } elseif ($character === $quote) {
                if ($next === $quote) {
                    $statement .= $next;
                    $index++;
                } else {
                    $quote = null;
                }
            }
            continue;
        }

        if ($character === '/' && $next === '*') {
            $inBlockComment = true;
            $index++;
            continue;
        }
        if ($character === '#'
            || ($character === '-'
                && $next === '-'
                && ($index + 2 >= $length || ctype_space($sql[$index + 2])))
        ) {
            $inLineComment = true;
            if ($character === '-') {
                $index++;
            }
            continue;
        }
        if ($character === "'" || $character === '"' || $character === '`') {
            $quote = $character;
            $statement .= $character;
            continue;
        }
        if ($character === ';') {
            $statement = trim($statement);
            if ($statement !== '') {
                $statements[] = $statement;
            }
            $statement = '';
            continue;
        }

        $statement .= $character;
    }

    if ($quote !== null || $inBlockComment) {
        throw new RuntimeException('Malformed quoted value or comment in SQL migration.');
    }

    $statement = trim($statement);
    if ($statement !== '') {
        $statements[] = $statement;
    }

    return $statements;
}

function execute_sql_file(PDO $pdo, string $path): void
{
    $sql = file_get_contents($path);
    if ($sql === false) {
        throw new RuntimeException('Unable to read database migration file.');
    }

    foreach (split_sql_statements($sql) as $statement) {
        $pdo->exec($statement);
    }
}

try {
    $pdo = getDatabaseConnection();

    foreach ([__DIR__ . '/schema.sql', __DIR__ . '/admin_schema.sql'] as $schemaPath) {
        execute_sql_file($pdo, $schemaPath);
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(255) NOT NULL,
            applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (version)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $migrationFiles = glob(__DIR__ . '/migrations/*.sql');
    if ($migrationFiles === false) {
        throw new RuntimeException('Unable to locate database migrations.');
    }
    sort($migrationFiles, SORT_STRING);

    $check = $pdo->prepare(
        'SELECT 1 FROM schema_migrations WHERE version = :version LIMIT 1'
    );
    $record = $pdo->prepare(
        'INSERT INTO schema_migrations (version) VALUES (:version)'
    );

    $lockName = 'timeline_schema_migrations';
    $lock = $pdo->prepare('SELECT GET_LOCK(:lock_name, 30)');
    $lock->execute(['lock_name' => $lockName]);
    $lockAcquired = (int) $lock->fetchColumn() === 1;
    if (!$lockAcquired) {
        throw new RuntimeException('Unable to acquire the database migration lock.');
    }

    try {
        foreach ($migrationFiles as $migrationPath) {
            $version = basename($migrationPath);
            $check->execute(['version' => $version]);
            if ($check->fetchColumn() !== false) {
                continue;
            }

            $pdo->beginTransaction();
            try {
                execute_sql_file($pdo, $migrationPath);
                $record->execute(['version' => $version]);
                $pdo->commit();
                fwrite(STDOUT, "Applied migration {$version}\n");
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }
        }
    } finally {
        $release = $pdo->prepare('SELECT RELEASE_LOCK(:lock_name)');
        $release->execute(['lock_name' => $lockName]);
    }

    fwrite(STDOUT, "Database schema is up to date.\n");
} catch (Throwable $e) {
    fwrite(STDERR, "Database migration failed: {$e->getMessage()}\n");
    exit(1);
}
