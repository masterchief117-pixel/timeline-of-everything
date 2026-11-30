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

function mixColorFromStops(stops, t) {
    const progress = clamp(t);
    for (let index = 0; index < stops.length - 1; index += 1) {
        if (progress <= stops[index + 1][0]) {
            const start = stops[index];
            const end = stops[index + 1];
            const local = (progress - start[0]) / (end[0] - start[0]);
            const startRgb = start[1];
            const endRgb = end[1];
            return [
                Math.round(lerp(startRgb[0], endRgb[0], local)),
                Math.round(lerp(startRgb[1], endRgb[1], local)),
                Math.round(lerp(startRgb[2], endRgb[2], local)),
            ];
        }
    }
    return stops[stops.length - 1][1];
}

function formatElapsedTime(t) {
    if (t < 0.08) {
        const exponent = lerp(-43, -6, t / 0.08);
        return `10^${Math.round(exponent)} s`;
    }
    if (t < 0.28) {
        const fraction = (t - 0.08) / 0.20;
        if (fraction < 0.5) return `10^-6 s`;
        return '3 min';
    }
    if (t < 0.55) {
        return '380,000 yrs';
    }
    if (t < 0.75) {
        const fraction = (t - 0.55) / 0.20;
        return fraction < 0.5 ? '380,000 yrs' : '20M yrs';
    }
    return t < 0.95 ? '100M yrs' : '200M yrs';
}

function formatTemperature(t) {
    if (t < 0.12) {
        const exponent = lerp(32, 12, t / 0.12);
        return `10^${Math.round(exponent)} K`;
    }
    if (t < 0.38) {
        const exponent = lerp(12, 9, (t - 0.12) / 0.26);
        return `10^${Math.round(exponent)} K`;
    }
    if (t < 0.65) {
        const temperature = lerp(1e9, 3000, (t - 0.38) / 0.27);
        if (temperature >= 1e6) return `10^${Math.log10(temperature).toFixed(1)} K`;
        return `${Math.round(temperature).toLocaleString()} K`;
    }
    return t < 0.82 ? '2,700 K' : '60 K';
}

function dominantState(t) {
    if (t < 0.15) return 'Quantum Singularity';
    if (t < 0.42) return 'Quark-Gluon Plasma';
    if (t < 0.65) return 'Atomic Nuclei';
    if (t < 0.80) return 'Transparent CMB';
    return 'Protostellar Filaments';
}

function epochName(t) {
    if (t < 0.15) return 'Inflation';
    if (t < 0.42) return 'Plasma & Nucleosynthesis';
    if (t < 0.65) return 'Recombination & CMB';
    return 'Cosmic Dawn';
}

export function mount(container, context = {}) {
    container.replaceChildren();

    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches;

    const wrapper = createElement('div', 'demo-sim');
    wrapper.dataset.demoType = 'big-bang';

    const header = createElement('div', 'demo-header');
    header.append(
        createElement('strong', '', 'Big Bang & Cosmic Expansion')
    );
    const badge = createElement('span', 'demo-badge', 'Inflation');
    header.append(badge);

    const canvasWrap = createElement('div', 'demo-canvas-wrap');
    const canvas = createElement('canvas', 'demo-canvas');
    canvas.setAttribute(
        'aria-label',
        'Interactive simulation of cosmic expansion from the Big Bang to the first stars'
    );
    canvasWrap.append(canvas);

    const telemetry = createElement('div', 'demo-telemetry');
    const elapsedLabel = createElement('span', 'demo-stat-label', 'Elapsed Time');
    const elapsedValue = createElement('span', 'demo-stat-value', '10^-43 s');
    const elapsedStat = createElement('div', 'demo-stat');
    elapsedStat.append(elapsedLabel, elapsedValue);

    const temperatureLabel = createElement('span', 'demo-stat-label', 'Temperature');
    const temperatureValue = createElement('span', 'demo-stat-value', '10^32 K');
    const temperatureStat = createElement('div', 'demo-stat');
    temperatureStat.append(temperatureLabel, temperatureValue);

    const stateLabel = createElement('span', 'demo-stat-label', 'Dominant State');
    const stateValue = createElement('span', 'demo-stat-value', 'Quantum Singularity');
    const stateStat = createElement('div', 'demo-stat');
    stateStat.append(stateLabel, stateValue);
    telemetry.append(elapsedStat, temperatureStat, stateStat);

    const controls = createElement('div', 'demo-controls');
    const playButton = createElement('button', 'demo-btn demo-btn-primary', 'Pause');
    playButton.type = 'button';

    const resetButton = createElement('button', 'demo-btn', 'Replay');
    resetButton.type = 'button';

    const speedButton = createElement('button', 'demo-btn', '1x');
    speedButton.type = 'button';

    const slider = createElement('input', 'demo-slider');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.value = reducedMotion ? '750' : '0';
    slider.setAttribute('aria-label', 'Scrub cosmic expansion timeline');
    controls.append(playButton, resetButton, speedButton, slider);

    wrapper.append(header, canvasWrap, telemetry, controls);
    container.append(wrapper);

    const context2d = canvas.getContext('2d');
    if (!context2d) return () => container.replaceChildren();

    const random = seededRandom(1_380_000_000);
    const particleCount = reducedMotion ? 100 : 260;
    const particles = [];
    const hubs = [
        [-0.38, -0.30],
        [0.28, -0.34],
        [-0.42, 0.28],
        [0.40, 0.25],
        [0.02, -0.06],
        [0.12, 0.44],
        [-0.10, 0.08],
    ];

    for (let index = 0; index < particleCount; index += 1) {
        const angle = random() * Math.PI * 2;
        particles.push({
            angle,
            baseRadius: 0.04 + (random() * 0.78),
            hubIndex: index % hubs.length,
            jitter: random(),
            size: 0.55 + (random() * 1.65),
            offset: random(),
        });
    }

    let t = reducedMotion ? 0.75 : 0;
    let playing = !reducedMotion;
    let wasPlayingBeforeHide = playing;
    let visible = true;
    let animationFrameId = 0;
    let lastFrameTime = performance.now();
    let canvasWidth = 0;
    let canvasHeight = 0;
    let pixelRatio = 1;
    let speed = 1;
    const speeds = [1, 2, 0.5];
    let speedIndex = 0;

    const listeners = [];
    function addListener(target, type, listener, listenerOptions) {
        target.addEventListener(type, listener, listenerOptions);
        listeners.push(() => {
            target.removeEventListener(type, listener, listenerOptions);
        });
    }

    function updateProgress(progress, updateSlider = true) {
        t = clamp(progress);
        if (updateSlider) slider.value = String(Math.round(t * 1000));
        badge.textContent = epochName(t);
        elapsedValue.textContent = formatElapsedTime(t);
        temperatureValue.textContent = formatTemperature(t);
        stateValue.textContent = dominantState(t);
    }

    function resizeCanvas() {
        const rect = canvasWrap.getBoundingClientRect();
        canvasWidth = Math.max(1, Math.floor(rect.width));
        canvasHeight = Math.max(220, Math.floor(rect.height || 360));
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(canvasWidth * pixelRatio);
        canvas.height = Math.floor(canvasHeight * pixelRatio);
        canvas.style.width = `${canvasWidth}px`;
        canvas.style.height = `${canvasHeight}px`;
        context2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        draw(t, performance.now());
    }

    function draw(timeProgress, now) {
        const width = canvasWidth;
        const height = canvasHeight;
        if (width === 0 || height === 0) return;

        const centerX = width * 0.5;
        const centerY = height * 0.5;
        const scale = Math.min(width, height) * 0.46;
        context2d.clearRect(0, 0, width, height);

        const background = context2d.createRadialGradient(
            centerX,
            centerY,
            0,
            centerX,
            centerY,
            scale
        );
        if (timeProgress < 0.15) {
            background.addColorStop(0, 'rgba(255,255,255,0.96)');
            background.addColorStop(0.08, 'rgba(221,190,255,0.52)');
            background.addColorStop(0.48, 'rgba(91,33,182,0.14)');
        } else if (timeProgress < 0.42) {
            background.addColorStop(0, 'rgba(255,184,92,0.36)');
            background.addColorStop(0.28, 'rgba(255,90,58,0.18)');
            background.addColorStop(1, 'rgba(120,30,100,0.08)');
        } else if (timeProgress < 0.65) {
            background.addColorStop(0, 'rgba(164,196,255,0.20)');
            background.addColorStop(0.55, 'rgba(111,78,170,0.12)');
            background.addColorStop(1, 'rgba(20,22,52,0.05)');
        } else {
            background.addColorStop(0, 'rgba(53,91,145,0.10)');
            background.addColorStop(1, 'rgba(5,8,20,0.02)');
        }
        background.addColorStop(1, 'rgba(2,5,18,0)');
        context2d.fillStyle = background;
        context2d.fillRect(0, 0, width, height);

        if (timeProgress < 0.15) {
            const flash = 1 - smoothstep(0, 0.15, timeProgress);
            context2d.beginPath();
            context2d.arc(
                centerX,
                centerY,
                Math.max(4, scale * 0.08 * (1 - flash)),
                0,
                Math.PI * 2
            );
            context2d.fillStyle = `rgba(255,255,255,${0.72 * flash})`;
            context2d.fill();

            const ringRadius = scale * smoothstep(0, 0.15, timeProgress);
            context2d.beginPath();
            context2d.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
            context2d.strokeStyle = `rgba(220,200,255,${0.55 * (1 - timeProgress / 0.15)})`;
            context2d.lineWidth = 2;
            context2d.stroke();
        }

        if (timeProgress >= 0.42 && timeProgress < 0.65) {
            const cmbProgress = smoothstep(0.42, 0.65, timeProgress);
            context2d.beginPath();
            context2d.arc(
                centerX,
                centerY,
                lerp(scale * 0.25, scale * 1.05, cmbProgress),
                0,
                Math.PI * 2
            );
            context2d.strokeStyle =
                `rgba(180,205,255,${0.42 * (1 - cmbProgress * 0.45)})`;
            context2d.lineWidth = 3;
            context2d.stroke();
        }

        if (timeProgress >= 0.65) {
            const networkProgress = smoothstep(0.65, 1, timeProgress);
            context2d.lineWidth = 0.6;
            context2d.strokeStyle =
                `rgba(142,160,214,${0.10 + (networkProgress * 0.12)})`;

            for (let hubIndex = 0; hubIndex < hubs.length; hubIndex += 1) {
                for (let peerOffset = 1; peerOffset <= 2; peerOffset += 1) {
                    const peerIndex = (hubIndex + peerOffset) % hubs.length;
                    const first = hubs[hubIndex];
                    const peer = hubs[peerIndex];
                    context2d.beginPath();
                    context2d.moveTo(
                        centerX + (first[0] * scale),
                        centerY + (first[1] * scale)
                    );
                    context2d.lineTo(
                        centerX + (peer[0] * scale),
                        centerY + (peer[1] * scale)
                    );
                    context2d.stroke();
                }
            }
        }

        for (const particle of particles) {
            const radialExpansion =
                timeProgress < 0.65
                    ? lerp(0.08, 0.92, smoothstep(0, 0.65, timeProgress))
                    : lerp(0.92, 1.0, smoothstep(0.65, 1, timeProgress));
            const jitterPhase =
                Math.sin((now * 0.0015) + (particle.offset * 20))
                * particle.jitter
                * (timeProgress < 0.42 ? 0.018 : 0.006);

            let normalizedX;
            let normalizedY;

            if (timeProgress < 0.65) {
                const radius =
                    particle.baseRadius
                    * radialExpansion
                    * scale
                    * (1 + jitterPhase);
                normalizedX =
                    centerX + (Math.cos(particle.angle) * radius);
                normalizedY =
                    centerY + (Math.sin(particle.angle) * radius);
            } else {
                const hub = hubs[particle.hubIndex];
                const gravity = smoothstep(0.65, 1, timeProgress);
                const radius =
                    particle.baseRadius
                    * lerp(0.92, 0.36, gravity)
                    * scale;
                const initialX =
                    centerX + (Math.cos(particle.angle) * radius);
                const initialY =
                    centerY + (Math.sin(particle.angle) * radius);
                const hubX =
                    centerX + (hub[0] * scale);
                const hubY =
                    centerY + (hub[1] * scale);
                normalizedX =
                    lerp(initialX, hubX, gravity * (0.45 + (particle.offset * 0.45)));
                normalizedY =
                    lerp(initialY, hubY, gravity * (0.45 + (particle.offset * 0.45)));
                normalizedX +=
                    Math.sin((now * 0.0006) + particle.offset * 12)
                    * 1.2
                    * (1 - gravity);
                normalizedY +=
                    Math.cos((now * 0.0007) + particle.offset * 12)
                    * 1.2
                    * (1 - gravity);
            }

            let rgb;
            if (timeProgress < 0.42) {
                rgb = mixColorFromStops([
                    [0, [255, 245, 220]],
                    [0.15, [255, 210, 128]],
                    [0.42, [255, 96, 48]],
                ], timeProgress);
            } else if (timeProgress < 0.65) {
                rgb = mixColorFromStops([
                    [0.42, [255, 96, 48]],
                    [0.65, [196, 196, 255]],
                ], timeProgress);
            } else {
                rgb = mixColorFromStops([
                    [0.65, [196, 196, 255]],
                    [1, [235, 245, 255]],
                ], timeProgress);
            }

            const alpha =
                timeProgress < 0.15
                    ? 0.92
                    : lerp(0.88, 0.62, smoothstep(0.15, 0.65, timeProgress));
            context2d.beginPath();
            context2d.arc(
                normalizedX,
                normalizedY,
                particle.size * (timeProgress > 0.65 ? 1.15 : 1),
                0,
                Math.PI * 2
            );
            context2d.fillStyle =
                `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
            context2d.fill();
        }

        if (timeProgress >= 0.65) {
            const dawn = smoothstep(0.65, 1, timeProgress);
            for (const hub of hubs) {
                const hubX = centerX + (hub[0] * scale);
                const hubY = centerY + (hub[1] * scale);
                const glow = 8 + (dawn * 13);
                const starGlow = context2d.createRadialGradient(
                    hubX,
                    hubY,
                    0,
                    hubX,
                    hubY,
                    glow
                );
                starGlow.addColorStop(0, `rgba(255,255,255,${0.85 * dawn})`);
                starGlow.addColorStop(0.25, `rgba(180,220,255,${0.48 * dawn})`);
                starGlow.addColorStop(1, 'rgba(120,180,255,0)');
                context2d.fillStyle = starGlow;
                context2d.beginPath();
                context2d.arc(hubX, hubY, glow, 0, Math.PI * 2);
                context2d.fill();
            }
        }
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
            t += (elapsed / 18000) * speed;
            if (t >= 1) {
                t = 1;
                playing = false;
                playButton.textContent = 'Play';
            }
            updateProgress(t);
        }

        draw(t, now);
        if (playing) {
            animationFrameId = window.requestAnimationFrame(renderFrame);
        }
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
    addListener(speedButton, 'click', () => {
        speedIndex = (speedIndex + 1) % speeds.length;
        speed = speeds[speedIndex];
        speedButton.textContent = `${speed}x`;
    });
    addListener(slider, 'input', () => {
        const nextProgress = Number(slider.value) / 1000;
        updateProgress(nextProgress);
        draw(t, performance.now());
    });
    addListener(canvas, 'click', () => {
        setPlaying(!playing);
    });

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
