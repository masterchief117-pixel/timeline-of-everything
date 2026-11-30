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

function phaseForProgress(t) {
    if (t < 0.25) return 'Hadean Magma Ocean';
    if (t < 0.50) return 'Rodinia Cratons';
    if (t < 0.72) return 'Pangaea Supercontinent';
    return 'Modern Tectonic Plates';
}

function geologicalAge(t) {
    if (t < 0.25) {
        return lerp(4.5, 2.7, t / 0.25).toFixed(1) + 'B yrs ago';
    }
    if (t < 0.50) {
        return lerp(2.7, 1.1, (t - 0.25) / 0.25).toFixed(1) + 'B yrs ago';
    }
    if (t < 0.72) {
        return lerp(1.1e3, 250, (t - 0.50) / 0.22).toFixed(0) + 'M yrs ago';
    }
    if (t < 1) {
        const fraction = (t - 0.72) / 0.28;
        if (fraction < 0.5) return '250M yrs ago';
        return 'Present';
    }
    return 'Present';
}

function surfaceTemperature(t) {
    if (t < 0.25) return `${Math.round(lerp(1400, 320, t / 0.25))} °C`;
    if (t < 0.50) return `${Math.round(lerp(320, 65, (t - 0.25) / 0.25))} °C`;
    if (t < 0.72) return `${Math.round(lerp(65, 24, (t - 0.50) / 0.22))} °C`;
    return `${Math.round(lerp(24, 15, (t - 0.72) / 0.28))} °C`;
}

const plateKeyframes = [
    {
        name: 'North America',
        base: [[-0.58, -0.22], [-0.38, -0.30], [-0.24, -0.12], [-0.34, 0.08], [-0.58, 0.12]],
        rodinia: [[-0.18, -0.12], [0.02, -0.16], [0.12, -0.02], [0.02, 0.12], [-0.16, 0.10]],
        pangaea: [[-0.34, -0.10], [-0.14, -0.18], [-0.02, -0.04], [-0.12, 0.14], [-0.34, 0.14]],
        modern: [[-0.58, -0.22], [-0.38, -0.30], [-0.24, -0.12], [-0.34, 0.08], [-0.58, 0.12]],
    },
    {
        name: 'South America',
        base: [[-0.32, 0.10], [-0.15, 0.18], [-0.12, 0.42], [-0.26, 0.58], [-0.40, 0.40]],
        rodinia: [[-0.12, -0.02], [0.06, 0.02], [0.10, 0.22], [-0.04, 0.34], [-0.18, 0.18]],
        pangaea: [[-0.18, -0.02], [0.02, 0.02], [0.06, 0.24], [-0.08, 0.38], [-0.24, 0.20]],
        modern: [[-0.32, 0.10], [-0.15, 0.18], [-0.12, 0.42], [-0.26, 0.58], [-0.40, 0.40]],
    },
    {
        name: 'Eurasia',
        base: [[0.08, -0.30], [0.48, -0.26], [0.60, -0.06], [0.42, 0.12], [0.12, 0.06]],
        rodinia: [[-0.02, -0.20], [0.22, -0.22], [0.34, -0.08], [0.20, 0.08], [-0.02, 0.04]],
        pangaea: [[0.02, -0.20], [0.30, -0.18], [0.42, -0.02], [0.26, 0.14], [0.02, 0.08]],
        modern: [[0.08, -0.30], [0.48, -0.26], [0.60, -0.06], [0.42, 0.12], [0.12, 0.06]],
    },
    {
        name: 'Africa',
        base: [[-0.08, 0.02], [0.16, 0.04], [0.22, 0.28], [0.06, 0.48], [-0.12, 0.28]],
        rodinia: [[0.02, -0.05], [0.20, -0.02], [0.24, 0.16], [0.10, 0.28], [-0.08, 0.16]],
        pangaea: [[-0.02, -0.06], [0.18, -0.04], [0.22, 0.16], [0.08, 0.34], [-0.10, 0.16]],
        modern: [[-0.08, 0.02], [0.16, 0.04], [0.22, 0.28], [0.06, 0.48], [-0.12, 0.28]],
    },
    {
        name: 'India',
        base: [[0.20, 0.12], [0.34, 0.16], [0.38, 0.30], [0.24, 0.38], [0.12, 0.26]],
        rodinia: [[0.18, -0.02], [0.30, 0.02], [0.34, 0.14], [0.22, 0.22], [0.12, 0.12]],
        pangaea: [[0.16, -0.04], [0.28, 0.00], [0.32, 0.12], [0.20, 0.20], [0.10, 0.10]],
        modern: [[0.24, 0.02], [0.36, 0.06], [0.42, 0.18], [0.30, 0.28], [0.18, 0.16]],
    },
    {
        name: 'Australia',
        base: [[0.42, 0.38], [0.64, 0.34], [0.70, 0.52], [0.52, 0.62], [0.36, 0.52]],
        rodinia: [[0.12, 0.20], [0.28, 0.18], [0.34, 0.32], [0.20, 0.42], [0.08, 0.32]],
        pangaea: [[0.22, 0.24], [0.38, 0.20], [0.44, 0.34], [0.30, 0.44], [0.18, 0.34]],
        modern: [[0.42, 0.38], [0.64, 0.34], [0.70, 0.52], [0.52, 0.62], [0.36, 0.52]],
    },
    {
        name: 'Antarctica',
        base: [[-0.38, 0.66], [0.02, 0.68], [0.38, 0.66], [0.42, 0.78], [-0.40, 0.78]],
        rodinia: [[-0.18, 0.36], [0.06, 0.36], [0.26, 0.34], [0.28, 0.46], [-0.20, 0.46]],
        pangaea: [[-0.16, 0.42], [0.10, 0.42], [0.30, 0.40], [0.32, 0.52], [-0.18, 0.52]],
        modern: [[-0.38, 0.66], [0.02, 0.68], [0.38, 0.66], [0.42, 0.78], [-0.40, 0.78]],
    },
];

function stagePolygon(plate, t) {
    let stageKeyframes;
    if (t < 0.25) {
        stageKeyframes = [plate.base, plate.base];
        return stageKeyframes[0];
    }
    if (t < 0.50) {
        const local = smoothstep(0.25, 0.50, t);
        return interpolatePolygon(plate.base, plate.rodinia, local);
    }
    if (t < 0.72) {
        const local = smoothstep(0.50, 0.72, t);
        return interpolatePolygon(plate.rodinia, plate.pangaea, local);
    }
    const local = smoothstep(0.72, 1, t);
    return interpolatePolygon(plate.pangaea, plate.modern, local);
}

function interpolatePolygon(first, second, amount) {
    const pointCount = Math.max(first.length, second.length);
    const points = [];
    for (let index = 0; index < pointCount; index += 1) {
        const firstPoint = first[index % first.length];
        const secondPoint = second[index % second.length];
        points.push([
            lerp(firstPoint[0], secondPoint[0], amount),
            lerp(firstPoint[1], secondPoint[1], amount),
        ]);
    }
    return points;
}

export function mount(container, context = {}) {
    container.replaceChildren();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const wrapper = createElement('div', 'demo-sim');
    wrapper.dataset.demoType = 'plate-tectonics';

    const header = createElement('div', 'demo-header');
    header.append(createElement('strong', '', 'Continental Drift & Plate Tectonics'));
    const badge = createElement('span', 'demo-badge', 'Hadean Magma Ocean');
    header.append(badge);

    const canvasWrap = createElement('div', 'demo-canvas-wrap');
    const canvas = createElement('canvas', 'demo-canvas');
    canvas.setAttribute(
        'aria-label',
        'Interactive simulation of Earth\'s crust cooling, Pangaea assembly, and continental drift'
    );
    canvasWrap.append(canvas);

    const telemetry = createElement('div', 'demo-telemetry');

    const ageLabel = createElement('span', 'demo-stat-label', 'Geological Age');
    const ageValue = createElement('span', 'demo-stat-value', '4.5B yrs ago');
    const ageStat = createElement('div', 'demo-stat');
    ageStat.append(ageLabel, ageValue);

    const tempLabel = createElement('span', 'demo-stat-label', 'Surface Temp');
    const tempValue = createElement('span', 'demo-stat-value', '1,400 °C');
    const tempStat = createElement('div', 'demo-stat');
    tempStat.append(tempLabel, tempValue);

    const configLabel = createElement('span', 'demo-stat-label', 'Configuration');
    const configValue = createElement('span', 'demo-stat-value', 'Hadean Magma Ocean');
    const configStat = createElement('div', 'demo-stat');
    configStat.append(configLabel, configValue);

    telemetry.append(ageStat, tempStat, configStat);

    const controls = createElement('div', 'demo-controls');
    const playButton = createElement('button', 'demo-btn demo-btn-primary', 'Pause');
    playButton.type = 'button';

    const resetButton = createElement('button', 'demo-btn', 'Replay');
    resetButton.type = 'button';

    const faultsButton = createElement('button', 'demo-btn', 'Faults: On');
    faultsButton.type = 'button';
    faultsButton.setAttribute('aria-pressed', 'true');

    const slider = createElement('input', 'demo-slider');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.value = reducedMotion ? '600' : '0';
    slider.setAttribute('aria-label', 'Scrub geological timeline');

    controls.append(playButton, resetButton, faultsButton, slider);
    wrapper.append(header, canvasWrap, telemetry, controls);
    container.append(wrapper);

    const context2d = canvas.getContext('2d');
    if (!context2d) return () => container.replaceChildren();

    let t = reducedMotion ? 0.6 : 0;
    let playing = !reducedMotion;
    let wasPlayingBeforeHide = playing;
    let visible = true;
    let faultsOn = true;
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
        const phase = phaseForProgress(t);
        badge.textContent = phase;
        ageValue.textContent = geologicalAge(t);
        tempValue.textContent = surfaceTemperature(t);
        configValue.textContent = phase;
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

    function drawOcean(width, height, now) {
        const ocean = context2d.createLinearGradient(0, 0, 0, height);
        if (t < 0.25) {
            ocean.addColorStop(0, '#45150f');
            ocean.addColorStop(0.5, '#a33a1b');
            ocean.addColorStop(1, '#1a0c18');
        } else if (t < 0.72) {
            ocean.addColorStop(0, '#1a3550');
            ocean.addColorStop(0.55, '#10283d');
            ocean.addColorStop(1, '#091421');
        } else {
            ocean.addColorStop(0, '#15304d');
            ocean.addColorStop(0.55, '#0e2639');
            ocean.addColorStop(1, '#081522');
        }
        context2d.fillStyle = ocean;
        context2d.fillRect(0, 0, width, height);

        if (t < 0.25) {
            const pulse = (Math.sin(now * 0.004) + 1) * 0.5;
            context2d.strokeStyle = `rgba(255,126,62,${0.28 + (pulse * 0.25)})`;
            context2d.lineWidth = 1.5;
            for (let index = 0; index < 12; index += 1) {
                const y = (index / 11) * height;
                context2d.beginPath();
                context2d.moveTo(-20, y);
                context2d.bezierCurveTo(
                    width * 0.25,
                    y + (Math.sin(index * 1.7) * 18),
                    width * 0.65,
                    y - (Math.cos(index) * 18),
                    width + 20,
                    y + (Math.sin(index * 0.8) * 12)
                );
                context2d.stroke();
            }
        }

        const oceanGrid = context2d.createLinearGradient(0, 0, width, 0);
        oceanGrid.addColorStop(0, 'rgba(111,171,210,0.02)');
        oceanGrid.addColorStop(0.5, 'rgba(111,171,210,0.08)');
        oceanGrid.addColorStop(1, 'rgba(111,171,210,0.02)');
        context2d.fillStyle = oceanGrid;
        context2d.fillRect(0, 0, width, height);
    }

    function drawPlatePolygon(points, width, height, plateIndex, now) {
        if (points.length < 3) return;

        context2d.beginPath();
        points.forEach((point, index) => {
            const x = width * (0.5 + point[0]);
            const y = height * (0.5 + point[1]);
            if (index === 0) context2d.moveTo(x, y);
            else context2d.lineTo(x, y);
        });
        context2d.closePath();

        let fill;
        if (t < 0.25) {
            fill = plateIndex % 2 === 0
                ? 'rgba(70,38,34,0.92)'
                : 'rgba(92,44,35,0.92)';
        } else if (t < 0.50) {
            fill = plateIndex % 2 === 0
                ? 'rgba(112,102,74,0.92)'
                : 'rgba(91,92,70,0.92)';
        } else if (t < 0.72) {
            fill = plateIndex % 2 === 0
                ? 'rgba(154,132,78,0.96)'
                : 'rgba(132,119,82,0.96)';
        } else {
            fill = plateIndex % 2 === 0
                ? 'rgba(176,164,112,0.96)'
                : 'rgba(145,151,105,0.96)';
        }

        context2d.fillStyle = fill;
        context2d.fill();
        context2d.strokeStyle =
            t < 0.25
                ? 'rgba(255,138,82,0.58)'
                : 'rgba(222,213,163,0.48)';
        context2d.lineWidth = 1;
        context2d.stroke();

        if (t >= 0.72) {
            context2d.save();
            context2d.clip();
            const shadow = context2d.createLinearGradient(0, 0, 0, height);
            shadow.addColorStop(0, 'rgba(255,255,210,0.10)');
            shadow.addColorStop(0.55, 'rgba(0,0,0,0)');
            shadow.addColorStop(1, 'rgba(25,21,12,0.22)');
            context2d.fillStyle = shadow;
            context2d.fillRect(0, 0, width, height);
            context2d.restore();
        }

        if (t >= 0.50 && faultsOn) {
            const center = points.reduce(
                (total, point) => [total[0] + point[0], total[1] + point[1]],
                [0, 0]
            ).map((value) => value / points.length);
            const arrowX = width * (0.5 + center[0]);
            const arrowY = height * (0.5 + center[1]);
            const direction = plateIndex % 2 === 0 ? 1 : -1;
            context2d.beginPath();
            context2d.moveTo(arrowX - (8 * direction), arrowY);
            context2d.lineTo(arrowX + (8 * direction), arrowY);
            context2d.strokeStyle = 'rgba(255,190,92,0.55)';
            context2d.lineWidth = 1.2;
            context2d.stroke();
        }
    }

    function drawRifts(width, height, now) {
        if (!faultsOn) return;

        const phase = t >= 0.50 ? 1 : 0;
        if (!phase) return;

        const riftAmount = t < 0.72
            ? smoothstep(0.50, 0.72, t)
            : lerp(1, 0.68, smoothstep(0.72, 1, t));
        const pulse = 0.55 + (Math.sin(now * 0.004) + 1) * 0.18;

        context2d.save();
        context2d.setLineDash([7, 7]);
        context2d.lineDashOffset = -(now * 0.012);
        context2d.strokeStyle =
            `rgba(255,142,82,${0.45 + (riftAmount * 0.35) * pulse})`;
        context2d.lineWidth = 2;

        context2d.beginPath();
        context2d.moveTo(width * 0.50, 0);
        context2d.bezierCurveTo(
            width * (0.47 + (riftAmount * 0.02)),
            height * 0.28,
            width * (0.53 - (riftAmount * 0.02)),
            height * 0.68,
            width * 0.50,
            height
        );
        context2d.stroke();

        context2d.beginPath();
        context2d.moveTo(width * 0.16, height * 0.50);
        context2d.bezierCurveTo(
            width * 0.32,
            height * (0.45 + (0.04 * riftAmount)),
            width * 0.68,
            height * (0.55 - (0.04 * riftAmount)),
            width * 0.84,
            height * 0.50
        );
        context2d.stroke();
        context2d.restore();
    }

    function draw(tNow, now) {
        const width = canvasWidth;
        const height = canvasHeight;
        if (width <= 1 || height <= 1) return;

        drawOcean(width, height, now);

        for (let index = 0; index < plateKeyframes.length; index += 1) {
            const plate = plateKeyframes[index];
            const points = stagePolygon(plate, tNow);
            drawPlatePolygon(points, width, height, index, now);
        }

        if (faultsOn) {
            context2d.save();
            context2d.setLineDash([5, 9]);
            context2d.lineDashOffset = -(now * 0.008);
            context2d.strokeStyle =
                tNow < 0.25
                    ? 'rgba(255,106,66,0.50)'
                    : 'rgba(255,176,88,0.34)';
            context2d.lineWidth = 1;
            context2d.beginPath();
            for (let index = 0; index < 7; index += 1) {
                const y = height * ((index + 1) / 8);
                context2d.moveTo(0, y);
                context2d.bezierCurveTo(
                    width * 0.30,
                    y + (Math.sin(index + now * 0.001) * 12),
                    width * 0.70,
                    y - (Math.cos(index + now * 0.001) * 12),
                    width,
                    y
                );
            }
            context2d.stroke();
            context2d.restore();
        }

        drawRifts(width, height, now);

        if (tNow >= 0.72) {
            const spread = smoothstep(0.72, 1, tNow);
            context2d.fillStyle = `rgba(126,203,221,${0.10 + (spread * 0.10)})`;
            for (let index = 0; index < 16; index += 1) {
                const x = ((index * 83) % Math.floor(width));
                const y = ((index * 47) % Math.floor(height));
                context2d.beginPath();
                context2d.arc(
                    x,
                    y,
                    1 + (Math.sin(now * 0.003 + index) + 1),
                    0,
                    Math.PI * 2
                );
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
            t += elapsed / 26000;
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
    addListener(faultsButton, 'click', () => {
        faultsOn = !faultsOn;
        faultsButton.textContent = faultsOn ? 'Faults: On' : 'Faults: Off';
        faultsButton.setAttribute('aria-pressed', faultsOn ? 'true' : 'false');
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
