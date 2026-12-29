const normalizeText = s => s.normalize('NFKC').toLowerCase(),
  compareByName = (a, b) => a.name.localeCompare(b.name, 'ja') || a.user.localeCompare(b.user, 'ja');
const comparePaths = (a, b) => {
    const x = a.split(PATH_SEPARATOR),
      y = b.split(PATH_SEPARATOR);
    for (let i = 0; i < x.length && i < y.length; i++) {
      const c = x[i].localeCompare(y[i], 'ja');
      if (c) return c;
    }
    return x.length - y.length;
  },
  allFolders = () => [...folderMap.keys()].sort(comparePaths),
  childFolders = f => allFolders().filter(p => parentPath(p) == (f || ''));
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
/* よく使うサイトの候補。フォルダ名から選ぶ */
const SITE_SUGGESTIONS = {
  ついったー: 'https://x.com/',
  いんすたぐらむ: 'https://www.instagram.com/',
  ふぇいすぶっく: 'https://www.facebook.com/',
  てぃっくとっく: 'https://www.tiktok.com/',
  ゆーちゅーぶ: 'https://www.youtube.com/',
  でぃすこーど: 'https://discord.com/',
  ぐーぐる: 'https://accounts.google.com/',
  あっぷる: 'https://account.apple.com/',
  まいくろそふと: 'https://account.microsoft.com/',
  あまぞん: 'https://www.amazon.co.jp/',
  らくてん: 'https://www.rakuten.co.jp/',
  やふー: 'https://www.yahoo.co.jp/',
  めるかり: 'https://jp.mercari.com/',
  ぎっとはぶ: 'https://github.com/',
  ねっとふりっくす: 'https://www.netflix.com/',
  すぽてぃふぁい: 'https://www.spotify.com/',
  すちーむ: 'https://store.steampowered.com/',
  ぴくしぶ: 'https://www.pixiv.net/',
  のーと: 'https://note.com/',
  にこにこどうが: 'https://www.nicovideo.jp/',
  ついっち: 'https://www.twitch.tv/',
  にんてんどー: 'https://accounts.nintendo.com/',
  にんてんどーあかうんと: 'https://accounts.nintendo.com/',
  どろっぷぼっくす: 'https://www.dropbox.com/',
  あどび: 'https://www.adobe.com/',
  ずーむ: 'https://zoom.us/',
  ちゃっとじーぴーてぃー: 'https://chatgpt.com/',
  くろーど: 'https://claude.ai/',
};
const markChanged = () => {
  writeStore('-ch', Date.now());
  revision++;
};
const trashIcon = () => {
  const s = folderIcon(),
    p = s.firstChild;
  p.setAttribute('d', 'M9 3h6l1 2h4v2H4V5h4zM5.5 8.500h13L17.300 21H6.700z');
  return s;
};
/* 連携: 別のアカウント(Googleなど)でログインするとき、相手を指すだけにする。相手を直せば全部に効く */
const linkIds = x => (x.links || '').split(',').filter(Boolean),
  linkedAccounts = x =>
    linkIds(x)
      .map(i => items.find(y => y.id == i))
      .filter(Boolean),
  linkUsers = x => items.filter(y => linkIds(y).includes(x.id)),
  replaceLinkTarget = (l, a, b) =>
    l.map(x =>
      linkIds(x).includes(a)
        ? {
            ...x,
            links: [...new Set(linkIds(x).map(i => (i == a ? b : i)))].filter(i => i != x.id).join(','),
            up: Date.now(),
          }
        : x,
    );
/* アカウントを選ぶ画面。よく連携に使われるものを上に出す */
const COMMON_LOGIN_ACCOUNTS =
  /google|gmail|twitter|^x$|apple|line|facebook|yahoo|ヤフー|グーグル|ツイッター|microsoft|discord|github/i;
function pickAccounts(msg, sub, current, excluded) {
  const selectedIds = new Set(current),
    used = new Set(items.flatMap(linkIds)),
    rank = x =>
      selectedIds.has(x.id)
        ? 0
        : used.has(x.id)
          ? 1
          : COMMON_LOGIN_ACCOUNTS.test(x.name) || COMMON_LOGIN_ACCOUNTS.test(leafName(x.folder))
            ? 2
            : 3,
    all = items.filter(x => !excluded.has(x.id)).sort((a, b) => rank(a) - rank(b) || compareByName(a, b)),
    searchBox = el('input', {
      id: 'pq',
      type: 'search',
      placeholder: '名前で絞り込む',
      autocomplete: 'off',
      autocapitalize: 'off',
      'aria-label': '絞り込み',
    }),
    listBox = el('div', { class: 'plist' }),
    draw = () => {
      const a = all.filter(x => !searchBox.value.trim() || matchesQuery(x, searchBox.value));
      listBox.replaceChildren(
        ...a.map(x => {
          const c = el('input', {
            type: 'checkbox',
            checked: selectedIds.has(x.id),
            onchange: () => (c.checked ? selectedIds.add(x.id) : selectedIds.delete(x.id)),
          });
          return el(
            'label',
            { class: 'pick' },
            c,
            el(
              'span',
              {},
              el('b', {}, x.name),
              el('small', {}, [x.folder, x.user || x.lid || x.mail || x.uname].filter(Boolean).join(' / ')),
            ),
          );
        }),
        ...(a.length ? [] : [el('p', { class: 'mut' }, '見つかりません。')]),
      );
    };
  searchBox.oninput = draw;
  draw();
  return showDialog(
    msg,
    sub,
    [
      ['決定', () => [...selectedIds], 'main'],
      ['やめる', null],
    ],
    [searchBox, listBox],
  );
}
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
  snackTimer = setTimeout(() => {
    h.hidden = true;
    document.body.classList.remove('sn');
  }, left);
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
  s.append(p);
  return s;
};
/* 検索欄に、文字を一度で消す×を付ける */
const withClearButton = i => {
  const x = el(
      'button',
      {
        type: 'button',
        class: 'sx',
        'aria-label': '検索の文字を消す',
        onclick: () => {
          i.value = '';
          i.dispatchEvent(new Event('input'));
          f();
        },
      },
      '×',
    ),
    f = () => {
      x.hidden = !i.value;
    };
  x.onpointerdown = e => e.preventDefault();
  i.addEventListener('input', f);
  f();
  return el('div', { class: 'sr' }, i, x);
};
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
          if (longPressHeld) return;
          listScroll[currentFolder ?? ''] = scroller.scrollTop;
          showDetail(x.id);
        },
      },
      el('i', { 'aria-hidden': 'true' }, [...x.name][0] || '?'),
      el('b', {}, x.name),
      el(
        'span',
        {},
        [
          where && x.folder,
          x.user ||
            x.lid ||
            x.uname ||
            x.mail ||
            x.tel ||
            (linkedAccounts(x).length
              ? linkedAccounts(x)
                  .map(y => y.name)
                  .join('・') + 'でログイン'
              : 'ID未登録'),
        ]
          .filter(Boolean)
          .join(' / '),
      ),
    ),
    ...(x.pw
      ? [
          el(
            'button',
            {
              class: 'cp',
              'aria-label': x.name + 'のパスワードをコピー',
              onclick: () => copyText(x.pw, 'パスワード'),
            },
            'コピー',
          ),
        ]
      : []),
  );
