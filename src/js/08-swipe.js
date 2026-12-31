/**
 * 一覧の行を横に払うと、隠れていたボタンが出る（iPhoneのほかのアプリと同じ）。
 * 左へ払うと、右に「名前変更」と「削除」。右へ払うと、左に「詳細」。
 * 払っただけでは何も起きない。出ている間にほかの所へ触れると、閉じるだけで、その行は押したことにならない
 */
const SWIPE_BUTTON = 66,
  /* 画面の左端は「戻る」の払いに使うので、そこから始めた指は見ない */
  SWIPE_EDGE = 24;
let openSwipe = null;
/**
 * 行を x だけ払った形にする。
 * 左へ払ったときの行は、ボタンより短くずらす（全部で LEFT_SHIFT）。名前が残るので、どれを消すのか分かる。
 * 行き過ぎた分は、左右どちらも同じだけ伸びる
 */
const LEFT_SHIFT = 64;
function placeSwipe(li, x, width) {
  const over = Math.max(0, -x - width),
    rowX = x < 0 ? (-LEFT_SHIFT * Math.min(-x, width)) / width - over : x;
  if (x) li.classList.toggle('left', x < 0);
  li.style.setProperty('--sx', x + 'px');
  li.style.setProperty('--rx', rowX + 'px');
  /* ボタンは、画面の端の余白にも残らないよう、戻すほど行から離して薄くする */
  const out = Math.min(1, Math.abs(x) / width);
  li.style.setProperty('--out', out);
  li.style.setProperty('--show', Math.min(1, out * 3));
}
function swipeButton({ id, label, icon, cls, go }) {
  const button = el(
    'button',
    {
      type: 'button',
      ...(id ? { id } : {}),
      class: cls || '',
      onclick: () => {
        vibrate();
        go();
      },
    },
    lineIcon(icon, 22),
    label,
  );
  addTick(button);
  return button;
}
const swipeWidth = actions => actions.length * SWIPE_BUTTON + 8;
/* 行の外側に付けておくボタンの並び。行と一緒に滑り込む。side は 'l' か 'r' */
const swipeButtons = (side, actions) => {
  const box = el('div', { class: 'sw ' + side }, ...actions.map(swipeButton));
  box.style.setProperty('--w', swipeWidth(actions) + 'px');
  return box;
};
function swipeActions(key) {
  const isFolder = key[0] == 'f',
    path = key.slice(2),
    item = isFolder ? null : itemById(path);
  if (isFolder ? !folderMap.has(path) : !item) return null;
  return {
    l: [{ id: 'swi', label: '詳細', icon: 'info', go: () => showInfo(key) }],
    r: [
      { id: 'swn', label: '名前変更', icon: 'name', go: () => renameRow(key) },
      {
        id: 'swd',
        label: '削除',
        icon: 'del',
        cls: 'del',
        go: () => (isFolder ? deleteFolderFromList(path) : deleteItem(item)),
      },
    ],
  };
}
function closeSwipe(quick) {
  const me = openSwipe;
  openSwipe = null;
  if (!me) return;
  placeSwipe(me.li, 0, 1);
  const end = () => {
    if (openSwipe?.li == me.li) return;
    me.li.classList.remove('swiping', 'free', 'left');
    me.li.removeAttribute('style');
    me.li.querySelector('.sw')?.remove();
  };
  me.li.classList.remove('free');
  /* 押したボタンをその場でなくすと、iPhoneの振動も消えるので、少しだけ待つ */
  quick ? end() : setTimeout(end, canAnimate() ? 260 : 0);
}
function enableSwipe(list) {
  let finger = null;
  const setX = (me, x) => {
    const side = x < 0 ? 'r' : 'l',
      box = me.li.querySelector('.sw');
    if (x && !box?.classList.contains(side)) {
      box?.remove();
      me.li.append(
        swipeButtons(
          side,
          me.actions[side].map(a => ({
            ...a,
            go: () => {
              closeSwipe();
              a.go();
            },
          })),
        ),
      );
    }
    me.x = x;
    placeSwipe(me.li, x, swipeWidth(me.actions[side]));
  };
  list.addEventListener(
    'touchstart',
    e => {
      finger = null;
      const li = e.target.closest('.it'),
        key = li?.querySelector('.row')?.dataset.k,
        t = e.touches[0];
      if (e.touches.length > 1 || !key || pressBlocked || slide || t.clientX < SWIPE_EDGE) return;
      if (e.target.closest('.sw')) return;
      finger = {
        li,
        key,
        x: t.clientX,
        y: t.clientY,
        base: openSwipe?.li == li ? openSwipe.x : 0,
        track: [[performance.now(), t.clientX]],
      };
    },
    { passive: true },
  );
  list.addEventListener(
    'touchmove',
    e => {
      const f = finger,
        t = e.touches[0];
      if (!f || activeLift) return (finger = null);
      const dx = t.clientX - f.x,
        dy = t.clientY - f.y;
      if (!f.on) {
        if (Math.hypot(dx, dy) < 8) return;
        /* 縦の動きなら、ふつうのスクロールにまかせる */
        const actions = Math.abs(dx) > Math.abs(dy) * 1.4 && swipeActions(f.key);
        if (!actions || !e.cancelable) return (finger = null);
        if (openSwipe && openSwipe.li != f.li) closeSwipe();
        f.on = true;
        f.start = dx;
        /* 1回の動きでは、反対側のボタンまで出さない。出ているときに戻す動きは、閉じるだけ */
        f.side = Math.sign(f.base || dx);
        openSwipe = { li: f.li, x: f.base, actions };
        f.li.classList.add('swiping', 'free');
      }
      e.preventDefault();
      const moved = f.base + dx - f.start;
      const raw = f.side * Math.max(0, f.side * moved),
        max = swipeWidth(openSwipe.actions[f.side < 0 ? 'r' : 'l']),
        over = Math.abs(raw) - max;
      /* ボタンが見えてきた所で1回。iPhoneには、払っている途中で鳴らす安全な方法がない
         （行の全部に見えないスイッチを重ねることになり、押す・送る・長押しの邪魔になる） */
      if (!f.ticked && !f.base && Math.abs(raw) > 24) {
        f.ticked = true;
        vibrate();
      }
      setX(openSwipe, over > 0 ? Math.sign(raw) * (max + over * 0.22) : raw);
      f.track.push([performance.now(), t.clientX]);
      if (f.track.length > 5) f.track.shift();
    },
    { passive: false },
  );
  const end = e => {
    const f = finger,
      me = openSwipe;
    finger = null;
    if (!f?.on || !me) return;
    if (e.cancelable) e.preventDefault();
    const [t0, x0] = f.track[0] || [0, 0],
      [t1, x1] = f.track.at(-1) || [0, 0],
      speed = (x1 - x0) / Math.max(1, t1 - t0),
      width = swipeWidth(me.actions[me.x < 0 ? 'r' : 'l']),
      outward = Math.sign(me.x) * speed,
      stay =
        e.type == 'touchend' && me.x && (outward > 0.3 || (outward > -0.3 && Math.abs(me.x) > width * 0.45));
    if (!stay) return closeSwipe();
    me.li.classList.remove('free');
    setX(me, Math.sign(me.x) * width);
  };
  list.addEventListener('touchend', end, { passive: false });
  list.addEventListener('touchcancel', end);
}
/* 出ている間に、ボタンでない所へ触れたら閉じる。その指では、何も押したことにしない */
{
  let swallow = false;
  addEventListener(
    'touchstart',
    e => {
      swallow = false;
      if (!openSwipe) return;
      if (!openSwipe.li.isConnected) return (openSwipe = null);
      if (e.target.closest?.('.sw')) return;
      swallow = true;
      /* 同じ行なら、そのまま続けて払えるようにして、離したときに閉じる */
      if (!openSwipe.li.contains(e.target)) closeSwipe();
    },
    { capture: true, passive: true },
  );
  addEventListener(
    'click',
    e => {
      if (!swallow || !e.isTrusted) return;
      swallow = false;
      e.stopImmediatePropagation();
      e.preventDefault();
      closeSwipe();
    },
    true,
  );
}
const deleteFolderFromList = guard(async path => {
  const done = await deleteSelection([path], []);
  if (!done) return;
  showList();
  reportChange(done);
});
/* 名前とよみがなを、その場で変える */
function renameRow(key) {
  const isFolder = key[0] == 'f',
    id = key.slice(2),
    item = isFolder ? null : itemById(id),
    info = isFolder ? folderMap.get(id) || {} : item,
    old = isFolder ? leafName(id) : item.name,
    /* 自動と同じよみがなは、空として扱う。名前を変えたら、よみがなも付いてくる */
    oldYomi = isManualYomi(old, info.yomi) ? info.yomi : '',
    input = textBox({ id: 'rname', value: old, 'aria-label': '新しい名前' }),
    yomiInput = textBox({ id: 'ryomi', value: oldYomi, 'aria-label': 'よみがな' }),
    showAutoYomi = () => {
      const { y } = predictYomi(input.value.trim());
      yomiInput.placeholder = y ? '空なら自動: ' + y : '例: ついったー';
    },
    save = guard(async () => {
      const name = isFolder ? normalizePath(input.value) : input.value.trim(),
        yomi = yomiInput.value.trim();
      if (!name) throw fieldError(input, '名前を入力してください。');
      if (name == old && yomi == oldYomi) return closeDialog();
      const place = isFolder ? parentPath(id) : item.folder,
        useName = free => {
          input.value = free;
          showAutoYomi();
        };
      if (isFolder) {
        if (name.includes(PATH_SEPARATOR))
          throw fieldError(input, '名前に「>」や「›」は使えません。場所を変えるときは「移動」を使います。');
        const target = joinPath(place, name);
        if (target != id && folderMap.has(target))
          throw nameTaken(
            input,
            place,
            name,
            leafName(numberedFolder(target, p => folderMap.has(p))),
            useName,
          );
        closeDialog();
        return saveFolder(id, target, { url: info.url || '', yomi }, new Set());
      }
      const next = [...items.filter(x => x.id != id), { ...item, name, yomi, up: Date.now() }];
      if (hasNameClash(next)) {
        const taken = new Set(items.map(nameKey));
        throw nameTaken(
          input,
          place,
          name,
          numberedName(name, place, k => taken.has(k)),
          useName,
        );
      }
      closeDialog();
      await commit(next, { label: '「' + name + '」の' + (name == old ? 'よみがな' : '名前') + 'の変更' });
      markChanged();
      view.kind == 'list' ? showList() : backToList();
      reportChange(
        name == old
          ? '「' + shortName(name) + '」のよみがなを変えました'
          : '「' + shortName(old) + '」を「' + shortName(name) + '」に変えました',
        { marked: [key] },
      );
    });
  input.addEventListener('input', showAutoYomi);
  showAutoYomi();
  openSheet(
    '',
    el(
      'form',
      { noValidate: true, onsubmit: save },
      el('p', { id: 'dmsg', class: 'st1' }, isFolder ? 'フォルダの名前を変える' : '名前を変える'),
      withClearButton(input, { canRestore: true, what: '名前' }),
      el('label', {}, 'よみがな', withClearButton(yomiInput, { canRestore: true, what: 'よみがな' })),
      el(
        'div',
        { class: 'two' },
        el('button', { type: 'button', id: 'rno', onclick: () => closeDialog() }, 'やめる'),
        el('button', { id: 'rok', class: 'main' }, '変える'),
      ),
    ),
  );
  /* 押した流れの中で選ばないと、iPhoneはキーボードを出さない */
  input.focus({ preventScroll: true });
  input.setSelectionRange(old.length, old.length);
}
/* 「詳細」。開かずに、置き場所や最後に変えた日を見る。パスワードは出さない */
function showInfo(key) {
  const isFolder = key[0] == 'f',
    id = key.slice(2),
    x = isFolder ? null : itemById(id),
    date = t =>
      t
        ? new Date(t).toLocaleString('ja-JP', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        : '',
    place = p => p || '一覧（フォルダなし）';
  if (isFolder) {
    const inside = items.filter(y => isUnder(y.folder, id)).length,
      folders = [...folderMap.keys()].filter(p => p != id && isUnder(p, id)).length;
    return showFolderMenu(id, [
      ['場所', place(parentPath(id))],
      ['よみがな', folderYomi(id)],
      ['中身', 'パスワード' + inside + '件' + (folders ? '、フォルダ' + folders + '個' : '')],
      ['サイトURL', siteOfFolder(id)],
      ['設定を変えた日', date(folderMap.get(id).up)],
    ]);
  }
  const linked = linkedAccounts(x),
    users = linkUsers(x);
  showItemMenu(x, [
    ['場所', place(x.folder)],
    ['よみがな', x.yomi || predictYomi(x.name).y],
    [
      '入れてあるもの',
      BASE_KEYS.filter(k => (x[k] || k == 'pw') && !['name', 'yomi'].includes(k))
        .flatMap(k => (k == 'pw' ? secretsOf(x).map(s => s.n) : [KIND_NAMES[k]]))
        .join('、') || 'なし',
    ],
    ['サイトURL', x.url || siteOfFolder(x.folder)],
    ['連携先', linked.map(y => y.name).join('、')],
    ['これでログイン', users.length ? users.length + '件' : ''],
    ['最後に変えた日', date(x.up)],
  ]);
}
