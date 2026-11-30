<?php
declare(strict_types=1);

require_once __DIR__ . '/security.php';
require_once __DIR__ . '/database.php';

function start_admin_session(): void
{
    static $sessionChecked = false;

    if (session_status() !== PHP_SESSION_ACTIVE) {
        ini_set('session.use_only_cookies', '1');
        ini_set('session.use_strict_mode', '1');
        session_name('timeline_admin_sid');

        $secure = request_is_https();
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'domain' => '',
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        session_start();
    }

    if ($sessionChecked) {
        return;
    }
    $sessionChecked = true;

    $authenticated = isset($_SESSION['admin_user_id'], $_SESSION['admin_username']);
    $lastActivity = $_SESSION['admin_last_activity'] ?? null;
    $lastActivityIsValid = is_int($lastActivity)
        || (is_string($lastActivity) && ctype_digit($lastActivity));
    $lastActivityTimestamp = $lastActivityIsValid ? (int) $lastActivity : 0;
    $now = time();

    if ($authenticated && (
        !$lastActivityIsValid
        || $lastActivityTimestamp <= 0
        || $lastActivityTimestamp > $now
        || ($now - $lastActivityTimestamp) >= 1800
    )
    ) {
        logout_admin();
        session_name('timeline_admin_sid');
        $secure = request_is_https();
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'domain' => '',
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
        return;
    }

    if ($authenticated) {
        $_SESSION['admin_last_activity'] = $now;
    }
}

function admin_password_hash_algorithm(): string
{
    return defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
}

function admin_password_length(string $password): int
{
    return function_exists('mb_strlen')
        ? mb_strlen($password, 'UTF-8')
        : strlen($password);
}

function admin_password_is_supported(string $password): bool
{
    return admin_password_length($password) <= 128
        && (admin_password_hash_algorithm() !== PASSWORD_BCRYPT || strlen($password) <= 72);
}

function admin_password_fingerprint(string $passwordHash): string
{
    return hash('sha256', $passwordHash);
}

function hash_admin_password(string $password): string
{
    if (!admin_password_is_supported($password)) {
        throw new LengthException('Password exceeds the bcrypt input limit.');
    }

    $hash = password_hash($password, admin_password_hash_algorithm());
    if (!is_string($hash)) {
        throw new RuntimeException('Password hashing failed.');
    }

    return $hash;
}

function admin_password_needs_rehash(string $hash): bool
{
    return password_needs_rehash($hash, admin_password_hash_algorithm());
}

function update_admin_login_throttle(
    string $clientAddress,
    string $action,
    ?string $storageDirectory = null,
    ?int $now = null
): array {
    $now = $now ?? time();
    $storageDirectory = $storageDirectory
        ?? sys_get_temp_dir()
            . DIRECTORY_SEPARATOR
            . 'timeline-admin-login-'
            . substr(hash('sha256', dirname(__DIR__)), 0, 16);
    $address = filter_var($clientAddress, FILTER_VALIDATE_IP) !== false
        ? $clientAddress
        : 'unknown';
    $fileName = 'timeline-admin-login-'
        . hash('sha256', dirname(__DIR__) . "\0" . $address)
        . '.json';
    $filePath = rtrim($storageDirectory, DIRECTORY_SEPARATOR)
        . DIRECTORY_SEPARATOR
        . $fileName;

    if (is_link($storageDirectory)) {
        return ['blocked' => true, 'retry_after' => 900];
    }

    if (!is_dir($storageDirectory)
        && !@mkdir($storageDirectory, 0700, true)
        && !is_dir($storageDirectory)
    ) {
        return ['blocked' => true, 'retry_after' => 900];
    }
    if (is_link($storageDirectory)) {
        return ['blocked' => true, 'retry_after' => 900];
    }
    @chmod($storageDirectory, 0700);

    if (is_link($filePath)) {
        return ['blocked' => true, 'retry_after' => 900];
    }

    $file = @fopen($filePath, 'c+');
    if ($file === false) {
        return ['blocked' => true, 'retry_after' => 900];
    }

    try {
        if (!flock($file, LOCK_EX)) {
            return ['blocked' => true, 'retry_after' => 900];
        }

        @chmod($filePath, 0600);
        rewind($file);
        $stored = stream_get_contents($file);
        $state = is_string($stored) ? json_decode($stored, true) : null;

        $stateIsValid = $stored === ''
            || (
                is_array($state)
                && isset($state['window_started_at'], $state['failures'])
                && is_int($state['window_started_at'])
                && $state['window_started_at'] > 0
                && $state['window_started_at'] <= $now
                && is_int($state['failures'])
                && $state['failures'] >= 0
                && $state['failures'] <= 10
            );
        if (!$stateIsValid) {
            $state = [
                'window_started_at' => $now,
                'failures' => 10,
            ];
        }

        $windowStartedAt = is_array($state)
            && isset($state['window_started_at'])
            && is_int($state['window_started_at'])
            ? $state['window_started_at']
            : $now;
        $failures = is_array($state)
            && isset($state['failures'])
            && is_int($state['failures'])
            ? $state['failures']
            : 0;

        if ($windowStartedAt > $now || ($now - $windowStartedAt) >= 900) {
            $windowStartedAt = $now;
            $failures = 0;
        }

        if ($action === 'clear') {
            $windowStartedAt = $now;
            $failures = 0;
        } elseif ($action === 'failure') {
            $failures = min(10, $failures + 1);
        } elseif ($action !== 'status') {
            throw new InvalidArgumentException('Unsupported login throttle action.');
        }

        $encodedState = json_encode([
            'window_started_at' => $windowStartedAt,
            'failures' => $failures,
        ], JSON_THROW_ON_ERROR);
        if (!rewind($file)
            || !ftruncate($file, 0)
            || fwrite($file, $encodedState) !== strlen($encodedState)
            || !fflush($file)
        ) {
            return ['blocked' => true, 'retry_after' => 900];
        }

        return [
            'blocked' => $failures >= 10,
            'retry_after' => max(0, 900 - ($now - $windowStartedAt)),
        ];
    } finally {
        flock($file, LOCK_UN);
        fclose($file);
    }
}

function admin_login_throttle_status(?string $clientAddress = null): array
{
    return update_admin_login_throttle(
        $clientAddress ?? request_client_address(),
        'status'
    );
}

function record_admin_login_failure(?string $clientAddress = null): array
{
    return update_admin_login_throttle(
        $clientAddress ?? request_client_address(),
        'failure'
    );
}

function clear_admin_login_failures(?string $clientAddress = null): void
{
    update_admin_login_throttle(
        $clientAddress ?? request_client_address(),
        'clear'
    );
}

function get_csrf_token(): string
{
    start_admin_session();

    if (!isset($_SESSION['csrf_token'])
        || !is_string($_SESSION['csrf_token'])
        || $_SESSION['csrf_token'] === ''
    ) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    return $_SESSION['csrf_token'];
}

function get_request_csrf_token(): ?string
{
    if (isset($_SERVER['HTTP_X_CSRF_TOKEN'])
        && is_string($_SERVER['HTTP_X_CSRF_TOKEN'])
    ) {
        return $_SERVER['HTTP_X_CSRF_TOKEN'];
    }

    if (isset($_POST['csrf_token']) && is_string($_POST['csrf_token'])) {
        return $_POST['csrf_token'];
    }

    return null;
}

function verify_csrf_token(?string $token): bool
{
    start_admin_session();

    if (!is_string($token)
        || !isset($_SESSION['csrf_token'])
        || !is_string($_SESSION['csrf_token'])
    ) {
        return false;
    }

    return hash_equals($_SESSION['csrf_token'], $token);
}

function has_any_admin(PDO $pdo): bool
{
    $statement = $pdo->prepare('SELECT 1 FROM admin_users LIMIT 1');
    $statement->execute();

    return $statement->fetchColumn() !== false;
}

function create_initial_admin(PDO $pdo, string $username, string $password): array
{
    $username = trim($username);

    if (!preg_match('/^[a-zA-Z0-9_-]{3,50}$/', $username)) {
        return [
            'ok' => false,
            'error' => 'Invalid username. Use 3-50 characters containing only letters, numbers, underscores, or hyphens.',
        ];
    }

    $passwordLength = admin_password_length($password);
    if ($passwordLength < 10) {
        return [
            'ok' => false,
            'error' => 'Password must be at least 10 characters.',
        ];
    }

    if ($passwordLength > 128) {
        return [
            'ok' => false,
            'error' => 'Password must be no more than 128 characters.',
        ];
    }

    if (!admin_password_is_supported($password)) {
        return [
            'ok' => false,
            'error' => 'Password must be no more than 72 bytes on this server.',
        ];
    }

    $lockName = 'timeline_db_admin_initial_setup';
    $lockAcquired = false;

    try {
        $lock = $pdo->prepare('SELECT GET_LOCK(:lock_name, 10)');
        $lock->execute(['lock_name' => $lockName]);
        $lockAcquired = (int) $lock->fetchColumn() === 1;

        if (!$lockAcquired) {
            return [
                'ok' => false,
                'error' => 'Admin setup is already in progress. Please try again.',
            ];
        }

        $pdo->beginTransaction();

        $check = $pdo->prepare('SELECT id FROM admin_users LIMIT 1 FOR UPDATE');
        $check->execute();
        if ($check->fetchColumn() !== false) {
            $pdo->rollBack();

            return [
                'ok' => false,
                'error' => 'Admin setup has already been completed.',
            ];
        }

        $passwordHash = hash_admin_password($password);

        $insert = $pdo->prepare(
            'INSERT INTO admin_users (username, password_hash)
             VALUES (:username, :password_hash)'
        );
        $insert->execute([
            'username' => $username,
            'password_hash' => $passwordHash,
        ]);

        $adminId = (int) $pdo->lastInsertId();
        $pdo->commit();

        start_admin_session();
        session_regenerate_id(true);
        $_SESSION['admin_user_id'] = $adminId;
        $_SESSION['admin_username'] = $username;
        $_SESSION['admin_password_fingerprint'] = admin_password_fingerprint($passwordHash);
        $_SESSION['admin_last_activity'] = time();
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        return [
            'ok' => true,
            'admin' => [
                'id' => $adminId,
                'username' => $username,
            ],
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Admin account creation failed: ' . get_class($e));

        return [
            'ok' => false,
            'error' => 'Unable to create admin account.',
        ];
    } finally {
        if ($lockAcquired) {
            try {
                $release = $pdo->prepare('SELECT RELEASE_LOCK(:lock_name)');
                $release->execute(['lock_name' => $lockName]);
                if ((int) $release->fetchColumn() !== 1) {
                    error_log('Admin setup lock release did not confirm ownership.');
                }
            } catch (Throwable $e) {
                error_log('Admin setup lock release failed: ' . get_class($e));
            }
        }
    }
}

function attempt_admin_login(PDO $pdo, string $username, string $password): array
{
    static $dummyPasswordHash = null;
    if ($dummyPasswordHash === null) {
        $dummyPasswordHash = defined('PASSWORD_ARGON2ID')
            ? '$argon2id$v=19$m=65536,t=4,p=1$cVdSTERPcnU3L0RQRFppRA$ftvNvDd+ff81SbxOpN48vcGUDb4/H2Du5JTTW+4B+XQ'
            : '$2y$12$ClxAI5ulcj25azu4pR62pePGHs0bV.srbjuoSRPyqWObWeGXarYBC';
    }

    start_admin_session();

    $throttle = admin_login_throttle_status();
    if ($throttle['blocked']) {
        $retryAfter = max(1, (int) $throttle['retry_after']);
        http_response_code(429);
        header('Retry-After: ' . $retryAfter);

        return [
            'ok' => false,
            'error' => 'Too many sign-in attempts. Please wait before trying again.',
        ];
    }

    if (admin_password_length($password) > 128) {
        record_admin_login_failure();

        return [
            'ok' => false,
            'error' => 'Invalid username or password.',
        ];
    }

    $fetch = $pdo->prepare(
        'SELECT id, username, password_hash, failed_attempts, locked_until
         FROM admin_users
         WHERE username = :username
         LIMIT 1'
    );
    $fetch->execute(['username' => $username]);
    $user = $fetch->fetch();

    if ($user !== false) {
        $lockedUntil = $user['locked_until'];
        if (is_string($lockedUntil) && $lockedUntil !== '') {
            $lockTimestamp = strtotime($lockedUntil);
            if ($lockTimestamp !== false && $lockTimestamp > time()) {
                password_verify($password, $dummyPasswordHash);
                return [
                    'ok' => false,
                    'error' => 'Invalid username or password.',
                ];
            }
        }
    }

    $storedPasswordHash = $user === false
        ? $dummyPasswordHash
        : (string) $user['password_hash'];
    $passwordValid = password_verify($password, $storedPasswordHash)
        && $user !== false;

    if (!$passwordValid) {
        record_admin_login_failure();

        if ($user !== false) {
            $update = $pdo->prepare(
                'UPDATE admin_users
                 SET locked_until = CASE
                         WHEN failed_attempts >= 4
                         THEN DATE_ADD(NOW(), INTERVAL 15 MINUTE)
                         ELSE locked_until
                     END,
                     failed_attempts = LEAST(failed_attempts + 1, 5)
                 WHERE id = :id'
            );
            $update->execute(['id' => (int) $user['id']]);
        }

        return [
            'ok' => false,
            'error' => 'Invalid username or password.',
        ];
    }

    $passwordHash = (string) $user['password_hash'];
    if (admin_password_needs_rehash($passwordHash)) {
        try {
            $passwordHash = hash_admin_password($password);
        } catch (Throwable $e) {
            error_log('Admin password rehash failed: ' . get_class($e));

            return [
                'ok' => false,
                'error' => 'Unable to sign in. Please try again.',
            ];
        }
    }

    $update = $pdo->prepare(
        'UPDATE admin_users
         SET password_hash = :password_hash,
             failed_attempts = 0,
             locked_until = NULL,
             last_login_at = NOW()
         WHERE id = :id'
    );
    $update->execute([
        'password_hash' => $passwordHash,
        'id' => (int) $user['id'],
    ]);

    session_regenerate_id(true);
    $_SESSION['admin_user_id'] = (int) $user['id'];
    $_SESSION['admin_username'] = (string) $user['username'];
    $_SESSION['admin_password_fingerprint'] = admin_password_fingerprint($passwordHash);
    $_SESSION['admin_last_activity'] = time();
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    clear_admin_login_failures();

    return [
        'ok' => true,
        'admin' => [
            'id' => (int) $user['id'],
            'username' => (string) $user['username'],
        ],
    ];
}

function logout_admin(): void
{
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $secure = request_is_https();
        setcookie(
            session_name(),
            '',
            [
                'expires' => time() - 42000,
                'path' => '/',
                'domain' => '',
                'secure' => $secure,
                'httponly' => true,
                'samesite' => 'Lax',
            ]
        );
    }

    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

function get_current_admin(): ?array
{
    start_admin_session();

    if (!isset(
        $_SESSION['admin_user_id'],
        $_SESSION['admin_username'],
        $_SESSION['admin_password_fingerprint']
    )
        || !is_numeric($_SESSION['admin_user_id'])
        || !is_string($_SESSION['admin_username'])
        || !is_string($_SESSION['admin_password_fingerprint'])
    ) {
        return null;
    }

    $statement = getDatabaseConnection()->prepare(
        'SELECT username, password_hash
         FROM admin_users
         WHERE id = :id
         LIMIT 1'
    );
    $statement->execute(['id' => (int) $_SESSION['admin_user_id']]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);

    if ($user === false
        || !hash_equals((string) $user['username'], $_SESSION['admin_username'])
        || !hash_equals(
            admin_password_fingerprint((string) $user['password_hash']),
            $_SESSION['admin_password_fingerprint']
        )
    ) {
        logout_admin();
        return null;
    }

    return [
        'id' => (int) $_SESSION['admin_user_id'],
        'username' => $_SESSION['admin_username'],
    ];
}

function require_admin_page(string $loginUrl = 'login.php'): array
{
    $admin = get_current_admin();

    if ($admin === null) {
        header('Location: ' . $loginUrl, true, 302);
        exit;
    }

    return $admin;
}

function require_admin_api(bool $verifyCsrfOnMutate = true): array
{
    $admin = get_current_admin();

    if ($admin === null) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"Authentication required."}';
        exit;
    }

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($verifyCsrfOnMutate
        && in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)
        && !verify_csrf_token(get_request_csrf_token())
    ) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"Invalid or missing CSRF token."}';
        exit;
    }

    return $admin;
}
