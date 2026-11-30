import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAvailableDemoKeys, getDemoModulePath } from '../assets/js/demo-registry.js';
import { formatCosmicYear, positionToYears, yearsToPosition } from '../assets/js/scrubber.js';

test('every configured simulation resolves to an existing same-origin module', async () => {
    const keys = getAvailableDemoKeys();
    assert.deepEqual(keys, [
        'big-bang',
        'plate-tectonics',
        'evolution-branch',
        'cosmic-entropy',
        'network-cascade',
    ]);

    for (const key of keys) {
        const path = getDemoModulePath(key);
        assert.ok(path?.startsWith('./demos/'));
        const modulePath = new URL(`../assets/js/${path.slice(2)}`, import.meta.url);
        await readFile(modulePath, 'utf8');
    }
    assert.equal(getDemoModulePath('not-a-demo'), null);
});

test('cosmic scrubber position conversions remain bounded and round-trip representative values', () => {
    for (const years of [-1.38e10, -1e6, -1, 0, 1, 1e9, 1e100]) {
        const position = yearsToPosition(years);
        assert.ok(position >= 0 && position <= 1);

        const roundTrip = positionToYears(position);
        const relativeError = Math.abs(roundTrip - years) / Math.max(1, Math.abs(years));
        assert.ok(relativeError < 1e-8, `${years} round-trip error was ${relativeError}`);
    }
    assert.equal(formatCosmicYear(0), 'Present');
});

test('server-rendered timeline exposes skip navigation and labelled filter controls', async () => {
    const mainPage = await readFile(new URL('../index.php', import.meta.url), 'utf8');
    const adminPage = await readFile(new URL('../admin/index.php', import.meta.url), 'utf8');
    const seed = await readFile(new URL('../database/seed.sql', import.meta.url), 'utf8');

    assert.match(mainPage, /class="skip-link"[^>]*>Skip to timeline/);
    assert.match(mainPage, /<label for="filter-search">Search timeline<\/label>/);
    assert.match(adminPage, /aria-label="Filter milestones by text"/);
    assert.match(adminPage, /aria-label="Filter milestones by era"/);

    for (const key of getAvailableDemoKeys()) {
        assert.match(adminPage, new RegExp(`<option value="${key}">`));
    }
    assert.doesNotMatch(seed, /'(?:big-bang|plate-tectonics|evolution-branch|cosmic-entropy)-sim'/);
});
