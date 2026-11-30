function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function clamp(value, minimum = 0, maximum = 1) {
    return Math.min(maximum, Math.max(minimum, value));
}

function lerp(start, end, amount) {
    return start + ((end - start) * amount);
}

function smoothstep(start, end, value) {
    const amount = clamp((value - start) / (end - start));
    return amount * amount * (3 - (2 * amount));
}

function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function biologicalAge(t) {
    if (t < 0.25) return lerp(3.8, 0.541, t / 0.25).toFixed(2) + 'B yrs ago';
    if (t < 0.52) return lerp(541, 252, (t - 0.25) / 0.27).toFixed(0) + 'M yrs ago';
    if (t < 0.78) return lerp(252, 66, (t - 0.52) / 0.26).toFixed(0) + 'M yrs ago';
    if (t < 1) return lerp(66, 0, (t - 0.78) / 0.22).toFixed(t < 0.95 ? 0 : 1) + 'M yrs ago';
    return 'Present';
}

function biosphereState(t) {
    if (t < 0.25) return 'LUCA & Microbial Roots';
    if (t < 0.52) return 'Cambrian Explosion';
    if (t < 0.62) return 'Permian Great Dying';
    if (t < 0.78) return 'Permian Recovery';
    if (t < 0.82) return 'K-Pg Impact Pruning';
    return 'Modern Biodiversity';
}

function phaseName(t) {
    if (t < 0.25) return 'Microbial Roots';
    if (t < 0.52) return 'Cambrian Radiation';
    if (t < 0.62) return 'Permian Extinction';
    if (t < 0.78) return 'Post-Permian Recovery';
    if (t < 0.82) return 'K-Pg Pruning';
    if (t < 1) return 'Cenozoic Radiation';
    return 'Modern Biodiversity';
}

export function mount(container, context = {}) {
    container.replaceChildren();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const wrapper = createElement('div', 'demo-sim');
    wrapper.dataset.demoType = 'evolution-branch';

    const header = createElement('div', 'demo-header');
    header.append(createElement('strong', '', 'Tree of Life & Adaptive Radiation'));
    const badge = createElement('span', 'demo-badge', 'Microbial Roots');
    header.append(badge);

    const canvasWrap = createElement('div', 'demo-canvas-wrap');
    const canvas = createElement('canvas', 'demo-canvas');
    canvas.setAttribute(
        'aria-label',
        'Interactive simulation of evolutionary branching, the Cambrian Explosion, and mass extinction events'
    );
    canvasWrap.append(canvas);

    const telemetry = createElement('div', 'demo-telemetry');

    const ageLabel = createElement('span', 'demo-stat-label', 'Biological Age');
    const ageValue = createElement('span', 'demo-stat-value', '3.80B yrs ago');
    const ageStat = createElement('div', 'demo-stat');
    ageStat.append(ageLabel, ageValue);

    const lineageLabel = createElement('span', 'demo-stat-label', 'Active Lineages');
    const lineageValue = createElement('span', 'demo-stat-value', '3');
    const lineageStat = createElement('div', 'demo-stat');
    lineageStat.append(lineageLabel, lineageValue);

    const stateLabel = createElement('span', 'demo-stat-label', 'Biosphere State');
    const stateValue = createElement('span', 'demo-stat-value', 'LUCA & Microbial Roots');
    const stateStat = createElement('div', 'demo-stat');
    stateStat.append(stateLabel, stateValue);

    telemetry.append(ageStat, lineageStat, stateStat);

    const controls = createElement('div', 'demo-controls');
    const playButton = createElement('button', 'demo-btn demo-btn-primary', 'Pause');
    playButton.type = 'button';

    const resetButton = createElement('button', 'demo-btn', 'Replay');
    resetButton.type = 'button';

    const extinctionButton = createElement('button', 'demo-btn', 'Extinctions: On');
    extinctionButton.type = 'button';
    extinctionButton.setAttribute('aria-pressed', 'true');

    const slider = createElement('input', 'demo-slider');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.value = reducedMotion ? '850' : '0';
    slider.setAttribute('aria-label', 'Scrub evolutionary timeline');

    controls.append(playButton, resetButton, extinctionButton, slider);
    wrapper.append(header, canvasWrap, telemetry, controls);
    container.append(wrapper);

    const context2d = canvas.getContext('2d');
    if (!context2d) return () => container.replaceChildren();

    const clades = {
        microbes: [51, 219, 185],
        invertebrates: [52, 211, 153],
        vertebrates: [94, 211, 238],
        plants: [232, 183, 84],
        mammals: [166, 125, 222],
    };

    const random = seededRandom(541541);
    const branches = [];
    let rootBranch = null;

    for (let index = 0; index < 148; index += 1) {
        let clade;
        if (index < 16) clade = 'microbes';
        else if (index < 58) clade = 'invertebrates';
        else if (index < 96) clade = 'plants';
        else if (index < 126) clade = 'vertebrates';
        else clade = 'mammals';

        let startT;
        let endT;
        if (index === 0) {
            startT = 0;
            endT = 0.23;
        } else if (index < 16) {
            startT = 0.03 + (random() * 0.12);
            endT = 0.26 + (random() * 0.18);
        } else if (index < 58) {
            startT = 0.24 + (random() * 0.22);
            endT = 0.72 + (random() * 0.28);
        } else if (index < 96) {
            startT = 0.31 + (random() * 0.26);
            endT = 0.78 + (random() * 0.22);
        } else if (index < 126) {
            startT = 0.38 + (random() * 0.30);
            endT = 0.82 + (random() * 0.18);
        } else {
            startT = 0.78 + (random() * 0.10);
            endT = 0.92 + (random() * 0.08);
        }

        const lineageBand = random();
        let extinctAtT = null;
        if (clade === 'vertebrates' && index % 5 === 1 && random() > 0.30) {
            extinctAtT = 0.78;
        } else if (index % 11 === 0 || index % 17 === 0) {
            extinctAtT = 0.62;
        }

        const branch = {
            index,
            clade,
            startT,
            endT,
            extinctAtT,
            band: lineageBand,
            curve: lerp(-0.10, 0.10, random()),
            width: 0.8 + (random() * 1.8),
        };
        branches.push(branch);
        if (index === 0) rootBranch = branch;
    }

    let t = reducedMotion ? 0.85 : 0;
    let playing = !reducedMotion;
    let wasPlayingBeforeHide = playing;
    let visible = true;
    let extinctionOverlay = true;
    let animationFrameId = 0;
    let lastFrameTime = performance.now();
    let canvasWidth = 0;
    let canvasHeight = 0;
    let pixelRatio = 1;
    const listeners = [];

    const spores = [];
    for (let index = 0; index < 42; index += 1) {
        spores.push({
            x: random(),
            y: random(),
            radius: 0.6 + (random() * 1.8),
            drift: 0.2 + (random() * 0.8),
        });
    }

    function addListener(target, type, listener, listenerOptions) {
        target.addEventListener(type, listener, listenerOptions);
        listeners.push(() => target.removeEventListener(type, listener, listenerOptions));
    }

    function activeLineageCount(progress) {
        let base = 3;
        if (progress >= 0.25) base = 18;
        if (progress >= 0.52) base = 74;
        if (progress >= 0.62) base = 26;
        if (progress >= 0.78) base = 18;
        if (progress >= 0.82) base = 42;
        if (progress >= 1) base = 96;

        if (progress >= 0.25 && progress < 0.52) {
            base = Math.round(lerp(18, 74, smoothstep(0.25, 0.52, progress)));
        } else if (progress >= 0.52 && progress < 0.62) {
            base = Math.round(lerp(74, 26, smoothstep(0.52, 0.62, progress)));
        } else if (progress >= 0.62 && progress < 0.78) {
            base = Math.round(lerp(26, 18, smoothstep(0.62, 0.78, progress)));
        } else if (progress >= 0.78 && progress < 0.82) {
            base = Math.round(lerp(18, 42, smoothstep(0.78, 0.82, progress)));
        } else if (progress >= 0.82) {
            base = Math.round(lerp(42, 96, smoothstep(0.82, 1, progress)));
        }

        return base;
    }

    function updateProgress(progress, updateSlider = true) {
        t = clamp(progress);
        if (updateSlider) slider.value = String(Math.round(t * 1000));
        const phase = phaseName(t);
        badge.textContent = phase;
        ageValue.textContent = biologicalAge(t);
        lineageValue.textContent = String(activeLineageCount(t));
        stateValue.textContent = biosphereState(t);
    }

    function resizeCanvas() {
        const rect = canvasWrap.getBoundingClientRect();
        canvasWidth = Math.max(1, Math.floor(rect.width));
        canvasHeight = Math.max(240, Math.floor(rect.height || 300));
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(canvasWidth * pixelRatio);
        canvas.height = Math.floor(canvasHeight * pixelRatio);
        canvas.style.width = `${canvasWidth}px`;
        canvas.style.height = `${canvasHeight}px`;
        context2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        draw(t, performance.now());
    }

    function xForTime(branch, progress, width) {
        const lifeProgress = clamp(
            (progress - branch.startT) / Math.max(0.001, branch.endT - branch.startT)
        );
        return lerp(width * 0.06, width * 0.94, branch.startT + (lifeProgress * (branch.endT - branch.startT)));
    }

    function yForBranch(branch, height) {
        const rootOffset = (branch.band - 0.5) * height * 0.78;
        if (branch.index === 0) return height * 0.50;

        let cladeBias = 0;
        if (branch.clade === 'microbes') cladeBias = -0.25;
        if (branch.clade === 'invertebrates') cladeBias = -0.12;
        if (branch.clade === 'vertebrates') cladeBias = 0.05;
        if (branch.clade === 'plants') cladeBias = -0.18;
        if (branch.clade === 'mammals') cladeBias = 0.19;

        return height * (
            0.50
            + cladeBias
            + (rootOffset / height)
            * (0.68 + (0.32 * smoothstep(0.25, 0.82, branch.endT)))
        );
    }

    function isBranchLiving(branch, progress) {
        if (branch.extinctAtT !== null && progress >= branch.extinctAtT) return false;
        return progress >= branch.startT;
    }

    function drawSpores(now) {
        if (t < 0.80) return;
        context2d.fillStyle = 'rgba(151,234,210,0.28)';
        for (const spore of spores) {
            const x = spore.x * canvasWidth;
            const y =
                ((spore.y + ((now * 0.000025 * spore.drift) % 1)) % 1)
                * canvasHeight;
            context2d.beginPath();
            context2d.arc(x, y, spore.radius, 0, Math.PI * 2);
            context2d.fill();
        }
    }

    function drawBranch(branch, now) {
        if (t < branch.startT) return;

        const progress = clamp(
            (t - branch.startT) / Math.max(0.001, branch.endT - branch.startT)
        );
        const startX =
            widthForCanvas() * lerp(0.06, 0.78, branch.startT);
        const endX =
            lerp(
                startX,
                xForTime(branch, t, widthForCanvas()),
                progress
            );
        const y = yForBranch(branch, heightForCanvas());
        const parentIndex = branch.index > 0
            ? Math.floor(branch.index * 0.62) % branches.length
            : 0;
        const parent = branches[parentIndex] || rootBranch;
        const parentY = parent
            ? yForBranch(parent, heightForCanvas())
            : y;

        const startY =
            branch.index === 0
                ? y
                : lerp(parentY, y, 0.38);

        const c1x = lerp(startX, endX, 0.35);
        const c2x = lerp(startX, endX, 0.68);
        const c1y = startY + (branch.curve * heightForCanvas());
        const c2y = y - (branch.curve * heightForCanvas());

        const living = isBranchLiving(branch, t);
        const rgb = clades[branch.clade];
        let alpha = living ? 0.78 : 0.12;

        if (branch.extinctAtT !== null && t >= branch.extinctAtT) {
            if (extinctionOverlay) {
                alpha = 0.13;
            } else {
                const fade = clamp(
                    1 - ((t - branch.extinctAtT) / 0.12)
                );
                alpha = 0.08 * fade;
            }
        }

        context2d.beginPath();
        context2d.moveTo(startX, startY);
        context2d.bezierCurveTo(c1x, c1y, c2x, c2y, endX, y);
        context2d.lineCap = 'round';
        context2d.strokeStyle = living
            ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`
            : `rgba(124,118,102,${alpha})`;
        context2d.lineWidth = branch.width;
        context2d.shadowColor =
            living ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.38)` : 'transparent';
        context2d.shadowBlur = living ? 6 : 0;
        context2d.stroke();
        context2d.shadowBlur = 0;

        if (living && t >= branch.startT + 0.08 && branch.index % 9 === 0) {
            context2d.beginPath();
            context2d.arc(endX, y, 1.8 + ((branch.index % 3) * 0.55), 0, Math.PI * 2);
            context2d.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.86)`;
            context2d.fill();
        }
    }

    function widthForCanvas() {
        return canvasWidth;
    }

    function heightForCanvas() {
        return canvasHeight;
    }

    function drawExtinctionBands() {
        if (!extinctionOverlay) return;

        const bands = [
            { progress: 0.62, label: '252M YA · Permian' },
            { progress: 0.78, label: '66M YA · K-Pg' },
        ];

        for (const band of bands) {
            if (t < band.progress - 0.015) continue;
            const fade = clamp(1 - ((t - band.progress) / 0.08));
            const x = lerp(canvasWidth * 0.06, canvasWidth * 0.94, band.progress);
            const gradient = context2d.createLinearGradient(
                x - 16,
                0,
                x + 16,
                0
            );
            gradient.addColorStop(0, 'rgba(192,48,48,0)');
            gradient.addColorStop(0.5, `rgba(220,72,72,${0.24 * fade})`);
            gradient.addColorStop(1, 'rgba(192,48,48,0)');
            context2d.fillStyle = gradient;
            context2d.fillRect(x - 16, 0, 32, canvasHeight);

            context2d.font = '10px var(--font-mono, monospace)';
            context2d.textAlign = 'center';
            context2d.fillStyle = `rgba(255,180,180,${0.72 * fade})`;
            context2d.fillText(band.label, x, 16);
        }
    }

    function drawLabels() {
        const labels = [
            { name: 'LUCA', emerge: 0.04, x: 0.10, y: 0.50 },
            { name: 'Arthropods', emerge: 0.36, x: 0.58, y: 0.31 },
            { name: 'Chordates', emerge: 0.42, x: 0.63, y: 0.57 },
            { name: 'Flora', emerge: 0.50, x: 0.68, y: 0.22 },
            { name: 'Mammals', emerge: 0.84, x: 0.78, y: 0.70 },
        ];

        context2d.textAlign = 'left';
        context2d.font = '700 11px var(--font-mono, monospace)';
        for (const label of labels) {
            if (t < label.emerge) continue;
            const reveal = smoothstep(label.emerge, label.emerge + 0.04, t);
            context2d.fillStyle = `rgba(230,241,238,${0.82 * reveal})`;
            context2d.fillText(
                label.name,
                canvasWidth * label.x,
                canvasHeight * label.y
            );
        }
    }

    function draw(now) {
        const width = canvasWidth;
        const height = canvasHeight;
        if (width <= 1 || height <= 1) return;

        const background = context2d.createLinearGradient(0, 0, width, height);
        background.addColorStop(0, '#07151a');
        background.addColorStop(0.52, '#09131c');
        background.addColorStop(1, '#100d1a');
        context2d.fillStyle = background;
        context2d.fillRect(0, 0, width, height);

        context2d.strokeStyle = 'rgba(127,167,160,0.08)';
        context2d.lineWidth = 1;
        for (let index = 1; index < 8; index += 1) {
            const y = (height / 8) * index;
            context2d.beginPath();
            context2d.moveTo(0, y);
            context2d.lineTo(width, y);
            context2d.stroke();
        }

        drawSpores(now);
        for (const branch of branches) drawBranch(branch, now);
        drawExtinctionBands();
        drawLabels();
    }

    function startLoop() {
        if (animationFrameId) return;
        lastFrameTime = performance.now();
        animationFrameId = window.requestAnimationFrame(renderFrame);
    }

    function stopLoop() {
        if (animationFrameId) {
            window.cancelAnimationFrame(animationFrameId);
            animationFrameId = 0;
        }
    }

    function renderFrame(now) {
        animationFrameId = 0;
        if (!visible) return;

        const elapsed = now - lastFrameTime;
        lastFrameTime = now;
        if (playing) {
            t += elapsed / 32000;
            if (t >= 1) {
                t = 1;
                playing = false;
                playButton.textContent = 'Play';
            }
            updateProgress(t);
        }

        draw(now);
        if (playing) animationFrameId = window.requestAnimationFrame(renderFrame);
    }

    function setPlaying(nextPlaying) {
        playing = nextPlaying;
        playButton.textContent = playing ? 'Pause' : 'Play';
        if (playing) {
            wasPlayingBeforeHide = true;
            startLoop();
        } else {
            wasPlayingBeforeHide = false;
            stopLoop();
            draw(performance.now());
        }
    }

    addListener(playButton, 'click', () => {
        if (t >= 1) updateProgress(0);
        setPlaying(!playing);
    });
    addListener(resetButton, 'click', () => {
        updateProgress(0);
        setPlaying(true);
    });
    addListener(extinctionButton, 'click', () => {
        extinctionOverlay = !extinctionOverlay;
        extinctionButton.textContent =
            extinctionOverlay ? 'Extinctions: On' : 'Extinctions: Off';
        extinctionButton.setAttribute(
            'aria-pressed',
            extinctionOverlay ? 'true' : 'false'
        );
        draw(performance.now());
    });
    addListener(slider, 'input', () => {
        updateProgress(Number(slider.value) / 1000);
        draw(performance.now());
    });
    addListener(canvas, 'click', () => setPlaying(!playing));

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvasWrap);

    const intersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;

        visible = entry.isIntersecting;
        if (visible) {
            if (wasPlayingBeforeHide) setPlaying(true);
        } else {
            wasPlayingBeforeHide = playing;
            stopLoop();
        }
    }, {
        rootMargin: '100px 0px',
        threshold: 0,
    });
    intersectionObserver.observe(container);

    updateProgress(t);
    resizeCanvas();
    if (playing) startLoop();

    return () => {
        stopLoop();
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        for (const removeListener of listeners) removeListener();
        container.replaceChildren();
    };
}
