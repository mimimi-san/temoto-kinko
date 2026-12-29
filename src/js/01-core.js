const $ = i => document.getElementById(i),
  scroller = document.getElementById('scr'),
  textEncoder = new TextEncoder(),
  textDecoder = new TextDecoder(),
  KDF_ITERATIONS = 600000,
  APP_VERSION = 34,
  APP_DATE = '2026年12月30日',
  STORAGE_KEY = 'temoto-kinko';
let memoryStore = {},
  isVolatile = false;
try {
  localStorage.setItem(STORAGE_KEY + '-t', '1');
  localStorage.removeItem(STORAGE_KEY + '-t');
} catch {
  isVolatile = true;
}
const readStore = k => (isVolatile ? (memoryStore[k] ?? null) : localStorage.getItem(STORAGE_KEY + k)),
  writeStore = (k, v) => {
    if (isVolatile) memoryStore[k] = v;
    else localStorage.setItem(STORAGE_KEY + k, v);
  };
const removeStore = k => {
  if (isVolatile) delete memoryStore[k];
  else localStorage.removeItem(STORAGE_KEY + k);
};
/* 画面の色。'' は端末の設定に合わせる */
let theme = readStore('-theme') || '';
const applyTheme = () => {
  if (theme != 'light' && theme != 'dark') theme = '';
  document.documentElement.style.colorScheme = theme;
};
applyTheme();
const toBase64 = u => {
    let s = '';
    for (const b of u) s += String.fromCharCode(b);
    return btoa(s);
  },
  fromBase64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));

/* 暗号: PBKDF2-SHA256 → AES-256-GCM。保存のたびに新しいIV */
async function deriveKey(pw, salt, iter) {
  const b = await crypto.subtle.importKey('raw', textEncoder.encode(pw.normalize('NFKC')), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    b,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
const authData = o => textEncoder.encode(`temoto-kinko|${o.v}|${o.iter}|${o.salt}`);
async function encryptVault(s, items) {
  const o = { app: 'temoto-kinko', v: 1, iter: s.iter, salt: s.salt },
    iv = randomBytes(12);
  o.iv = toBase64(iv);
  o.data = toBase64(
    new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: authData(o) },
        s.key,
        textEncoder.encode(JSON.stringify(items)),
      ),
    ),
  );
  return JSON.stringify(o);
}
async function decryptVault(text, pw) {
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    throw Error('このアプリのバックアップではありません。');
  }
  if (
    o?.app != 'temoto-kinko' ||
    o.v !== 1 ||
    !Number.isInteger(o.iter) ||
    o.iter < 100000 ||
    o.iter > 5000000 ||
    [o.salt, o.iv, o.data].some(x => typeof x != 'string')
  )
    throw Error('このアプリのバックアップではありません。');
  try {
    const key = await deriveKey(pw, fromBase64(o.salt), o.iter),
      d = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64(o.iv), additionalData: authData(o) },
        key,
        fromBase64(o.data),
      );
    return { s: { key, salt: o.salt, iter: o.iter }, ...unpackVault(JSON.parse(textDecoder.decode(d))) };
  } catch {
    throw Error('開けませんでした。パスワードを確認してください。');
  }
}
/* 保存前に復号して一致を確かめ、書いた後に読み戻す。だめなら元に戻す */
async function encryptVerified(s, a) {
  const t = await encryptVault(s, a),
    o = JSON.parse(t),
    d = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(o.iv), additionalData: authData(o) },
      s.key,
      fromBase64(o.data),
    );
  if (textDecoder.decode(d) != JSON.stringify(a))
    throw Error('暗号化の確認に失敗したため、保存していません。');
  return t;
}
function saveVault(t) {
  const old = readStore('');
  writeStore('', t);
  if (readStore('') !== t) {
    if (old !== null) writeStore('', old);
    throw Error('保存できませんでした。');
  }
}
