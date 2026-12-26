import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const core = readFileSync(join(here, 'game-controls.js'), 'utf8');
const template = readFileSync(join(here, 'demo-template.html'), 'utf8');
const marker = '/*__GAME_CONTROLS_CORE__*/';

if (!template.includes(marker)) {
  throw new Error(`Missing ${marker} in demo-template.html`);
}

writeFileSync(join(here, 'demo.html'), template.replace(marker, core));
console.log('Built demo.html');
