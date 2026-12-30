const normalizeText = s => s.normalize('NFKC').toLowerCase(),
  collator = new Intl.Collator('ja', { numeric: true }),
  /* 英字や数字で始まる名前はそのまま、日本語の名前はよみがなで並べる。数字は大きさの順 */
  sortKey = (name, yomi) => (/^[\x20-\x7e]/.test(name.normalize('NFKC')) ? name : yomi || name),
  compareNames = (a, ya, b, yb) => collator.compare(sortKey(a, ya), sortKey(b, yb)) || collator.compare(a, b),
  /* 並び替えでは同じものを何十回も比べるので、比べる形に直した名前を1件に1回だけ作る */
  itemSortKeys = new WeakMap(),
  itemSortKey = x => {
    let k = itemSortKeys.get(x);
    if (k?.name !== x.name || k.yomi !== x.yomi)
      itemSortKeys.set(
        x,
        (k = { name: x.name, yomi: x.yomi, key: sortKey(x.name, sortYomi(x.name, x.yomi)) }),
      );
    return k.key;
  },
  compareByName = (a, b) =>
    collator.compare(itemSortKey(a), itemSortKey(b)) ||
    collator.compare(a.name, b.name) ||
    collator.compare(a.user, b.user);
const comparePaths = (a, b) => {
    const x = a.split(PATH_SEPARATOR),
      y = b.split(PATH_SEPARATOR);
    for (let i = 0; i < x.length && i < y.length; i++) {
      const c = compareNames(x[i], sortYomi(x[i]), y[i], sortYomi(y[i]));
      if (c) return c;
    }
    return x.length - y.length;
  },
  /* 件数やフォルダの並びは、中身が変わるまで使い回す。items と folderMap は、変えるたびに新しいものへ入れ替わる */
  vaultIndex = () => {
    if (vaultIndex.items === items && vaultIndex.folders === folderMap) return vaultIndex;
    const sorted = [...folderMap.keys()].sort(comparePaths),
      children = new Map(),
      counts = new Map(),
      byId = new Map();
    for (const p of sorted) {
      const q = parentPath(p);
      children.has(q) ? children.get(q).push(p) : children.set(q, [p]);
    }
    for (const x of items) {
      if (!byId.has(x.id)) byId.set(x.id, x);
      for (let q = x.folder; q; q = parentPath(q)) counts.set(q, (counts.get(q) || 0) + 1);
    }
    return Object.assign(vaultIndex, { items, folders: folderMap, sorted, children, counts, byId });
  },
  /* ロックしたら、索引の中のパスワードも手放す */
  forgetIndex = () => {
    for (const k of Object.keys(vaultIndex)) delete vaultIndex[k];
  },
  itemById = id => vaultIndex().byId.get(id),
  allFolders = () => [...vaultIndex().sorted],
  childFolders = f => [...(vaultIndex().children.get(f || '') || [])];
/* サイト: 個別に入れたものを優先し、なければ近いフォルダの設定を受け継ぐ */
const siteOfFolder = f => {
    for (let q = f; q; q = parentPath(q)) if (folderMap.get(q)?.url) return folderMap.get(q).url;
    return '';
  },
  effectiveSite = x => x.url || siteOfFolder(x.folder);
const folderOptions = (sel, skip) =>
  allFolders()
    .filter(p => !skip || !isUnder(p, skip))
    .map(p => {
      const d = p.split(PATH_SEPARATOR).length - 1;
      return el('option', { value: p, selected: p == sel }, '　'.repeat(d) + (d ? '└ ' : '') + leafName(p));
    });
const markChanged = () => {
  tryStore('-ch', Date.now());
  revision++;
};
const trashIcon = () => {
  const s = folderIcon(),
    p = s.lastChild;
  s.firstChild.remove();
  p.setAttribute('d', 'M9 3h6l1 2h4v2H4V5h4zM5.5 8.500h13L17.300 21H6.700z');
  return s;
};
const askYomiChange = (name, old) => {
  const v = predictYomi(name).y;
  return showDialog(
    'よみがなも変えますか？',
    '名前が「' + name + '」に変わりました。\n今のよみがな: ' + old + '\n自動で付くよみがな: ' + (v || 'なし'),
    [
      [v ? '「' + v + '」に変える' : 'よみがなを空にする', 'auto', 'main'],
      ['今のよみがなのままにする', 'keep'],
      ['自分で入力する', 'edit'],
    ],
  );
};
/* 直前の操作を戻す案内。一覧を押し下げないよう重ねて出し、しばらくすると消える */
let snackTimer = 0;
function showUndoSnack() {
  const h = $('snack'),
    u = undoStack[undoStack.length - 1],
    left = u && !u.seen ? 12000 - (Date.now() - u.at) : 0;
  clearTimeout(snackTimer);
  document.body.classList.remove('sn');
  if (left <= 0 || query) {
    h.hidden = true;
    h.replaceChildren();
    return;
  }
  u.seen = true;
  h.replaceChildren(
    el('span', {}, u.label),
    el('button', { id: 'uv', onclick: guard(undoVault) }, '元に戻す'),
  );
  h.hidden = false;
  document.body.classList.add('sn');
  snackTimer = setTimeout(hideSnack, left);
}
const folderIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', '26');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute(
    'd',
    'M2 5.5A1.5 1.5 0 0 1 3.5 4H9l2.5 3h9A1.5 1.5 0 0 1 22 8.500V18.500A1.500 1.500 0 0 1 20.500 20h-17A1.500 1.500 0 0 1 2 18.500z',
  );
  p.setAttribute('fill', 'currentColor');
  /* 後ろの紙。フォルダの形が、小さくても分かるようにする */
  const back = document.createElementNS(s.namespaceURI, 'path');
  back.setAttribute('d', 'M2 5.500A1.500 1.500 0 0 1 3.500 4H9l2.500 3h9A1.500 1.500 0 0 1 22 8.500V10H2z');
  back.setAttribute('class', 'fb');
  p.setAttribute('d', 'M2 9h20v9.500a1.500 1.500 0 0 1-1.500 1.500h-17A1.500 1.500 0 0 1 2 18.500z');
  s.append(back, p);
  return s;
};
/**
 * 入力欄に、文字を一度で消す×を付ける。空のときの見た目は、CSSが :placeholder-shown で見分ける
 * canRestore なら、消した直後だけ「戻す」を出す。金庫を開けるパスワードでは、消した文字を覚えないよう使わない
 */
const withClearButton = (i, { canRestore = false, focus = true, cls = 'cx', what = '入力した文字' } = {}) => {
  let removed = '';
  const put = v => {
      i.value = v;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      if (focus) i.focus({ preventScroll: true });
    },
    button = (name, text, label, go) => {
      const b = el('button', { type: 'button', class: name, 'aria-label': label, onclick: go }, text);
      /* 押しても欄の選択を外さない。キーボードが閉じて画面が動くのを防ぐ */
      b.onpointerdown = b.onmousedown = e => e.preventDefault();
      return b;
    },
    back = button('cx sz', '戻す', what + 'を戻す', () => put(removed)),
    clear = button(cls, '×', what + 'を消す', () => {
      const v = i.value;
      put('');
      if (canRestore) {
        removed = v;
        back.hidden = false;
      }
    });
  back.hidden = true;
  i.placeholder ||= ' ';
  i.addEventListener('input', () => {
    removed = '';
    back.hidden = true;
  });
  return el('div', { class: 'sr' }, i, clear, back);
};
const moreButton = (name, go) =>
  el('button', { class: 'mo', 'aria-label': name + 'のメニュー', onclick: go }, lineIcon('more'));
const itemRow = (x, where) =>
  el(
    'li',
    { class: 'it', 'data-id': x.id },
    el(
      'button',
      {
        class: 'row',
        'data-k': 'i:' + x.id,
        onclick: () => {
          listScroll[currentFolder ?? ''] = scroller.scrollTop;
          showDetail(x.id);
        },
      },
      el('i', { 'aria-hidden': 'true' }, [...x.name][0] || '?'),
      el('b', {}, x.name),
      el('span', {}, [where && x.folder, itemSubtitle(x)].filter(Boolean).join(' / ')),
    ),
    moreButton(x.name, () => showItemMenu(x)),
  );
