const { spawnSync } = require('node:child_process');
const { configurePreview } = require('./agayo-preview-environment.cjs');

configurePreview();
const next = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], { stdio: 'inherit' });
process.exit(next.status ?? 1);
