const fs = require('node:fs');
const path = require('node:path');
const source = path.join(__dirname, '..');
const output = path.join(__dirname, 'public');
const files = [
  'index.html', 'privacy.html', 'privacy-en.html',
  'certificate-guard.css', 'certificate-guard.js', 'certificate-state.js',
  'release-channel.js', 'spot-media.js',
  'walk-rewards-ui.js', 'walk-rewards.css', 'walk-rewards.js',
];
const redirectFile = path.join(__dirname, '_redirects');
const redirectStat = fs.lstatSync(redirectFile);
if (!redirectStat.isFile() || redirectStat.size === 0) throw new Error('Invalid redirect configuration');
for (const name of files) {
  const stat = fs.lstatSync(path.join(source, name));
  if (!stat.isFile() || stat.size === 0) throw new Error('Invalid visitor asset: ' + name);
}
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output);
for (const name of files) fs.copyFileSync(path.join(source, name), path.join(output, name));
fs.copyFileSync(redirectFile, path.join(output, '_redirects'));
console.log('Prepared ' + files.length + ' visitor assets and redirect rules');
