<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('Vary: Accept');

function sendJsonResponse(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
    );
}

function sendJsonError(int $status, string $message): void
{
    sendJsonResponse($status, [
        'status' => 'error',
        'message' => $message,
    ]);
    exit;
}

function readOptionalStringFilter(string $name, int $maxLength, bool $allowEmpty = false): ?string
{
    if (!array_key_exists($name, $_GET)) {
        return null;
    }

    $value = $_GET[$name];
    if (!is_string($value)) {
        sendJsonError(400, 'Invalid ' . $name . ' filter.');
    }

    $value = trim($value);
    $characterCount = preg_match_all('/./us', $value);

    if (
        $characterCount === false
        || $characterCount > $maxLength
        || ($value === '' && !$allowEmpty)
    ) {
        sendJsonError(400, 'Invalid ' . $name . ' filter.');
    }

    return $value === '' ? null : $value;
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
        header('Allow: GET');
        sendJsonError(405, 'Method not allowed.');
    }

    $era = readOptionalStringFilter('era', 100);
    if ($era !== null && preg_match('/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/', $era) !== 1) {
        sendJsonError(400, 'Invalid era filter.');
    }

    $category = readOptionalStringFilter('category', 20);
    $availableCategories = ['cosmos', 'geology', 'biology', 'humanity', 'technology', 'future'];
    if ($category !== null && !in_array($category, $availableCategories, true)) {
        sendJsonError(400, 'Invalid category filter.');
    }

    $tag = readOptionalStringFilter('tag', 80);
    if ($tag !== null && preg_match('/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/', $tag) !== 1) {
        sendJsonError(400, 'Invalid tag filter.');
    }

    $minSignificance = null;
    if (array_key_exists('min_significance', $_GET)) {
        $value = $_GET['min_significance'];
        if (!is_string($value)) {
            sendJsonError(400, 'Invalid min_significance filter.');
        }
        $value = trim($value);
        if (preg_match('/\A[1-3]\z/', $value) !== 1) {
            sendJsonError(400, 'Invalid min_significance filter.');
        }
        $minSignificance = (int) $value;
    }

    $search = readOptionalStringFilter('q', 100, true);

    $pdo = getDatabaseConnection();

    $eraSql = 'SELECT id, slug, name, subtitle, time_range_label,
                      years_from_present_start, years_from_present_end,
                      description, theme_bg, theme_surface, theme_text,
                      theme_muted, theme_accent, theme_style, sort_order
               FROM eras';
    $eraParameters = [];
    if ($era !== null) {
        $eraSql .= ' WHERE slug = :era_slug';
        $eraParameters['era_slug'] = $era;
    }
    $eraSql .= ' ORDER BY sort_order ASC LIMIT 101';

    $eraStatement = $pdo->prepare($eraSql);
    $eraStatement->execute($eraParameters);
    $eraRows = $eraStatement->fetchAll(PDO::FETCH_ASSOC);
    $erasLimited = count($eraRows) > 100;
    if ($erasLimited) {
        $eraRows = array_slice($eraRows, 0, 100);
    }

    $eventSql = 'SELECT e.id, e.era_id, e.slug, e.title, e.year_label,
                        e.years_from_present, e.summary, e.deep_dive,
                        e.significance_level, e.category, e.demo_key,
                        e.image_url, e.is_published, e.sort_order
                 FROM events AS e
                 INNER JOIN eras AS era ON era.id = e.era_id
                 WHERE e.is_published = 1';
    $eventParameters = [];

    if ($era !== null) {
        $eventSql .= ' AND era.slug = :era_slug';
        $eventParameters['era_slug'] = $era;
    }
    if ($category !== null) {
        $eventSql .= ' AND e.category = :category';
        $eventParameters['category'] = $category;
    }
    if ($minSignificance !== null) {
        $eventSql .= ' AND e.significance_level >= :min_significance';
        $eventParameters['min_significance'] = $minSignificance;
    }
    if ($search !== null) {
        $eventSql .= ' AND (
            e.title LIKE :search_title ESCAPE \'!\'
            OR e.summary LIKE :search_summary ESCAPE \'!\'
            OR e.deep_dive LIKE :search_deep_dive ESCAPE \'!\'
            OR e.year_label LIKE :search_year_label ESCAPE \'!\'
        )';
        $escapedSearch = strtr($search, [
            '!' => '!!',
            '%' => '!%',
            '_' => '!_',
        ]);
        $searchPattern = '%' . $escapedSearch . '%';
        $eventParameters['search_title'] = $searchPattern;
        $eventParameters['search_summary'] = $searchPattern;
        $eventParameters['search_deep_dive'] = $searchPattern;
        $eventParameters['search_year_label'] = $searchPattern;
    }
    if ($tag !== null) {
        $eventSql .= ' AND EXISTS (
            SELECT 1
            FROM event_tags AS et
            INNER JOIN tags AS t ON t.id = et.tag_id
            WHERE et.event_id = e.id
              AND t.slug = :tag_slug
        )';
        $eventParameters['tag_slug'] = $tag;
    }
    $eventSql .= ' ORDER BY e.sort_order ASC LIMIT 501';

    $eventStatement = $pdo->prepare($eventSql);
    $eventStatement->execute($eventParameters);
    $eventRows = $eventStatement->fetchAll(PDO::FETCH_ASSOC);
    $resultsLimited = count($eventRows) > 500;
    if ($resultsLimited) {
        $eventRows = array_slice($eventRows, 0, 500);
    }
    $eventIds = array_map(
        static fn (array $event): int => (int) $event['id'],
        $eventRows
    );

    $factsByEvent = [];
    $tagsByEvent = [];

    if ($eventIds !== []) {
        $placeholders = implode(',', array_fill(0, count($eventIds), '?'));

        $factsStatement = $pdo->prepare(
            'SELECT event_id, fact_label, fact_value
             FROM event_facts
             WHERE event_id IN (' . $placeholders . ')
             ORDER BY sort_order ASC
             LIMIT 50001'
        );
        $factsStatement->execute($eventIds);
        foreach ($factsStatement->fetchAll(PDO::FETCH_ASSOC) as $fact) {
            $eventId = (int) $fact['event_id'];
            $factsByEvent[$eventId][] = [
                'label' => $fact['fact_label'],
                'value' => $fact['fact_value'],
            ];
        }

        $tagsStatement = $pdo->prepare(
            'SELECT et.event_id, t.slug, t.name
             FROM event_tags AS et
             INNER JOIN tags AS t ON t.id = et.tag_id
             WHERE et.event_id IN (' . $placeholders . ')
             ORDER BY t.name ASC
             LIMIT 50001'
        );
        $tagsStatement->execute($eventIds);
        foreach ($tagsStatement->fetchAll(PDO::FETCH_ASSOC) as $eventTag) {
            $eventId = (int) $eventTag['event_id'];
            $tagsByEvent[$eventId][] = [
                'slug' => $eventTag['slug'],
                'name' => $eventTag['name'],
            ];
        }
    }

    $availableTagsStatement = $pdo->prepare(
        'SELECT slug, name FROM tags ORDER BY name ASC LIMIT 201'
    );
    $availableTagsStatement->execute();
    $availableTags = $availableTagsStatement->fetchAll(PDO::FETCH_ASSOC);
    $tagsLimited = count($availableTags) > 200;
    if ($tagsLimited) {
        $availableTags = array_slice($availableTags, 0, 200);
    }

    $erasById = [];
    foreach ($eraRows as $eraRow) {
        $eraId = (int) $eraRow['id'];
        $erasById[$eraId] = [
            'id' => $eraId,
            'slug' => $eraRow['slug'],
            'name' => $eraRow['name'],
            'subtitle' => $eraRow['subtitle'],
            'time_range_label' => $eraRow['time_range_label'],
            'years_from_present_start' => (float) $eraRow['years_from_present_start'],
            'years_from_present_end' => (float) $eraRow['years_from_present_end'],
            'description' => $eraRow['description'],
            'sort_order' => (int) $eraRow['sort_order'],
            'theme' => [
                'bg' => $eraRow['theme_bg'],
                'surface' => $eraRow['theme_surface'],
                'text' => $eraRow['theme_text'],
                'muted' => $eraRow['theme_muted'],
                'accent' => $eraRow['theme_accent'],
                'style' => $eraRow['theme_style'],
            ],
            'events' => [],
        ];
    }

    foreach ($eventRows as $eventRow) {
        $eventId = (int) $eventRow['id'];
        $eraId = (int) $eventRow['era_id'];

        if (!isset($erasById[$eraId])) {
            continue;
        }

        $erasById[$eraId]['events'][] = [
            'id' => $eventId,
            'era_id' => $eraId,
            'slug' => $eventRow['slug'],
            'title' => $eventRow['title'],
            'year_label' => $eventRow['year_label'],
            'years_from_present' => (float) $eventRow['years_from_present'],
            'summary' => $eventRow['summary'],
            'deep_dive' => $eventRow['deep_dive'],
            'significance_level' => (int) $eventRow['significance_level'],
            'category' => $eventRow['category'],
            'demo_key' => $eventRow['demo_key'],
            'image_url' => $eventRow['image_url'],
            'is_published' => (int) $eventRow['is_published'],
            'sort_order' => (int) $eventRow['sort_order'],
            'facts' => $factsByEvent[$eventId] ?? [],
            'tags' => $tagsByEvent[$eventId] ?? [],
        ];
    }

    $omitEmptyEras = $category !== null
        || $tag !== null
        || $minSignificance !== null
        || $search !== null;
    $responseEras = [];
    foreach ($erasById as $eraData) {
        if ($omitEmptyEras && $eraData['events'] === []) {
            continue;
        }
        $responseEras[] = $eraData;
    }

    $filters = [];
    foreach ([
        'era' => $era,
        'category' => $category,
        'tag' => $tag,
        'min_significance' => $minSignificance,
        'q' => $search,
    ] as $filterName => $filterValue) {
        if ($filterValue !== null) {
            $filters[$filterName] = $filterValue;
        }
    }

    sendJsonResponse(200, [
        'status' => 'ok',
        'data' => [
            'meta' => [
                'total_eras' => count($responseEras),
                'total_events' => count($eventRows),
                'results_limited' => $resultsLimited,
                'metadata_limited' => $erasLimited || $tagsLimited,
                'result_limit' => 500,
                'available_categories' => $availableCategories,
                'available_tags' => $availableTags,
                'filters' => $filters,
            ],
            'eras' => $responseEras,
        ],
    ]);
} catch (Throwable $e) {
    error_log('Timeline API request failed: ' . $e->getMessage());
    sendJsonError(500, 'Unable to load timeline data.');
}
