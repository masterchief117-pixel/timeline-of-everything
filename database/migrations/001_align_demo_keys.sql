UPDATE events
SET demo_key = 'big-bang'
WHERE slug = 'big-bang' AND demo_key = 'big-bang-sim';

UPDATE events
SET demo_key = 'plate-tectonics'
WHERE slug = 'earth-supercontinents' AND demo_key = 'plate-tectonics-sim';

UPDATE events
SET demo_key = 'evolution-branch'
WHERE slug = 'cambrian-explosion' AND demo_key = 'evolution-branch-sim';

UPDATE events
SET demo_key = 'cosmic-entropy'
WHERE slug = 'heat-death-universe' AND demo_key = 'cosmic-entropy-sim';
