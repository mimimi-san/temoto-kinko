/**
 * 画面の下に出す案内。操作の結果と、次に押しそうなボタンを出す。
 * 一覧を押し下げないよう重ねて出し、時間がたつか、下へ払うと消える。上の短い線は残り時間
 */
const SNACK_MS = 10000;
let snackTimer = 0;
/* buttons は {id, label, go} の並び */
function showSnack({ text, buttons, ms = SNACK_MS }) {
  const bar = el('i', { class: 'left' }),
    box = $('snack');
  clearTimeout(snackTimer);
  bar.style.animationDuration = ms + 'ms';
  box.className = buttons.length > 1 ? 'tall' : '';
  box.style.transform = '';
  box.replaceChildren(
    el('div', { class: 'grab', 'aria-hidden': 'true' }, bar),
    el('span', {}, text),
    el(
      'div',
      { class: 'sbtns' },
      ...buttons.map(({ id, label, go }) =>
        el(
          'button',
          {
            id,
            onclick: () => {
              hideSnack();
              go();
            },
          },
          label,
        ),
      ),
    ),
  );
  box.hidden = false;
  document.body.classList.add('sn');
  /* ＋ボタンと一覧の余白を、案内の高さに合わせる */
  document.body.style.setProperty('--snack', box.offsetHeight + 'px');
  snackTimer = setTimeout(hideSnack, ms);
}
function hideSnack() {
  clearTimeout(snackTimer);
  $('snack').hidden = true;
  $('snack').replaceChildren();
  document.body.classList.remove('sn');
}
/* 直前の操作の案内。1つの操作につき1回だけ出す */
function showUndoSnack(evenInSearch = false) {
  const last = undoStack[undoStack.length - 1],
    left = last && !last.seen ? SNACK_MS - (Date.now() - last.at) : 0;
  hideSnack();
  if (left <= 0 || (query && !evenInSearch)) return false;
  last.seen = true;
  showSnack({
    text: last.text || last.label,
    buttons: [...(last.action ? [last.action] : []), { id: 'uv', label: '元に戻す', go: guard(undoVault) }],
    ms: left,
  });
  return true;
}
/**
 * 操作の結果を知らせる。画面を作り直したあとに呼ぶ
 * @param action 「移動先を表示」など、もう1つ出すボタン {id, label, go}
 * @param marked 枠で示すもののキー
 * @param movedTo 移したときは、その行き先
 */
function reportChange(text, { action, marked, movedTo } = {}) {
  const last = undoStack[undoStack.length - 1];
  if (last) Object.assign(last, { text, action, seen: false, at: Date.now() });
  /* 入力の途中の画面では、「元に戻す」などで入力が消えないよう、文だけを出す */
  if (dirty || !last || !showUndoSnack(true)) toast(text);
  sendRowsAway(movedTo);
  if (marked) markRows(marked);
}
/* 案内の文に入れる名前。長すぎると案内が画面をふさぐので、途中で切る */
const shortName = s => (s.length > 24 ? s.slice(0, 23) + '…' : s);
const placeQuoted = path => (path ? '「' + shortName(leafName(path)) + '」' : '一覧');
/* 「移動先を表示」など、別の場所の一覧を開いて、そこにあるものを枠で示すボタン */
const showPlaceAction = (label, folder, marked) => ({
  id: 'sgo',
  label,
  go: () => {
    query = '';
    if (currentTab != 'list' && tabPages.list?.d) return switchTab('list');
    showList(folder || null);
    markRows(marked);
  },
});
/* そのキーのものが、今の一覧のどの行に当たるか。深い所にあれば、それが入っているフォルダの行 */
function rowKeyOf(key, folder) {
  if (query) return key;
  const { folders, ids } = splitKeys([key]),
    path = folders[0] ?? itemById(ids[0])?.folder;
  if (path === undefined || !isUnder(path, folder)) return null;
  if (ids.length ? path == folder : parentPath(path) == folder) return key;
  if (path == folder) return null;
  const rest = folder ? path.slice(folder.length + PATH_SEPARATOR.length) : path;
  return 'f:' + joinPath(folder, rest.split(PATH_SEPARATOR)[0]);
}
/* 作ったものや移したものを、しばらく枠で示す。1つも見えていなければ、最初の1つが見える所まで送る */
function markRows(keys, { mayScroll = true } = {}) {
  if (view.kind != 'list' || !keys.length) return;
  const wanted = new Set(keys.map(k => rowKeyOf(k, view.f))),
    rows = [...$('view').querySelectorAll('.row[data-k]')]
      .filter(e => wanted.has(e.dataset.k))
      .map(e => e.closest('li')),
    area = scroller.getBoundingClientRect(),
    isVisible = li => {
      const r = li.getBoundingClientRect(),
        bottom = $('snack').hidden ? area.bottom : $('snack').getBoundingClientRect().top;
      return r.top >= findBarBottom() && r.bottom <= bottom;
    };
  if (!rows.length) return;
  if (!rows.some(isVisible)) {
    if (!mayScroll) return;
    rows[0].scrollIntoView({ block: 'center' });
  }
  for (const li of rows) {
    li.classList.remove('hl');
    li.classList.add('mark');
  }
  setTimeout(() => rows.forEach(li => li.classList.remove('mark')), 3000);
}
/* 下へ払うと消える */
{
  const box = $('snack');
  let start = null;
  box.addEventListener(
    'touchstart',
    e => {
      start = e.touches.length == 1 ? { y: e.touches[0].clientY, at: performance.now(), by: 0 } : null;
    },
    { passive: true },
  );
  box.addEventListener(
    'touchmove',
    e => {
      if (!start) return;
      if (e.cancelable) e.preventDefault();
      start.by = Math.max(0, e.touches[0].clientY - start.y);
      box.style.transform = `translateY(${start.by}px)`;
    },
    { passive: false },
  );
  const end = e => {
    if (!start) return;
    const { by, at } = start,
      isFlick = by > 14 && by / (performance.now() - at) > 0.4;
    start = null;
    /* ボタンの上から払ったときに、押したことにしない */
    if (by > 8 && e.cancelable) e.preventDefault();
    box.style.transform = '';
    if (e.type != 'touchend' || !(by > 36 || isFlick)) return;
    if (!canAnimate()) return hideSnack();
    const a = box.animate([{ transform: `translateY(${by}px)` }, { transform: 'translateY(160%)' }], {
      duration: 180,
      easing: 'ease-in',
    });
    a.finished.then(hideSnack, () => {});
  };
  box.addEventListener('touchend', end, { passive: false });
  box.addEventListener('touchcancel', end);
}
