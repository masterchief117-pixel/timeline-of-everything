<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/auth.php';

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store, no-cache, must-revalidate');

function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

$admin = require_admin_page('login.php');
$csrfToken = get_csrf_token();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="<?= e($csrfToken) ?>">
    <title>Admin CMS | The Timeline of Everything</title>
    <link rel="stylesheet" href="../assets/css/admin.css">
</head>
<body>
    <header class="admin-topbar">
        <div class="admin-brand">Timeline of Everything · CMS</div>
        <div class="admin-topbar-controls">
            <span class="admin-signed-in">Signed in as <?= e($admin['username']) ?></span>
            <a class="admin-btn" href="../index.php" target="_blank" rel="noopener">View Live Timeline ↗</a>
            <button type="button" id="btn-change-password" class="admin-btn">Change Password</button>
            <button type="button" id="btn-export-json" class="admin-btn">Export JSON</button>
            <form method="post" action="login.php" class="admin-logout-form">
                <input type="hidden" name="action" value="logout">
                <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
                <button type="submit" class="admin-btn admin-btn-danger">Sign Out</button>
            </form>
        </div>
    </header>

    <div id="admin-toast" class="admin-toast" role="status" aria-live="polite" hidden></div>

    <section class="admin-stats" aria-label="Database summary">
        <article class="admin-stat-card">
            <strong id="stat-eras">0</strong>
            <span>Eras</span>
        </article>
        <article class="admin-stat-card">
            <strong id="stat-events">0</strong>
            <span>Milestones</span>
        </article>
        <article class="admin-stat-card">
            <strong id="stat-tags">0</strong>
            <span>Tags</span>
        </article>
        <article class="admin-stat-card">
            <strong id="stat-demos">0</strong>
            <span>Interactive Sims</span>
        </article>
    </section>

    <main class="admin-main">
        <div class="admin-tabs" role="tablist" aria-label="Admin sections">
            <button type="button" id="tab-events" class="admin-tab is-active" role="tab" aria-selected="true" aria-controls="panel-events">Milestones</button>
            <button type="button" id="tab-eras" class="admin-tab" role="tab" aria-selected="false" aria-controls="panel-eras">Eras &amp; Themes</button>
        </div>

        <section id="panel-events" class="admin-panel" role="tabpanel" aria-labelledby="tab-events">
            <div class="admin-toolbar">
                <input type="search" id="admin-event-search" aria-label="Filter milestones by text" placeholder="Filter milestones...">
                <select id="admin-event-era-filter" aria-label="Filter milestones by era">
                    <option value="">All Eras</option>
                </select>
                <button type="button" id="btn-new-event" class="admin-btn admin-btn-primary">+ New Milestone</button>
            </div>

            <div class="admin-table-wrap">
                <table id="events-table" class="admin-table">
                    <thead>
                        <tr>
                            <th scope="col">Milestone</th>
                            <th scope="col">Era</th>
                            <th scope="col">Date</th>
                            <th scope="col">Category</th>
                            <th scope="col">Significance</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody id="events-tbody"></tbody>
                </table>
            </div>
        </section>

        <section id="panel-eras" class="admin-panel" role="tabpanel" aria-labelledby="tab-eras" hidden>
            <div class="admin-toolbar">
                <h2>Manage Eras</h2>
                <button type="button" id="btn-new-era" class="admin-btn admin-btn-primary">+ New Era</button>
            </div>

            <div class="admin-table-wrap">
                <table id="eras-table" class="admin-table">
                    <thead>
                        <tr>
                            <th scope="col">Order</th>
                            <th scope="col">Era</th>
                            <th scope="col">Span</th>
                            <th scope="col">Palette</th>
                            <th scope="col">Milestones</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody id="eras-tbody"></tbody>
                </table>
            </div>
        </section>
    </main>

    <dialog id="event-editor-modal" class="admin-modal">
        <form id="event-form" class="admin-form" novalidate>
            <div class="admin-modal-header">
                <h2 id="event-modal-title">New Milestone</h2>
                <button type="button" id="event-modal-close" class="admin-modal-close" aria-label="Close">&times;</button>
            </div>

            <div id="event-form-error" class="admin-form-error" role="alert" hidden></div>
            <input type="hidden" id="event-id" name="id">

            <div class="admin-form-grid">
                <div class="admin-field">
                    <label for="event-era">Era</label>
                    <select id="event-era" name="era_id" required></select>
                </div>

                <div class="admin-field">
                    <label for="event-title">Title</label>
                    <input id="event-title" name="title" type="text" maxlength="200" required>
                </div>

                <div class="admin-field">
                    <label for="event-slug">Slug</label>
                    <input id="event-slug" name="slug" type="text" maxlength="150" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="event-slug-hint">
                    <small id="event-slug-hint">Leave blank to generate from the title.</small>
                </div>

                <div class="admin-field">
                    <label for="event-year-label">Display Date</label>
                    <input id="event-year-label" name="year_label" type="text" maxlength="120" required>
                </div>

                <div class="admin-field">
                    <label for="event-years">Years from Present</label>
                    <input id="event-years" name="years_from_present" type="number" step="any" required>
                </div>

                <div class="admin-field">
                    <label for="event-sort">Display Order</label>
                    <input id="event-sort" name="sort_order" type="number" min="0" step="1" value="0" required>
                </div>

                <div class="admin-field">
                    <label for="event-category">Category</label>
                    <select id="event-category" name="category" required>
                        <option value="cosmos">Cosmos</option>
                        <option value="geology">Geology</option>
                        <option value="biology">Biology</option>
                        <option value="humanity">Humanity</option>
                        <option value="technology">Technology</option>
                        <option value="future">Future</option>
                    </select>
                </div>

                <div class="admin-field">
                    <label for="event-significance">Significance</label>
                    <select id="event-significance" name="significance_level" required>
                        <option value="1">1</option>
                        <option value="2" selected>2</option>
                        <option value="3">3</option>
                    </select>
                </div>

                <div class="admin-field">
                    <label for="event-demo">Interactive Simulation</label>
                    <select id="event-demo" name="demo_key">
                        <option value="">None (No interactive simulation)</option>
                        <option value="big-bang">Big Bang &amp; Cosmic Inflation (big-bang)</option>
                        <option value="plate-tectonics">Plate Tectonics &amp; Continental Drift (plate-tectonics)</option>
                        <option value="evolution-branch">Evolution &amp; Branching Speciation (evolution-branch)</option>
                        <option value="cosmic-entropy">Cosmic Entropy &amp; Heat Death (cosmic-entropy)</option>
                        <option value="network-cascade">Information &amp; Network Cascade (network-cascade)</option>
                    </select>
                </div>

                <div class="admin-field">
                    <label for="event-image">Image URL</label>
                    <input id="event-image" name="image_url" type="text" maxlength="500">
                </div>

                <div class="admin-field">
                    <label for="event-published">Publication Status</label>
                    <select id="event-published" name="is_published">
                        <option value="1">Published</option>
                        <option value="0">Unpublished</option>
                    </select>
                </div>

                <div class="admin-field admin-field-full">
                    <label for="event-summary">Summary</label>
                    <textarea id="event-summary" name="summary" rows="4" required></textarea>
                </div>

                <div class="admin-field admin-field-full">
                    <label for="event-details">Full Description / Details</label>
                    <textarea id="event-details" name="deep_dive" rows="7"></textarea>
                </div>
            </div>

            <fieldset class="admin-facts">
                <legend>Key Facts</legend>
                <div id="event-facts-list" class="admin-facts-list"></div>
                <button type="button" id="btn-add-fact" class="admin-btn">+ Add Fact</button>
            </fieldset>

            <div class="admin-field">
                <label for="event-tags">Tags</label>
                <input id="event-tags" name="tags" type="text" list="existing-tags-list" placeholder="comma-separated tags">
                <datalist id="existing-tags-list"></datalist>
            </div>

            <div class="admin-modal-footer">
                <button type="button" id="event-form-cancel" class="admin-btn">Cancel</button>
                <button type="submit" id="event-form-submit" class="admin-btn admin-btn-primary">Save Milestone</button>
            </div>
        </form>
    </dialog>

    <dialog id="era-editor-modal" class="admin-modal">
        <form id="era-form" class="admin-form" novalidate>
            <div class="admin-modal-header">
                <h2 id="era-modal-title">New Era</h2>
                <button type="button" id="era-modal-close" class="admin-modal-close" aria-label="Close">&times;</button>
            </div>

            <div id="era-form-error" class="admin-form-error" role="alert" hidden></div>
            <input type="hidden" id="era-id" name="id">

            <div class="admin-form-grid">
                <div class="admin-field">
                    <label for="era-name">Title / Name</label>
                    <input id="era-name" name="name" type="text" maxlength="150" required>
                </div>

                <div class="admin-field">
                    <label for="era-slug">Slug</label>
                    <input id="era-slug" name="slug" type="text" maxlength="100" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="era-slug-hint">
                    <small id="era-slug-hint">Leave blank to generate from the name.</small>
                </div>

                <div class="admin-field">
                    <label for="era-time-range">Time Span / Date Range</label>
                    <input id="era-time-range" name="time_range_label" type="text" maxlength="120" required>
                </div>

                <div class="admin-field">
                    <label for="era-subtitle">Subtitle</label>
                    <input id="era-subtitle" name="subtitle" type="text" maxlength="255">
                </div>

                <div class="admin-field">
                    <label for="era-years-start">Years From Present — Start</label>
                    <input id="era-years-start" name="years_from_present_start" type="number" step="any" required>
                </div>

                <div class="admin-field">
                    <label for="era-years-end">Years From Present — End</label>
                    <input id="era-years-end" name="years_from_present_end" type="number" step="any" required>
                </div>

                <div class="admin-field">
                    <label for="era-sort">Display Order</label>
                    <input id="era-sort" name="sort_order" type="number" min="0" step="1" value="0" required>
                </div>

                <div class="admin-field">
                    <label for="era-theme-style">Theme Style</label>
                    <select id="era-theme-style" name="theme_style" required>
                        <option value="cosmic">Cosmic</option>
                        <option value="geological">Geological</option>
                        <option value="biological">Biological</option>
                        <option value="historical">Historical</option>
                        <option value="modern">Modern</option>
                        <option value="futuristic">Futuristic</option>
                    </select>
                </div>

                <div class="admin-field admin-field-full">
                    <label for="era-description">Description</label>
                    <textarea id="era-description" name="description" rows="5" required></textarea>
                </div>

                <div class="admin-field">
                    <label for="era-theme-bg">Background Color</label>
                    <input id="era-theme-bg" name="theme_bg" type="color" value="#050510" required>
                </div>

                <div class="admin-field">
                    <label for="era-theme-surface">Surface Color</label>
                    <input id="era-theme-surface" name="theme_surface" type="color" value="#111122" required>
                </div>

                <div class="admin-field">
                    <label for="era-theme-text">Text Color</label>
                    <input id="era-theme-text" name="theme_text" type="color" value="#f1f5f9" required>
                </div>

                <div class="admin-field">
                    <label for="era-theme-muted">Muted Color</label>
                    <input id="era-theme-muted" name="theme_muted" type="color" value="#94a3b8" required>
                </div>

                <div class="admin-field">
                    <label for="era-theme-accent">Accent Color</label>
                    <input id="era-theme-accent" name="theme_accent" type="color" value="#a855f7" required>
                </div>
            </div>

            <div class="admin-modal-footer">
                <button type="button" id="era-form-cancel" class="admin-btn">Cancel</button>
                <button type="submit" id="era-form-submit" class="admin-btn admin-btn-primary">Save Era</button>
            </div>
        </form>
    </dialog>

    <dialog id="password-modal" class="admin-modal" aria-labelledby="password-modal-title">
        <form id="password-form" class="admin-form" novalidate>
            <div class="admin-modal-header">
                <h2 id="password-modal-title">Change Password</h2>
                <button type="button" id="password-modal-close" class="admin-modal-close" aria-label="Close modal">&times;</button>
            </div>
            <div id="password-form-error" class="admin-form-error" role="alert" hidden></div>

            <div class="admin-field">
                <label for="current-password">Current Password</label>
                <input type="password" id="current-password" name="current_password" required autocomplete="current-password">
            </div>

            <div class="admin-field">
                <label for="new-password">New Password</label>
                <input type="password" id="new-password" name="new_password" required minlength="10" maxlength="128" autocomplete="new-password" aria-describedby="new-password-hint">
                <small id="new-password-hint">At least 10 characters.</small>
            </div>

            <div class="admin-field">
                <label for="confirm-password">Confirm New Password</label>
                <input type="password" id="confirm-password" name="confirm_password" required minlength="10" maxlength="128" autocomplete="new-password">
            </div>

            <div class="admin-modal-footer">
                <button type="button" id="password-form-cancel" class="admin-btn">Cancel</button>
                <button type="submit" id="password-form-submit" class="admin-btn admin-btn-primary">Update Password</button>
            </div>
        </form>
    </dialog>

    <script type="module" src="../assets/js/admin.js"></script>
</body>
</html>
