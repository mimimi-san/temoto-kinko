// src/ から配布用の index.html と sw.js を組み立てる。使い方: node build.js [出力先] [版番号]
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto');
const root = __dirname,
  out = path.resolve(process.argv[2] || root),
  read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');

const styles = fs
  .readdirSync(path.join(root, 'src/css'))
  .sort()
  .map(f => read('css/' + f))
  .join('\n');
const files = fs
  .readdirSync(path.join(root, 'src/js'))
  .filter(f => f.endsWith('.js'))
  .sort();
let body = files.map(f => `/* ===== ${f} ===== */\n` + read('js/' + f)).join('\n');
if (process.argv[3]) body = body.replace(/APP_VERSION = \d+/, 'APP_VERSION = ' + process.argv[3]);
const version = body.match(/APP_VERSION = (\d+)/)[1],
  script = `\n'use strict';\n{\n${body}}\n`,
  hash = 'sha256-' + crypto.createHash('sha256').update(script).digest('base64');

// 置き換え先の文字に $ が含まれても壊れないよう、関数で渡す
const html = read('index.html')
  .replace('/*STYLE*/', () => styles.trim())
  .replace('/*SCRIPT*/', () => script)
  .replace('__HASH__', () => hash);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, 'sw.js'), read('sw.js').replace('__VERSION__', version));
console.log(`第${version}版 ${(html.length / 1024).toFixed(0)}KB ${files.length}ファイル`);
