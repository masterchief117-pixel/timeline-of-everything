<?php
declare(strict_types=1);

require_once __DIR__ . '/security.php';

final class DatabaseConfig
{
    private const LOCAL_DEVELOPMENT_DEFAULTS = [
        'DB_HOST' => '127.0.0.1',
        'DB_PORT' => '3306',
        'DB_NAME' => 'timeline_db',
        'DB_USER' => 'root',
        'DB_PASS' => '',
    ];

    private static function readProcessValue(string $name): ?string
    {
        foreach ([$_ENV, $_SERVER] as $source) {
            if (array_key_exists($name, $source) && is_scalar($source[$name])) {
                return (string) $source[$name];
            }
        }

        $value = getenv($name);

        return $value === false ? null : $value;
    }

    private static function readDotEnvValues(): array
    {
        static $values = null;
        if (is_array($values)) {
            return $values;
        }

        $values = [];
        $path = dirname(__DIR__) . '/.env';
        if (!is_readable($path)) {
            return $values;
        }

        $lines = file($path, FILE_IGNORE_NEW_LINES);
        if ($lines === false) {
            return $values;
        }

        foreach ($lines as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }

            if (preg_match('/\A([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*\z/', $line, $matches) !== 1) {
                continue;
            }

            $value = trim($matches[2]);
            $length = strlen($value);
            if ($length >= 2
                && (($value[0] === '"' && $value[$length - 1] === '"')
                    || ($value[0] === "'" && $value[$length - 1] === "'"))
            ) {
                $value = substr($value, 1, -1);
            }

            $values[$matches[1]] = $value;
        }

        return $values;
    }

    private static function readValue(string $name, array $dotEnvValues): ?string
    {
        $value = self::readProcessValue($name);
        if ($value !== null) {
            return $value;
        }

        return array_key_exists($name, $dotEnvValues)
            ? $dotEnvValues[$name]
            : null;
    }

    private static function isLoopbackHost(string $host): bool
    {
        if (strcasecmp($host, 'localhost') === 0) {
            return true;
        }

        $address = trim($host, '[]');
        $packedAddress = inet_pton($address);
        if ($packedAddress === false) {
            return false;
        }

        if (strlen($packedAddress) === 4) {
            return ord($packedAddress[0]) === 127;
        }

        return $packedAddress === str_repeat("\0", 15) . "\1";
    }

    public static function connectionSettings(): array
    {
        $dotEnvValues = self::readDotEnvValues();
        $appEnvironment = self::readValue('APP_ENV', $dotEnvValues);
        $isProduction = is_string($appEnvironment)
            && strtolower(trim($appEnvironment)) === 'production';
        $configuredHost = self::readValue('DB_HOST', $dotEnvValues);
        $localFallbackAllowed = !$isProduction
            && ($configuredHost === null || self::isLoopbackHost($configuredHost));

        $environmentNames = [
            'DB_HOST' => 'host',
            'DB_PORT' => 'port',
            'DB_NAME' => 'dbname',
            'DB_USER' => 'user',
            'DB_PASS' => 'password',
        ];

        $settings = [];
        $missing = [];
        foreach ($environmentNames as $environmentName => $settingName) {
            $value = self::readValue($environmentName, $dotEnvValues);
            if ($value === null && $localFallbackAllowed) {
                $value = self::LOCAL_DEVELOPMENT_DEFAULTS[$environmentName];
            }
            if ($value === null) {
                $missing[] = $environmentName;
                continue;
            }

            $settings[$settingName] = $value;
        }

        if ($missing !== []) {
            throw new RuntimeException(
                'Database configuration is incomplete. Set: ' . implode(', ', $missing) . '.'
            );
        }

        if ($settings['user'] === '' || $settings['password'] === '') {
            throw new RuntimeException(
                'Database configuration is incomplete. Set: DB_USER and DB_PASS.'
            );
        }

        if ($settings['user'] === ''
            || $settings['dbname'] === ''
            || !ctype_digit($settings['port'])
            || (int) $settings['port'] < 1
            || (int) $settings['port'] > 65535
            || preg_match('/\A[A-Za-z0-9._:-]+\z/', $settings['host']) !== 1
            || preg_match('/\A[A-Za-z0-9_]+\z/', $settings['dbname']) !== 1
        ) {
            throw new RuntimeException('Database connection settings are invalid.');
        }

        return $settings;
    }
}

function getDatabaseConnection(): PDO
{
    /** @var PDO|null $pdo */
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $settings = DatabaseConfig::connectionSettings();
    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $settings['host'],
        $settings['port'],
        $settings['dbname']
    );

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
    ];

    try {
        $pdo = new PDO($dsn, $settings['user'], $settings['password'], $options);
    } catch (PDOException $e) {
        error_log('Database connection failed: ' . $e->getMessage());
        throw new RuntimeException('Database connection unavailable.', 500, $e);
    }

    return $pdo;
}
