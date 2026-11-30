export const PRESENT_PIVOT = 0.76;
export const DEFAULT_MAX_PAST = 1.38e10;
export const DEFAULT_MAX_FUTURE = 1e100;

function clamp(value, minimum = 0, maximum = 1) {
    return Math.min(maximum, Math.max(minimum, value));
}

function normalizedBounds(bounds = {}) {
    const maxPast = Number.isFinite(bounds.maxPast) && bounds.maxPast > 0
        ? bounds.maxPast
        : DEFAULT_MAX_PAST;
    const maxFuture = Number.isFinite(bounds.maxFuture) && bounds.maxFuture > 0
        ? bounds.maxFuture
        : DEFAULT_MAX_FUTURE;

    return { maxPast, maxFuture };
}

export function yearsToPosition(years, bounds = {}) {
    const { maxPast, maxFuture } = normalizedBounds(bounds);
    const numericYears = Number.isFinite(Number(years)) ? Number(years) : 0;

    if (numericYears <= 0) {
        const pastLogMax = Math.log10(1 + maxPast);
        const pastRatio = Math.log10(1 + Math.abs(numericYears)) / pastLogMax;
        return clamp(PRESENT_PIVOT * (1 - pastRatio));
    }

    const futureNumerator = Math.log10(1 + Math.log10(1 + numericYears));
    const futureDenominator = Math.log10(
        1 + Math.log10(1 + maxFuture)
    );
    const futureRatio = futureDenominator === 0
        ? 0
        : futureNumerator / futureDenominator;

    return clamp(PRESENT_PIVOT + ((1 - PRESENT_PIVOT) * futureRatio));
}

export function positionToYears(pos, bounds = {}) {
    const { maxPast, maxFuture } = normalizedBounds(bounds);
    const position = clamp(Number.isFinite(Number(pos)) ? Number(pos) : 0);

    if (position <= PRESENT_PIVOT) {
        const pastRatio = 1 - (position / PRESENT_PIVOT);
        const absoluteYears =
            Math.pow(10, Math.log10(1 + maxPast) * pastRatio) - 1;
        return -absoluteYears;
    }

    const futurePosition = (position - PRESENT_PIVOT) / (1 - PRESENT_PIVOT);
    const futureDenominator = Math.log10(
        1 + Math.log10(1 + maxFuture)
    );
    const innerLog =
        Math.pow(10, futureDenominator * futurePosition) - 1;
    const years = Math.pow(10, innerLog) - 1;
    return years;
}

export function formatCosmicYear(years) {
    const numericYears = Number(years);
    if (!Number.isFinite(numericYears)) return 'Present';

    if (numericYears === 0) return 'Present';

    if (numericYears > 1e15) {
        const exponent = Math.floor(Math.log10(numericYears));
        return `+10^${exponent} yrs`;
    }

    if (numericYears > 0) {
        const absolute = numericYears;
        if (absolute >= 1e9) return `+${(absolute / 1e9).toFixed(1)}B yrs`;
        if (absolute >= 1e6) return `+${(absolute / 1e6).toFixed(1)}M yrs`;
        if (absolute >= 1e3) return `+${(absolute / 1e3).toFixed(1)}K yrs`;
        return `+${Math.round(absolute)} yrs`;
    }

    const absolute = Math.abs(numericYears);
    if (absolute >= 1e9) return `${(absolute / 1e9).toFixed(1)}B yrs ago`;
    if (absolute >= 1e6) return `${(absolute / 1e6).toFixed(1)}M yrs ago`;
    if (absolute >= 1e3) return `${(absolute / 1e3).toFixed(1)}K yrs ago`;
    return `${Math.round(absolute)} yrs ago`;
}

function makeElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

export function createCosmicScrubber(container, options = {}) {
    if (!container) {
        throw new TypeError('A scrubber container is required.');
    }

    const onSelectEvent =
        typeof options.onSelectEvent === 'function' ? options.onSelectEvent : null;
    const onScrub =
        typeof options.onScrub === 'function' ? options.onScrub : null;

    const listeners = [];
    let eras = [];
    let flattenedEvents = [];
    let bounds = {
        maxPast: DEFAULT_MAX_PAST,
        maxFuture: DEFAULT_MAX_FUTURE,
    };
    let activeEventId = null;
    let isDragging = false;
    let currentPosition = PRESENT_PIVOT;

    container.replaceChildren();

    const header = makeElement('div', 'scrubber-header');
    const readout = makeElement('div', 'scrubber-readout', 'Present');
    const caption = makeElement('div', 'scrubber-caption', '');
    header.append(readout, caption);

    const track = makeElement('div', 'scrubber-track');
    track.setAttribute('aria-label', 'Cosmic timeline ruler');

    const eraBands = makeElement('div', 'scrubber-era-bands');
    const ticks = makeElement('div', 'scrubber-ticks');
    const pips = makeElement('div', 'scrubber-pips');
    const playhead = makeElement('div', 'scrubber-playhead');
    playhead.setAttribute('role', 'slider');
    playhead.setAttribute('tabindex', '0');
    playhead.setAttribute('aria-label', 'Cosmic Time Scale Scrubber');
    playhead.setAttribute('aria-valuemin', '0');
    playhead.setAttribute('aria-valuemax', '100');
    playhead.setAttribute('aria-valuenow', String(Math.round(PRESENT_PIVOT * 100)));
    playhead.setAttribute('aria-valuetext', 'Present');

    const tooltip = makeElement('div', 'scrubber-tooltip');
    tooltip.setAttribute('role', 'tooltip');

    track.append(eraBands, ticks, pips, playhead, tooltip);
    container.append(header, track);

    function addListener(target, type, listener, listenerOptions) {
        target.addEventListener(type, listener, listenerOptions);
        listeners.push(() => target.removeEventListener(type, listener, listenerOptions));
    }

    function nearestEventAtPosition(position) {
        if (flattenedEvents.length === 0) return null;

        let nearest = flattenedEvents[0];
        let nearestDistance = Infinity;
        for (const item of flattenedEvents) {
            const eventPosition = yearsToPosition(
                item.event.years_from_present,
                bounds
            );
            const distance = Math.abs(eventPosition - position);
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearest = item;
            }
        }
        return nearest;
    }

    function updateTooltip(years, nearestEvent) {
        const formatted = formatCosmicYear(years);
        tooltip.textContent = nearestEvent
            ? `${formatted} — ${nearestEvent.event.title}`
            : formatted;
        tooltip.style.left = `${currentPosition * 100}%`;
        tooltip.style.transform =
            currentPosition < 0.12
                ? 'translateX(0)'
                : currentPosition > 0.88
                    ? 'translateX(-100%)'
                    : 'translateX(-50%)';
        tooltip.hidden = false;
    }

    function updatePlayhead(position, options = {}) {
        currentPosition = clamp(position);
        playhead.style.left = `${currentPosition * 100}%`;
        playhead.setAttribute(
            'aria-valuenow',
            String(Math.round(currentPosition * 100))
        );

        const years = positionToYears(currentPosition, bounds);
        const formatted = formatCosmicYear(years);
        readout.textContent = formatted;
        playhead.setAttribute('aria-valuetext', formatted);

        const nearest = nearestEventAtPosition(currentPosition);
        if (nearest) {
            caption.textContent = nearest.event.title;
        } else {
            caption.textContent = '';
        }

        updateTooltip(years, nearest);
        if (options.scrub && onScrub) {
            onScrub(years, nearest ? nearest.event : null);
        }
        return nearest;
    }

    function positionFromPointer(event) {
        const rect = track.getBoundingClientRect();
        if (rect.width <= 0) return 0;
        return clamp((event.clientX - rect.left) / rect.width);
    }

    function setActivePip(eventId) {
        for (const pip of pips.querySelectorAll('.scrubber-pip')) {
            const isActive = String(pip.dataset.eventId) === String(eventId);
            pip.classList.toggle('is-active', isActive);
            pip.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
    }

    function selectEventItem(item) {
        if (!item) return;
        activeEventId = item.event.id;
        setActivePip(activeEventId);
        const position = yearsToPosition(item.event.years_from_present, bounds);
        updatePlayhead(position);
        if (onSelectEvent) onSelectEvent(item.event, item.era);
    }

    function renderEraBands() {
        eraBands.replaceChildren();

        for (const era of eras) {
            const startYears = Number(era.years_from_present_start);
            const endYears = Number(era.years_from_present_end);
            if (!Number.isFinite(startYears) || !Number.isFinite(endYears)) continue;

            const start = yearsToPosition(startYears, bounds);
            const end = yearsToPosition(endYears, bounds);
            const left = Math.min(start, end);
            const right = Math.max(start, end);
            const band = makeElement('span', 'scrubber-era-band');
            band.style.left = `${left * 100}%`;
            band.style.width = `${Math.max(0.1, (right - left) * 100)}%`;
            band.style.backgroundColor =
                era.theme && era.theme.accent ? era.theme.accent : '#94a3b8';
            band.title = era.name;
            eraBands.append(band);
        }
    }

    function renderTicks() {
        ticks.replaceChildren();
        const tickValues = [
            [-13.8e9, '13.8B YA'],
            [-1e9, '1B YA'],
            [-100e6, '100M YA'],
            [-1e6, '1M YA'],
            [-10e3, '10K YA'],
            [0, 'NOW'],
            [1e9, '+1B'],
            [1e100, '+10^100'],
        ];

        for (const [years, label] of tickValues) {
            const tick = makeElement('span', 'scrubber-tick');
            const position = yearsToPosition(years, bounds);
            tick.style.left = `${position * 100}%`;

            const tickLabel = makeElement('span', 'scrubber-tick-label', label);
            tick.append(tickLabel);
            ticks.append(tick);
        }
    }

    function renderPips() {
        pips.replaceChildren();

        for (const item of flattenedEvents) {
            const event = item.event;
            const position = yearsToPosition(event.years_from_present, bounds);
            const pip = makeElement(
                'button',
                'scrubber-pip',
                ''
            );
            pip.type = 'button';
            pip.dataset.eventId = String(event.id);
            pip.dataset.significance = String(event.significance_level);
            pip.style.left = `${position * 100}%`;
            pip.setAttribute(
                'aria-label',
                `${event.title}, ${formatCosmicYear(event.years_from_present)}`
            );
            pip.setAttribute('aria-pressed', 'false');

            addListener(pip, 'mouseenter', () => {
                caption.textContent = event.title;
                tooltip.textContent =
                    `${formatCosmicYear(event.years_from_present)} — ${event.title}`;
                tooltip.style.left = `${position * 100}%`;
                tooltip.style.transform =
                    position < 0.12
                        ? 'translateX(0)'
                        : position > 0.88
                            ? 'translateX(-100%)'
                            : 'translateX(-50%)';
                tooltip.hidden = false;
            });
            addListener(pip, 'mouseleave', () => {
                if (!isDragging) {
                    tooltip.hidden = true;
                    caption.textContent = '';
                }
            });
            addListener(pip, 'click', (eventObject) => {
                eventObject.stopPropagation();
                selectEventItem(item);
            });

            pips.append(pip);
        }
    }

    function handlePointerDown(event) {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        isDragging = true;
        if (typeof track.setPointerCapture === 'function') {
            track.setPointerCapture(event.pointerId);
        }
        const position = positionFromPointer(event);
        updatePlayhead(position, { scrub: true });
    }

    function handlePointerMove(event) {
        if (!isDragging) return;
        const position = positionFromPointer(event);
        updatePlayhead(position, { scrub: true });
    }

    function handlePointerUp(event) {
        if (!isDragging) return;
        isDragging = false;
        const position = positionFromPointer(event);
        const nearest = updatePlayhead(position, { scrub: true });
        if (typeof track.hasPointerCapture === 'function'
            && track.hasPointerCapture(event.pointerId)) {
            track.releasePointerCapture(event.pointerId);
        }
        if (nearest) {
            activeEventId = nearest.event.id;
            setActivePip(activeEventId);
            if (onSelectEvent) onSelectEvent(nearest.event, nearest.era);
        }
    }

    function handlePlayheadKeydown(event) {
        if (flattenedEvents.length === 0) return;

        let nextIndex = -1;
        if (activeEventId !== null) {
            nextIndex = flattenedEvents.findIndex(
                (item) => String(item.event.id) === String(activeEventId)
            );
        }

        if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = flattenedEvents.length - 1;
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            nextIndex = nextIndex < 0
                ? 0
                : Math.min(flattenedEvents.length - 1, nextIndex + 1);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            nextIndex = nextIndex < 0
                ? flattenedEvents.length - 1
                : Math.max(0, nextIndex - 1);
        } else {
            return;
        }

        event.preventDefault();
        selectEventItem(flattenedEvents[nextIndex]);
    }

    addListener(track, 'pointerdown', handlePointerDown);
    addListener(track, 'pointermove', handlePointerMove);
    addListener(track, 'pointerup', handlePointerUp);
    addListener(track, 'pointercancel', handlePointerUp);
    addListener(playhead, 'keydown', handlePlayheadKeydown);

    function setData(nextEras) {
        eras = Array.isArray(nextEras) ? nextEras : [];
        flattenedEvents = [];

        for (const era of eras) {
            for (const event of Array.isArray(era.events) ? era.events : []) {
                flattenedEvents.push({ event, era });
            }
        }

        flattenedEvents.sort((left, right) =>
            Number(left.event.years_from_present)
            - Number(right.event.years_from_present)
        );

        let maxPast = DEFAULT_MAX_PAST;
        let maxFuture = DEFAULT_MAX_FUTURE;

        for (const era of eras) {
            const past = Math.abs(Number(era.years_from_present_start));
            const future = Math.max(
                0,
                Number(era.years_from_present_end)
            );
            if (Number.isFinite(past) && past > maxPast) maxPast = past;
            if (Number.isFinite(future) && future > maxFuture) maxFuture = future;
        }

        bounds = normalizedBounds({
            maxPast,
            maxFuture: maxFuture === 0 ? DEFAULT_MAX_FUTURE : maxFuture,
        });

        renderEraBands();
        renderTicks();
        renderPips();
        updatePlayhead(PRESENT_PIVOT);
    }

    function setActiveEvent(eventId) {
        if (isDragging) return;
        const item = flattenedEvents.find(
            (entry) => String(entry.event.id) === String(eventId)
        );
        if (!item) return;

        activeEventId = item.event.id;
        setActivePip(activeEventId);
        const position = yearsToPosition(item.event.years_from_present, bounds);
        updatePlayhead(position);
    }

    function destroy() {
        for (const removeListener of listeners) removeListener();
        listeners.length = 0;
        eras = [];
        flattenedEvents = [];
        container.replaceChildren();
    }

    updatePlayhead(PRESENT_PIVOT);
    tooltip.hidden = true;

    return { setData, setActiveEvent, destroy };
}
