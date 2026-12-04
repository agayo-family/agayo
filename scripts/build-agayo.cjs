const { spawnSync } = require('node:child_process');
const { configureBuild } = require('./agayo-preview-environment.cjs');

configureBuild();
const next = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], { stdio: 'inherit' });
process.exit(next.status ?? 1);
