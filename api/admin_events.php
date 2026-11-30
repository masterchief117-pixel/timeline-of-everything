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
            'error' => 'Invalid JSON request body.',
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

function fetch_event_by_id(PDO $pdo, int $id): ?array
{
    $eventStatement = $pdo->prepare(
        'SELECT e.id, e.era_id, era.slug AS era_slug, era.name AS era_name,
                e.slug, e.title, e.year_label, e.years_from_present,
                e.summary, e.deep_dive, e.significance_level, e.category,
                e.demo_key, e.image_url, e.is_published, e.sort_order,
                e.created_at, e.updated_at
         FROM events AS e
         INNER JOIN eras AS era ON era.id = e.era_id
         WHERE e.id = :id
         LIMIT 1'
    );
    $eventStatement->execute(['id' => $id]);
    $event = $eventStatement->fetch(PDO::FETCH_ASSOC);

    if ($event === false) {
        return null;
    }

    $factsStatement = $pdo->prepare(
        'SELECT fact_label, fact_value, sort_order
         FROM event_facts
         WHERE event_id = :event_id
         ORDER BY sort_order ASC, id ASC
         LIMIT 101'
    );
    $factsStatement->execute(['event_id' => $id]);
    $facts = [];
    foreach (array_slice($factsStatement->fetchAll(PDO::FETCH_ASSOC), 0, 100) as $fact) {
        $facts[] = [
            'label' => $fact['fact_label'],
            'value' => $fact['fact_value'],
            'fact_label' => $fact['fact_label'],
            'fact_value' => $fact['fact_value'],
        ];
    }

    $tagsStatement = $pdo->prepare(
        'SELECT t.slug, t.name
         FROM event_tags AS et
         INNER JOIN tags AS t ON t.id = et.tag_id
         WHERE et.event_id = :event_id
         ORDER BY t.name ASC
         LIMIT 101'
    );
    $tagsStatement->execute(['event_id' => $id]);
    $tags = array_slice($tagsStatement->fetchAll(PDO::FETCH_ASSOC), 0, 100);

    return [
        'id' => (int) $event['id'],
        'era_id' => (int) $event['era_id'],
        'era_slug' => $event['era_slug'],
        'era_name' => $event['era_name'],
        'slug' => $event['slug'],
        'title' => $event['title'],
        'year_label' => $event['year_label'],
        'years_from_present' => (float) $event['years_from_present'],
        'summary' => $event['summary'],
        'deep_dive' => $event['deep_dive'],
        'significance_level' => (int) $event['significance_level'],
        'category' => $event['category'],
        'demo_key' => $event['demo_key'],
        'image_url' => $event['image_url'],
        'is_published' => (int) $event['is_published'],
        'sort_order' => (int) $event['sort_order'],
        'created_at' => $event['created_at'],
        'updated_at' => $event['updated_at'],
        'facts' => $facts,
        'tags' => $tags,
    ];
}

function positive_id_from(mixed $value): ?int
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
        return positive_id_from($_GET['id']);
    }

    return positive_id_from($body['id'] ?? null);
}

function validation_error(string $message, array $fields): never
{
    send_json([
        'ok' => false,
        'error' => $message,
        'fields' => $fields,
    ], 422);
}

function validate_event_input(array $body, PDO $pdo): array
{
    $fields = [];

    $eraId = positive_id_from($body['era_id'] ?? null);
    if ($eraId === null) {
        $fields['era_id'] = 'A valid era_id is required.';
    } else {
        $eraStatement = $pdo->prepare('SELECT id FROM eras WHERE id = :id LIMIT 1');
        $eraStatement->execute(['id' => $eraId]);
        if ($eraStatement->fetchColumn() === false) {
            $fields['era_id'] = 'The selected era does not exist.';
        }
    }

    $title = trim((string) ($body['title'] ?? ''));
    if ($title === '' || mb_strlen($title, 'UTF-8') > 200) {
        $fields['title'] = 'Title is required and must be 200 characters or fewer.';
    }

    $slugValue = trim((string) ($body['slug'] ?? ''));
    $slug = $slugValue === '' ? slugify($title) : $slugValue;
    if ($slug === '' || mb_strlen($slug, 'UTF-8') > 150
        || preg_match('/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/', $slug) !== 1
    ) {
        $fields['slug'] = 'Slug must contain lowercase letters, numbers, and hyphens.';
    }

    $displayDate = trim((string) (
        $body['year_label'] ?? $body['display_date'] ?? ''
    ));
    if ($displayDate === '' || mb_strlen($displayDate, 'UTF-8') > 120) {
        $fields['year_label'] = 'Display date is required and must be 120 characters or fewer.';
    }

    $yearsRaw = $body['years_from_present'] ?? $body['years_ago'] ?? null;
    $yearsValid = is_int($yearsRaw) || is_float($yearsRaw)
        || (is_string($yearsRaw) && is_numeric(trim($yearsRaw)));
    $years = $yearsValid ? (float) $yearsRaw : null;
    if ($years === null || !is_finite($years)) {
        $fields['years_from_present'] = 'Years from present must be numeric.';
    }

    $summary = trim((string) ($body['summary'] ?? ''));
    if ($summary === '') {
        $fields['summary'] = 'Summary is required.';
    }

    $deepDive = $body['deep_dive'] ?? $body['details'] ?? $body['description'] ?? null;
    if ($deepDive !== null) {
        $deepDive = trim((string) $deepDive);
        if ($deepDive === '') {
            $deepDive = null;
        }
    }

    $category = trim((string) ($body['category'] ?? ''));
    $categories = ['cosmos', 'geology', 'biology', 'humanity', 'technology', 'future'];
    if (!in_array($category, $categories, true)) {
        $fields['category'] = 'Category must be one of: cosmos, geology, biology, humanity, technology, future.';
    }

    $significanceRaw = $body['significance_level'] ?? $body['significance'] ?? null;
    $significance = is_numeric($significanceRaw) ? (int) $significanceRaw : 0;
    if ($significance < 1 || $significance > 3
        || (string) $significance !== (string) trim((string) $significanceRaw)
    ) {
        $fields['significance_level'] = 'Significance must be an integer from 1 to 3.';
    }

    $demoKey = $body['demo_key'] ?? null;
    if ($demoKey !== null) {
        $demoKey = trim((string) $demoKey);
        if ($demoKey === '') {
            $demoKey = null;
        } else {
            $demoKeyAliases = [
                'big-bang-sim' => 'big-bang',
                'plate-tectonics-sim' => 'plate-tectonics',
                'evolution-branch-sim' => 'evolution-branch',
                'cosmic-entropy-sim' => 'cosmic-entropy',
                'network-cascade-sim' => 'network-cascade',
            ];
            $demoKey = $demoKeyAliases[$demoKey] ?? $demoKey;

            $availableDemoKeys = [
                'big-bang',
                'plate-tectonics',
                'evolution-branch',
                'cosmic-entropy',
                'network-cascade',
            ];
            if (!in_array($demoKey, $availableDemoKeys, true)) {
                $fields['demo_key'] = 'Select one of the available interactive simulations.';
            }
        }
    }

    $imageUrl = $body['image_url'] ?? null;
    if ($imageUrl !== null) {
        $imageUrl = trim((string) $imageUrl);
        if ($imageUrl === '') {
            $imageUrl = null;
        } elseif (mb_strlen($imageUrl, 'UTF-8') > 500) {
            $fields['image_url'] = 'Image URL must be 500 characters or fewer.';
        }
    }

    $publishedRaw = $body['is_published'] ?? 1;
    if (!is_int($publishedRaw) && !is_string($publishedRaw)
        || !in_array((string) $publishedRaw, ['0', '1'], true)
    ) {
        $fields['is_published'] = 'Published must be 0 or 1.';
        $published = 1;
    } else {
        $published = (int) $publishedRaw;
    }

    $sortRaw = $body['sort_order'] ?? $body['sort'] ?? 0;
    $sortValid = is_int($sortRaw)
        || (is_string($sortRaw) && preg_match('/\A[0-9]+\z/', trim($sortRaw)) === 1);
    $sortOrder = $sortValid ? (int) $sortRaw : -1;
    if ($sortOrder < 0) {
        $fields['sort_order'] = 'Sort order must be a non-negative integer.';
    }

    $facts = $body['facts'] ?? [];
    if (!is_array($facts)) {
        $fields['facts'] = 'Facts must be an array.';
        $facts = [];
    }

    $cleanFacts = [];
    foreach ($facts as $index => $fact) {
        if (is_string($fact)) {
            $value = trim($fact);
            $label = 'Fact';
        } elseif (is_array($fact)) {
            $label = trim((string) ($fact['fact_label'] ?? $fact['label'] ?? ''));
            $value = trim((string) ($fact['fact_value'] ?? $fact['value'] ?? ''));
        } else {
            $fields['facts'] = 'Facts must contain strings or objects.';
            continue;
        }

        if ($value === '') {
            continue;
        }
        if ($label === '') {
            $label = 'Fact';
        }
        if (mb_strlen($label, 'UTF-8') > 100
            || mb_strlen($value, 'UTF-8') > 255
        ) {
            $fields['facts'] = 'Each fact label must be 100 characters or fewer and value 255 or fewer.';
            continue;
        }
        $cleanFacts[] = [
            'label' => $label,
            'value' => $value,
            'sort_order' => $index + 1,
        ];
    }

    $tags = $body['tags'] ?? [];
    if (!is_array($tags)) {
        $fields['tags'] = 'Tags must be an array.';
        $tags = [];
    }

    $cleanTags = [];
    foreach ($tags as $tag) {
        if (is_string($tag)) {
            $name = trim($tag);
            $tagSlug = slugify($name);
        } elseif (is_array($tag)) {
            $name = trim((string) ($tag['name'] ?? $tag['label'] ?? ''));
            $providedSlug = trim((string) ($tag['slug'] ?? ''));
            $tagSlug = $providedSlug !== '' ? $providedSlug : slugify($name);
        } else {
            continue;
        }

        if ($name === '' || $tagSlug === '') {
            continue;
        }
        if (mb_strlen($name, 'UTF-8') > 80
            || mb_strlen($tagSlug, 'UTF-8') > 80
            || preg_match('/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/', $tagSlug) !== 1
        ) {
            $fields['tags'] = 'Each tag name and slug must be valid and 80 characters or fewer.';
            continue;
        }
        $cleanTags[$tagSlug] = ['name' => $name, 'slug' => $tagSlug];
    }

    if ($fields !== []) {
        validation_error('One or more event fields are invalid.', $fields);
    }

    return [
        'era_id' => $eraId,
        'slug' => $slug,
        'title' => $title,
        'year_label' => $displayDate,
        'years_from_present' => $years,
        'summary' => $summary,
        'deep_dive' => $deepDive,
        'significance_level' => $significance,
        'category' => $category,
        'demo_key' => $demoKey,
        'image_url' => $imageUrl,
        'is_published' => $published,
        'sort_order' => $sortOrder,
        'facts' => $cleanFacts,
        'tags' => array_values($cleanTags),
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
            $id = positive_id_from($_GET['id']);
            if ($id === null) {
                send_json([
                    'ok' => false,
                    'error' => 'Invalid event id.',
                ], 422);
            }

            $event = fetch_event_by_id($pdo, $id);
            if ($event === null) {
                send_json([
                    'ok' => false,
                    'error' => 'Event not found.',
                ], 404);
            }

            send_json(['ok' => true, 'event' => $event]);
        }

        $eventsStatement = $pdo->prepare(
            'SELECT e.id
             FROM events AS e
             ORDER BY e.sort_order ASC, e.years_from_present DESC, e.id ASC
             LIMIT 251'
        );
        $eventsStatement->execute();
        $eventRows = $eventsStatement->fetchAll(PDO::FETCH_ASSOC);
        $eventsTruncated = count($eventRows) > 250;
        if ($eventsTruncated) {
            $eventRows = array_slice($eventRows, 0, 250);
        }
        $events = [];
        foreach ($eventRows as $row) {
            $event = fetch_event_by_id($pdo, (int) $row['id']);
            if ($event !== null) {
                $events[] = $event;
            }
        }

        $erasStatement = $pdo->prepare(
            'SELECT id, slug, name, sort_order
             FROM eras
             ORDER BY sort_order ASC
             LIMIT 51'
        );
        $erasStatement->execute();
        $eraRows = $erasStatement->fetchAll(PDO::FETCH_ASSOC);
        $erasTruncated = count($eraRows) > 50;
        if ($erasTruncated) {
            $eraRows = array_slice($eraRows, 0, 50);
        }
        $eras = [];
        foreach ($eraRows as $era) {
            $eras[] = [
                'id' => (int) $era['id'],
                'title' => $era['name'],
                'name' => $era['name'],
                'slug' => $era['slug'],
                'sort_order' => (int) $era['sort_order'],
            ];
        }

        $tagsStatement = $pdo->prepare(
            'SELECT slug, name FROM tags ORDER BY name ASC LIMIT 201'
        );
        $tagsStatement->execute();
        $tags = $tagsStatement->fetchAll(PDO::FETCH_ASSOC);
        $tagsTruncated = count($tags) > 200;
        if ($tagsTruncated) {
            $tags = array_slice($tags, 0, 200);
        }

        send_json([
            'ok' => true,
            'admin' => $admin,
            'events' => $events,
            'eras' => $eras,
            'tags' => $tags,
            'truncated' => $eventsTruncated || $erasTruncated || $tagsTruncated,
        ]);
    }

    $body = read_json_body();

    if ($method === 'POST') {
        $data = validate_event_input($body, $pdo);

        $pdo->beginTransaction();

        $slugStatement = $pdo->prepare(
            'SELECT id FROM events WHERE slug = :slug LIMIT 1'
        );
        $slugStatement->execute(['slug' => $data['slug']]);
        if ($slugStatement->fetchColumn() !== false) {
            $pdo->rollBack();
            send_json([
                'ok' => false,
                'error' => 'An event with this slug already exists.',
                'fields' => ['slug' => 'Slug must be unique.'],
            ], 409);
        }

        $insertEvent = $pdo->prepare(
            'INSERT INTO events (
                era_id, slug, title, year_label, years_from_present, summary,
                deep_dive, significance_level, category, demo_key, image_url,
                is_published, sort_order
             ) VALUES (
                :era_id, :slug, :title, :year_label, :years_from_present, :summary,
                :deep_dive, :significance_level, :category, :demo_key, :image_url,
                :is_published, :sort_order
             )'
        );
        $insertEvent->execute([
            'era_id' => $data['era_id'],
            'slug' => $data['slug'],
            'title' => $data['title'],
            'year_label' => $data['year_label'],
            'years_from_present' => $data['years_from_present'],
            'summary' => $data['summary'],
            'deep_dive' => $data['deep_dive'],
            'significance_level' => $data['significance_level'],
            'category' => $data['category'],
            'demo_key' => $data['demo_key'],
            'image_url' => $data['image_url'],
            'is_published' => $data['is_published'],
            'sort_order' => $data['sort_order'],
        ]);
        $newId = (int) $pdo->lastInsertId();

        $insertFact = $pdo->prepare(
            'INSERT INTO event_facts (event_id, fact_label, fact_value, sort_order)
             VALUES (:event_id, :fact_label, :fact_value, :sort_order)'
        );
        foreach ($data['facts'] as $fact) {
            $insertFact->execute([
                'event_id' => $newId,
                'fact_label' => $fact['label'],
                'fact_value' => $fact['value'],
                'sort_order' => $fact['sort_order'],
            ]);
        }

        foreach ($data['tags'] as $tag) {
            $tagStatement = $pdo->prepare(
                'SELECT id FROM tags WHERE slug = :slug LIMIT 1'
            );
            $tagStatement->execute(['slug' => $tag['slug']]);
            $tagId = $tagStatement->fetchColumn();

            if ($tagId === false) {
                $insertTag = $pdo->prepare(
                    'INSERT INTO tags (slug, name) VALUES (:slug, :name)'
                );
                $insertTag->execute(['slug' => $tag['slug'], 'name' => $tag['name']]);
                $tagId = (int) $pdo->lastInsertId();
            }

            $linkTag = $pdo->prepare(
                'INSERT IGNORE INTO event_tags (event_id, tag_id)
                 VALUES (:event_id, :tag_id)'
            );
            $linkTag->execute(['event_id' => $newId, 'tag_id' => (int) $tagId]);
        }

        $pdo->commit();
        send_json([
            'ok' => true,
            'event' => fetch_event_by_id($pdo, $newId),
        ], 201);
    }

    $id = target_id($body);
    if ($id === null) {
        send_json([
            'ok' => false,
            'error' => 'A valid event id is required.',
        ], 422);
    }

    if ($method === 'PUT') {
        $existingStatement = $pdo->prepare(
            'SELECT id FROM events WHERE id = :id LIMIT 1'
        );
        $existingStatement->execute(['id' => $id]);
        if ($existingStatement->fetchColumn() === false) {
            send_json(['ok' => false, 'error' => 'Event not found.'], 404);
        }

        $data = validate_event_input($body, $pdo);
        $pdo->beginTransaction();

        $slugStatement = $pdo->prepare(
            'SELECT id FROM events
             WHERE slug = :slug AND id <> :id
             LIMIT 1'
        );
        $slugStatement->execute(['slug' => $data['slug'], 'id' => $id]);
        if ($slugStatement->fetchColumn() !== false) {
            $pdo->rollBack();
            send_json([
                'ok' => false,
                'error' => 'An event with this slug already exists.',
                'fields' => ['slug' => 'Slug must be unique.'],
            ], 409);
        }

        $updateEvent = $pdo->prepare(
            'UPDATE events SET
                era_id = :era_id,
                slug = :slug,
                title = :title,
                year_label = :year_label,
                years_from_present = :years_from_present,
                summary = :summary,
                deep_dive = :deep_dive,
                significance_level = :significance_level,
                category = :category,
                demo_key = :demo_key,
                image_url = :image_url,
                is_published = :is_published,
                sort_order = :sort_order
             WHERE id = :id'
        );
        $updateEvent->execute([
            'id' => $id,
            'era_id' => $data['era_id'],
            'slug' => $data['slug'],
            'title' => $data['title'],
            'year_label' => $data['year_label'],
            'years_from_present' => $data['years_from_present'],
            'summary' => $data['summary'],
            'deep_dive' => $data['deep_dive'],
            'significance_level' => $data['significance_level'],
            'category' => $data['category'],
            'demo_key' => $data['demo_key'],
            'image_url' => $data['image_url'],
            'is_published' => $data['is_published'],
            'sort_order' => $data['sort_order'],
        ]);

        $deleteFacts = $pdo->prepare(
            'DELETE FROM event_facts WHERE event_id = :event_id'
        );
        $deleteFacts->execute(['event_id' => $id]);

        $insertFact = $pdo->prepare(
            'INSERT INTO event_facts (event_id, fact_label, fact_value, sort_order)
             VALUES (:event_id, :fact_label, :fact_value, :sort_order)'
        );
        foreach ($data['facts'] as $fact) {
            $insertFact->execute([
                'event_id' => $id,
                'fact_label' => $fact['label'],
                'fact_value' => $fact['value'],
                'sort_order' => $fact['sort_order'],
            ]);
        }

        $deleteTags = $pdo->prepare(
            'DELETE FROM event_tags WHERE event_id = :event_id'
        );
        $deleteTags->execute(['event_id' => $id]);

        foreach ($data['tags'] as $tag) {
            $tagStatement = $pdo->prepare(
                'SELECT id FROM tags WHERE slug = :slug LIMIT 1'
            );
            $tagStatement->execute(['slug' => $tag['slug']]);
            $tagId = $tagStatement->fetchColumn();

            if ($tagId === false) {
                $insertTag = $pdo->prepare(
                    'INSERT INTO tags (slug, name) VALUES (:slug, :name)'
                );
                $insertTag->execute(['slug' => $tag['slug'], 'name' => $tag['name']]);
                $tagId = (int) $pdo->lastInsertId();
            }

            $linkTag = $pdo->prepare(
                'INSERT IGNORE INTO event_tags (event_id, tag_id)
                 VALUES (:event_id, :tag_id)'
            );
            $linkTag->execute(['event_id' => $id, 'tag_id' => (int) $tagId]);
        }

        $pdo->commit();
        send_json([
            'ok' => true,
            'event' => fetch_event_by_id($pdo, $id),
        ]);
    }

    if ($method === 'DELETE') {
        $pdo->beginTransaction();

        $existingStatement = $pdo->prepare(
            'SELECT id FROM events WHERE id = :id LIMIT 1'
        );
        $existingStatement->execute(['id' => $id]);
        if ($existingStatement->fetchColumn() === false) {
            $pdo->rollBack();
            send_json(['ok' => false, 'error' => 'Event not found.'], 404);
        }

        $deleteFacts = $pdo->prepare(
            'DELETE FROM event_facts WHERE event_id = :event_id'
        );
        $deleteFacts->execute(['event_id' => $id]);

        $deleteTags = $pdo->prepare(
            'DELETE FROM event_tags WHERE event_id = :event_id'
        );
        $deleteTags->execute(['event_id' => $id]);

        $deleteEvent = $pdo->prepare(
            'DELETE FROM events WHERE id = :id'
        );
        $deleteEvent->execute(['id' => $id]);

        $pdo->commit();
        send_json(['ok' => true, 'deleted_id' => $id]);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Admin events API request failed: ' . $e->getMessage());
    send_json([
        'ok' => false,
        'error' => 'Unable to complete the request.',
    ], 500);
}
