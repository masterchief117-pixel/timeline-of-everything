<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/auth.php';

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');

function send_json(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
    );
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    send_json(['error' => 'Method not allowed.'], 405);
}

$admin = require_admin_api(true);

$rawBody = file_get_contents('php://input');
if ($rawBody === false) {
    send_json(['error' => 'Invalid JSON request body.'], 400);
}

try {
    $bodyObject = json_decode($rawBody, false, 512, JSON_THROW_ON_ERROR);
} catch (JsonException $e) {
    send_json(['error' => 'Invalid JSON request body.'], 400);
}

if (!$bodyObject instanceof stdClass) {
    send_json(['error' => 'Invalid JSON request body.'], 400);
}

$body = get_object_vars($bodyObject);
$currentPassword = $body['current_password'] ?? null;
$newPassword = $body['new_password'] ?? null;
$confirmPassword = $body['confirm_password'] ?? null;
$fields = [];

if (!is_string($currentPassword) || $currentPassword === '') {
    $fields['current_password'] = 'Current password is required.';
}

$newPasswordLength = is_string($newPassword)
    ? (function_exists('mb_strlen') ? mb_strlen($newPassword, 'UTF-8') : strlen($newPassword))
    : 0;
if (!is_string($newPassword) || $newPassword === '') {
    $fields['new_password'] = 'New password is required.';
} elseif ($newPasswordLength < 10) {
    $fields['new_password'] = 'New password must be at least 10 characters.';
} elseif ($newPasswordLength > 128) {
    $fields['new_password'] = 'New password must be no more than 128 characters.';
} elseif (!admin_password_is_supported($newPassword)) {
    $fields['new_password'] = 'New password must be no more than 72 bytes on this server.';
}

if (!is_string($confirmPassword) || $confirmPassword === '') {
    $fields['confirm_password'] = 'Password confirmation is required.';
} elseif (is_string($newPassword) && !hash_equals($newPassword, $confirmPassword)) {
    $fields['confirm_password'] = 'Password confirmation does not match.';
}

if ($fields !== []) {
    send_json([
        'error' => 'Please fix the highlighted fields.',
        'fields' => $fields,
    ], 422);
}

try {
    $pdo = getDatabaseConnection();
    $statement = $pdo->prepare(
        'SELECT id, password_hash
         FROM admin_users
         WHERE id = :id
         LIMIT 1'
    );
    $statement->execute(['id' => (int) $admin['id']]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);

    if ($user === false || !password_verify($currentPassword, (string) $user['password_hash'])) {
        send_json([
            'error' => 'Current password is incorrect.',
            'fields' => [
                'current_password' => 'Current password is incorrect.',
            ],
        ], 422);
    }

    $storedHash = (string) $user['password_hash'];
    if (password_verify($newPassword, $storedHash)) {
        send_json([
            'error' => 'Please choose a different password.',
            'fields' => [
                'new_password' => 'New password must differ from the current password.',
            ],
        ], 422);
    }

    $newHash = hash_admin_password($newPassword);

    $update = $pdo->prepare(
        'UPDATE admin_users
         SET password_hash = :password_hash,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = :id'
    );
    $update->execute([
        'password_hash' => $newHash,
        'id' => (int) $user['id'],
    ]);

    if (session_status() === PHP_SESSION_ACTIVE) {
        $_SESSION['admin_password_fingerprint'] = admin_password_fingerprint($newHash);
        session_regenerate_id(true);
    }

    send_json([
        'ok' => true,
        'message' => 'Password updated successfully.',
    ]);
} catch (Throwable $e) {
    error_log('Admin password update failed: ' . get_class($e));
    send_json([
        'error' => 'Unable to update password. Please try again later.',
    ], 500);
}
