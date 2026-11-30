import { createCosmicScrubber } from './scrubber.js';
import { getDemoModulePath } from './demo-registry.js';

const dom = {
    scrollProgressBar: document.getElementById('scroll-progress-bar'),
    navToggle: document.getElementById('nav-toggle'),
    hudEraName: document.getElementById('hud-era-name'),
    hudTimeRange: document.getElementById('hud-time-range'),
    eraSidebar: document.getElementById('era-sidebar'),
    eraNavList: document.getElementById('era-nav-list'),
    heroStats: document.getElementById('hero-stats'),
    filterSearch: document.getElementById('filter-search'),
    filterCategory: document.getElementById('filter-category'),
    filterTag: document.getElementById('filter-tag'),
    filterSignificance: document.getElementById('filter-significance'),
    filterReset: document.getElementById('filter-reset'),
    resultsCount: document.getElementById('results-count'),
    timelineStatus: document.getElementById('timeline-status'),
    timelineRoot: document.getElementById('timeline-root'),
    btnShortcuts: document.getElementById('btn-shortcuts'),
    shortcutsModal: document.getElementById('shortcuts-modal'),
    shortcutsModalClose: document.getElementById('shortcuts-modal-close'),
    keyboardNavStatus: document.getElementById('keyboard-nav-status'),
    backToTop: document.getElementById('back-to-top'),
    eventModal: document.getElementById('event-modal'),
    modalClose: document.getElementById('modal-close'),
    modalEra: document.getElementById('modal-era'),
    modalCategory: document.getElementById('modal-category'),
    modalYear: document.getElementById('modal-year'),
    modalTitle: document.getElementById('modal-title'),
    modalSummary: document.getElementById('modal-summary'),
    modalDeepDive: document.getElementById('modal-deep-dive'),
    modalFacts: document.getElementById('modal-facts'),
    modalTags: document.getElementById('modal-tags'),
    modalDemo: document.getElementById('modal-demo'),
    modalShareBtn: document.getElementById('modal-share-btn'),
    modalShareStatus: document.getElementById('modal-share-status'),
    modalPrevBtn: document.getElementById('modal-prev-btn'),
    modalNextBtn: document.getElementById('modal-next-btn'),
    scrubberDock: document.getElementById('cosmic-scrubber-dock'),
    scrubberToggle: document.getElementById('scrubber-toggle'),
    scrubberMount: document.getElementById('cosmic-scrubber'),
};

const state = {
    filters: {
        q: '',
        category: '',
        tag: '',
        min_significance: '1',
    },
    eras: [],
    activeEraSlug: '',
    hasPopulatedTags: false,
    eraObserver: null,
    demoObserver: null,
    eventObserver: null,
    scrubber: null,
    scrubberScrollLockTimer: null,
    activeDemoCleanups: [],
    abortController: null,
    searchTimer: null,
    activeModalEvent: null,
    pendingEventSlug: '',
    shareFeedbackTimer: null,
    isHandlingPopstate: false,
    modalDemoCleanup: null,
    keyboardFocusedCard: null,
    keyboardAnnouncementTimer: null,
};

function loadDemoModule(demoKey) {
    const modulePath = getDemoModulePath(demoKey);
    if (modulePath === null) {
        return Promise.reject(new Error('Unknown interactive simulation.'));
    }

    return import(modulePath);
}

function setStatus(message, type = '') {
    dom.timelineStatus.classList.toggle('is-error', type === 'error');
    dom.timelineStatus.classList.toggle('is-empty', type === 'empty');
    dom.timelineStatus.replaceChildren();

    dom.timelineStatus.append(makeElement('span', 'timeline-status-message', message));
    if (type === 'error') {
        const retry = makeElement('button', 'timeline-status-retry', 'Try Again');
        retry.type = 'button';
        retry.addEventListener('click', fetchTimeline);
        dom.timelineStatus.append(retry);
    }
}

function clearStatus() {
    dom.timelineStatus.classList.remove('is-error', 'is-empty');
    dom.timelineStatus.textContent = '';
}

function makeElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) {
        element.className = className;
    }
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}

function readUrlState() {
    const params = new URLSearchParams(window.location.search);
    const allowedCategories = ['', 'cosmos', 'geology', 'biology', 'humanity', 'technology', 'future'];
    const allowedSignificance = ['', '1', '2', '3'];
    const category = (params.get('category') || '').trim();
    const minSignificance = (params.get('min_significance') || '').trim();
    const eventSlug = (params.get('event') || '').trim();

    return {
        q: (params.get('q') || '').trim(),
        category: allowedCategories.includes(category) ? category : '',
        tag: (params.get('tag') || '').trim(),
        min_significance: allowedSignificance.includes(minSignificance)
            ? minSignificance
            : '',
        event: /^[a-z0-9-]+$/.test(eventSlug) ? eventSlug : '',
    };
}

function syncUrlState({ replace = false } = {}) {
    if (state.isHandlingPopstate) return;

    const params = new URLSearchParams();
    if (state.filters.q) params.set('q', state.filters.q);
    if (state.filters.category) params.set('category', state.filters.category);
    if (state.filters.tag) params.set('tag', state.filters.tag);
    if (state.filters.min_significance
        && state.filters.min_significance !== ''
        && state.filters.min_significance !== '1') {
        params.set('min_significance', state.filters.min_significance);
    }
    if (state.activeModalEvent) {
        params.set('event', state.activeModalEvent.event.slug);
    }

    const query = params.toString();
    const nextUrl = window.location.pathname + (query ? `?${query}` : '');
    const currentUrl = window.location.pathname + window.location.search;
    if (nextUrl === currentUrl) return;

    if (replace) {
        window.history.replaceState(null, '', nextUrl);
    } else {
        window.history.pushState(null, '', nextUrl);
    }
}

function hydrateFilterInputs(urlState) {
    dom.filterSearch.value = urlState.q;
    dom.filterCategory.value = urlState.category;
    dom.filterSignificance.value =
        urlState.min_significance === '' ? '1' : urlState.min_significance;
    dom.filterTag.value = urlState.tag;
}

function disconnectRenderObservers() {
    if (state.eraObserver) {
        state.eraObserver.disconnect();
        state.eraObserver = null;
    }
    if (state.eventObserver) {
        state.eventObserver.disconnect();
        state.eventObserver = null;
    }
    if (state.demoObserver) {
        state.demoObserver.disconnect();
        state.demoObserver = null;
    }
}

function runDemoCleanups() {
    for (const cleanup of state.activeDemoCleanups) {
        if (typeof cleanup === 'function') {
            try {
                cleanup();
            } catch {
                // Cleanup failures must not affect timeline rendering.
            }
        }
    }
    state.activeDemoCleanups = [];
}

function teardownRenderedState() {
    disconnectRenderObservers();
    runDemoCleanups();
    if (state.scrubberScrollLockTimer) {
        window.clearTimeout(state.scrubberScrollLockTimer);
        state.scrubberScrollLockTimer = null;
    }
}

async function fetchTimeline() {
    if (state.abortController) {
        state.abortController.abort();
    }

    state.abortController = new AbortController();
    const params = new URLSearchParams();

    if (state.filters.q) params.set('q', state.filters.q);
    if (state.filters.category) params.set('category', state.filters.category);
    if (state.filters.tag) params.set('tag', state.filters.tag);
    if (state.filters.min_significance && state.filters.min_significance !== '1') {
        params.set('min_significance', state.filters.min_significance);
    }

    setStatus('Loading timeline data...');

    try {
        const response = await fetch(`api/timeline.php?${params.toString()}`, {
            signal: state.abortController.signal,
        });

        if (!response.ok) {
            throw new Error(`Timeline request failed with status ${response.status}`);
        }

        const payload = await response.json();
        if (payload.status !== 'ok' || !payload.data) {
            throw new Error('Timeline API returned an invalid payload');
        }

        state.eras = Array.isArray(payload.data.eras) ? payload.data.eras : [];
        teardownRenderedState();
        clearStatus();

        if (!state.hasPopulatedTags) {
            populateTagOptions(payload.data.meta.available_tags);
            state.hasPopulatedTags = true;
            dom.filterTag.value = state.filters.tag;
        }

        renderHeroStats(payload.data.meta);
        renderEraNavigation(state.eras);
        renderTimeline(state.eras);

        const totalEvents = payload.data.meta.total_events;
        const totalEras = payload.data.meta.total_eras;
        const resultSummary =
            `Showing ${totalEvents} ${totalEvents === 1 ? 'milestone' : 'milestones'} across ${totalEras} ${totalEras === 1 ? 'era' : 'eras'}`;
        dom.resultsCount.textContent = payload.data.meta.results_limited
            ? `${resultSummary}. Refine your filters to see more results.`
            : resultSummary;

        if (state.eras.length === 0) {
            setStatus('No milestones match the active filters.', 'empty');
        }

        setupEraObserver();
        setupDemoObserver();
        syncScrubberWithTimeline(state.eras);
        openPendingDeepLink();
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
            return;
        }

        setStatus('Unable to load timeline data.', 'error');
        dom.resultsCount.textContent = '';
    }
}

function populateTagOptions(tags) {
    const allTags = makeElement('option', '', 'All Tags');
    allTags.value = '';
    dom.filterTag.replaceChildren(allTags);

    for (const tag of Array.isArray(tags) ? tags : []) {
        const option = makeElement('option', '', tag.name);
        option.value = tag.slug;
        dom.filterTag.append(option);
    }

    dom.filterTag.value = state.filters.tag;
}

function renderHeroStats(meta) {
    dom.heroStats.replaceChildren();

    const stats = [
        `${meta.total_eras} eras`,
        `${meta.total_events} milestones`,
        '13.8B Years Ago – Far Future',
    ];

    for (const label of stats) {
        dom.heroStats.append(makeElement('span', 'hero-stat', label));
    }
}

function applyEraTheme(era) {
    if (!era || !era.theme) return;

    const theme = era.theme;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--bg-color', theme.bg);
    rootStyle.setProperty('--surface-color', theme.surface);
    rootStyle.setProperty('--text-color', theme.text);
    rootStyle.setProperty('--muted-color', theme.muted);
    rootStyle.setProperty('--accent-color', theme.accent);
    document.documentElement.dataset.themeStyle = theme.style;

    dom.hudEraName.textContent = era.name;
    dom.hudTimeRange.textContent = era.time_range_label;
    state.activeEraSlug = era.slug;

    for (const link of dom.eraNavList.querySelectorAll('a[data-era-slug]')) {
        const isActive = link.dataset.eraSlug === era.slug;
        link.classList.toggle('is-active', isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'location');
        } else {
            link.removeAttribute('aria-current');
        }
    }
}

function closeMobileSidebar() {
    dom.eraSidebar.classList.remove('is-open');
    dom.navToggle.setAttribute('aria-expanded', 'false');
}

function renderEraNavigation(eras) {
    dom.eraNavList.replaceChildren();

    for (const era of eras) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = `#era-${era.slug}`;
        link.dataset.eraSlug = era.slug;

        const copy = document.createElement('span');
        copy.append(
            makeElement('span', 'era-nav-title', era.name),
            makeElement('span', 'era-nav-range', era.time_range_label)
        );
        link.append(copy);

        link.addEventListener('click', (event) => {
            event.preventDefault();
            const section = document.getElementById(`era-${era.slug}`);
            if (section) {
                section.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            closeMobileSidebar();
        });

        item.append(link);
        dom.eraNavList.append(item);
    }
}

function createEraHeader(era) {
    const header = makeElement('header', 'era-header');
    header.append(makeElement('span', 'era-time-range', era.time_range_label));
    header.append(makeElement('h2', '', era.name));

    if (era.subtitle) {
        header.append(makeElement('p', 'era-subtitle', era.subtitle));
    }
    header.append(makeElement('p', 'era-description', era.description));
    return header;
}

function createFactPreview(facts) {
    const preview = makeElement('div', 'event-facts-preview');
    for (const fact of (Array.isArray(facts) ? facts : []).slice(0, 2)) {
        const chip = makeElement('span', 'fact-chip');
        const label = makeElement('strong', '', `${fact.label}: `);
        chip.append(label, document.createTextNode(fact.value));
        preview.append(chip);
    }
    return preview;
}

function setTagFilter(tagSlug) {
    state.filters.tag = tagSlug;
    dom.filterTag.value = tagSlug;
    syncUrlState({ replace: false });
    fetchTimeline();
}

function createEventTags(tags) {
    const list = makeElement('ul', 'event-tags');

    for (const tag of Array.isArray(tags) ? tags : []) {
        const item = document.createElement('li');
        item.className = 'event-tag';
        const button = makeElement('button', '', tag.name);
        button.type = 'button';
        button.addEventListener('click', () => setTagFilter(tag.slug));
        item.append(button);
        list.append(item);
    }
    return list;
}

function createSignificanceBadge(level) {
    if (level === 3) return makeElement('span', 'significance-badge', 'Epoch-Defining');
    if (level === 2) return makeElement('span', 'significance-badge', 'Major');
    return null;
}

function openEventModal(event, era, { updateUrl = true } = {}) {
    state.activeModalEvent = { event, era };
    dom.modalShareBtn.classList.remove('is-copied');
    dom.modalShareStatus.textContent = '';
    dom.modalShareStatus.classList.remove('is-error');

    dom.modalEra.textContent = era.name;
    dom.modalCategory.textContent = event.category;
    dom.modalYear.textContent = event.year_label;
    dom.modalYear.setAttribute('datetime', event.year_label);
    dom.modalTitle.textContent = event.title;
    dom.modalSummary.textContent = event.summary;
    dom.modalDeepDive.textContent = event.deep_dive || '';

    dom.modalFacts.replaceChildren();
    for (const fact of Array.isArray(event.facts) ? event.facts : []) {
        const pair = document.createElement('div');
        pair.append(
            makeElement('dt', '', fact.label),
            makeElement('dd', '', fact.value)
        );
        dom.modalFacts.append(pair);
    }

    dom.modalTags.replaceChildren();
    for (const tag of Array.isArray(event.tags) ? event.tags : []) {
        const item = document.createElement('li');
        const button = makeElement('button', 'modal-tag', tag.name);
        button.type = 'button';
        button.addEventListener('click', () => {
            closeEventModal();
            setTagFilter(tag.slug);
        });
        item.append(button);
        dom.modalTags.append(item);
    }

    dom.modalDemo.replaceChildren();
    if (typeof state.modalDemoCleanup === 'function') {
        state.modalDemoCleanup();
        state.modalDemoCleanup = null;
    }
    if (event.demo_key) {
        dom.modalDemo.dataset.demo = event.demo_key;
        dom.modalDemo.dataset.eventTitle = event.title;
        loadModalDemo();
    }

    const flattenedEvents = state.eras.flatMap((item) =>
        (Array.isArray(item.events) ? item.events : [])
            .map((timelineEvent) => ({ event: timelineEvent, era: item }))
    );
    const activeIndex = flattenedEvents.findIndex(
        (item) => item.event.id === event.id
    );
    dom.modalPrevBtn.disabled = activeIndex <= 0;
    dom.modalNextBtn.disabled =
        activeIndex < 0 || activeIndex >= flattenedEvents.length - 1;
    dom.modalPrevBtn.dataset.eventIndex = String(Math.max(0, activeIndex - 1));
    dom.modalNextBtn.dataset.eventIndex =
        String(Math.min(flattenedEvents.length - 1, activeIndex + 1));

    if (typeof dom.eventModal.showModal === 'function') {
        dom.eventModal.showModal();
    } else {
        dom.eventModal.setAttribute('open', '');
    }

    if (updateUrl) {
        syncUrlState({ replace: false });
    }
}

function closeEventModal({ updateUrl = true } = {}) {
    const wasOpen = state.activeModalEvent !== null
        || dom.eventModal.open;

    state.activeModalEvent = null;
    if (typeof state.modalDemoCleanup === 'function') {
        state.modalDemoCleanup();
        state.modalDemoCleanup = null;
    }
    dom.modalDemo.replaceChildren();
    dom.modalShareBtn.classList.remove('is-copied');
    dom.modalShareStatus.textContent = '';
    dom.modalShareStatus.classList.remove('is-error');
    if (state.shareFeedbackTimer) {
        window.clearTimeout(state.shareFeedbackTimer);
        state.shareFeedbackTimer = null;
    }

    if (typeof dom.eventModal.close === 'function' && dom.eventModal.open) {
        dom.eventModal.close();
    } else {
        dom.eventModal.removeAttribute('open');
    }

    if (updateUrl && wasOpen) {
        syncUrlState({ replace: false });
    }
}

function createEventCard(event, era) {
    const card = makeElement('article', 'event-card');
    card.id = `event-${event.slug}`;
    card.dataset.eventId = String(event.id);
    card.dataset.significance = String(event.significance_level);

    const meta = makeElement('div', 'event-meta');
    meta.append(makeElement('time', 'event-year', event.year_label));
    meta.append(makeElement('span', 'category-pill', event.category));
    const significance = createSignificanceBadge(event.significance_level);
    if (significance) meta.append(significance);

    card.append(meta);
    card.append(makeElement('h3', 'event-title', event.title));
    card.append(makeElement('p', 'event-summary', event.summary));
    card.append(createFactPreview(event.facts));
    card.append(createEventTags(event.tags));

    if (event.demo_key) {
        const demoMount = makeElement('div', 'demo-mount');
        demoMount.dataset.demo = event.demo_key;
        demoMount.dataset.eventTitle = event.title;
        demoMount.append(makeElement('span', 'demo-badge', `Simulation: ${event.demo_key}`));
        card.append(demoMount);
    }

    const deepDiveButton = makeElement('button', 'event-deep-dive-btn', 'Read Deep Dive');
    deepDiveButton.type = 'button';
    deepDiveButton.addEventListener('click', () => openEventModal(event, era));
    card.append(deepDiveButton);

    return card;
}

function renderTimeline(eras) {
    clearKeyboardFocusedCard();
    dom.timelineRoot.replaceChildren();

    for (const era of eras) {
        const section = makeElement('section', 'era-section');
        section.id = `era-${era.slug}`;
        section.dataset.eraSlug = era.slug;
        section.append(createEraHeader(era));

        const eventsContainer = makeElement('div', 'era-events');
        for (const event of Array.isArray(era.events) ? era.events : []) {
            eventsContainer.append(createEventCard(event, era));
        }
        section.append(eventsContainer);
        dom.timelineRoot.append(section);
    }
}

function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function announceNav(message) {
    if (!dom.keyboardNavStatus) return;

    if (state.keyboardAnnouncementTimer) {
        window.clearTimeout(state.keyboardAnnouncementTimer);
    }
    dom.keyboardNavStatus.textContent = '';
    state.keyboardAnnouncementTimer = window.setTimeout(() => {
        dom.keyboardNavStatus.textContent = message;
        state.keyboardAnnouncementTimer = null;
    }, 50);
}

function isEditableTarget(target) {
    if (!(target instanceof Element)) return false;

    return target.matches('input, textarea, select')
        || target.isContentEditable
        || target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

function getVisibleCards() {
    return Array.from(dom.timelineRoot.querySelectorAll('.event-card'));
}

function getCurrentCardIndex(cards) {
    const focusedIndex = cards.findIndex((card) =>
        card.classList.contains('is-keyboard-focused')
    );
    if (focusedIndex !== -1) return focusedIndex;
    if (cards.length === 0) return -1;

    const upperThird = window.innerHeight / 3;
    return cards.reduce((closestIndex, card, index) => {
        const distance = Math.abs(card.getBoundingClientRect().top - upperThird);
        const closestDistance = Math.abs(
            cards[closestIndex].getBoundingClientRect().top - upperThird
        );
        return distance < closestDistance ? index : closestIndex;
    }, 0);
}

function clearKeyboardFocusedCard() {
    if (state.keyboardFocusedCard) {
        state.keyboardFocusedCard.classList.remove('is-keyboard-focused');
        state.keyboardFocusedCard = null;
    }
    for (const card of dom.timelineRoot.querySelectorAll('.event-card.is-keyboard-focused')) {
        card.classList.remove('is-keyboard-focused');
    }
}

function focusMilestoneCard(card) {
    if (!card) return;

    clearKeyboardFocusedCard();
    card.classList.add('is-keyboard-focused');
    state.keyboardFocusedCard = card;
    card.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
    });

    const title = card.querySelector('.event-title')?.textContent || 'Milestone';
    const date = card.querySelector('.event-year')?.textContent || '';
    announceNav(date ? `${title}, ${date}` : title);
}

function getEraJumpTargets() {
    return Array.from(dom.timelineRoot.querySelectorAll('.era-section'))
        .map((section) => ({
            era: state.eras.find((item) => item.slug === section.dataset.eraSlug),
            section,
            header: section.querySelector('.era-header'),
            firstCard: section.querySelector('.event-card'),
        }))
        .filter((target) => target.era);
}

function getCurrentEraIndex(targets) {
    const focusedSection = state.keyboardFocusedCard?.closest('.era-section');
    const focusedIndex = targets.findIndex((target) => target.section === focusedSection);
    if (focusedIndex !== -1) return focusedIndex;
    if (targets.length === 0) return -1;

    const upperThird = window.innerHeight / 3;
    return targets.reduce((closestIndex, target, index) => {
        const anchor = target.header || target.section;
        const distance = Math.abs(anchor.getBoundingClientRect().top - upperThird);
        const closestTarget = targets[closestIndex];
        const closestAnchor = closestTarget.header || closestTarget.section;
        const closestDistance = Math.abs(
            closestAnchor.getBoundingClientRect().top - upperThird
        );
        return distance < closestDistance ? index : closestIndex;
    }, 0);
}

function jumpToEra(target) {
    if (!target) return;

    const anchor = target.header || target.section;
    anchor.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
    });
    if (target.firstCard) {
        focusMilestoneCard(target.firstCard);
        const title = target.firstCard.querySelector('.event-title')?.textContent || '';
        const date = target.firstCard.querySelector('.event-year')?.textContent || '';
        announceNav(
            `${target.era.name}${title ? `: ${title}${date ? `, ${date}` : ''}` : ''}`
        );
    } else {
        clearKeyboardFocusedCard();
        announceNav(target.era.name);
    }
}

function openShortcutsModal() {
    if (!dom.shortcutsModal || dom.shortcutsModal.open) return;
    dom.shortcutsModal.showModal();
}

function closeShortcutsModal() {
    if (dom.shortcutsModal?.open) {
        dom.shortcutsModal.close();
    }
}

function initScrubber() {
    if (!dom.scrubberMount) return;

    state.scrubber = createCosmicScrubber(dom.scrubberMount, {
        onSelectEvent: (event, era) => {
            if (!event) return;

            const eventId = Number(event.id);
            const card = document.querySelector(
                `.event-card[data-event-id="${eventId}"]`
            );

            if (state.scrubberScrollLockTimer) {
                window.clearTimeout(state.scrubberScrollLockTimer);
            }
            state.scrubberScrollLockTimer = window.setTimeout(() => {
                state.scrubberScrollLockTimer = null;
            }, 750);

            if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }

            if (state.scrubber) {
                state.scrubber.setActiveEvent(eventId);
            }
            if (era) {
                applyEraTheme(era);
            }
        },
    });

    if (!dom.scrubberToggle || !dom.scrubberDock) return;

    let collapsed = false;
    try {
        collapsed = window.localStorage.getItem('cosmic-scrubber-collapsed') === 'true';
    } catch {
        collapsed = false;
    }

    dom.scrubberDock.classList.toggle('is-collapsed', collapsed);
    dom.scrubberToggle.setAttribute('aria-expanded', String(!collapsed));

    dom.scrubberToggle.addEventListener('click', () => {
        const isCollapsed = dom.scrubberDock.classList.toggle('is-collapsed');
        dom.scrubberToggle.setAttribute('aria-expanded', String(!isCollapsed));
        try {
            window.localStorage.setItem(
                'cosmic-scrubber-collapsed',
                String(isCollapsed)
            );
        } catch {
            // Storage is optional when privacy settings block it.
        }
    });
}

function openPendingDeepLink() {
    if (!state.pendingEventSlug) return;

    const eventSlug = state.pendingEventSlug;
    state.pendingEventSlug = '';

    for (const era of state.eras) {
        const event = (Array.isArray(era.events) ? era.events : [])
            .find((item) => item.slug === eventSlug);
        if (!event) continue;

        applyEraTheme(era);
        if (state.scrubber) {
            state.scrubber.setActiveEvent(event.id);
        }

        const card = document.querySelector(
            `.event-card[data-event-id="${Number(event.id)}"]`
        );
        if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        openEventModal(event, era, { updateUrl: false });
        return;
    }
}

function syncScrubberWithTimeline(eras) {
    if (!state.scrubber || !dom.scrubberDock) return;

    const eventCards = dom.timelineRoot.querySelectorAll('.event-card');
    if (eventCards.length === 0) {
        dom.scrubberDock.hidden = true;
        state.scrubber.setData([]);
        return;
    }

    dom.scrubberDock.hidden = false;
    state.scrubber.setData(eras);

    if (state.eventObserver) {
        state.eventObserver.disconnect();
    }
    if (!('IntersectionObserver' in window)) {
        const firstEventId = eras[0]?.events?.[0]?.id;
        if (firstEventId !== undefined) {
            state.scrubber.setActiveEvent(Number(firstEventId));
        }
        return;
    }

    state.eventObserver = new IntersectionObserver((entries) => {
        if (state.scrubberScrollLockTimer) return;

        const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((left, right) =>
                right.intersectionRatio - left.intersectionRatio
            );
        if (!visible.length) return;

        const eventId = Number(visible[0].target.dataset.eventId);
        if (Number.isFinite(eventId) && state.scrubber) {
            state.scrubber.setActiveEvent(eventId);
        }
    }, {
        rootMargin: '-30% 0px -50% 0px',
        threshold: 0,
    });

    eventCards.forEach((card) => state.eventObserver.observe(card));

    const firstEventId = eras[0]?.events?.[0]?.id;
    if (firstEventId !== undefined) {
        state.scrubber.setActiveEvent(Number(firstEventId));
    }
}

function setupEraObserver() {
    const sections = dom.timelineRoot.querySelectorAll('.era-section');
    if (!sections.length) return;
    if (!('IntersectionObserver' in window)) {
        const firstEra = state.eras.find((era) =>
            sections[0].dataset.eraSlug === era.slug
        );
        applyEraTheme(firstEra);
        return;
    }

    state.eraObserver = new IntersectionObserver((entries) => {
        const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible.length) {
            const eraSlug = visible[0].target.dataset.eraSlug;
            const era = state.eras.find((item) => item.slug === eraSlug);
            applyEraTheme(era);
        }
    }, {
        rootMargin: '-25% 0px -55% 0px',
        threshold: [0, 0.25, 0.5],
    });

    sections.forEach((section) => state.eraObserver.observe(section));
    const firstEra = state.eras.find((era) =>
        sections[0].dataset.eraSlug === era.slug
    );
    applyEraTheme(firstEra);
}

async function loadModalDemo() {
    const demoKey = dom.modalDemo.dataset.demo || '';
    if (!/^[a-z0-9-]+$/.test(demoKey)) {
        showDemoFallback(dom.modalDemo, demoKey);
        return;
    }

    dom.modalDemo.classList.add('is-loading');
    try {
        const module = await loadDemoModule(demoKey);
        if (typeof module.mount !== 'function') {
            dom.modalDemo.classList.remove('is-loading');
            showDemoFallback(dom.modalDemo, demoKey);
            return;
        }
        if (!state.activeModalEvent
            || state.activeModalEvent.event.demo_key !== demoKey) {
            dom.modalDemo.classList.remove('is-loading');
            dom.modalDemo.replaceChildren();
            return;
        }

        dom.modalDemo.replaceChildren();
        dom.modalDemo.classList.remove('is-loading');
        const cleanup = await module.mount(dom.modalDemo, {
            eventTitle: dom.modalDemo.dataset.eventTitle || '',
            demoKey,
        });
        if (typeof cleanup === 'function') {
            state.modalDemoCleanup = cleanup;
        }
    } catch {
        dom.modalDemo.classList.remove('is-loading');
        showDemoFallback(dom.modalDemo, demoKey);
    }
}

function showDemoFallback(container, demoKey) {
    container.replaceChildren(
        makeElement('span', 'demo-badge', `Interactive Simulation Coming Soon: ${demoKey}`)
    );
}

async function loadDemo(container) {
    const demoKey = container.dataset.demo || '';
    if (!/^[a-z0-9-]+$/.test(demoKey)) {
        showDemoFallback(container, demoKey);
        return;
    }

    try {
        const module = await loadDemoModule(demoKey);
        if (typeof module.mount !== 'function') {
            showDemoFallback(container, demoKey);
            return;
        }

        container.replaceChildren();
        const cleanup = await module.mount(container, {
            eventTitle: container.dataset.eventTitle || '',
            demoKey,
        });

        if (typeof cleanup === 'function') {
            state.activeDemoCleanups.push(cleanup);
        }
    } catch {
        showDemoFallback(container, demoKey);
    }
}

function setupDemoObserver() {
    const mounts = dom.timelineRoot.querySelectorAll('.demo-mount');
    if (!mounts.length) return;
    if (!('IntersectionObserver' in window)) {
        mounts.forEach((mount) => loadDemo(mount));
        return;
    }

    state.demoObserver = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            loadDemo(entry.target);
        }
    }, {
        rootMargin: '200px 0px',
        threshold: 0,
    });

    mounts.forEach((mount) => state.demoObserver.observe(mount));
}

function updateScrollProgress() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0
        ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100))
        : 0;

    dom.scrollProgressBar.style.width = `${progress}%`;
    dom.scrollProgressBar.setAttribute('aria-valuenow', String(Math.round(progress)));
}

let scrollFramePending = false;
function handleScroll() {
    if (scrollFramePending) return;
    scrollFramePending = true;
    window.requestAnimationFrame(() => {
        updateScrollProgress();
        scrollFramePending = false;
    });
}

async function copyMilestoneUrl(shareUrl) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = shareUrl;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.append(textarea);
    textarea.select();
    const copied = typeof document.execCommand === 'function'
        ? document.execCommand('copy')
        : false;
    textarea.remove();
    if (!copied) throw new Error('Copy fallback failed');
}

function bindShareControl() {
    dom.modalShareBtn.addEventListener('click', async () => {
        if (!state.activeModalEvent) return;

        const eventSlug = state.activeModalEvent.event.slug;
        const shareUrl =
            `${window.location.origin}${window.location.pathname}?event=${encodeURIComponent(eventSlug)}`;

        dom.modalShareBtn.classList.remove('is-copied');
        dom.modalShareStatus.classList.remove('is-error');
        dom.modalShareStatus.textContent = '';

        if (state.shareFeedbackTimer) {
            window.clearTimeout(state.shareFeedbackTimer);
            state.shareFeedbackTimer = null;
        }

        try {
            await copyMilestoneUrl(shareUrl);
            dom.modalShareBtn.classList.add('is-copied');
            dom.modalShareStatus.textContent = 'Link copied to clipboard';
            state.shareFeedbackTimer = window.setTimeout(() => {
                dom.modalShareBtn.classList.remove('is-copied');
                dom.modalShareStatus.textContent = '';
                dom.modalShareStatus.classList.remove('is-error');
                state.shareFeedbackTimer = null;
            }, 2500);
        } catch {
            dom.modalShareStatus.classList.add('is-error');
            dom.modalShareStatus.textContent = 'Could not copy link automatically';
        }
    });
}

function filtersMatch(left, right) {
    return left.q === right.q
        && left.category === right.category
        && left.tag === right.tag
        && left.min_significance === right.min_significance;
}

function handlePopState() {
    state.isHandlingPopstate = true;
    try {
        const next = readUrlState();
        const nextFilters = {
            q: next.q,
            category: next.category,
            tag: next.tag,
            min_significance: next.min_significance || '1',
        };

        if (!filtersMatch(state.filters, nextFilters)) {
            state.filters = nextFilters;
            hydrateFilterInputs(next);
            state.pendingEventSlug = next.event;
            closeEventModal({ updateUrl: false });
            fetchTimeline();
            return;
        }

        if (next.event) {
            for (const era of state.eras) {
                const event = (Array.isArray(era.events) ? era.events : [])
                    .find((item) => item.slug === next.event);
                if (event) {
                    openEventModal(event, era, { updateUrl: false });
                    return;
                }
            }
        }

        closeEventModal({ updateUrl: false });
    } finally {
        state.isHandlingPopstate = false;
    }
}

function bindControls() {
    dom.filterSearch.addEventListener('input', () => {
        state.filters.q = dom.filterSearch.value.trim();
        window.clearTimeout(state.searchTimer);
        state.searchTimer = window.setTimeout(() => {
            syncUrlState({ replace: true });
            fetchTimeline();
        }, 300);
    });

    dom.filterCategory.addEventListener('change', () => {
        state.filters.category = dom.filterCategory.value;
        syncUrlState({ replace: false });
        fetchTimeline();
    });

    dom.filterTag.addEventListener('change', () => {
        state.filters.tag = dom.filterTag.value;
        syncUrlState({ replace: false });
        fetchTimeline();
    });

    dom.filterSignificance.addEventListener('change', () => {
        state.filters.min_significance = dom.filterSignificance.value;
        syncUrlState({ replace: false });
        fetchTimeline();
    });

    dom.filterReset.addEventListener('click', () => {
        state.filters.q = '';
        state.filters.category = '';
        state.filters.tag = '';
        state.filters.min_significance = '1';
        dom.filterSearch.value = '';
        dom.filterCategory.value = '';
        dom.filterTag.value = '';
        dom.filterSignificance.value = '1';
        syncUrlState({ replace: false });
        fetchTimeline();
    });

    dom.navToggle.addEventListener('click', () => {
        const isOpen = dom.eraSidebar.classList.toggle('is-open');
        dom.navToggle.setAttribute('aria-expanded', String(isOpen));
    });

    dom.backToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    dom.btnShortcuts?.addEventListener('click', openShortcutsModal);
    dom.shortcutsModalClose?.addEventListener('click', closeShortcutsModal);
    dom.shortcutsModal?.addEventListener('click', (event) => {
        if (event.target === dom.shortcutsModal) {
            closeShortcutsModal();
        }
    });

    dom.timelineRoot.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        if (event.target.closest('.event-card')) {
            clearKeyboardFocusedCard();
        }
    });

    dom.modalClose.addEventListener('click', closeEventModal);
    dom.eventModal.addEventListener('close', () => {
        state.activeModalEvent = null;
        if (typeof state.modalDemoCleanup === 'function') {
            state.modalDemoCleanup();
            state.modalDemoCleanup = null;
        }
        dom.modalDemo.replaceChildren();
        dom.modalShareBtn.classList.remove('is-copied');
        dom.modalShareStatus.textContent = '';
        dom.modalShareStatus.classList.remove('is-error');
    });
    const navigateModal = (direction) => {
        const button = direction < 0 ? dom.modalPrevBtn : dom.modalNextBtn;
        if (button.disabled) return;
        const index = Number(button.dataset.eventIndex);
        const flattenedEvents = state.eras.flatMap((era) =>
            (Array.isArray(era.events) ? era.events : [])
                .map((event) => ({ event, era }))
        );
        const item = flattenedEvents[index];
        if (item) openEventModal(item.event, item.era);
    };
    document.addEventListener('keydown', (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        if (event.key === 'Escape') {
            if (document.activeElement === dom.filterSearch) {
                dom.filterSearch.blur();
                event.preventDefault();
            }
            if (dom.shortcutsModal?.open) {
                closeShortcutsModal();
                event.preventDefault();
                closeMobileSidebar();
                return;
            }
            closeMobileSidebar();
        }

        if (isEditableTarget(event.target)) return;

        if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
            event.preventDefault();
            if (dom.shortcutsModal?.open) {
                closeShortcutsModal();
            } else {
                openShortcutsModal();
            }
            return;
        }

        if (dom.eventModal.open && event.key === 'ArrowLeft') {
            navigateModal(-1);
            return;
        }
        if (dom.eventModal.open && event.key === 'ArrowRight') {
            navigateModal(1);
            return;
        }

        if (dom.shortcutsModal?.open || dom.eventModal.open) return;

        if (event.key === '/') {
            event.preventDefault();
            dom.filterSearch.focus();
            if (dom.filterSearch.value) {
                dom.filterSearch.select();
            }
            return;
        }

        const key = event.key.toLowerCase();
        if ((key === 'j' || key === 'k') && !event.shiftKey) {
            event.preventDefault();
            const cards = getVisibleCards();
            if (cards.length === 0) return;

            const focusedIndex = cards.findIndex((card) =>
                card.classList.contains('is-keyboard-focused')
            );
            const currentIndex = focusedIndex === -1
                ? getCurrentCardIndex(cards)
                : focusedIndex;
            const direction = key === 'j' ? 1 : -1;
            const nextIndex = focusedIndex === -1
                ? currentIndex
                : Math.max(0, Math.min(cards.length - 1, currentIndex + direction));
            focusMilestoneCard(cards[nextIndex]);
            return;
        }

        if (event.key === 'Enter' && state.keyboardFocusedCard) {
            const activeElement = document.activeElement;
            if (activeElement instanceof Element
                && activeElement.closest('button, a, input, select')) {
                return;
            }

            const eventId = Number(state.keyboardFocusedCard.dataset.eventId);
            for (const era of state.eras) {
                const timelineEvent = (Array.isArray(era.events) ? era.events : [])
                    .find((item) => Number(item.id) === eventId);
                if (timelineEvent) {
                    event.preventDefault();
                    openEventModal(timelineEvent, era);
                    return;
                }
            }
            return;
        }

        if (event.key === '[' || event.key === ']') {
            const eras = getEraJumpTargets();
            if (eras.length === 0) return;

            event.preventDefault();
            const currentIndex = getCurrentEraIndex(eras);
            const direction = event.key === '[' ? -1 : 1;
            const nextIndex = Math.max(
                0,
                Math.min(eras.length - 1, currentIndex + direction)
            );
            jumpToEra(eras[nextIndex]);
            return;
        }

        if (/^[1-9]$/.test(event.key)) {
            const eraIndex = Number(event.key) - 1;
            const eras = getEraJumpTargets();
            if (eraIndex < eras.length) {
                event.preventDefault();
                jumpToEra(eras[eraIndex]);
            }
        }
    });

    dom.modalPrevBtn.addEventListener('click', () => navigateModal(-1));
    dom.modalNextBtn.addEventListener('click', () => navigateModal(1));
    dom.eventModal.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeEventModal({ updateUrl: true });
    });
    dom.eventModal.addEventListener('click', (event) => {
        if (event.target === dom.eventModal) {
            closeEventModal();
        }
    });

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('popstate', handlePopState);
}

bindShareControl();

const urlState = readUrlState();
state.filters.q = urlState.q;
state.filters.category = urlState.category;
state.filters.tag = urlState.tag;
state.filters.min_significance =
    urlState.min_significance === '' ? '1' : urlState.min_significance;
state.pendingEventSlug = urlState.event;
hydrateFilterInputs({
    ...urlState,
    min_significance: state.filters.min_significance,
});

bindControls();
initScrubber();
updateScrollProgress();
fetchTimeline();
