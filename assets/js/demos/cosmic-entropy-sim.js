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

function epochName(t) {
    if (t < 0.28) return 'Stelliferous Era';
    if (t < 0.56) return 'Degenerate Era';
    if (t < 0.84) return 'Black Hole Era';
    return 'Dark Era & Heat Death';
}

function cosmicFuture(t) {
    if (t < 0.28) return '+10^' + Math.round(lerp(10, 14, t / 0.28)) + ' yrs';
    if (t < 0.56) return '+10^' + Math.round(lerp(14, 40, (t - 0.28) / 0.28)) + ' yrs';
    if (t < 0.84) return '+10^' + Math.round(lerp(40, 100, (t - 0.56) / 0.28)) + ' yrs';
    if (t < 1) return '+10^100 yrs';
    return '+10^100 yrs';
}

function averageTemperature(t) {
    if (t < 0.28) return lerp(2.73, 0.01, t / 0.28).toFixed(t < 0.14 ? 2 : 3) + ' K';
    if (t < 0.56) {
        return '10^-' + Math.round(lerp(2, 15, (t - 0.28) / 0.28)) + ' K';
    }
    if (t < 0.84) return '10^-' + Math.round(lerp(15, 45, (t - 0.56) / 0.28)) + ' K';
    return '~0 K';
}

function dominantPhysics(t) {
    if (t < 0.28) return 'Stelliferous Fusion';
    if (t < 0.56) return 'White Dwarfs & Remnants';
    if (t < 0.84) return 'Hawking Evaporation';
    return 'Maximum Entropy';
}

export function mount(container, context = {}) {
    container.replaceChildren();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const wrapper = createElement('div', 'demo-sim');
    wrapper.dataset.demoType = 'cosmic-entropy';

    const header = createElement('div', 'demo-header');
    header.append(createElement('strong', '', 'Stellar Decay & Cosmic Entropy'));
    const badge = createElement('span', 'demo-badge', 'Stelliferous Era');
    header.append(badge);

    const canvasWrap = createElement('div', 'demo-canvas-wrap');
    const canvas = createElement('canvas', 'demo-canvas');
    canvas.setAttribute(
        'aria-label',
        'Interactive simulation of the Stelliferous Era, Degenerate Era, Black Hole Era, and Heat Death'
    );
    canvasWrap.append(canvas);

    const telemetry = createElement('div', 'demo-telemetry');

    const futureLabel = createElement('span', 'demo-stat-label', 'Cosmic Future');
    const futureValue = createElement('span', 'demo-stat-value', '+10^10 yrs');
    const futureStat = createElement('div', 'demo-stat');
    futureStat.append(futureLabel, futureValue);

    const temperatureLabel = createElement('span', 'demo-stat-label', 'Avg Temp');
    const temperatureValue = createElement('span', 'demo-stat-value', '2.73 K');
    const temperatureStat = createElement('div', 'demo-stat');
    temperatureStat.append(temperatureLabel, temperatureValue);

    const physicsLabel = createElement('span', 'demo-stat-label', 'Dominant Physics');
    const physicsValue = createElement('span', 'demo-stat-value', 'Stelliferous Fusion');
    const physicsStat = createElement('div', 'demo-stat');
    physicsStat.append(physicsLabel, physicsValue);

    telemetry.append(futureStat, temperatureStat, physicsStat);

    const controls = createElement('div', 'demo-controls');
    const playButton = createElement('button', 'demo-btn demo-btn-primary', 'Pause');
    playButton.type = 'button';

    const resetButton = createElement('button', 'demo-btn', 'Replay');
    resetButton.type = 'button';

    const hawkingButton = createElement('button', 'demo-btn', 'Hawking Glow: On');
    hawkingButton.type = 'button';
    hawkingButton.setAttribute('aria-pressed', 'true');

    const slider = createElement('input', 'demo-slider');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.value = reducedMotion ? '680' : '0';
    slider.setAttribute('aria-label', 'Scrub far-future cosmic timeline');

    controls.append(playButton, resetButton, hawkingButton, slider);
    wrapper.append(header, canvasWrap, telemetry, controls);
    container.append(wrapper);

    const context2d = canvas.getContext('2d');
    if (!context2d) return () => container.replaceChildren();

    const random = seededRandom(10_000_000_100);
    const starCount = reducedMotion ? 60 : 180;
    const stars = [];
    for (let index = 0; index < starCount; index += 1) {
        const roll = random();
        const tier = roll < 0.12
            ? 'blue'
            : roll < 0.30
                ? 'red'
                : roll < 0.68
                    ? 'gold'
                    : 'white';
        stars.push({
            x: random(),
            y: random(),
            radius: 0.5 + (random() * (tier === 'blue' ? 2.1 : 1.7)),
            tier,
            lifetime: 0.12 + (random() * 0.70),
            phase: random() * Math.PI * 2,
            supernova: random() > 0.72,
        });
    }

    const blackHoles = [
        { x: 0.24, y: 0.34, size: 0.070, phase: 0.2 },
        { x: 0.68, y: 0.28, size: 0.095, phase: 1.1 },
        { x: 0.54, y: 0.68, size: 0.060, phase: 2.3 },
        { x: 0.82, y: 0.66, size: 0.080, phase: 3.1 },
    ];

    const photons = [];
    for (let index = 0; index < (reducedMotion ? 20 : 64); index += 1) {
        photons.push({
            x: random(),
            y: random(),
            drift: random(),
            size: 0.3 + (random() * 1.2),
        });
    }

    let t = reducedMotion ? 0.68 : 0;
    let playing = !reducedMotion;
    let wasPlayingBeforeHide = playing;
    let visible = true;
    let hawkingGlow = true;
    let animationFrameId = 0;
    let lastFrameTime = performance.now();
    let canvasWidth = 0;
    let canvasHeight = 0;
    let pixelRatio = 1;
    const listeners = [];

    function addListener(target, type, listener, listenerOptions) {
        target.addEventListener(type, listener, listenerOptions);
        listeners.push(() => target.removeEventListener(type, listener, listenerOptions));
    }

    function updateProgress(progress, updateSlider = true) {
        t = clamp(progress);
        if (updateSlider) slider.value = String(Math.round(t * 1000));
        badge.textContent = epochName(t);
        futureValue.textContent = cosmicFuture(t);
        temperatureValue.textContent = averageTemperature(t);
        physicsValue.textContent = dominantPhysics(t);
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

    function drawStelliferous(now) {
        const fade = 1 - smoothstep(0.20, 0.56, t);
        if (fade <= 0) return;

        context2d.save();
        context2d.translate(canvasWidth * 0.5, canvasHeight * 0.50);
        context2d.rotate((now * 0.000018) % (Math.PI * 2));

        for (let arm = 0; arm < 3; arm += 1) {
            context2d.beginPath();
            for (let step = 0; step < 90; step += 1) {
                const radius = step * (canvasWidth * 0.0022);
                const angle =
                    (arm * (Math.PI * 2 / 3))
                    + (step * 0.055)
                    + (now * 0.000008);
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius * 0.48;
                if (step === 0) context2d.moveTo(x, y);
                else context2d.lineTo(x, y);
            }
            context2d.strokeStyle = `rgba(142,192,255,${0.10 * fade})`;
            context2d.lineWidth = 1;
            context2d.stroke();
        }
        context2d.restore();

        for (const star of stars) {
            const stillActive = star.lifetime > (0.28 - t);
            const x = star.x * canvasWidth;
            const y = star.y * canvasHeight;

            let rgb = [255, 255, 255];
            if (star.tier === 'blue') rgb = [138, 205, 255];
            if (star.tier === 'gold') rgb = [255, 211, 128];
            if (star.tier === 'red') rgb = [219, 103, 82];

            let alpha = stillActive ? 0.82 : 0.10;
            alpha *= fade;
            if (t > 0.28) alpha *= 1 - smoothstep(0.28, 0.56, t);

            const pulse = 0.75 + (Math.sin(now * 0.0018 + star.phase) + 1) * 0.12;
            context2d.beginPath();
            context2d.arc(x, y, star.radius * pulse, 0, Math.PI * 2);
            context2d.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
            context2d.fill();

            if (star.supernova && star.tier === 'blue' && t < 0.20) {
                const ringAge = clamp((t - star.lifetime * 0.55) / 0.20);
                if (ringAge > 0) {
                    context2d.beginPath();
                    context2d.arc(
                        x,
                        y,
                        4 + (ringAge * 24),
                        0,
                        Math.PI * 2
                    );
                    context2d.strokeStyle =
                        `rgba(170,220,255,${0.24 * (1 - ringAge)})`;
                    context2d.lineWidth = 1;
                    context2d.stroke();
                }
            }
        }
    }

    function drawDegenerate(now) {
        const entry = smoothstep(0.28, 0.56, t);
        const exit = 1 - smoothstep(0.56, 0.84, t);
        const visibility = entry * exit;
        if (visibility <= 0) return;

        for (const star of stars) {
            if (star.tier === 'blue') continue;

            const cooling = smoothstep(0.28, 0.56, t);
            const x = star.x * canvasWidth;
            const y =
                star.y * canvasHeight
                + (cooling * (star.drift || 0))
                + (Math.sin(now * 0.00008 + star.phase) * 2);

            let rgb;
            if (cooling < 0.5) rgb = [214, 218, 238];
            else rgb = [124, 82, 94];

            context2d.beginPath();
            context2d.arc(
                x,
                y,
                Math.max(0.7, star.radius * (1 - cooling * 0.35)),
                0,
                Math.PI * 2
            );
            context2d.fillStyle =
                `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${0.58 * visibility})`;
            context2d.fill();

            if (star.tier === 'red') {
                context2d.beginPath();
                context2d.arc(x, y, star.radius * 2.2, 0, Math.PI * 2);
                context2d.strokeStyle =
                    `rgba(150,82,88,${0.10 * visibility})`;
                context2d.lineWidth = 1;
                context2d.stroke();
            }
        }
    }

    function drawBlackHoles(now) {
        const entry = smoothstep(0.56, 0.84, t);
        if (entry <= 0) return;

        for (const hole of blackHoles) {
            const x = hole.x * canvasWidth;
            const y = hole.y * canvasHeight;
            const evaporation = smoothstep(0.56, 0.84, t);
            const shrinking = Math.pow(1 - evaporation, 0.35);
            const radius =
                Math.max(3, canvasWidth * hole.size * shrinking);

            const lens = context2d.createRadialGradient(
                x,
                y,
                radius * 0.45,
                x,
                y,
                radius * 2.4
            );
            lens.addColorStop(0, 'rgba(0,0,0,0.98)');
            lens.addColorStop(0.42, 'rgba(0,0,0,1)');
            lens.addColorStop(0.56, 'rgba(145,210,255,0.28)');
            lens.addColorStop(0.72, 'rgba(160,120,255,0.12)');
            lens.addColorStop(1, 'rgba(0,0,0,0)');
            context2d.fillStyle = lens;
            context2d.beginPath();
            context2d.arc(x, y, radius * 2.4, 0, Math.PI * 2);
            context2d.fill();

            context2d.beginPath();
            context2d.arc(x, y, radius, 0, Math.PI * 2);
            context2d.fillStyle = '#000000';
            context2d.fill();

            context2d.beginPath();
            context2d.ellipse(
                x,
                y,
                radius * 1.65,
                radius * 0.56,
                hole.phase,
                0,
                Math.PI * 2
            );
            context2d.strokeStyle =
                `rgba(150,205,255,${0.16 + (0.16 * (1 - evaporation))})`;
            context2d.lineWidth = 1;
            context2d.stroke();

            if (hawkingGlow) {
                for (let ripple = 0; ripple < 3; ripple += 1) {
                    const wave =
                        ((now * 0.00016) + (ripple / 3) + hole.phase) % 1;
                    context2d.beginPath();
                    context2d.arc(
                        x,
                        y,
                        radius * (1.15 + (wave * 1.15)),
                        0,
                        Math.PI * 2
                    );
                    context2d.strokeStyle =
                        `rgba(190,220,255,${0.10 * (1 - wave)})`;
                    context2d.lineWidth = 0.8;
                    context2d.stroke();
                }
            }

            if (t > 0.80 && t < 0.84) {
                const flash = 1 - smoothstep(0.80, 0.84, t);
                if (flash > 0) {
                    context2d.beginPath();
                    context2d.arc(x, y, radius * (1 + ((1 - flash) * 4)), 0, Math.PI * 2);
                    context2d.fillStyle =
                        `rgba(220,245,255,${0.42 * flash})`;
                    context2d.fill();
                }
            }
        }
    }

    function drawHeatDeath(now) {
        const entry = smoothstep(0.84, 1, t);
        if (entry <= 0) return;

        context2d.fillStyle =
            `rgba(2,5,14,${0.35 + (entry * 0.55)})`;
        context2d.fillRect(0, 0, canvasWidth, canvasHeight);

        for (const photon of photons) {
            const y =
                ((photon.y + (now * 0.000005 * photon.drift)) % 1)
                * canvasHeight;
            const x =
                photon.x * canvasWidth
                + (entry * (photon.drift - 0.5) * 30);
            context2d.beginPath();
            context2d.arc(x, y, photon.size, 0, Math.PI * 2);
            context2d.fillStyle =
                `rgba(104,166,205,${0.12 * (1 - entry * 0.45)})`;
            context2d.fill();
        }

        context2d.save();
        context2d.setLineDash([2, 10]);
        context2d.strokeStyle =
            `rgba(115,145,190,${0.06 + (entry * 0.08)})`;
        context2d.lineWidth = 1;
        for (let index = 1; index < 6; index += 1) {
            const y = (canvasHeight / 6) * index;
            context2d.beginPath();
            context2d.moveTo(0, y);
            context2d.lineTo(canvasWidth, y);
            context2d.stroke();
        }
        context2d.restore();

        context2d.fillStyle =
            `rgba(188,210,230,${0.40 + (entry * 0.35)})`;
        context2d.font = '700 10px var(--font-mono, monospace)';
        context2d.textAlign = 'right';
        context2d.fillText(
            `ENTROPY ${Math.round(72 + (entry * 28))}%`,
            canvasWidth - 12,
            canvasHeight - 12
        );
    }

    function draw(now) {
        const width = canvasWidth;
        const height = canvasHeight;
        if (width <= 1 || height <= 1) return;

        const background = context2d.createLinearGradient(0, 0, width, height);
        background.addColorStop(0, '#040714');
        background.addColorStop(0.55, '#080817');
        background.addColorStop(1, '#02030a');
        context2d.fillStyle = background;
        context2d.fillRect(0, 0, width, height);

        drawStelliferous(now);
        drawDegenerate(now);
        drawBlackHoles(now);
        drawHeatDeath(now);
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
            t += elapsed / 36000;
            if (t >= 1) {
                t = 1;
                playing = false;
                playButton.textContent = 'Play';
            }
            updateProgress(t);
        }

        draw(t, now);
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
            draw(t, performance.now());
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
    addListener(hawkingButton, 'click', () => {
        hawkingGlow = !hawkingGlow;
        hawkingButton.textContent =
            hawkingGlow ? 'Hawking Glow: On' : 'Hawking Glow: Off';
        hawkingButton.setAttribute(
            'aria-pressed',
            hawkingGlow ? 'true' : 'false'
        );
        draw(t, performance.now());
    });
    addListener(slider, 'input', () => {
        updateProgress(Number(slider.value) / 1000);
        draw(t, performance.now());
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
