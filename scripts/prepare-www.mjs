// Copies static web files into www/ for Capacitor Android build.
// Run: npm run prepare:www
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const out = join(root, 'www');

if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const files = ['index.html', 'manifest.json', 'sw.js'];
const dirs = ['public'];

for (const f of files) {
  if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f));
}
for (const d of dirs) {
  if (existsSync(join(root, d))) cpSync(join(root, d), join(out, d), { recursive: true });
}

console.log('✅ www/ prepared for Capacitor');
