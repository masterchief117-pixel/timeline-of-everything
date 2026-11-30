<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');

$admin = require_admin_api(true);

function send_json(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
    );
    exit;
}

function read_json_body(): array
{
    $rawBody = file_get_contents('php://input');
    if ($rawBody === false) {
        send_json([
            'ok' => false,
            'error' => 'Invalid JSON request body.',
            'fields' => [],
        ], 400);
    }

    if (trim($rawBody) === '') {
        return $_POST;
    }

    try {
        $body = json_decode($rawBody, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        send_json([
            'ok' => false,
            'error' => 'Malformed JSON request body.',
            'fields' => [],
        ], 400);
    }

    if (!is_array($body)) {
        send_json([
            'ok' => false,
            'error' => 'Invalid JSON request body.',
            'fields' => [],
        ], 400);
    }

    return $body;
}

function slugify(string $value): string
{
    $value = strtolower(trim($value));
    $value = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $value) ?: $value;
    $value = preg_replace('/[^a-z0-9]+/', '-', $value) ?? '';

    return trim($value, '-');
}

function positive_id(mixed $value): ?int
{
    if (is_int($value) && $value > 0) {
        return $value;
    }

    if (is_string($value) && preg_match('/\A[1-9][0-9]*\z/', $value) === 1) {
        $id = (int) $value;
        if ($id > 0) {
            return $id;
        }
    }

    return null;
}

function target_id(array $body): ?int
{
    if (array_key_exists('id', $_GET)) {
        return positive_id($_GET['id']);
    }

    return positive_id($body['id'] ?? null);
}

function fetch_era_by_id(PDO $pdo, int $id): ?array
{
    $statement = $pdo->prepare(
        'SELECT eras.id, eras.slug, eras.name, eras.subtitle,
                eras.time_range_label, eras.years_from_present_start,
                eras.years_from_present_end, eras.description,
                eras.theme_bg, eras.theme_surface, eras.theme_text,
                eras.theme_muted, eras.theme_accent, eras.theme_style,
                eras.sort_order, eras.created_at, eras.updated_at,
                COUNT(events.id) AS event_count
         FROM eras
         LEFT JOIN events ON events.era_id = eras.id
         WHERE eras.id = :id
         GROUP BY eras.id
         LIMIT 1'
    );
    $statement->execute(['id' => $id]);
    $era = $statement->fetch(PDO::FETCH_ASSOC);

    if ($era === false) {
        return null;
    }

    return [
        'id' => (int) $era['id'],
        'slug' => $era['slug'],
        'name' => $era['name'],
        'title' => $era['name'],
        'subtitle' => $era['subtitle'],
        'time_range_label' => $era['time_range_label'],
        'years_from_present_start' => (float) $era['years_from_present_start'],
        'years_from_present_end' => (float) $era['years_from_present_end'],
        'description' => $era['description'],
        'theme_bg' => $era['theme_bg'],
        'theme_surface' => $era['theme_surface'],
        'theme_text' => $era['theme_text'],
        'theme_muted' => $era['theme_muted'],
        'theme_accent' => $era['theme_accent'],
        'theme_style' => $era['theme_style'],
        'sort_order' => (int) $era['sort_order'],
        'created_at' => $era['created_at'],
        'updated_at' => $era['updated_at'],
        'event_count' => (int) $era['event_count'],
    ];
}

function validation_error(array $fields): never
{
    send_json([
        'ok' => false,
        'error' => 'Validation failed.',
        'fields' => $fields,
    ], 422);
}

function validate_era_input(array $body): array
{
    $fields = [];

    $name = trim((string) ($body['name'] ?? $body['title'] ?? ''));
    if ($name === '' || mb_strlen($name, 'UTF-8') > 150) {
        $fields['name'] = 'Name is required and must be 150 characters or fewer.';
    }

    $slugValue = trim((string) ($body['slug'] ?? ''));
    $slug = $slugValue === '' ? slugify($name) : $slugValue;
    if ($slug === ''
        || mb_strlen($slug, 'UTF-8') > 100
        || preg_match('/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/', $slug) !== 1
    ) {
        $fields['slug'] = 'Slug must contain lowercase letters, numbers, and hyphens.';
    }

    $subtitle = $body['subtitle'] ?? null;
    if ($subtitle !== null) {
        $subtitle = trim((string) $subtitle);
        if ($subtitle === '') {
            $subtitle = null;
        } elseif (mb_strlen($subtitle, 'UTF-8') > 255) {
            $fields['subtitle'] = 'Subtitle must be 255 characters or fewer.';
        }
    }

    $timeRange = trim((string) (
        $body['time_range_label']
        ?? $body['date_range']
        ?? $body['time_span']
        ?? ''
    ));
    if ($timeRange === '' || mb_strlen($timeRange, 'UTF-8') > 120) {
        $fields['time_range_label'] = 'Time range label is required and must be 120 characters or fewer.';
    }

    $startRaw = $body['years_from_present_start'] ?? $body['start_years_ago'] ?? null;
    $startValid = is_int($startRaw) || is_float($startRaw)
        || (is_string($startRaw) && is_numeric(trim($startRaw)));
    $yearsStart = $startValid ? (float) $startRaw : null;
    if ($yearsStart === null || !is_finite($yearsStart)) {
        $fields['years_from_present_start'] = 'Start years from present must be numeric.';
    }

    $endRaw = $body['years_from_present_end'] ?? $body['end_years_ago'] ?? null;
    $endValid = is_int($endRaw) || is_float($endRaw)
        || (is_string($endRaw) && is_numeric(trim($endRaw)));
    $yearsEnd = $endValid ? (float) $endRaw : null;
    if ($yearsEnd === null || !is_finite($yearsEnd)) {
        $fields['years_from_present_end'] = 'End years from present must be numeric.';
    }

    $description = trim((string) (
        $body['description'] ?? $body['details'] ?? ''
    ));
    if ($description === '') {
        $fields['description'] = 'Description is required.';
    }

    $theme = is_array($body['theme'] ?? null) ? $body['theme'] : [];
    $themeColors = [
        'theme_bg' => $body['theme_bg']
            ?? $body['bg_color']
            ?? $theme['bg']
            ?? '#050510',
        'theme_surface' => $body['theme_surface']
            ?? $body['surface_color']
            ?? $theme['surface']
            ?? '#111122',
        'theme_text' => $body['theme_text']
            ?? $body['text_color']
            ?? $theme['text']
            ?? '#f1f5f9',
        'theme_muted' => $body['theme_muted']
            ?? $body['muted_color']
            ?? $theme['muted']
            ?? '#94a3b8',
        'theme_accent' => $body['theme_accent']
            ?? $body['accent_color']
            ?? $theme['accent']
            ?? '#a855f7',
    ];

    foreach ($themeColors as $column => $color) {
        $color = trim((string) $color);
        if (preg_match('/\A#[0-9a-fA-F]{6}\z/', $color) !== 1) {
            $fields[$column] = 'Must be a six-digit hexadecimal color, for example #a855f7.';
        }
        $themeColors[$column] = $color;
    }

    $themeStyle = trim((string) (
        $body['theme_style'] ?? $theme['style'] ?? 'cosmic'
    ));
    $styles = ['cosmic', 'geological', 'biological', 'historical', 'modern', 'futuristic'];
    if (!in_array($themeStyle, $styles, true)) {
        $fields['theme_style'] = 'Theme style must be one of: cosmic, geological, biological, historical, modern, futuristic.';
    }

    $sortRaw = $body['sort_order'] ?? $body['sort'] ?? 0;
    $sortValid = is_int($sortRaw)
        || (is_string($sortRaw) && preg_match('/\A[0-9]+\z/', trim($sortRaw)) === 1);
    $sortOrder = $sortValid ? (int) $sortRaw : -1;
    if ($sortOrder < 0) {
        $fields['sort_order'] = 'Sort order must be a non-negative integer.';
    }

    if ($fields !== []) {
        validation_error($fields);
    }

    return [
        'slug' => $slug,
        'name' => $name,
        'subtitle' => $subtitle,
        'time_range_label' => $timeRange,
        'years_from_present_start' => $yearsStart,
        'years_from_present_end' => $yearsEnd,
        'description' => $description,
        'theme_bg' => $themeColors['theme_bg'],
        'theme_surface' => $themeColors['theme_surface'],
        'theme_text' => $themeColors['theme_text'],
        'theme_muted' => $themeColors['theme_muted'],
        'theme_accent' => $themeColors['theme_accent'],
        'theme_style' => $themeStyle,
        'sort_order' => $sortOrder,
    ];
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $pdo = getDatabaseConnection();

    if (!in_array($method, ['GET', 'POST', 'PUT', 'DELETE'], true)) {
        header('Allow: GET, POST, PUT, DELETE');
        send_json([
            'ok' => false,
            'error' => 'Method not allowed.',
        ], 405);
    }

    if ($method === 'GET') {
        if (array_key_exists('id', $_GET)) {
            $id = positive_id($_GET['id']);
            if ($id === null) {
                send_json([
                    'ok' => false,
                    'error' => 'Invalid era id.',
                    'fields' => [],
                ], 422);
            }

            $era = fetch_era_by_id($pdo, $id);
            if ($era === null) {
                send_json([
                    'ok' => false,
                    'error' => 'Era not found.',
                    'fields' => [],
                ], 404);
            }

            send_json(['ok' => true, 'era' => $era]);
        }

        $statement = $pdo->prepare(
            'SELECT eras.id
             FROM eras
             ORDER BY eras.sort_order ASC, eras.id ASC
             LIMIT 51'
        );
        $statement->execute();
        $eraRows = $statement->fetchAll(PDO::FETCH_ASSOC);
        $truncated = count($eraRows) > 50;
        if ($truncated) {
            $eraRows = array_slice($eraRows, 0, 50);
        }
        $eras = [];
        foreach ($eraRows as $row) {
            $era = fetch_era_by_id($pdo, (int) $row['id']);
            if ($era !== null) {
                $eras[] = $era;
            }
        }

        send_json([
            'ok' => true,
            'admin' => $admin,
            'eras' => $eras,
            'truncated' => $truncated,
        ]);
    }

    $body = read_json_body();

    if ($method === 'POST') {
        $data = validate_era_input($body);

        $pdo->beginTransaction();

        $slugStatement = $pdo->prepare(
            'SELECT id FROM eras WHERE slug = :slug LIMIT 1'
        );
        $slugStatement->execute(['slug' => $data['slug']]);
        if ($slugStatement->fetchColumn() !== false) {
            $pdo->rollBack();
            send_json([
                'ok' => false,
                'error' => 'An era with this slug already exists.',
                'fields' => ['slug' => 'Slug must be unique.'],
            ], 409);
        }

        $insert = $pdo->prepare(
            'INSERT INTO eras (
                slug, name, subtitle, time_range_label,
                years_from_present_start, years_from_present_end, description,
                theme_bg, theme_surface, theme_text, theme_muted, theme_accent,
                theme_style, sort_order
             ) VALUES (
                :slug, :name, :subtitle, :time_range_label,
                :years_from_present_start, :years_from_present_end, :description,
                :theme_bg, :theme_surface, :theme_text, :theme_muted, :theme_accent,
                :theme_style, :sort_order
             )'
        );
        $insert->execute([
            'slug' => $data['slug'],
            'name' => $data['name'],
            'subtitle' => $data['subtitle'],
            'time_range_label' => $data['time_range_label'],
            'years_from_present_start' => $data['years_from_present_start'],
            'years_from_present_end' => $data['years_from_present_end'],
            'description' => $data['description'],
            'theme_bg' => $data['theme_bg'],
            'theme_surface' => $data['theme_surface'],
            'theme_text' => $data['theme_text'],
            'theme_muted' => $data['theme_muted'],
            'theme_accent' => $data['theme_accent'],
            'theme_style' => $data['theme_style'],
            'sort_order' => $data['sort_order'],
        ]);
        $newId = (int) $pdo->lastInsertId();

        $pdo->commit();
        send_json([
            'ok' => true,
            'era' => fetch_era_by_id($pdo, $newId),
        ], 201);
    }

    $id = target_id($body);
    if ($id === null) {
        send_json([
            'ok' => false,
            'error' => 'A valid era id is required.',
            'fields' => [],
        ], 422);
    }

    if ($method === 'PUT') {
        $existing = $pdo->prepare(
            'SELECT id FROM eras WHERE id = :id LIMIT 1'
        );
        $existing->execute(['id' => $id]);
        if ($existing->fetchColumn() === false) {
            send_json([
                'ok' => false,
                'error' => 'Era not found.',
                'fields' => [],
            ], 404);
        }

        $data = validate_era_input($body);

        $pdo->beginTransaction();

        $slugStatement = $pdo->prepare(
            'SELECT id FROM eras
             WHERE slug = :slug AND id <> :id
             LIMIT 1'
        );
        $slugStatement->execute(['slug' => $data['slug'], 'id' => $id]);
        if ($slugStatement->fetchColumn() !== false) {
            $pdo->rollBack();
            send_json([
                'ok' => false,
                'error' => 'An era with this slug already exists.',
                'fields' => ['slug' => 'Slug must be unique.'],
            ], 409);
        }

        $update = $pdo->prepare(
            'UPDATE eras SET
                slug = :slug,
                name = :name,
                subtitle = :subtitle,
                time_range_label = :time_range_label,
                years_from_present_start = :years_from_present_start,
                years_from_present_end = :years_from_present_end,
                description = :description,
                theme_bg = :theme_bg,
                theme_surface = :theme_surface,
                theme_text = :theme_text,
                theme_muted = :theme_muted,
                theme_accent = :theme_accent,
                theme_style = :theme_style,
                sort_order = :sort_order
             WHERE id = :id'
        );
        $update->execute([
            'id' => $id,
            'slug' => $data['slug'],
            'name' => $data['name'],
            'subtitle' => $data['subtitle'],
            'time_range_label' => $data['time_range_label'],
            'years_from_present_start' => $data['years_from_present_start'],
            'years_from_present_end' => $data['years_from_present_end'],
            'description' => $data['description'],
            'theme_bg' => $data['theme_bg'],
            'theme_surface' => $data['theme_surface'],
            'theme_text' => $data['theme_text'],
            'theme_muted' => $data['theme_muted'],
            'theme_accent' => $data['theme_accent'],
            'theme_style' => $data['theme_style'],
            'sort_order' => $data['sort_order'],
        ]);

        $pdo->commit();
        send_json([
            'ok' => true,
            'era' => fetch_era_by_id($pdo, $id),
        ]);
    }

    if ($method === 'DELETE') {
        $existing = $pdo->prepare(
            'SELECT id FROM eras WHERE id = :id LIMIT 1'
        );
        $existing->execute(['id' => $id]);
        if ($existing->fetchColumn() === false) {
            send_json([
                'ok' => false,
                'error' => 'Era not found.',
                'fields' => [],
            ], 404);
        }

        $countStatement = $pdo->prepare(
            'SELECT COUNT(*) FROM events WHERE era_id = :id'
        );
        $countStatement->execute(['id' => $id]);
        $eventCount = (int) $countStatement->fetchColumn();

        if ($eventCount > 0) {
            send_json([
                'ok' => false,
                'error' => "Cannot delete this era while it still contains {$eventCount} milestone(s). Reassign or delete those milestones first.",
                'fields' => [],
            ], 409);
        }

        $pdo->beginTransaction();
        $delete = $pdo->prepare('DELETE FROM eras WHERE id = :id');
        $delete->execute(['id' => $id]);
        $pdo->commit();

        send_json([
            'ok' => true,
            'deleted_id' => $id,
        ]);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Admin eras API request failed: ' . $e->getMessage());
    send_json([
        'ok' => false,
        'error' => 'Unable to complete the request.',
        'fields' => [],
    ], 500);
}
