<?php
declare(strict_types=1);

require_once __DIR__ . '/config/security.php';

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');

$pageTitle = 'The Timeline of Everything';
?>
<!DOCTYPE html>
<html lang="en" data-theme-style="cosmic">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="Explore 13.8 billion years of cosmic, geological, biological, human, technological, and future history.">
    <meta name="theme-color" content="#050510">
    <meta property="og:title" content="The Timeline of Everything">
    <meta property="og:description" content="Journey from 13.8 billion years ago to the far future.">
    <meta property="og:type" content="website">
    <title><?php echo htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8'); ?></title>
    <link rel="stylesheet" href="assets/css/style.css">
    <script type="module" src="assets/js/app.js" defer></script>
</head>
<body>
    <a href="#main-content" class="skip-link">Skip to timeline</a>

    <header class="hud-header">
        <div
            id="scroll-progress-bar"
            class="scroll-progress-bar"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow="0"
        ></div>

        <button
            type="button"
            id="nav-toggle"
            class="nav-toggle"
            aria-expanded="false"
            aria-controls="era-sidebar"
        >Eras</button>

        <p class="hud-brand">The Timeline of Everything</p>
        <div class="hud-telemetry" aria-live="polite">
            <span id="hud-era-name">Loading era</span>
            <time id="hud-time-range">13.8 billion years ago</time>
        </div>
    </header>

    <div class="app-shell">
        <aside id="era-sidebar" class="era-sidebar" aria-label="Eras Navigation">
            <h2>Epochs</h2>
            <ol id="era-nav-list" class="era-nav-list"></ol>
            <p class="nav-hint">Use the era links or cosmic scale to move through epochs.</p>
        </aside>

        <main id="main-content" class="main-content">
            <section class="hero" aria-labelledby="hero-title">
                <h1 id="hero-title">The Timeline of Everything</h1>
                <p class="hero-subtitle">
                    Journey from 13.8 billion years ago to the far future.
                </p>
                <div id="hero-stats" class="hero-stats"></div>
                <a href="#timeline-root" class="hero-cta">Begin the Journey</a>
            </section>

            <section class="controls-bar" aria-label="Timeline Filters">
                <div class="control-field">
                    <label for="filter-search">Search timeline</label>
                    <input id="filter-search" type="search" name="q" autocomplete="off" placeholder="Search milestones">
                </div>

                <div class="control-field">
                    <label for="filter-category">Category</label>
                    <select id="filter-category" name="category">
                        <option value="">All Categories</option>
                        <option value="cosmos">cosmos</option>
                        <option value="geology">geology</option>
                        <option value="biology">biology</option>
                        <option value="humanity">humanity</option>
                        <option value="technology">technology</option>
                        <option value="future">future</option>
                    </select>
                </div>

                <div class="control-field">
                    <label for="filter-tag">Tag</label>
                    <select id="filter-tag" name="tag">
                        <option value="">All Tags</option>
                    </select>
                </div>

                <div class="control-field">
                    <label for="filter-significance">Zoom / Significance</label>
                    <select id="filter-significance" name="min_significance">
                        <option value="1">All Milestones</option>
                        <option value="2">Major &amp; Epoch-Defining</option>
                        <option value="3">Epoch-Defining Only</option>
                    </select>
                </div>

                <button type="button" id="filter-reset" class="btn-reset">Reset</button>
                <button type="button" id="btn-shortcuts" class="shortcuts-trigger" aria-haspopup="dialog" aria-controls="shortcuts-modal" title="Keyboard shortcuts (?)" commandfor="shortcuts-modal" command="show-modal">Shortcuts <kbd>?</kbd></button>
                <p id="results-count" class="results-count" aria-live="polite"></p>
            </section>

            <div id="timeline-status" class="timeline-status" role="status" aria-live="polite">
                Loading timeline data...
            </div>
            <div id="keyboard-nav-status" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></div>
            <div id="timeline-root" class="timeline-root"></div>

            <noscript>
                <p class="noscript-notice">
                    JavaScript is required to explore the interactive Timeline of Everything.
                </p>
            </noscript>

            <footer class="site-footer">
                <p>End of Known Time</p>
                <button type="button" id="back-to-top" class="btn-top">Return to the Big Bang</button>
            </footer>
        </main>
    </div>

<section id="cosmic-scrubber-dock" class="scrubber-dock" aria-label="Logarithmic Cosmic Time Scale">
    <button type="button" id="scrubber-toggle" class="scrubber-toggle" aria-expanded="true" aria-controls="cosmic-scrubber">
        Cosmic Scale
    </button>
    <div id="cosmic-scrubber" class="cosmic-scrubber"></div>
</section>

    <dialog id="event-modal" class="event-modal" aria-labelledby="modal-title">
        <article class="modal-card">
            <button type="button" id="modal-close" class="modal-close" aria-label="Close details">&times;</button>

            <div class="modal-meta">
                <span id="modal-era" class="modal-badge"></span>
                <span id="modal-category" class="modal-badge"></span>
                <time id="modal-year" class="modal-year"></time>
            </div>

            <h2 id="modal-title"></h2>
            <p id="modal-summary" class="modal-summary"></p>
            <div id="modal-deep-dive" class="modal-deep-dive"></div>

            <section class="modal-section">
                <h3>Key Facts</h3>
                <dl id="modal-facts" class="modal-facts"></dl>
            </section>

            <section class="modal-section">
                <h3>Related Tags</h3>
                <ul id="modal-tags" class="modal-tags"></ul>
            </section>

<div class="modal-footer">
    <div class="modal-navigation" aria-label="Milestone navigation">
        <button type="button" id="modal-prev-btn" class="modal-nav-btn">Previous</button>
        <button type="button" id="modal-next-btn" class="modal-nav-btn">Next</button>
    </div>
    <div class="modal-footer-actions">
        <button type="button" id="modal-share-btn" class="modal-share-btn">
            Copy Link to Milestone
        </button>
        <span id="modal-share-status" class="modal-share-status" role="status" aria-live="polite"></span>
    </div>
</div>

            <div id="modal-demo" class="modal-demo"></div>
        </article>
    </dialog>

    <dialog id="shortcuts-modal" class="shortcuts-modal" aria-labelledby="shortcuts-modal-title">
        <article class="modal-card">
            <header class="shortcuts-modal-header">
                <h2 id="shortcuts-modal-title">Keyboard Shortcuts</h2>
                <button type="button" id="shortcuts-modal-close" class="shortcuts-modal-close" aria-label="Close shortcuts guide" commandfor="shortcuts-modal" command="close">&times;</button>
            </header>

            <dl class="shortcuts-list">
                <div>
                    <dt><kbd>J</kbd> / <kbd>K</kbd></dt>
                    <dd>Step to next / previous milestone</dd>
                </div>
                <div>
                    <dt><kbd>Enter</kbd></dt>
                    <dd>Open focused milestone details &amp; interactive lab</dd>
                </div>
                <div>
                    <dt><kbd>[</kbd> / <kbd>]</kbd></dt>
                    <dd>Jump to previous / next era</dd>
                </div>
                <div>
                    <dt><kbd>1</kbd>&ndash;<kbd>9</kbd></dt>
                    <dd>Jump directly to an era by number</dd>
                </div>
                <div>
                    <dt><kbd>/</kbd></dt>
                    <dd>Focus milestone search</dd>
                </div>
                <div>
                    <dt><kbd>?</kbd></dt>
                    <dd>Toggle this shortcuts guide</dd>
                </div>
                <div>
                    <dt><kbd>Esc</kbd></dt>
                    <dd>Close active modal or exit search</dd>
                </div>
            </dl>

            <footer class="modal-footer">
                <p class="nav-hint">Shortcuts pause automatically while typing in search or interacting with sliders.</p>
            </footer>
        </article>
    </dialog>
</body>
</html>
