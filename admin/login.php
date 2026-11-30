<?php
declare(strict_types=1);

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/auth.php';

function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

start_admin_session();

try {
    $pdo = getDatabaseConnection();
} catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Database unavailable.';
    exit;
}

$error = '';
$notice = '';
$username = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST'
    && (($_POST['action'] ?? '') === 'logout')
) {
    $csrfToken = $_POST['csrf_token'] ?? null;
    if (verify_csrf_token(is_string($csrfToken) ? $csrfToken : null)) {
        logout_admin();
        header('Location: login.php?logged_out=1', true, 302);
        exit;
    }

    $error = 'Invalid session token. Please try again.';
}

if (get_current_admin() !== null) {
    header('Location: index.php', true, 302);
    exit;
}

$isSetupMode = !has_any_admin($pdo);
$notice = isset($_GET['logged_out']) ? 'You have been signed out.' : '';

if ($_SERVER['REQUEST_METHOD'] === 'POST'
    && (($_POST['action'] ?? '') !== 'logout')
) {
    $csrfToken = $_POST['csrf_token'] ?? null;
    if (!verify_csrf_token(is_string($csrfToken) ? $csrfToken : null)) {
        $error = 'Your session expired. Please refresh and try again.';
    } else {
        $username = trim((string) ($_POST['username'] ?? ''));
        $password = (string) ($_POST['password'] ?? '');

        if ($isSetupMode) {
            $passwordConfirm = (string) ($_POST['password_confirm'] ?? '');

            if ($password !== $passwordConfirm) {
                $error = 'Passwords do not match.';
            } else {
                $result = create_initial_admin($pdo, $username, $password);
                if ($result['ok'] === true) {
                    header('Location: index.php', true, 302);
                    exit;
                }

                $error = (string) $result['error'];
            }
        } else {
            $result = attempt_admin_login($pdo, $username, $password);
            if ($result['ok'] === true) {
                header('Location: index.php', true, 302);
                exit;
            }

            $error = (string) $result['error'];
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= $isSetupMode ? 'Create Initial Admin Account' : 'Admin Sign In' ?> | The Timeline of Everything</title>
    <link rel="stylesheet" href="../assets/css/admin.css">
</head>
<body>
    <main class="auth-shell">
        <section class="auth-card">
            <header>
                <p class="eyebrow">The Timeline of Everything · CMS</p>
                <h1><?= $isSetupMode ? 'Create Initial Admin Account' : 'Admin Sign In' ?></h1>
                <?php if ($isSetupMode): ?>
                    <p>Choose a username with 3–50 characters and a password with 10+ characters.</p>
                <?php endif; ?>
            </header>

            <?php if ($error !== ''): ?>
                <div class="auth-alert is-error" role="alert"><?= e($error) ?></div>
            <?php endif; ?>

            <?php if ($notice !== ''): ?>
                <div class="auth-alert is-notice" role="status"><?= e($notice) ?></div>
            <?php endif; ?>

            <form class="auth-form" method="post" action="login.php" novalidate>
                <input type="hidden" name="csrf_token" value="<?= e(get_csrf_token()) ?>">

                <div class="auth-field">
                    <label for="username">Username</label>
                    <input
                        id="username"
                        name="username"
                        type="text"
                        required
                        maxlength="50"
                        autocomplete="username"
                        value="<?= e($username) ?>"
                    >
                </div>

                <div class="auth-field">
                    <label for="password">Password</label>
                    <input
                        id="password"
                        name="password"
                        type="password"
                        required
                        autocomplete="<?= $isSetupMode ? 'new-password' : 'current-password' ?>"
                        <?= $isSetupMode ? 'minlength="10"' : '' ?>
                    >
                </div>

                <?php if ($isSetupMode): ?>
                    <div class="auth-field">
                        <label for="password_confirm">Confirm Password</label>
                        <input
                            id="password_confirm"
                            name="password_confirm"
                            type="password"
                            required
                            minlength="10"
                            autocomplete="new-password"
                        >
                    </div>
                <?php endif; ?>

                <button class="admin-btn admin-btn-primary" type="submit">
                    <?= $isSetupMode ? 'Create Admin &amp; Sign In' : 'Sign In' ?>
                </button>
            </form>

            <footer>
                <a class="auth-back-link" href="../index.php">← Back to Timeline</a>
            </footer>
        </section>
    </main>
</body>
</html>
