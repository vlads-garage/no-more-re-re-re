// Builds the add-on for each browser from the same source in extension/.
//   dist/chrome/   + dist/thread-chat-view-chrome-<version>.zip
//   dist/firefox/  + dist/thread-chat-view-firefox-<version>.zip
// The only difference: Firefox gets the extra keys from extension/manifest.firefox.json.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'extension');
const dist = path.join(root, 'dist');
const files = fs.readdirSync(src).filter(f => !f.startsWith('manifest'));
const base = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json'), 'utf8'));
const targets = {
  chrome: base,
  firefox: { ...base, ...JSON.parse(fs.readFileSync(path.join(src, 'manifest.firefox.json'), 'utf8')) },
};

fs.rmSync(dist, { recursive: true, force: true });
for (const [name, manifest] of Object.entries(targets)) {
  const out = path.join(dist, name);
  fs.mkdirSync(out, { recursive: true });
  for (const f of files) fs.cpSync(path.join(src, f), path.join(out, f), { recursive: true });
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const zip = path.join(dist, `thread-chat-view-${name}-${manifest.version}.zip`);
  execFileSync('zip', ['-qr', '-X', zip, '.'], { cwd: out });
  console.log(`${name}: ${path.relative(root, out)}/  ->  ${path.relative(root, zip)}`);
}
