const demoModulePaths = Object.freeze({
    'big-bang': './demos/big-bang-sim.js',
    'plate-tectonics': './demos/plate-tectonics-sim.js',
    'evolution-branch': './demos/evolution-branch-sim.js',
    'cosmic-entropy': './demos/cosmic-entropy-sim.js',
    'network-cascade': './demos/network-cascade-sim.js',
});

export function getDemoModulePath(demoKey) {
    return Object.prototype.hasOwnProperty.call(demoModulePaths, demoKey)
        ? demoModulePaths[demoKey]
        : null;
}

export function getAvailableDemoKeys() {
    return Object.keys(demoModulePaths);
}
