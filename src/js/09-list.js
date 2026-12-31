/* 一覧の画面 */
const folderRow = path =>
  el(
    'li',
    { class: 'it' },
    el(
      'button',
      {
        class: 'row fo',
        'data-k': 'f:' + path,
        onclick: () => {
          listScroll[currentFolder ?? ''] = scroller.scrollTop;
          showList(path);
        },
      },
      el('i', { 'aria-hidden': 'true' }, folderIcon()),
      el('b', {}, leafName(path)),
      el('span', {}, folderSummary(path)),
    ),
    moreButton(leafName(path), () => showFolderMenu(path)),
  );
const trashRow = () =>
  el(
    'li',
    { class: 'trl' },
    el(
      'button',
      {
        id: 'trash',
        class: 'row',
        onclick: () => {
          listScroll[''] = scroller.scrollTop;
          showTrash();
        },
      },
      el('i', { 'aria-hidden': 'true' }, trashIcon()),
      el('b', {}, '最近削除した項目'),
      el('span', {}, trashItems.length + '件'),
    ),
  );
const emptyVaultGuide = () =>
  el(
    'div',
    { class: 'empty' },
    el('p', {}, 'まだ何も入っていません。'),
    el('button', { class: 'main', onclick: () => showEditForm() }, '1件ずつ追加する'),
    el('button', { onclick: () => switchTab('imp') }, 'メモからまとめて取り込む'),
  );
const searchResults = folder => {
  const found = items.filter(x => isUnder(x.folder, folder) && matchesQuery(x, query)).sort(compareByName);
  return found.length ? found.map(x => itemRow(x, x.folder != folder)) : [mutedText('見つかりません。')];
};
/* folder（いちばん上なら ''）の中身の行 */
function folderContents(folder) {
  const rows = [
    ...childFolders(folder).map(folderRow),
    ...items
      .filter(x => x.folder == folder)
      .sort(compareByName)
      .map(x => itemRow(x)),
  ];
  if (!folder) {
    if (!items.length) rows.unshift(emptyVaultGuide());
    if (trashItems.length) rows.push(trashRow());
  } else if (!rows.length) rows.push(mutedText('このフォルダは空です。右下の＋で追加できます。'));
  return rows;
}
/* 一覧の上に出す知らせ。検索中は、結果の邪魔になるので隠す */
function listNotices(folder) {
  const hasUnsavedBackup =
    (items.length || folderMap.size) && (+readStore('-ch') || 0) > (+readStore('-bk') || 0);
  return el(
    'div',
    {},
    ...(bulkDraft?.dirty
      ? [
          el(
            'div',
            { class: 'warn' },
            el('span', {}, 'まとめて編集の途中です。まだ保存していません。'),
            el('button', { onclick: () => openBulkEdit() }, '続ける'),
          ),
        ]
      : []),
    ...(hasUnsavedBackup && !folder
      ? [
          el(
            'div',
            { class: 'warn slim' },
            el('span', {}, 'バックアップしていない変更があります'),
            el(
              'button',
              {
                onclick: async e => {
                  await exportBackup(e);
                  showList();
                },
              },
              '書き出す',
            ),
          ),
        ]
      : []),
  );
}
function searchField(folder, onInput) {
  const input = el('input', {
    id: 'search',
    type: 'search',
    placeholder: folder ? 'このフォルダの中を検索' : '名前・ID・フォルダで検索',
    value: query,
    autocomplete: 'off',
    autocapitalize: 'off',
    enterKeyHint: 'search',
    'aria-label': '検索',
  });
  input.oninput = () => {
    query = input.value;
    onInput();
    /* 一覧の途中で検索したときも、結果は一番上から見せる */
    resetFindBar();
  };
  input.onkeydown = e => {
    if (e.key == 'Enter' && !e.isComposing) input.blur();
  };
  return input;
}
function showList(folder = currentFolder) {
  /* なくなったフォルダなら、残っている上のフォルダを開く */
  while (folder && !folderMap.has(folder)) folder = parentPath(folder);
  folder ||= '';
  currentFolder = folder || null;
  /* 削除や元に戻すなどで同じ場所を作り直すときは、見ていた位置のままにする */
  const isSamePlace = currentTab == 'list' && ['list', 'sel'].includes(view.kind) && view.f == folder,
    keepPlace = isSamePlace ? holdPlace() : null,
    listEl = el('ul'),
    draw = () => listEl.replaceChildren(...(query.trim() ? searchResults(folder) : folderContents(folder))),
    notices = listNotices(folder),
    showNotices = () => {
      notices.hidden = !!query || document.activeElement == input;
      if (query) hideSnack();
    },
    input = searchField(folder, () => {
      draw();
      showNotices();
    }),
    openFolder = path => {
      query = '';
      showList(path || null);
      scroller.scrollTop = listScroll[path || ''] || 0;
    },
    site = siteOfFolder(folder);
  input.addEventListener('focus', showNotices);
  input.addEventListener('blur', () => setTimeout(showNotices, 80));
  draw();
  showNotices();
  renderPage(
    folder ? leafName(folder) : 'てもと金庫',
    folder ? () => openFolder(parentPath(folder)) : null,
    'list',
    ...(parentPath(folder) ? [breadcrumb(folder, openFolder)] : []),
    el(
      'div',
      { class: 'lst' },
      el(
        'div',
        { class: 'rail' },
        el('div'),
        el(
          'div',
          { class: 'find' },
          withClearButton(input, { focus: false, cls: 'cx sx', what: '検索の文字' }),
        ),
      ),
      ...(site
        ? [mutedText('サイトURL: ' + site + (folderMap.get(folder).url ? '' : '（上のフォルダの設定）'))]
        : []),
      notices,
      listEl,
    ),
  );
  view = { kind: 'list', f: folder, re: () => showList(currentFolder) };
  $('hd').append(headerButton('tm', 'この場所のメニュー', 'more', () => showPlaceMenu(folder)));
  showUndoSnack();
  keepPlace?.();
  enableLift(listEl, folder, key => [key]);
  enableSwipe(listEl);
}
/* フォルダの道のり。押すとそこへ移る */
const breadcrumb = (f, go) => {
  const t = [];
  for (let p = f; p; p = parentPath(p)) t.unshift(p);
  return el(
    'div',
    { class: 'crumb' },
    f ? el('button', { type: 'button', onclick: () => go('') }, '一覧') : el('b', {}, '一覧'),
    ...t.flatMap(p => [
      el('span', {}, '›'),
      p == f ? el('b', {}, leafName(p)) : el('button', { type: 'button', onclick: () => go(p) }, leafName(p)),
    ]),
  );
};
/* IDのないクレジットカードは、番号の下4桁で見分けられるようにする */
const cardTail = x => {
  const digits = secretsOf(x)
    .find(s => /カード番号/.test(s.n))
    ?.v.replace(/\D/g, '');
  return digits?.length >= 12 ? 'カード 末尾' + digits.slice(-4) : '';
};
const itemSubtitle = x =>
    loginId(x) ||
    (linkedAccounts(x).length
      ? linkedAccounts(x)
          .map(y => y.name)
          .join('・') + 'でログイン'
      : cardTail(x) || 'ID未登録'),
  folderSummary = p => {
    const n = vaultIndex().counts.get(p) || 0,
      k = childFolders(p).length;
    return (n ? n + '件' : '空') + (k ? '・フォルダ' + k : '');
  };
