// WKWebView cannot resolve Android's file:///android_asset URLs.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'assets', 'reader');
const result = {};
for (const [dir, extension, mime] of [
  ['css', '.css', 'text/css'],
  ['js', '.js', 'text/javascript'],
  ['fonts', '.ttf', 'font/ttf'],
]) {
  for (const file of fs.readdirSync(path.join(assets, dir)).sort()) {
    if (!file.endsWith(extension)) continue;
    const bytes = fs.readFileSync(path.join(assets, dir, file));
    result[dir + '/' + file] =
      'data:' + mime + ';base64,' + bytes.toString('base64');
  }
}
for (const key of ['css/index.css', 'js/core.js', 'js/index.js']) {
  if (!result[key]) throw new Error('Missing reader asset: ' + key);
}
const output = path.join(root, 'src', 'generated', 'ios-reader-assets.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result) + '\n');
