<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/auth.php';

function send_export_error(int $status, string $message): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    header('X-Content-Type-Options: nosniff');
    echo json_encode([
        'ok' => false,
        'error' => $message,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    send_export_error(405, 'Method not allowed.');
}

$admin = require_admin_api(false);

try {
    $pdo = getDatabaseConnection();

    $exportLimitQueries = [
        ['sql' => 'SELECT 1 FROM eras LIMIT 251', 'limit' => 250],
        ['sql' => 'SELECT 1 FROM events LIMIT 5001', 'limit' => 5000],
        ['sql' => 'SELECT 1 FROM event_facts LIMIT 50001', 'limit' => 50000],
        ['sql' => 'SELECT 1 FROM tags LIMIT 1001', 'limit' => 1000],
        ['sql' => 'SELECT 1 FROM event_tags LIMIT 25001', 'limit' => 25000],
    ];
    foreach ($exportLimitQueries as $limitQuery) {
        $countStatement = $pdo->prepare($limitQuery['sql']);
        $countStatement->execute();
        if (count($countStatement->fetchAll(PDO::FETCH_COLUMN)) > $limitQuery['limit']) {
            send_export_error(
                413,
                'Dataset exceeds the safe JSON export limit. Reduce or archive records before exporting.'
            );
        }
    }

    $eraStatement = $pdo->prepare(
        'SELECT eras.id, eras.slug, eras.name, eras.subtitle,
                eras.time_range_label, eras.years_from_present_start,
                eras.years_from_present_end, eras.description,
                eras.theme_bg, eras.theme_surface, eras.theme_text,
                eras.theme_muted, eras.theme_accent, eras.theme_style,
                eras.sort_order, eras.created_at, eras.updated_at,
                COUNT(events.id) AS event_count
         FROM eras
         LEFT JOIN events ON events.era_id = eras.id
         GROUP BY eras.id
         ORDER BY eras.sort_order ASC, eras.id ASC'
    );
    $eraStatement->execute();
    $eraRows = $eraStatement->fetchAll(PDO::FETCH_ASSOC);
    $eras = [];
    foreach ($eraRows as $era) {
        $eras[] = [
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

    $eventStatement = $pdo->prepare(
        'SELECT e.id, e.era_id, era.slug AS era_slug, era.name AS era_name,
                e.slug, e.title, e.year_label, e.years_from_present,
                e.summary, e.deep_dive, e.significance_level, e.category,
                e.demo_key, e.image_url, e.is_published, e.sort_order,
                e.created_at, e.updated_at
         FROM events AS e
         INNER JOIN eras AS era ON era.id = e.era_id
         ORDER BY e.sort_order ASC, e.years_from_present DESC, e.id ASC'
    );
    $eventStatement->execute();
    $eventRows = $eventStatement->fetchAll(PDO::FETCH_ASSOC);

    $factsStatement = $pdo->prepare(
        'SELECT event_id, fact_label, fact_value
         FROM event_facts
         ORDER BY sort_order ASC, id ASC'
    );
    $factsStatement->execute();
    $factRows = $factsStatement->fetchAll(PDO::FETCH_ASSOC);
    $factsByEvent = [];
    foreach ($factRows as $fact) {
        $eventId = (int) $fact['event_id'];
        $factsByEvent[$eventId][] = [
            'label' => $fact['fact_label'],
            'value' => $fact['fact_value'],
            'fact_label' => $fact['fact_label'],
            'fact_value' => $fact['fact_value'],
        ];
    }

    $tagStatement = $pdo->prepare(
        'SELECT id, slug, name
         FROM tags
         ORDER BY name ASC, id ASC'
    );
    $tagStatement->execute();
    $tagRows = $tagStatement->fetchAll(PDO::FETCH_ASSOC);
    $tags = [];
    $tagsById = [];
    foreach ($tagRows as $tag) {
        $tagId = (int) $tag['id'];
        $tagData = [
            'slug' => $tag['slug'],
            'name' => $tag['name'],
        ];
        $tags[] = $tagData;
        $tagsById[$tagId] = $tagData;
    }

    $eventTagsStatement = $pdo->prepare(
        'SELECT et.event_id, et.tag_id
         FROM event_tags AS et
         INNER JOIN tags AS t ON t.id = et.tag_id
         ORDER BY et.event_id ASC, t.name ASC'
    );
    $eventTagsStatement->execute();
    $eventTagRows = $eventTagsStatement->fetchAll(PDO::FETCH_ASSOC);
    $tagsByEvent = [];
    foreach ($eventTagRows as $eventTag) {
        $eventId = (int) $eventTag['event_id'];
        $tagId = (int) $eventTag['tag_id'];
        if (isset($tagsById[$tagId])) {
            $tagsByEvent[$eventId][] = $tagsById[$tagId];
        }
    }

    $events = [];
    foreach ($eventRows as $event) {
        $eventId = (int) $event['id'];
        $events[] = [
            'id' => $eventId,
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
            'facts' => $factsByEvent[$eventId] ?? [],
            'tags' => $tagsByEvent[$eventId] ?? [],
        ];
    }

    $payload = [
        'meta' => [
            'project' => 'The Timeline of Everything',
            'schema_version' => '1.0',
            'exported_at' => gmdate('c'),
            'exported_by' => (string) $admin['username'],
            'counts' => [
                'eras' => count($eras),
                'events' => count($events),
                'facts' => count($factRows),
                'tags' => count($tags),
            ],
        ],
        'eras' => $eras,
        'events' => $events,
        'tags' => $tags,
    ];

    $json = json_encode(
        $payload,
        JSON_PRETTY_PRINT
            | JSON_UNESCAPED_UNICODE
            | JSON_UNESCAPED_SLASHES
            | JSON_THROW_ON_ERROR
    );
    $filename = 'timeline-backup-' . gmdate('Y-m-d-His') . '.json';

    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    header('X-Content-Type-Options: nosniff');
    echo $json;
    exit;
} catch (Throwable $e) {
    error_log('Admin export failed: ' . $e->getMessage());
    send_export_error(500, 'Failed to generate backup export.');
}
