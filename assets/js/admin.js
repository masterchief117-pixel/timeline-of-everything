const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';

const state = {
    events: [],
    eras: [],
    tags: [],
    searchQuery: '',
    selectedEraId: '',
    toastTimer: null
};

const SIMULATION_LABELS = {
    'big-bang': 'Big Bang',
    'plate-tectonics': 'Plate Tectonics',
    'evolution-branch': 'Evolution Branch',
    'cosmic-entropy': 'Cosmic Entropy',
    'network-cascade': 'Network Cascade'
};

class ApiError extends Error {
    constructor(status, message, fields = undefined) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.fields = fields;
    }
}

function byId(id) {
    return document.getElementById(id);
}

const passwordChangeElements = {
    trigger: byId('btn-change-password'),
    modal: byId('password-modal'),
    closeButton: byId('password-modal-close'),
    form: byId('password-form'),
    error: byId('password-form-error'),
    currentPassword: byId('current-password'),
    newPassword: byId('new-password'),
    confirmPassword: byId('confirm-password'),
    cancelButton: byId('password-form-cancel'),
    submitButton: byId('password-form-submit')
};
const btnExportJson = document.getElementById('btn-export-json');

function makeElement(tagName, className = '', text = '') {
    const element = document.createElement(tagName);
    if (className) {
        element.className = className;
    }
    if (text !== '') {
        element.textContent = text;
    }
    return element;
}

function setDemoKeySelection(selectEl, value) {
    selectEl.querySelectorAll('option[data-custom-demo="true"]').forEach((opt) => opt.remove());
    const normalized = (value || '').trim();

    if (normalized !== '' && !Array.from(selectEl.options).some((opt) => opt.value === normalized)) {
        const opt = document.createElement('option');
        opt.value = normalized;
        opt.textContent = `Custom (${normalized})`;
        opt.dataset.customDemo = 'true';
        selectEl.append(opt);
    }

    selectEl.value = normalized;
}

async function apiFetch(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');

    if (['POST', 'PUT', 'DELETE'].includes(method)) {
        headers.set('Content-Type', 'application/json');
        headers.set('X-CSRF-Token', csrfToken);
    }

    const response = await fetch(url, {
        ...options,
        method,
        headers,
        credentials: 'same-origin'
    });

    if (response.status === 401) {
        window.location.href = 'login.php';
        throw new ApiError(401, 'Authentication required.');
    }

    let data;
    try {
        data = await response.json();
    } catch (error) {
        throw new ApiError(response.status, 'The server returned an invalid response.');
    }

    if (!response.ok) {
        throw new ApiError(
            response.status,
            typeof data?.error === 'string' ? data.error : 'The request could not be completed.',
            data?.fields && typeof data.fields === 'object' ? data.fields : undefined
        );
    }

    return data;
}

function slugify(text) {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function showToast(message, type = 'success') {
    const toast = byId('admin-toast');
    if (!toast) {
        return;
    }

    window.clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.remove('is-success', 'is-error');
    toast.classList.add(type === 'error' ? 'is-error' : 'is-success');
    toast.hidden = false;
    state.toastTimer = window.setTimeout(() => {
        toast.hidden = true;
    }, 3500);
}

function extractDownloadFilename(disposition) {
    const match = typeof disposition === 'string'
        ? disposition.match(/(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i)
        : null;
    const filename = (match?.[1] ?? match?.[2] ?? '').trim().replace(/[\\/]/g, '');
    return filename || `timeline-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

async function handleExportJson() {
    btnExportJson.disabled = true;
    btnExportJson.textContent = 'Exporting...';

    try {
        const response = await fetch('../api/admin_export.php', {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' }
        });

        if (response.status === 401) {
            window.location.href = 'login.php';
            return;
        }

        if (!response.ok) {
            let message = 'Failed to export backup.';
            try {
                const data = await response.json();
                if (typeof data?.error === 'string') {
                    message = data.error;
                }
            } catch (error) {
                // Keep the generic message when the error body is not valid JSON.
            }
            throw new Error(message);
        }

        const blob = await response.blob();
        const filename = extractDownloadFilename(response.headers.get('Content-Disposition'));
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.append(anchor);
        try {
            anchor.click();
        } finally {
            anchor.remove();
        }
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        showToast(`Downloaded ${filename}`, 'success');
    } catch (error) {
        showToast(error.message || 'Failed to export backup.', 'error');
    } finally {
        btnExportJson.disabled = false;
        btnExportJson.textContent = 'Export JSON';
    }
}

function formatApiError(error) {
    const lines = [error.message || 'The request could not be completed.'];
    if (error.fields && typeof error.fields === 'object') {
        for (const [field, message] of Object.entries(error.fields)) {
            lines.push(`${field}: ${String(message)}`);
        }
    }
    return lines.join('\n');
}

function isAuthRedirect(error) {
    return error instanceof ApiError && error.status === 401;
}

function uniqueTags(tags) {
    const seen = new Set();
    const result = [];
    for (const tag of tags) {
        const name = typeof tag === 'string' ? tag.trim() : String(tag?.name || '').trim();
        const key = name.toLocaleLowerCase();
        if (name && !seen.has(key)) {
            seen.add(key);
            result.push(name);
        }
    }
    return result;
}

function populateSelect(select, eras, placeholder = null, selectedValue = '') {
    if (!select) {
        return;
    }
    select.replaceChildren();

    if (placeholder) {
        const option = makeElement('option', '', placeholder.label);
        option.value = placeholder.value;
        select.append(option);
    }

    for (const era of eras) {
        const option = makeElement('option', '', era.title || era.name || '');
        option.value = String(era.id);
        select.append(option);
    }

    if (selectedValue !== '') {
        select.value = String(selectedValue);
    }
}

async function loadAllData() {
    const [eventsData, erasData] = await Promise.all([
        apiFetch('../api/admin_events.php'),
        apiFetch('../api/admin_eras.php')
    ]);

    state.events = Array.isArray(eventsData.events) ? eventsData.events : [];
    state.eras = Array.isArray(erasData.eras) ? erasData.eras : [];
    if (eventsData.truncated || erasData.truncated) {
        showToast('Some records are beyond the safe admin list limit and are not displayed in this view.', 'error');
    }
    state.tags = uniqueTags([
        ...(Array.isArray(eventsData.tags) ? eventsData.tags : []),
        ...state.events.flatMap((event) => Array.isArray(event.tags) ? event.tags : [])
    ]);

    const statEras = byId('stat-eras');
    const statEvents = byId('stat-events');
    const statTags = byId('stat-tags');
    const statDemos = byId('stat-demos');
    if (statEras) statEras.textContent = String(state.eras.length);
    if (statEvents) statEvents.textContent = String(state.events.length);
    if (statTags) statTags.textContent = String(state.tags.length);
    if (statDemos) {
        statDemos.textContent = String(
            state.events.filter((event) => typeof event.demo_key === 'string' && event.demo_key.trim() !== '').length
        );
    }

    const eraFilter = byId('admin-event-era-filter');
    if (eraFilter) {
        const selected = state.selectedEraId || eraFilter.value;
        populateSelect(
            eraFilter,
            state.eras,
            { value: '', label: 'All Eras' },
            selected
        );
        state.selectedEraId = eraFilter.value;
    }

    populateSelect(byId('event-era'), state.eras, { value: '', label: 'Select an era' });

    const datalist = byId('existing-tags-list');
    if (datalist) {
        datalist.replaceChildren();
        for (const tag of state.tags) {
            const option = makeElement('option');
            option.value = tag;
            datalist.append(option);
        }
    }

    renderEventsTable();
    renderErasTable();
}

function eventMatchesFilters(event) {
    if (state.selectedEraId && String(event.era_id) !== String(state.selectedEraId)) {
        return false;
    }

    const query = state.searchQuery.trim().toLocaleLowerCase();
    if (!query) {
        return true;
    }

    const tags = Array.isArray(event.tags)
        ? event.tags.map((tag) => typeof tag === 'string' ? tag : tag?.name || '').join(' ')
        : '';
    const searchable = [
        event.title,
        event.slug,
        event.year_label,
        event.summary,
        event.category,
        tags
    ].map((value) => String(value || '')).join(' ').toLocaleLowerCase();

    return searchable.includes(query);
}

function appendActionButton(container, label, action, danger = false) {
    const button = makeElement(
        'button',
        `admin-btn admin-btn-sm${danger ? ' admin-btn-danger' : ''}`,
        label
    );
    button.type = 'button';
    button.addEventListener('click', action);
    container.append(button);
}

function renderEventsTable() {
    const tbody = byId('events-tbody');
    if (!tbody) {
        return;
    }
    tbody.replaceChildren();

    const visibleEvents = state.events.filter(eventMatchesFilters);
    if (visibleEvents.length === 0) {
        const row = makeElement('tr');
        const cell = makeElement('td', 'admin-empty-state', 'No milestones match these filters.');
        cell.colSpan = 6;
        cell.setAttribute('role', 'status');
        row.append(cell);
        tbody.append(row);
        return;
    }

    for (const event of visibleEvents) {
        const row = makeElement('tr');

        const titleCell = makeElement('td');
        const title = makeElement('strong', '', String(event.title || 'Untitled milestone'));
        const slug = makeElement('small', 'admin-muted admin-row-slug', String(event.slug || ''));
        slug.style.display = 'block';
        slug.style.color = 'var(--muted)';
        titleCell.append(title, slug);
        if (typeof event.demo_key === 'string' && event.demo_key.trim() !== '') {
            const badge = makeElement(
                'span',
                'category-pill sim-pill',
                SIMULATION_LABELS[event.demo_key] || event.demo_key
            );
            badge.title = `Simulation key: ${event.demo_key}`;
            titleCell.append(badge);
        }

        const era = state.eras.find((item) => String(item.id) === String(event.era_id));
        const eraCell = makeElement('td', '', String(event.era_name || era?.title || era?.name || '—'));
        const dateCell = makeElement('td', '', String(event.year_label || '—'));

        const categoryCell = makeElement('td');
        categoryCell.append(makeElement('span', 'category-pill', String(event.category || '—')));

        const significanceCell = makeElement('td');
        significanceCell.append(
            makeElement('span', 'significance-pill', String(event.significance_level ?? '—'))
        );

        const actionsCell = makeElement('td');
        const actions = makeElement('div', 'row-actions');
        appendActionButton(actions, 'Edit', () => openEventEditor(event));
        appendActionButton(actions, 'Delete', () => deleteEvent(event), true);
        actionsCell.append(actions);

        row.append(titleCell, eraCell, dateCell, categoryCell, significanceCell, actionsCell);
        tbody.append(row);
    }
}

function renderErasTable() {
    const tbody = byId('eras-tbody');
    if (!tbody) {
        return;
    }
    tbody.replaceChildren();

    if (state.eras.length === 0) {
        const row = makeElement('tr');
        const cell = makeElement('td', 'admin-empty-state', 'No eras have been created yet.');
        cell.colSpan = 6;
        cell.setAttribute('role', 'status');
        row.append(cell);
        tbody.append(row);
        return;
    }

    for (const era of state.eras) {
        const row = makeElement('tr');
        row.append(makeElement('td', '', String(era.sort_order ?? 0)));

        const nameCell = makeElement('td');
        nameCell.append(
            makeElement('strong', '', String(era.title || era.name || 'Untitled era')),
            makeElement('small', 'admin-muted admin-row-slug', String(era.slug || ''))
        );
        const eraSlug = nameCell.querySelector('small');
        eraSlug.style.display = 'block';
        eraSlug.style.color = 'var(--muted)';

        row.append(
            nameCell,
            makeElement('td', '', String(era.time_range_label || '—'))
        );

        const paletteCell = makeElement('td');
        const palette = makeElement('div', 'palette-swatches');
        for (const color of [
            era.theme_bg,
            era.theme_surface,
            era.theme_text,
            era.theme_muted,
            era.theme_accent
        ]) {
            if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
                continue;
            }
            const swatch = makeElement('span', 'color-swatch');
            swatch.style.backgroundColor = color;
            swatch.title = color;
            swatch.setAttribute('aria-label', color);
            palette.append(swatch);
        }
        paletteCell.append(palette);

        row.append(
            paletteCell,
            makeElement('td', '', String(era.event_count ?? 0))
        );

        const actionsCell = makeElement('td');
        const actions = makeElement('div', 'row-actions');
        appendActionButton(actions, 'Edit', () => openEraEditor(era));
        appendActionButton(actions, 'Delete', () => deleteEra(era), true);
        actionsCell.append(actions);
        row.append(actionsCell);

        tbody.append(row);
    }
}

function setModalOpen(dialog, open) {
    if (!dialog) {
        return;
    }
    if (open && !dialog.open) {
        dialog.showModal();
    } else if (!open && dialog.open) {
        dialog.close();
    }
}

function setFormError(element, error) {
    if (!element) {
        return;
    }
    element.textContent = formatApiError(error);
    element.hidden = false;
}

function clearFormError(element) {
    if (element) {
        element.textContent = '';
        element.hidden = true;
    }
}

function addFactRow(factData = {}) {
    const list = byId('event-facts-list');
    if (!list) {
        return;
    }

    const row = makeElement('div', 'admin-fact-row');
    const label = makeElement('input');
    label.type = 'text';
    label.placeholder = 'Fact label';
    label.setAttribute('aria-label', 'Fact label');
    label.value = String(factData.fact_label ?? factData.label ?? '');

    const value = makeElement('input');
    value.type = 'text';
    value.placeholder = 'Fact value';
    value.setAttribute('aria-label', 'Fact value');
    value.value = String(factData.fact_value ?? factData.value ?? '');

    const remove = makeElement('button', 'admin-btn admin-fact-remove', 'Remove');
    remove.type = 'button';
    remove.addEventListener('click', () => row.remove());

    row.append(label, value, remove);
    list.append(row);
}

function collectFacts() {
    const list = byId('event-facts-list');
    if (!list) {
        return [];
    }

    return Array.from(list.querySelectorAll('.admin-fact-row')).map((row) => {
        const inputs = row.querySelectorAll('input');
        return {
            fact_label: inputs[0]?.value.trim() || '',
            fact_value: inputs[1]?.value.trim() || ''
        };
    }).filter((fact) => fact.fact_value !== '');
}

function parseTags(value) {
    const seen = new Set();
    return value.split(',').map((tag) => tag.trim()).filter((tag) => {
        const key = tag.toLocaleLowerCase();
        if (!tag || seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
}

function openEventEditor(event = null) {
    const form = byId('event-form');
    const facts = byId('event-facts-list');
    const slug = byId('event-slug');
    if (!form || !facts || !slug) {
        return;
    }

    form.reset();
    clearFormError(byId('event-form-error'));
    facts.replaceChildren();
    slug.dataset.manuallyEdited = event ? 'true' : 'false';
    byId('event-modal-title').textContent = event ? 'Edit Milestone' : 'New Milestone';
    byId('event-id').value = event ? String(event.id) : '';
    byId('event-era').value = event ? String(event.era_id) : '';
    byId('event-title').value = event?.title || '';
    slug.value = event?.slug || '';
    byId('event-year-label').value = event?.year_label || '';
    byId('event-years').value = event ? String(event.years_from_present) : '';
    byId('event-sort').value = event ? String(event.sort_order) : '0';
    byId('event-category').value = event?.category || 'cosmos';
    byId('event-significance').value = event ? String(event.significance_level) : '2';
    const demoKeySelect = byId('event-demo');
    if (demoKeySelect) {
        setDemoKeySelection(demoKeySelect, event ? event.demo_key : '');
    }
    byId('event-image').value = event?.image_url || '';
    byId('event-published').value = event ? String(event.is_published) : '1';
    byId('event-summary').value = event?.summary || '';
    byId('event-details').value = event?.deep_dive || '';
    byId('event-tags').value = Array.isArray(event?.tags)
        ? event.tags.map((tag) => typeof tag === 'string' ? tag : tag?.name || '').filter(Boolean).join(', ')
        : '';

    if (Array.isArray(event?.facts)) {
        for (const fact of event.facts) {
            addFactRow(fact);
        }
    }

    if (!event) {
        slug.value = slugify(byId('event-title').value);
    }
    setModalOpen(byId('event-editor-modal'), true);
}

function buildEventPayload() {
    return {
        era_id: byId('event-era').value,
        title: byId('event-title').value.trim(),
        slug: byId('event-slug').value.trim(),
        year_label: byId('event-year-label').value.trim(),
        years_from_present: byId('event-years').value,
        sort_order: byId('event-sort').value,
        category: byId('event-category').value,
        significance_level: byId('event-significance').value,
        demo_key: byId('event-demo').value.trim() || null,
        image_url: byId('event-image').value.trim() || null,
        is_published: byId('event-published').value,
        summary: byId('event-summary').value.trim(),
        deep_dive: byId('event-details').value.trim() || null,
        facts: collectFacts(),
        tags: parseTags(byId('event-tags').value)
    };
}

async function submitEvent(event) {
    event.preventDefault();
    const errorBox = byId('event-form-error');
    const submit = byId('event-form-submit');
    const id = byId('event-id').value;
    clearFormError(errorBox);
    submit.disabled = true;

    try {
        await apiFetch(id ? `../api/admin_events.php?id=${encodeURIComponent(id)}` : '../api/admin_events.php', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(buildEventPayload())
        });
        setModalOpen(byId('event-editor-modal'), false);
        await loadAllData();
        showToast(id ? 'Milestone updated.' : 'Milestone created.');
    } catch (error) {
        if (!isAuthRedirect(error)) {
            setFormError(errorBox, error);
        }
    } finally {
        submit.disabled = false;
    }
}

async function deleteEvent(event) {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) {
        return;
    }

    try {
        await apiFetch(`../api/admin_events.php?id=${encodeURIComponent(event.id)}`, {
            method: 'DELETE'
        });
        await loadAllData();
        showToast('Milestone deleted.');
    } catch (error) {
        if (!isAuthRedirect(error)) {
            showToast(error.message || 'Unable to delete milestone.', 'error');
        }
    }
}

function openEraEditor(era = null) {
    const form = byId('era-form');
    const slug = byId('era-slug');
    if (!form || !slug) {
        return;
    }

    form.reset();
    clearFormError(byId('era-form-error'));
    slug.dataset.manuallyEdited = era ? 'true' : 'false';
    byId('era-modal-title').textContent = era ? 'Edit Era' : 'New Era';
    byId('era-id').value = era ? String(era.id) : '';
    byId('era-name').value = era?.name || era?.title || '';
    slug.value = era?.slug || '';
    byId('era-time-range').value = era?.time_range_label || '';
    byId('era-subtitle').value = era?.subtitle || '';
    byId('era-years-start').value = era ? String(era.years_from_present_start) : '';
    byId('era-years-end').value = era ? String(era.years_from_present_end) : '';
    byId('era-sort').value = era ? String(era.sort_order) : '0';
    byId('era-theme-style').value = era?.theme_style || 'cosmic';
    byId('era-description').value = era?.description || '';
    byId('era-theme-bg').value = era?.theme_bg || '#050510';
    byId('era-theme-surface').value = era?.theme_surface || '#111122';
    byId('era-theme-text').value = era?.theme_text || '#f1f5f9';
    byId('era-theme-muted').value = era?.theme_muted || '#94a3b8';
    byId('era-theme-accent').value = era?.theme_accent || '#a855f7';

    if (!era) {
        slug.value = slugify(byId('era-name').value);
    }
    setModalOpen(byId('era-editor-modal'), true);
}

function buildEraPayload() {
    return {
        name: byId('era-name').value.trim(),
        slug: byId('era-slug').value.trim(),
        time_range_label: byId('era-time-range').value.trim(),
        subtitle: byId('era-subtitle').value.trim() || null,
        years_from_present_start: byId('era-years-start').value,
        years_from_present_end: byId('era-years-end').value,
        sort_order: byId('era-sort').value,
        theme_style: byId('era-theme-style').value,
        description: byId('era-description').value.trim(),
        theme_bg: byId('era-theme-bg').value,
        theme_surface: byId('era-theme-surface').value,
        theme_text: byId('era-theme-text').value,
        theme_muted: byId('era-theme-muted').value,
        theme_accent: byId('era-theme-accent').value
    };
}

async function submitEra(event) {
    event.preventDefault();
    const errorBox = byId('era-form-error');
    const submit = byId('era-form-submit');
    const id = byId('era-id').value;
    clearFormError(errorBox);
    submit.disabled = true;

    try {
        await apiFetch(id ? `../api/admin_eras.php?id=${encodeURIComponent(id)}` : '../api/admin_eras.php', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(buildEraPayload())
        });
        setModalOpen(byId('era-editor-modal'), false);
        await loadAllData();
        showToast(id ? 'Era updated.' : 'Era created.');
    } catch (error) {
        if (!isAuthRedirect(error)) {
            setFormError(errorBox, error);
        }
    } finally {
        submit.disabled = false;
    }
}

async function deleteEra(era) {
    if (!window.confirm(`Delete "${era.name || era.title}"?`)) {
        return;
    }

    try {
        await apiFetch(`../api/admin_eras.php?id=${encodeURIComponent(era.id)}`, {
            method: 'DELETE'
        });
        await loadAllData();
        showToast('Era deleted.');
    } catch (error) {
        if (!isAuthRedirect(error)) {
            showToast(error.message || 'Unable to delete era.', 'error');
        }
    }
}

function wireTabs() {
    const tabs = [
        { tab: byId('tab-events'), panel: byId('panel-events') },
        { tab: byId('tab-eras'), panel: byId('panel-eras') }
    ];

    for (const item of tabs) {
        item.tab?.addEventListener('click', () => {
            for (const current of tabs) {
                const active = current === item;
                current.tab?.classList.toggle('is-active', active);
                current.tab?.setAttribute('aria-selected', String(active));
                if (current.panel) {
                    current.panel.hidden = !active;
                }
            }
        });
    }
}

function wireModal(dialogId, closeId, cancelId) {
    const dialog = byId(dialogId);
    const close = () => setModalOpen(dialog, false);
    byId(closeId)?.addEventListener('click', close);
    byId(cancelId)?.addEventListener('click', close);
    dialog?.addEventListener('click', (event) => {
        if (event.target === dialog) {
            close();
        }
    });
}

function wirePasswordChange() {
    const {
        trigger,
        modal,
        closeButton,
        form,
        error,
        currentPassword,
        newPassword,
        confirmPassword,
        cancelButton,
        submitButton
    } = passwordChangeElements;

    if (!trigger || !modal || !form || !error || !submitButton) {
        return;
    }

    trigger.addEventListener('click', () => {
        form.reset();
        clearFormError(error);
        submitButton.disabled = false;
        submitButton.textContent = 'Update Password';
        modal.showModal();
        currentPassword?.focus();
    });

    const closeModal = () => {
        if (modal.open) {
            modal.close();
        }
    };
    closeButton?.addEventListener('click', closeModal);
    cancelButton?.addEventListener('click', closeModal);
    modal.addEventListener('click', (event) => {
        if (event.target === modal) {
            closeModal();
        }
    });
    modal.addEventListener('close', () => {
        form.reset();
        clearFormError(error);
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearFormError(error);

        const current_password = currentPassword?.value ?? '';
        const new_password = newPassword?.value ?? '';
        const confirm_password = confirmPassword?.value ?? '';
        const newPasswordLength = Array.from(new_password).length;

        let validationMessage = '';
        let focusTarget = null;
        if (current_password === '') {
            validationMessage = 'Current password is required.';
            focusTarget = currentPassword;
        } else if (newPasswordLength < 10 || newPasswordLength > 128) {
            validationMessage = 'New password must be between 10 and 128 characters.';
            focusTarget = newPassword;
        } else if (confirm_password !== new_password) {
            validationMessage = 'Password confirmation does not match.';
            focusTarget = confirmPassword;
        } else if (new_password === current_password) {
            validationMessage = 'New password must differ from the current password.';
            focusTarget = newPassword;
        }

        if (validationMessage !== '') {
            error.textContent = validationMessage;
            error.hidden = false;
            focusTarget?.focus();
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = 'Updating...';

        try {
            const data = await apiFetch('../api/admin_password.php', {
                method: 'POST',
                body: JSON.stringify({
                    current_password,
                    new_password,
                    confirm_password
                })
            });
            modal.close();
            showToast(data.message || 'Password updated successfully.', 'success');
        } catch (err) {
            if (!isAuthRedirect(err)) {
                setFormError(error, err);
            }
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Update Password';
        }
    });
}

function wireSlugAutofill(nameId, slugId) {
    const name = byId(nameId);
    const slug = byId(slugId);
    name?.addEventListener('input', () => {
        if (slug?.dataset.manuallyEdited !== 'true') {
            slug.value = slugify(name.value);
        }
    });
    slug?.addEventListener('input', () => {
        slug.dataset.manuallyEdited = 'true';
    });
}

function wireUI() {
    wireTabs();

    byId('admin-event-search')?.addEventListener('input', (event) => {
        state.searchQuery = event.currentTarget.value;
        renderEventsTable();
    });

    byId('admin-event-era-filter')?.addEventListener('change', (event) => {
        state.selectedEraId = event.currentTarget.value;
        renderEventsTable();
    });

    byId('btn-new-event')?.addEventListener('click', () => openEventEditor());
    byId('btn-add-fact')?.addEventListener('click', () => addFactRow());
    byId('event-form')?.addEventListener('submit', submitEvent);
    byId('btn-new-era')?.addEventListener('click', () => openEraEditor());
    byId('era-form')?.addEventListener('submit', submitEra);

    if (btnExportJson) {
        btnExportJson.addEventListener('click', handleExportJson);
    }

    wireSlugAutofill('event-title', 'event-slug');
    wireSlugAutofill('era-name', 'era-slug');
    wireModal('event-editor-modal', 'event-modal-close', 'event-form-cancel');
    wireModal('era-editor-modal', 'era-modal-close', 'era-form-cancel');
    wirePasswordChange();
}

wireUI();
loadAllData().catch((error) => {
    if (!isAuthRedirect(error)) {
        console.error('Unable to load admin data.', error);
        showToast(error.message || 'Unable to load admin data.', 'error');
    }
});
