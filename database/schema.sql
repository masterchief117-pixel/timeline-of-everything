CREATE TABLE IF NOT EXISTS eras (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(100) NOT NULL,
    name VARCHAR(150) NOT NULL,
    subtitle VARCHAR(255) DEFAULT NULL,
    time_range_label VARCHAR(120) NOT NULL,
    years_from_present_start DOUBLE NOT NULL,
    years_from_present_end DOUBLE NOT NULL,
    description TEXT NOT NULL,
    theme_bg VARCHAR(20) NOT NULL DEFAULT '#050510',
    theme_surface VARCHAR(20) NOT NULL DEFAULT '#111122',
    theme_text VARCHAR(20) NOT NULL DEFAULT '#f1f5f9',
    theme_muted VARCHAR(20) NOT NULL DEFAULT '#94a3b8',
    theme_accent VARCHAR(20) NOT NULL DEFAULT '#a855f7',
    theme_style ENUM('cosmic', 'geological', 'biological', 'historical', 'modern', 'futuristic') NOT NULL DEFAULT 'cosmic',
    sort_order INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_eras_slug (slug),
    KEY idx_eras_sort_order (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    era_id INT UNSIGNED NOT NULL,
    slug VARCHAR(150) NOT NULL,
    title VARCHAR(200) NOT NULL,
    year_label VARCHAR(120) NOT NULL,
    years_from_present DOUBLE NOT NULL,
    summary TEXT NOT NULL,
    deep_dive MEDIUMTEXT DEFAULT NULL,
    significance_level TINYINT UNSIGNED NOT NULL DEFAULT 2,
    category ENUM('cosmos', 'geology', 'biology', 'humanity', 'technology', 'future') NOT NULL,
    demo_key VARCHAR(100) DEFAULT NULL,
    image_url VARCHAR(500) DEFAULT NULL,
    is_published TINYINT(1) NOT NULL DEFAULT 1,
    sort_order INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_events_slug (slug),
    KEY idx_events_era_published_sort (era_id, is_published, sort_order),
    KEY idx_events_category_significance (category, significance_level),
    CONSTRAINT fk_events_era
        FOREIGN KEY (era_id) REFERENCES eras (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_facts (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    event_id INT UNSIGNED NOT NULL,
    fact_label VARCHAR(100) NOT NULL,
    fact_value VARCHAR(255) NOT NULL,
    sort_order INT UNSIGNED NOT NULL DEFAULT 1,
    PRIMARY KEY (id),
    KEY idx_event_facts_event_sort (event_id, sort_order),
    CONSTRAINT fk_event_facts_event
        FOREIGN KEY (event_id) REFERENCES events (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tags (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(80) NOT NULL,
    name VARCHAR(80) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_tags_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_tags (
    event_id INT UNSIGNED NOT NULL,
    tag_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (event_id, tag_id),
    KEY idx_event_tags_tag_id (tag_id),
    CONSTRAINT fk_event_tags_event
        FOREIGN KEY (event_id) REFERENCES events (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_event_tags_tag
        FOREIGN KEY (tag_id) REFERENCES tags (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
