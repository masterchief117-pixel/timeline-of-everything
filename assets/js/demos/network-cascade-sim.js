function createElement(tagName, className = '', text = undefined) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
}

function seededRandom(seed) {
    let value = seed >>> 0;
    return () => {
        value = (value * 1664525 + 1013904223) >>> 0;
        return value / 4294967296;
    };
}

const IDEA_COLORS = [
    { hex: '#38d9ff', rgb: '56,217,255' },
    { hex: '#ffc15a', rgb: '255,193,90' },
    { hex: '#bd8cff', rgb: '189,140,255' },
    { hex: '#54e6a2', rgb: '84,230,162' }
];

const CLUSTER_CENTERS = [
    [0.17, 0.27],
    [0.49, 0.19],
    [0.82, 0.30],
    [0.29, 0.74],
    [0.70, 0.75]
];

export function mount(container, context = {}) {
    container.replaceChildren();

    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches;
    const wrapper = createElement('div', 'demo-sim');
    wrapper.dataset.demoType = 'network-cascade';

    const header = createElement('div', 'demo-header');
    header.append(createElement('strong', '', 'Information & Idea Diffusion'));
    const eraBadge = createElement('span', 'demo-badge', 'Regional');
    header.append(eraBadge);

    const canvasWrap = createElement('div', 'demo-canvas-wrap');
    const canvas = createElement('canvas', 'demo-canvas');
    canvas.setAttribute(
        'aria-label',
        'Interactive small-world network showing ideas spreading between communities. Click or tap a node to spark a cascade.'
    );
    canvas.tabIndex = 0;
    canvasWrap.append(canvas);

    const telemetry = createElement('div', 'demo-telemetry');
    const reachValue = createElement('span', 'demo-stat-value', '0%');
    const reachStat = createElement('div', 'demo-stat');
    reachStat.append(createElement('span', 'demo-stat-label', 'Reach'), reachValue);

    const hopsValue = createElement('span', 'demo-stat-value', '0');
    const hopsStat = createElement('div', 'demo-stat');
    hopsStat.append(createElement('span', 'demo-stat-label', 'Avg Hops'), hopsValue);

    const networkEraValue = createElement('span', 'demo-stat-value', 'Regional');
    const networkEraStat = createElement('div', 'demo-stat');
    networkEraStat.append(
        createElement('span', 'demo-stat-label', 'Network Era'),
        networkEraValue
    );
    telemetry.append(reachStat, hopsStat, networkEraStat);

    const controls = createElement('div', 'demo-controls');

    const linksControl = createElement('div', 'demo-stat');
    const linksLabel = createElement('label', 'demo-stat-label', 'Era / Long-Range Links');
    const linksSlider = createElement('input', 'demo-slider');
    linksSlider.type = 'range';
    linksSlider.min = '0';
    linksSlider.max = '100';
    linksSlider.step = '1';
    linksSlider.value = '35';
    linksSlider.setAttribute('aria-label', 'Global links era');
    const linksEraValue = createElement('span', 'demo-stat-value', 'Print & Trade');
    linksControl.append(linksLabel, linksSlider, linksEraValue);

    const speedControl = createElement('div', 'demo-stat');
    const speedLabel = createElement('label', 'demo-stat-label', 'Signal Speed');
    const speedSlider = createElement('input', 'demo-slider');
    speedSlider.type = 'range';
    speedSlider.min = '0.5';
    speedSlider.max = '2.5';
    speedSlider.step = '0.1';
    speedSlider.value = '1.2';
    speedSlider.setAttribute('aria-label', 'Signal speed multiplier');
    const speedValue = createElement('span', 'demo-stat-value', '1.2x');
    speedControl.append(speedLabel, speedSlider, speedValue);

    const sparkButton = createElement('button', 'demo-btn demo-btn-primary', 'Spark Idea');
    sparkButton.type = 'button';
    const resetButton = createElement('button', 'demo-btn', 'Reset Network');
    resetButton.type = 'button';

    controls.append(linksControl, speedControl, sparkButton, resetButton);
    wrapper.append(header, canvasWrap, telemetry, controls);
    container.append(wrapper);

    const context2d = canvas.getContext('2d');
    if (!context2d) {
        return () => container.replaceChildren();
    }

    const random = seededRandom(Math.floor(Math.random() * 0xffffffff));
    const nodeCount = 54;
    const nodes = [];
    const links = [];
    let adjacency = [];
    let bridgeLevel = Number(linksSlider.value);
    let signalSpeed = Number(speedSlider.value);
    let nextIdeaColor = 0;
    let nextWaveId = 0;
    let latestWaveDepth = 0;
    let waves = [];
    let arrivals = [];
    let particles = [];
    let ripples = [];
    let canvasWidth = 0;
    let canvasHeight = 0;
    let pixelRatio = 1;
    let simulationTime = 0;
    let lastFrameTime = performance.now();
    let lastReadoutTime = 0;
    let animationFrameId = 0;
    let visible = true;
    let pageVisible = document.visibilityState !== 'hidden';
    let destroyed = false;

    const listeners = [];
    function addListener(target, type, listener, options) {
        target.addEventListener(type, listener, options);
        listeners.push(() => target.removeEventListener(type, listener, options));
    }

    function getNodePosition(node) {
        const driftScale = reducedMotion ? 0.22 : 1;
        const phase = simulationTime * node.driftSpeed + node.driftPhase;
        return {
            x: clamp(
                node.x + Math.sin(phase) * node.driftX * driftScale,
                0.025,
                0.975
            ) * canvasWidth,
            y: clamp(
                node.y + Math.cos(phase * 0.83) * node.driftY * driftScale,
                0.04,
                0.96
            ) * canvasHeight
        };
    }

    function addLink(first, second, bridge = false) {
        if (first === second) return;
        const a = Math.min(first, second);
        const b = Math.max(first, second);
        if (links.some((link) => link.a === a && link.b === b)) return;
        links.push({ a, b, bridge });
    }

    function generateNodes() {
        nodes.length = 0;
        const counts = [11, 11, 11, 11, 10];
        let id = 0;

        for (let cluster = 0; cluster < CLUSTER_CENTERS.length; cluster += 1) {
            const [centerX, centerY] = CLUSTER_CENTERS[cluster];
            for (let localIndex = 0; localIndex < counts[cluster]; localIndex += 1) {
                const offsetX = (random() + random() + random() - 1.5) * 0.105;
                const offsetY = (random() + random() + random() - 1.5) * 0.125;
                nodes.push({
                    id,
                    cluster,
                    x: clamp(centerX + offsetX, 0.055, 0.945),
                    y: clamp(centerY + offsetY, 0.08, 0.92),
                    driftX: 0.002 + random() * 0.005,
                    driftY: 0.002 + random() * 0.005,
                    driftPhase: random() * Math.PI * 2,
                    driftSpeed: 0.24 + random() * 0.48,
                    degree: 0,
                    state: 'uninformed',
                    colorIndex: -1,
                    depth: 0,
                    activeUntil: 0
                });
                id += 1;
            }
        }
    }

    function distanceBetween(first, second) {
        return Math.hypot(first.x - second.x, first.y - second.y);
    }

    function rebuildNetwork() {
        links.length = 0;
        adjacency = Array.from({ length: nodes.length }, () => new Set());

        for (const node of nodes) {
            const localNeighbors = nodes
                .filter((candidate) => candidate.cluster === node.cluster && candidate.id !== node.id)
                .sort((first, second) => distanceBetween(node, first) - distanceBetween(node, second))
                .slice(0, 3);
            for (const neighbor of localNeighbors) {
                addLink(node.id, neighbor.id);
            }
        }

        const buckets = new Map();
        for (let first = 0; first < nodes.length; first += 1) {
            for (let second = first + 1; second < nodes.length; second += 1) {
                if (nodes[first].cluster === nodes[second].cluster) continue;
                const pairKey = `${nodes[first].cluster}:${nodes[second].cluster}`;
                if (!buckets.has(pairKey)) buckets.set(pairKey, []);
                buckets.get(pairKey).push({
                    first,
                    second,
                    distance: distanceBetween(nodes[first], nodes[second]),
                    order: random()
                });
            }
        }

        const bridgeLimit = Math.round(92 * Math.pow(bridgeLevel / 100, 1.12));
        const bridgeBuckets = Array.from(buckets.values());
        for (const bucket of bridgeBuckets) {
            bucket.sort((first, second) => {
                return (second.distance + (second.order * 0.04))
                    - (first.distance + (first.order * 0.04));
            });
        }

        let bridgesAdded = 0;
        let bucketIndex = 0;
        while (bridgesAdded < bridgeLimit && bridgeBuckets.length > 0) {
            let candidatesRemain = false;
            for (let checked = 0; checked < bridgeBuckets.length; checked += 1) {
                const bucket = bridgeBuckets[bucketIndex % bridgeBuckets.length];
                bucketIndex += 1;
                const candidate = bucket.shift();
                if (!candidate) continue;
                candidatesRemain = true;
                addLink(candidate.first, candidate.second, true);
                bridgesAdded += 1;
                if (bridgesAdded >= bridgeLimit) break;
            }
            if (!candidatesRemain) break;
        }

        for (const node of nodes) node.degree = 0;
        for (const link of links) {
            adjacency[link.a].add(link.b);
            adjacency[link.b].add(link.a);
            nodes[link.a].degree += 1;
            nodes[link.b].degree += 1;
        }
    }

    function addArrival(wave, nodeId, depth, when) {
        wave.pending += 1;
        arrivals.push({ wave, nodeId, depth, when });
    }

    function scheduleNeighbors(wave, sourceId, sourceDepth, now) {
        const source = nodes[sourceId];
        const sourcePosition = getNodePosition(source);
        const speedFactor = signalSpeed * (reducedMotion ? 0.68 : 1);

        for (const neighborId of adjacency[sourceId]) {
            if (wave.visited.has(neighborId)) continue;
            wave.visited.add(neighborId);

            const targetPosition = getNodePosition(nodes[neighborId]);
            const normalizedDistance = Math.hypot(
                targetPosition.x - sourcePosition.x,
                targetPosition.y - sourcePosition.y
            ) / Math.max(canvasWidth, canvasHeight, 1);
            const duration = (0.08 + (normalizedDistance * 0.28)) / speedFactor;
            particles.push({
                waveId: wave.id,
                from: sourceId,
                to: neighborId,
                start: now,
                duration,
                colorIndex: wave.colorIndex
            });
            addArrival(wave, neighborId, sourceDepth + 1, now + duration);
        }
    }

    function sparkFrom(nodeId) {
        const colorIndex = nextIdeaColor % IDEA_COLORS.length;
        nextIdeaColor += 1;

        if (waves.length >= 6) {
            const oldest = waves.shift();
            oldest.cancelled = true;
            arrivals = arrivals.filter((arrival) => arrival.wave !== oldest);
            particles = particles.filter((particle) => particle.waveId !== oldest.id);
        }

        const wave = {
            id: nextWaveId,
            colorIndex,
            visited: new Set([nodeId]),
            pending: 0,
            maxDepth: 0,
            cancelled: false
        };
        nextWaveId += 1;
        waves.push(wave);
        latestWaveDepth = 0;

        const node = nodes[nodeId];
        node.state = 'active';
        node.colorIndex = colorIndex;
        node.depth = 0;
        node.activeUntil = simulationTime + (reducedMotion ? 0.55 : 0.34);
        addArrival(wave, nodeId, 0, simulationTime);
        ripples.push({
            x: getNodePosition(node).x,
            y: getNodePosition(node).y,
            age: 0,
            colorIndex
        });
        startLoop();
        drawNetwork(performance.now());
        updateReadouts();
    }

    function chooseHub(randomize = false) {
        const sorted = [...nodes].sort((first, second) => second.degree - first.degree);
        if (randomize) {
            const candidates = sorted.slice(0, Math.max(8, Math.ceil(nodes.length * 0.2)));
            return candidates[Math.floor(random() * candidates.length)].id;
        }

        const centerX = 0.5;
        const centerY = 0.5;
        return sorted.reduce((best, node) => {
            const bestScore = best.degree - (Math.hypot(best.x - centerX, best.y - centerY) * 7);
            const nodeScore = node.degree - (Math.hypot(node.x - centerX, node.y - centerY) * 7);
            return nodeScore > bestScore ? node : best;
        }).id;
    }

    function eraLabel(value) {
        if (value <= 12) return 'Oral Local';
        if (value >= 72) return 'Global Fiber';
        return 'Print & Trade';
    }

    function networkEra(value) {
        if (value <= 12) return 'Local';
        if (value >= 72) return 'Global';
        return 'Regional';
    }

    function updateReadouts() {
        const informedCount = nodes.filter((node) => node.state !== 'uninformed').length;
        reachValue.textContent = `${Math.round((informedCount / nodes.length) * 100)}%`;
        hopsValue.textContent = String(latestWaveDepth);
        const era = networkEra(bridgeLevel);
        networkEraValue.textContent = era;
        eraBadge.textContent = era;
        linksEraValue.textContent = eraLabel(bridgeLevel);
        speedValue.textContent = `${signalSpeed.toFixed(1)}x`;
    }

    function drawNetwork(now) {
        if (canvasWidth <= 0 || canvasHeight <= 0) return;
        const time = now * 0.001;
        context2d.clearRect(0, 0, canvasWidth, canvasHeight);

        const background = context2d.createRadialGradient(
            canvasWidth * 0.5,
            canvasHeight * 0.46,
            4,
            canvasWidth * 0.5,
            canvasHeight * 0.46,
            Math.max(canvasWidth, canvasHeight) * 0.74
        );
        background.addColorStop(0, 'rgba(24,35,67,0.62)');
        background.addColorStop(0.58, 'rgba(9,13,31,0.40)');
        background.addColorStop(1, 'rgba(2,4,12,0.12)');
        context2d.fillStyle = background;
        context2d.fillRect(0, 0, canvasWidth, canvasHeight);

        const positions = nodes.map(getNodePosition);
        context2d.save();
        context2d.lineWidth = 1;
        for (const link of links) {
            const first = positions[link.a];
            const second = positions[link.b];
            context2d.beginPath();
            context2d.moveTo(first.x, first.y);
            context2d.lineTo(second.x, second.y);
            if (link.bridge) {
                context2d.strokeStyle = `rgba(97,161,205,${0.10 + (bridgeLevel / 100) * 0.14})`;
                context2d.setLineDash([3, 5]);
            } else {
                context2d.strokeStyle = 'rgba(132,157,196,0.20)';
                context2d.setLineDash([]);
            }
            context2d.stroke();
        }
        context2d.setLineDash([]);

        context2d.globalCompositeOperation = 'lighter';
        for (const particle of particles) {
            const progress = clamp((simulationTime - particle.start) / particle.duration, 0, 1);
            if (progress >= 1) continue;
            const first = positions[particle.from];
            const second = positions[particle.to];
            const trailProgress = Math.max(0, progress - 0.11);
            const trailStart = {
                x: first.x + ((second.x - first.x) * trailProgress),
                y: first.y + ((second.y - first.y) * trailProgress)
            };
            const point = {
                x: first.x + ((second.x - first.x) * progress),
                y: first.y + ((second.y - first.y) * progress)
            };
            const color = IDEA_COLORS[particle.colorIndex];
            const fade = 1 - (progress * 0.22);

            context2d.beginPath();
            context2d.moveTo(trailStart.x, trailStart.y);
            context2d.lineTo(point.x, point.y);
            context2d.strokeStyle = `rgba(${color.rgb},${0.76 * fade})`;
            context2d.lineWidth = 2;
            context2d.shadowColor = color.hex;
            context2d.shadowBlur = 12;
            context2d.stroke();

            context2d.beginPath();
            context2d.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
            context2d.fillStyle = color.hex;
            context2d.fill();
        }
        context2d.shadowBlur = 0;

        for (const ripple of ripples) {
            const progress = clamp(ripple.age / 1.05, 0, 1);
            const color = IDEA_COLORS[ripple.colorIndex];
            context2d.beginPath();
            context2d.arc(ripple.x, ripple.y, 5 + progress * 42, 0, Math.PI * 2);
            context2d.strokeStyle = `rgba(${color.rgb},${0.52 * (1 - progress)})`;
            context2d.lineWidth = 1.5;
            context2d.shadowColor = color.hex;
            context2d.shadowBlur = 9;
            context2d.stroke();
        }
        context2d.shadowBlur = 0;

        for (const node of nodes) {
            const position = positions[node.id];
            const radius = 2.1 + Math.min(2.4, node.degree * 0.20);
            const active = node.state === 'active';
            const informed = node.state !== 'uninformed';
            const color = informed
                ? IDEA_COLORS[node.colorIndex]
                : { hex: '#8fa2c9', rgb: '143,162,201' };

            if (active) {
                const pulse = reducedMotion
                    ? 0.08
                    : 0.10 + (Math.sin(time * 4 + node.id) + 1) * 0.035;
                context2d.beginPath();
                context2d.arc(position.x, position.y, radius + 4 + pulse * 18, 0, Math.PI * 2);
                context2d.fillStyle = `rgba(${color.rgb},${pulse})`;
                context2d.fill();
            }

            context2d.beginPath();
            context2d.arc(position.x, position.y, radius, 0, Math.PI * 2);
            context2d.fillStyle = informed
                ? `rgba(${color.rgb},${active ? 1 : 0.78})`
                : 'rgba(143,162,201,0.64)';
            context2d.shadowColor = color.hex;
            context2d.shadowBlur = active ? 15 : (informed ? 7 : 2);
            context2d.fill();
        }
        context2d.restore();
    }

    function updateSimulation(deltaSeconds) {
        simulationTime += deltaSeconds;
        arrivals.sort((first, second) => first.when - second.when);

        while (arrivals.length > 0 && arrivals[0].when <= simulationTime) {
            const arrival = arrivals.shift();
            const wave = arrival.wave;
            wave.pending = Math.max(0, wave.pending - 1);
            if (wave.cancelled) continue;

            const node = nodes[arrival.nodeId];
            node.state = 'active';
            node.colorIndex = wave.colorIndex;
            node.depth = arrival.depth;
            node.activeUntil = simulationTime + (reducedMotion ? 0.55 : 0.34);
            wave.maxDepth = Math.max(wave.maxDepth, arrival.depth);
            latestWaveDepth = Math.max(latestWaveDepth, arrival.depth);
            scheduleNeighbors(wave, arrival.nodeId, arrival.depth, simulationTime);
        }

        for (const node of nodes) {
            if (node.state === 'active' && simulationTime >= node.activeUntil) {
                node.state = 'informed';
            }
        }

        particles = particles.filter((particle) => (
            simulationTime - particle.start < particle.duration + 0.04
        ));
        ripples = ripples.filter((ripple) => ripple.age < 1.05);
        for (const ripple of ripples) ripple.age += deltaSeconds;
        waves = waves.filter((wave) => (
            wave.pending > 0 || particles.some((particle) => particle.waveId === wave.id)
        ));

        if (simulationTime - lastReadoutTime > 0.12) {
            lastReadoutTime = simulationTime;
            updateReadouts();
        }
    }

    function frame(now) {
        animationFrameId = 0;
        if (destroyed || !visible || !pageVisible) return;

        const deltaSeconds = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
        lastFrameTime = now;
        updateSimulation(deltaSeconds);
        drawNetwork(now);

        if (!destroyed && visible && pageVisible) {
            animationFrameId = window.requestAnimationFrame(frame);
        }
    }

    function startLoop() {
        if (destroyed || !visible || !pageVisible || animationFrameId) return;
        lastFrameTime = performance.now();
        animationFrameId = window.requestAnimationFrame(frame);
    }

    function stopLoop() {
        if (animationFrameId) {
            window.cancelAnimationFrame(animationFrameId);
            animationFrameId = 0;
        }
    }

    function resizeCanvas() {
        const rect = canvasWrap.getBoundingClientRect();
        canvasWidth = Math.max(1, Math.floor(rect.width));
        canvasHeight = Math.max(220, Math.floor(rect.height || 300));
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(canvasWidth * pixelRatio);
        canvas.height = Math.floor(canvasHeight * pixelRatio);
        canvas.style.width = `${canvasWidth}px`;
        canvas.style.height = `${canvasHeight}px`;
        context2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        drawNetwork(performance.now());
    }

    function resetNetwork() {
        waves = [];
        arrivals = [];
        particles = [];
        ripples = [];
        latestWaveDepth = 0;
        nextIdeaColor = 0;
        generateNodes();
        rebuildNetwork();
        updateReadouts();
        drawNetwork(performance.now());
    }

    function handleCanvasPointer(event) {
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        let closestId = 0;
        let closestDistance = Infinity;

        nodes.forEach((node) => {
            const position = getNodePosition(node);
            const distance = Math.hypot(position.x - x, position.y - y);
            if (distance < closestDistance) {
                closestDistance = distance;
                closestId = node.id;
            }
        });

        sparkFrom(closestId);
    }

    addListener(canvas, 'pointerdown', handleCanvasPointer);
    addListener(canvas, 'keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            sparkFrom(chooseHub(true));
        }
    });
    addListener(sparkButton, 'click', () => sparkFrom(chooseHub(true)));
    addListener(resetButton, 'click', resetNetwork);
    addListener(linksSlider, 'input', () => {
        bridgeLevel = Number(linksSlider.value);
        rebuildNetwork();
        for (const wave of waves) {
            for (const visitedId of wave.visited) {
                scheduleNeighbors(wave, visitedId, nodes[visitedId].depth, simulationTime);
            }
        }
        updateReadouts();
        drawNetwork(performance.now());
    });
    addListener(speedSlider, 'input', () => {
        signalSpeed = Number(speedSlider.value);
        updateReadouts();
    });
    addListener(document, 'visibilitychange', () => {
        pageVisible = document.visibilityState !== 'hidden';
        if (pageVisible) {
            startLoop();
        } else {
            stopLoop();
        }
    });

    generateNodes();
    rebuildNetwork();

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvasWrap);

    const intersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;

        visible = entry.isIntersecting;
        if (visible) {
            startLoop();
        } else {
            stopLoop();
        }
    }, {
        rootMargin: '100px 0px',
        threshold: 0
    });
    intersectionObserver.observe(container);

    resizeCanvas();
    sparkFrom(chooseHub(false));
    startLoop();

    return () => {
        destroyed = true;
        stopLoop();
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        for (const removeListener of listeners) removeListener();
        container.replaceChildren();
    };
}
