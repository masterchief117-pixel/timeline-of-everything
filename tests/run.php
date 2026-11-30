<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/auth.php';

$passed = 0;
$failed = 0;

function test_assert(bool $condition, string $message): void
{
    global $passed, $failed;

    if ($condition) {
        $passed++;
        echo "PASS: {$message}\n";
        return;
    }

    $failed++;
    fwrite(STDERR, "FAIL: {$message}\n");
}

function test_file(string $path): string
{
    $contents = file_get_contents($path);
    if ($contents === false) {
        throw new RuntimeException('Unable to read test fixture: ' . basename($path));
    }

    return $contents;
}

$originalEnvironment = [
    'DB_HOST' => getenv('DB_HOST'),
    'DB_PORT' => getenv('DB_PORT'),
    'DB_NAME' => getenv('DB_NAME'),
    'DB_USER' => getenv('DB_USER'),
    'DB_PASS' => getenv('DB_PASS'),
];
$dotEnvPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env';
$originalDotEnv = file_exists($dotEnvPath)
    ? file_get_contents($dotEnvPath)
    : false;
if ($originalDotEnv !== false) {
    @unlink($dotEnvPath);
}

try {
    foreach ($originalEnvironment as $name => $value) {
        if ($value === false) {
            putenv($name);
        }
    }

    putenv('DB_HOST=127.0.0.1');
    putenv('DB_PORT=3306');
    putenv('DB_NAME=timeline_test');
    putenv('DB_USER=timeline_app');
    putenv('DB_PASS=test-only-password');
    $settings = DatabaseConfig::connectionSettings();
    test_assert(
        $settings['user'] === 'timeline_app' && $settings['password'] === 'test-only-password',
        'Database settings require explicit non-empty credentials.'
    );

    putenv('DB_USER');
    putenv('DB_PASS');
    $missingCredentialsRejected = false;
    try {
        DatabaseConfig::connectionSettings();
    } catch (RuntimeException $exception) {
        $missingCredentialsRejected = str_contains($exception->getMessage(), 'DB_USER and DB_PASS');
    }
    test_assert($missingCredentialsRejected, 'Database defaults reject missing credentials.');

    putenv('DB_USER=root');
    putenv('DB_PASS=local-only');
    $rootPasswordAccepted = DatabaseConfig::connectionSettings()['user'] === 'root';
    test_assert($rootPasswordAccepted, 'A root account is accepted only with an explicit password.');

    putenv('DB_USER=root');
    putenv('DB_PASS=');
    $emptyRootPasswordRejected = false;
    try {
        DatabaseConfig::connectionSettings();
    } catch (RuntimeException $exception) {
        $emptyRootPasswordRejected = true;
    }
    test_assert($emptyRootPasswordRejected, 'Database defaults reject an empty-password root account.');

    $tempDirectory = sys_get_temp_dir()
        . DIRECTORY_SEPARATOR
        . 'timeline-tests-'
        . bin2hex(random_bytes(6));
    $clientAddress = '192.0.2.88';
    $now = 1_800_000_000;

    $initialThrottle = update_admin_login_throttle(
        $clientAddress,
        'status',
        $tempDirectory,
        $now
    );
    test_assert(!$initialThrottle['blocked'], 'Login throttle allows requests below the failure limit.');

    for ($attempt = 0; $attempt < 9; $attempt++) {
        update_admin_login_throttle($clientAddress, 'failure', $tempDirectory, $now);
    }
    $beforeLimit = update_admin_login_throttle(
        $clientAddress,
        'status',
        $tempDirectory,
        $now
    );
    test_assert(!$beforeLimit['blocked'], 'Login throttle permits the first nine failures.');

    $limitReached = update_admin_login_throttle(
        $clientAddress,
        'failure',
        $tempDirectory,
        $now
    );
    test_assert($limitReached['blocked'], 'Login throttle blocks after ten failures.');

    $windowExpired = update_admin_login_throttle(
        $clientAddress,
        'status',
        $tempDirectory,
        $now + 900
    );
    test_assert(!$windowExpired['blocked'], 'Login throttle resets after its 15-minute window.');

    update_admin_login_throttle($clientAddress, 'failure', $tempDirectory, $now + 901);
    $cleared = update_admin_login_throttle(
        $clientAddress,
        'clear',
        $tempDirectory,
        $now + 902
    );
    test_assert(!$cleared['blocked'], 'Successful-login reset clears the throttle counter.');

    $corruptAddress = '192.0.2.89';
    $corruptFileName = 'timeline-admin-login-'
        . hash('sha256', dirname(__DIR__) . "\0" . $corruptAddress)
        . '.json';
    file_put_contents($tempDirectory . DIRECTORY_SEPARATOR . $corruptFileName, '{');
    $corruptState = update_admin_login_throttle(
        $corruptAddress,
        'status',
        $tempDirectory,
        $now
    );
    test_assert($corruptState['blocked'], 'Corrupted throttle state fails closed.');
    $corruptStateExpired = update_admin_login_throttle(
        $corruptAddress,
        'status',
        $tempDirectory,
        $now + 900
    );
    test_assert(!$corruptStateExpired['blocked'], 'Corrupted throttle state recovers after its lockout window.');

    $notADirectory = $tempDirectory . DIRECTORY_SEPARATOR . 'not-a-directory';
    file_put_contents($notADirectory, 'test');
    $storageFailure = update_admin_login_throttle(
        '192.0.2.90',
        'status',
        $notADirectory,
        $now
    );
    test_assert($storageFailure['blocked'], 'Throttle storage failures fail closed.');

    $schema = test_file(__DIR__ . '/../database/schema.sql');
    $seed = test_file(__DIR__ . '/../database/seed.sql');
    $migrator = test_file(__DIR__ . '/../database/migrate.php');
    $demoMigration = test_file(__DIR__ . '/../database/migrations/001_align_demo_keys.sql');
    test_assert(
        !preg_match('/\bDROP\s+TABLE\b|\bTRUNCATE\b/i', $schema)
            && substr_count(strtoupper($schema), 'CREATE TABLE IF NOT EXISTS') === 5,
        'Schema bootstrap is idempotent and contains no destructive table operations.'
    );
    test_assert(
        !preg_match('/\bDELETE\s+FROM\b|\bTRUNCATE\b|\bALTER\s+TABLE\b/i', $seed)
            && str_contains($seed, 'IF NOT EXISTS (SELECT 1 FROM eras LIMIT 1)'),
        'Seed script only populates an empty database and does not clear or reset data.'
    );
    test_assert(
        str_contains($migrator, 'schema_migrations')
            && str_contains($migrator, 'migrations/*.sql')
            && str_contains($migrator, 'split_sql_statements')
            && str_contains($migrator, 'GET_LOCK'),
        'Migration runner tracks ordered SQL migration files.'
    );
    test_assert(
        str_contains($demoMigration, "SET demo_key = 'big-bang'")
            && str_contains($demoMigration, "demo_key = 'big-bang-sim'"),
        'Legacy demo keys migrate idempotently to the canonical registry names.'
    );

    $timelineApi = test_file(__DIR__ . '/../api/timeline.php');
    $adminEventsApi = test_file(__DIR__ . '/../api/admin_events.php');
    $adminErasApi = test_file(__DIR__ . '/../api/admin_eras.php');
    $adminExportApi = test_file(__DIR__ . '/../api/admin_export.php');
    $authHelpers = test_file(__DIR__ . '/../config/auth.php');
    test_assert(
        str_contains($timelineApi, 'LIMIT 501')
            && str_contains($timelineApi, "ESCAPE \\'!\\'"),
        'Public search results are capped and LIKE wildcard characters are escaped.'
    );
    test_assert(
        str_contains($adminEventsApi, 'LIMIT 251')
            && str_contains($adminErasApi, 'LIMIT 51')
            && str_contains($adminExportApi, 'safe JSON export limit'),
        'Admin list and export queries have explicit upper bounds.'
    );
    test_assert(
        str_contains($authHelpers, '$throttle = admin_login_throttle_status()')
            && str_contains($authHelpers, 'record_admin_login_failure()')
            && str_contains($authHelpers, 'clear_admin_login_failures()'),
        'Admin login attempts apply and clear the IP throttle.'
    );

    $rootHtaccess = test_file(__DIR__ . '/../.htaccess');
    test_assert(
        str_contains($rootHtaccess, 'database|\.github')
            && file_exists(__DIR__ . '/../database/.htaccess')
            && file_exists(__DIR__ . '/../config/.htaccess')
            && file_exists(__DIR__ . '/../.github/.htaccess'),
        'Apache rules deny direct access to private application directories.'
    );

    $adminPage = test_file(__DIR__ . '/../admin/index.php');
    $mainPage = test_file(__DIR__ . '/../index.php');
    test_assert(
        str_contains($mainPage, 'class="skip-link"')
            && str_contains($adminPage, 'aria-label="Filter milestones by text"')
            && str_contains($adminPage, 'aria-label="Filter milestones by era"'),
        'Primary and admin navigation controls retain keyboard and accessible labels.'
    );
} finally {
    if ($originalDotEnv !== false) {
        file_put_contents($dotEnvPath, $originalDotEnv);
    }
    foreach ($originalEnvironment as $name => $value) {
        if ($value === false) {
            putenv($name);
        } else {
            putenv($name . '=' . $value);
        }
    }

    if (isset($tempDirectory) && is_dir($tempDirectory)) {
        foreach (glob($tempDirectory . DIRECTORY_SEPARATOR . '*') ?: [] as $filePath) {
            @unlink($filePath);
        }
        @rmdir($tempDirectory);
    }
}

echo "Tests: {$passed} passed, {$failed} failed.\n";
exit($failed === 0 ? 0 : 1);
