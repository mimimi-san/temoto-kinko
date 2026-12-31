/* フォルダは「SNS › Twitter」の道のりで表す。F は道のり → {サイト, 更新日時}。空のフォルダも残る */
const parentPath = p => (p.includes(PATH_SEPARATOR) ? p.slice(0, p.lastIndexOf(PATH_SEPARATOR)) : ''),
  leafName = p =>
    p.slice(p.lastIndexOf(PATH_SEPARATOR) + (p.includes(PATH_SEPARATOR) ? PATH_SEPARATOR.length : 1)),
  isUnder = (p, f) => !f || p == f || p.startsWith(f + PATH_SEPARATOR),
  joinPath = (a, b) => (a ? a + PATH_SEPARATOR + b : b);
function registerFolders(list, m) {
  const o = new Map(m),
    t = Date.now();
  for (const k of [...o.keys(), ...list.map(x => x.folder)])
    for (let q = k; q && !o.has(q); q = parentPath(q)) o.set(q, { url: '', up: t });
  for (const k of [...o.keys()])
    for (let q = parentPath(k); q && !o.has(q); q = parentPath(q)) o.set(q, { url: '', up: t });
  return o;
}
/* フォルダの設定。よみがなは、手で入れたときだけ持つ */
const folderInfo = (url, yomi, up) => (yomi ? { url, yomi, up } : { url, up });
const packVault = (a, m, d) => [
    ...a,
    ...[...m].map(([p, v]) => ({ t: 'f', p, url: v.url, ...(v.yomi ? { yomi: v.yomi } : {}), up: v.up })),
    ...d.map(v => ({ t: 'd', at: v.at, site: v.site, x: v.x })),
  ],
  TRASH_DAYS = 30,
  DAY_MS = 864e5,
  dropExpired = a => a.filter(d => Date.now() - d.at < TRASH_DAYS * DAY_MS);
const unpackVault = a => {
  a = Array.isArray(a) ? a : [];
  const it = normalizeItems(a.filter(x => x && !x.t)),
    m = new Map();
  for (const x of a)
    if (x?.t == 'f' && x.p)
      m.set(String(x.p), folderInfo(String(x.url || ''), String(x.yomi || ''), +x.up || 0));
  return {
    items: it,
    F: registerFolders(it, m),
    T: a
      .filter(x => x?.t == 'd' && x.x)
      .map(x => ({ at: +x.at || 0, site: String(x.site || ''), x: normalizeItems([x.x])[0] })),
  };
};
const normalizeItems = a =>
  (Array.isArray(a) ? a : []).map(x => ({
    id: String(x.id || crypto.randomUUID()),
    name: String(x.name || ''),
    yomi: String(x.yomi || ''),
    uname: String(x.uname || ''),
    user: String(x.user || ''),
    lid: String(x.lid || ''),
    mail: String(x.mail || ''),
    tel: String(x.tel || ''),
    pw: String(x.pw || ''),
    /* 足した項目は、入っているものだけを持つ */
    ...Object.fromEntries(extrasOf(x).map(k => [k, String(x[k])])),
    url: String(x.url || ''),
    memo: String(x.memo || ''),
    folder: String(x.folder || '').trim(),
    links: String(x.links || ''),
    up: +x.up || 0,
  }));

let session = null,
  items = [],
  folderMap = new Map(),
  trashItems = [],
  busy = false,
  lastActive = Date.now(),
  lockMinutes = +(readStore('-mins') || 3),
  query = '',
  pendingRestore = null,
  currentFolder = null,
  dirty = false,
  listScroll = {},
  importDraft = null,
  undoStack = [],
  bulkDraft = null,
  highlightId = null,
  helpState = null,
  inHelp = false,
  tabPages = {},
  currentTab = '',
  view = {},
  revision = 0;
/**
 * 金庫の中身を差し替えて保存する。保存はここだけで行う。
 * 消えたパスワードは自動で「最近削除した項目」に移る（trash を渡したときは、その内容に従う）。
 * @param next 新しいパスワードの一覧
 * @param options.label 「元に戻す」に出す名前。なければ元に戻す対象にしない
 * @param options.newSession マスターパスワードを変えたときの新しい鍵
 * @param options.undoDraft 元に戻したときに復活させる取り込みの下書き
 */
async function commit(next, { label, newSession = session, undoDraft, folders = folderMap, trash } = {}) {
  if (!newSession) throw Error('ロックされています。');
  const before = session;
  folders = registerFolders(next, folders);
  const nextIds = new Set(next.map(x => x.id));
  trash ??= [...toTrash(items.filter(x => !nextIds.has(x.id))), ...trashItems];
  trash = dropExpired(trash).filter(d => !nextIds.has(d.x.id));

  const text = await encryptVerified(newSession, packVault(next, folders, trash));
  if (!session || session != before) throw Error('ロックされたため保存していません。');
  /* ほかの画面が先に保存していたら、上書きして消さない */
  const stored = readStore('');
  if (stored !== null && stored !== knownText)
    throw Error('別の画面で変更されたため、保存していません。開け直してください。');
  saveVault(text, newSession != session);

  session = newSession;
  if (label) {
    undoStack.push({ items, folders: folderMap, trash: trashItems, label, undoDraft, at: Date.now() });
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  }
  items = next;
  folderMap = folders;
  trashItems = trash;
  searchCache = new WeakMap();
  revision++;
}
const UNDO_LIMIT = 20;
/* 削除したものの控え。フォルダから受け継いでいたサイトも一緒に残す */
const toTrash = (list, at = Date.now()) => list.map(x => ({ at, site: siteOfFolder(x.folder), x }));
