function showList(f = currentFolder) {
  while (f && !folderMap.has(f)) f = parentPath(f);
  f = f || null;
  currentFolder = f;
  /* 削除や元に戻すなどで同じ場所を作り直すときは、見ていた位置のままにする */
  const hold =
    currentTab == 'list' && ['list', 'sel'].includes(view.kind) && view.f == (f || '') ? holdPlace() : null;
  const ul = el('ul'),
    inp = el('input', {
      id: 'search',
      type: 'search',
      placeholder: f ? 'このフォルダの中を検索' : '名前・ID・フォルダで検索',
      value: query,
      autocomplete: 'off',
      autocapitalize: 'off',
      'aria-label': '検索',
    });
  const cnt = p => folderSummary(p);
  const draw = () => {
    const w = normalizeText(query.trim());
    if (w) {
      const a = items.filter(x => isUnder(x.folder, f) && matchesQuery(x, query)).sort(compareByName);
      ul.replaceChildren(...a.map(x => itemRow(x, x.folder != (f || ''))));
      if (!a.length) ul.append(el('p', { class: 'mut' }, '見つかりません。'));
      return;
    }
    const ks = childFolders(f),
      its = items.filter(x => x.folder == (f || '')).sort(compareByName);
    ul.replaceChildren(
      ...ks.map(n =>
        el(
          'li',
          { class: 'it' },
          el(
            'button',
            {
              class: 'row fo',
              'data-k': 'f:' + n,
              onclick: () => {
                if (longPressHeld) return;
                listScroll[f ?? ''] = scroller.scrollTop;
                showList(n);
              },
            },
            el('i', { 'aria-hidden': 'true' }, folderIcon()),
            el('b', {}, leafName(n)),
            el('span', {}, cnt(n)),
          ),
          moreButton(leafName(n), () => showFolderMenu(n)),
        ),
      ),
      ...its.map(x => itemRow(x)),
      ...(!f && trashItems.length
        ? [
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
            ),
          ]
        : []),
    );
    if (!items.length && !f)
      ul.prepend(
        el(
          'div',
          { class: 'empty' },
          el('p', {}, 'まだ何も入っていません。'),
          el('button', { class: 'main', onclick: () => showEditForm() }, '1件ずつ追加する'),
          el('button', { onclick: () => switchTab('imp') }, 'メモからまとめて取り込む'),
        ),
      );
    else if (f && !ks.length && !its.length)
      ul.append(el('p', { class: 'mut' }, 'このフォルダは空です。下の＋で追加できます。'));
  };
  inp.oninput = () => {
    query = inp.value;
    draw();
  };
  draw();
  const need = (items.length || folderMap.size) && (+readStore('-ch') || 0) > (+readStore('-bk') || 0),
    goUp = p => {
      query = '';
      showList(p || null);
      scroller.scrollTop = listScroll[p || ''] || 0;
    },
    site = f && siteOfFolder(f);
  /* 検索中は、結果の邪魔になる案内を隠す */
  const bn = el(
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
      ...(need && !f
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
    ),
    bh = () => {
      bn.hidden = !!query || document.activeElement == inp;
      if (query) hideSnack();
    };
  inp.enterKeyHint = 'search';
  inp.onkeydown = e => {
    if (e.key == 'Enter' && !e.isComposing) inp.blur();
  };
  inp.addEventListener('focus', bh);
  inp.addEventListener('blur', () => setTimeout(bh, 80));
  inp.addEventListener('input', bh);
  bh();
  renderPage(
    f ? leafName(f) : 'てもと金庫',
    f ? () => goUp(parentPath(f)) : null,
    'list',
    ...(f && parentPath(f) ? [breadcrumb(f, goUp)] : []),
    withClearButton(inp, { focus: false, cls: 'cx sx', what: '検索の文字' }),
    ...(site
      ? [
          el(
            'p',
            { class: 'mut', style: 'margin-top:10px' },
            'サイト: ' + site + (folderMap.get(f).url ? '' : '（上のフォルダの設定）'),
          ),
        ]
      : []),
    bn,
    ul,
  );
  view = { kind: 'list', f: f || '', re: () => showList(currentFolder) };
  $('hd').append(headerButton('tm', 'この場所のメニュー', 'more', () => showPlaceMenu(f)));
  showUndoSnack();
  hold?.();
  /* 長押しで選択を始める */
  let lp = 0;
  const stop = () => clearTimeout(lp);
  ul.addEventListener(
    'touchstart',
    e => {
      const b = e.target.closest('.row'),
        k = b?.dataset.k;
      stop();
      if (k)
        lp = setTimeout(() => {
          longPressHeld = true;
          showSelection(f || '', k);
        }, 500);
    },
    { passive: true },
  );
  ul.addEventListener('touchmove', stop, { passive: true });
  /* 指を離すまでは、選んだ行がすぐ外れないようにする */ for (const n of ['touchend', 'touchcancel'])
    ul.addEventListener(
      n,
      () => {
        stop();
        setTimeout(() => (longPressHeld = false), 60);
      },
      { passive: true },
    );
}
let longPressHeld = false;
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
const itemSubtitle = x =>
    loginId(x) ||
    (linkedAccounts(x).length
      ? linkedAccounts(x)
          .map(y => y.name)
          .join('・') + 'でログイン'
      : 'ID未登録'),
  folderSummary = p => {
    const n = items.filter(x => isUnder(x.folder, p)).length,
      k = childFolders(p).length;
    return (n ? n + '件' : '空') + (k ? '・フォルダ' + k : '');
  };
