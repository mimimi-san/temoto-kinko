/* 項目に合ったキーボードを出す。IDやパスワードは英字、電話番号はテンキー */
const INPUT_MODES = { user: 'email', lid: 'email', mail: 'email', pw: 'email', tel: 'tel', url: 'url' },
  setKeyboard = (i, k) => {
    i.inputMode = INPUT_MODES[k] || 'text';
    return i;
  };
/* 直前の操作を取り消す。戻した分は新しい変更として扱う */
async function undoVault() {
  const last = undoStack[undoStack.length - 1];
  if (!last) return;
  const now = Date.now(),
    current = new Map(items.map(x => [x.id, JSON.stringify(x)]));
  await commit(
    last.items.map(x => (current.get(x.id) === JSON.stringify(x) ? x : { ...x, up: now })),
    {
      folders: new Map(
        [...last.folders].map(([path, v]) => [
          path,
          JSON.stringify(v) == JSON.stringify(folderMap.get(path)) ? v : { ...v, up: now },
        ]),
      ),
      trash: last.trash,
    },
  );
  undoStack.pop();
  if (last.undoDraft && !importDraft?.cards) {
    importDraft = last.undoDraft;
    saveImportDraft();
  }
  markChanged();
  showList();
  toast('元に戻しました：' + last.label);
}
let toastTimer;
const toast = m => {
  $('toast')
    .getAnimations?.()
    .forEach(a => a.id == 'out' && a.cancel());
  $('toast').textContent = m;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (!canAnimate()) return ($('toast').hidden = true);
    $('toast')
      .animate({ opacity: 0 }, { id: 'out', duration: 220 })
      .finished.then(
        () => ($('toast').hidden = true),
        () => {},
      );
  }, 3500);
};
const el = (t, p = {}, ...c) => {
  const e = document.createElement(t);
  for (const k in p)
    k == 'class' ? (e.className = p[k]) : k.includes('-') ? e.setAttribute(k, p[k]) : (e[k] = p[k]);
  e.append(...c);
  return e;
};
/* はい・いいえの確認。出た直後の0.4秒は受け付けず、同じ場所を続けて押しても進まないようにする */
let dialogResolve = null;
function closeDialog(v = null) {
  const f = dialogResolve;
  dialogResolve = null;
  fadeOutDialog();
  $('dlg').hidden = true;
  $('dlg').className = '';
  $('dlg').firstElementChild.replaceChildren();
  if (f) f(v);
}
function showDialog(title, message, buttons, extra) {
  closeDialog();
  dropDialogGhost();
  document.activeElement?.blur?.();
  const openedAt = Date.now(),
    mk = ([l, v, c]) =>
      el(
        'button',
        {
          type: 'button',
          class: c || '',
          'data-v': String(v),
          onclick: () => {
            if (Date.now() - openedAt > 400) closeDialog(typeof v == 'function' ? v() : v);
          },
        },
        l,
      ),
    b = buttons.map(mk);
  $('dlg').firstElementChild.replaceChildren(
    el('p', { id: 'dmsg', class: 'st1' }, title),
    ...(message ? [el('p', {}, message)] : []),
    ...(extra || []),
    el('div', { class: buttons.length == 2 && !extra ? 'two' : 'stack', style: 'gap:10px' }, ...b),
  );
  $('dlg').hidden = false;
  $('dlg').onclick = e => {
    if (e.target == $('dlg') && Date.now() - openedAt > 400) closeDialog();
  };
  return new Promise(f => (dialogResolve = f));
}
const confirmYes = (msg, sub, danger = true) =>
  showDialog(msg, sub, [
    ['いいえ', false],
    ['はい', true, danger ? 'del' : 'main'],
  ]);
const guard = f => async e => {
  e?.preventDefault?.();
  if (busy) return;
  busy = true;
  try {
    await f(e);
  } catch (x) {
    toast(
      x.name == 'QuotaExceededError'
        ? '保存できませんでした。端末の空き容量を確認してください。'
        : x.message || '失敗しました。',
    );
  } finally {
    busy = false;
  }
};
