/* 入口 */
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
const isIOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform == 'MacIntel' && navigator.maxTouchPoints > 1);
function lockVault(msg) {
  stopAllMotion();
  if (inHelp) saveHelpState();
  inHelp = false;
  tabPages = {};
  currentTab = '';
  view = {};
  session = null;
  items = [];
  folderMap = new Map();
  forgetIndex();
  yomiCache.clear();
  aliasCache.clear();
  trashItems = [];
  closeDialog();
  hideSnack();
  $('snack').replaceChildren();
  $('hd').replaceChildren();
  searchCache = new WeakMap();
  query = '';
  importDraft = null;
  bulkDraft = null;
  undoStack = [];
  $('sheet').hidden = true;
  $('sheet').replaceChildren();
  document.body.classList.remove('sh');
  currentFolder = null;
  dirty = false;
  listScroll = {};
  $('view').replaceChildren();
  $('app').hidden = true;
  $('gate').hidden = false;
  $('mp').value = $('mp2').value = '';
  const has = !!readStore('') && !pendingRestore,
    mk = !has && !pendingRestore;
  $('l2').hidden = !mk;
  $('hint').hidden = !(mk && isIOS && !isStandalone());
  $('restore').hidden = has;
  $('forgot').hidden = !has;
  $('wipe').hidden = true;
  $('wt').value = '';
  $('gnote').hidden = !mk;
  $('gbtn').textContent = has ? '開ける' : pendingRestore ? '復元する' : '金庫を作る';
  $('gmsg').textContent = isVolatile
    ? 'この画面はお試しです。閉じると登録内容は消えます。'
    : pendingRestore
      ? 'バックアップを作ったときのマスターパスワードを入力してください。'
      : has
        ? ''
        : 'パスワードを暗号化して、この端末の中だけに保存します。';
  $('gmsg').hidden = !$('gmsg').textContent;
  $('restore').textContent = pendingRestore ? '復元をやめる' : 'バックアップから復元';
  showGateError(msg);
}
const showGateError = m => {
  $('gerr').textContent = m || '';
  $('gerr').hidden = !m;
};
function weakPasswordReason(p) {
  return [...p].length < 12
    ? '12文字以上にしてください。'
    : new Set(p).size < 6
      ? '同じ文字の繰り返しが多すぎます。'
      : '';
}
$('gform').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const pw = $('mp').value;
  showGateError();
  if (!readStore('') && !pendingRestore) {
    const w = weakPasswordReason(pw) || (pw != $('mp2').value && '2つの入力が一致していません。');
    if (w) return showGateError(w);
  }
  busy = true;
  let recovered = false;
  const lb = $('gbtn').textContent;
  $('gbtn').disabled = true;
  $('gbtn').textContent = '処理中…';
  try {
    if (pendingRestore || readStore('')) {
      const src = pendingRestore || readStore(''),
        r = pendingRestore ? await decryptVault(src, pw) : await openStoredVault(pw);
      if (pendingRestore) {
        if (readStore('')) throw Error('別の画面ですでに金庫が作られています。開き直してください。');
        saveVault(src);
        pendingRestore = null;
      }
      recovered = r.recovered;
      session = r.s;
      items = r.items;
      folderMap = r.F;
      trashItems = r.T;
      if (dropExpired(trashItems).length < trashItems.length)
        try {
          await commit(items);
        } catch {}
    } else {
      const salt = toBase64(randomBytes(16));
      const ns = { key: await deriveKey(pw, fromBase64(salt), KDF_ITERATIONS), salt, iter: KDF_ITERATIONS };
      const t = await encryptVerified(ns, []);
      if (readStore('')) throw Error('別の画面ですでに金庫が作られています。開き直してください。');
      saveVault(t);
      session = ns;
      items = [];
      folderMap = new Map();
      trashItems = [];
    }
    try {
      navigator.storage?.persist?.();
    } catch {}
    await loadAllDrafts();
    $('mp').value = $('mp2').value = '';
    $('gate').hidden = true;
    $('app').hidden = false;
    if (canAnimate())
      $('app').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    lastActive = Date.now();
    showList();
    if (recovered)
      await showDialog(
        '1つ前の状態で開きました',
        '最後に保存した中身が壊れていたため、その1つ前の控えから戻しました。直前の変更が入っているか確かめて、バックアップを取り直してください。',
        [['わかりました', true, 'main']],
      );
  } catch (x) {
    $('gbtn').textContent = lb;
    showGateError(x.message || '失敗しました。');
  } finally {
    busy = false;
    $('gbtn').disabled = false;
  }
};
$('restore').onclick = () => {
  if (pendingRestore) {
    pendingRestore = null;
    return lockVault();
  }
  pickFile(t => {
    pendingRestore = t;
    lockVault();
  });
};
$('forgot').onclick = () => {
  $('wipe').hidden = !$('wipe').hidden;
};
$('wgo').onclick = () => {
  if (busy) return;
  if ($('wt').value.trim() != '消去') return toast('「消去」と入力してください。');
  if (isVolatile) memoryStore = {};
  else
    for (const k of ['-prev', '', '-bk', '-ch', '-draft', '-edit', '-recent'])
      localStorage.removeItem(STORAGE_KEY + k);
  lockVault();
  toast('金庫を消しました');
};
async function readTextFile(x) {
  const b = new Uint8Array(await x.arrayBuffer());
  if (b[0] == 255 && b[1] == 254) return new TextDecoder('utf-16le').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('shift_jis').decode(b);
  }
}
function pickFile(f) {
  const i = $('file');
  i.value = '';
  i.onchange = async () => {
    const x = i.files[0];
    if (!x) return;
    if (x.size > 2e7) return toast('ファイルが大きすぎます。');
    f(await readTextFile(x));
  };
  i.click();
}
