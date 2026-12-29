/* 道のりの付け替え。中のフォルダごと動かす */
const rebasePath = (p, a, b) =>
  p == a ? b : p.startsWith(a + PATH_SEPARATOR) ? joinPath(b, p.slice(a.length + PATH_SEPARATOR.length)) : p;
function rebaseFolders(a, b, drop) {
  const m = new Map(),
    t = Date.now();
  for (const [p, v] of folderMap) {
    if (drop && p == a) continue;
    const k = rebasePath(p, a, b);
    if (!k) continue;
    const o = m.get(k) || (k != p && folderMap.has(k) ? folderMap.get(k) : null);
    m.set(
      k,
      k == p ? (m.has(k) ? { url: v.url || m.get(k).url, up: v.up } : v) : { url: o?.url || v.url, up: t },
    );
  }
  return m;
}
function showFolderForm(path, parent = '') {
  const nameInput = el('input', {
      id: 'fn',
      value: path ? leafName(path) : '',
      autocomplete: 'off',
      required: true,
      placeholder: '例: Twitter',
    }),
    initialParent = path ? parentPath(path) : parent,
    parentSelect = el(
      'select',
      { id: 'fpar' },
      el('option', { value: '' }, 'いちばん上'),
      ...folderOptions(initialParent, path),
    ),
    siteInput = el('input', {
      id: 'fsite',
      type: 'text',
      inputMode: 'url',
      value: path ? folderMap.get(path)?.url || '' : '',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: false,
    }),
    suggestButton = el('button', { type: 'button', id: 'fsg', hidden: true }),
    hint = () => {
      const h = siteOfFolder(parentSelect.value),
        c = SITE_SUGGESTIONS[yomiByName.get(normalizeName(nameInput.value))];
      siteInput.placeholder = h ? '空なら上のフォルダの設定: ' + h : '例: https://x.com/';
      suggestButton.hidden = !c || !!siteInput.value;
      if (c) {
        suggestButton.textContent = '候補を入れる: ' + c;
        suggestButton.onclick = () => {
          siteInput.value = c;
          dirty = true;
          hint();
        };
      }
    };
  nameInput.addEventListener('input', hint);
  siteInput.addEventListener('input', hint);
  parentSelect.addEventListener('change', hint);
  hint();
  /* 作るときは、作る場所にあるものだけを出す。ほかのフォルダの中身は出さない */
  const selectedKeys = new Set(),
    contentsBox = el('div', {}),
    renderContents = () => {
      selectedKeys.clear();
      const loc = parentSelect.value,
        ks = childFolders(loc),
        its = items.filter(x => x.folder == loc).sort(compareByName),
        li = (k, n, t, fo) => {
          const c = el('input', {
            type: 'checkbox',
            onchange: () => (c.checked ? selectedKeys.add(k) : selectedKeys.delete(k)),
          });
          return el(
            'label',
            { class: 'pick' },
            c,
            el('span', {}, el('b', {}, n), el('small', {}, t)),
            ...(fo ? [el('i', { class: 'fic', 'aria-hidden': 'true' }, folderIcon())] : []),
          );
        };
      contentsBox.replaceChildren(
        ...ks.map(p => li('f:' + p, leafName(p), folderSummary(p), 1)),
        ...its.map(x => li('i:' + x.id, x.name, itemSubtitle(x))),
        ...(ks.length || its.length
          ? []
          : [
              el('p', { class: 'mut' }, 'この場所には、入れられるものがありません。空のフォルダを作れます。'),
            ]),
      );
    };
  if (!path) {
    renderContents();
    parentSelect.addEventListener('change', renderContents);
  }
  const releaseButton = el(
    'button',
    {
      id: 'fdel',
      type: 'button',
      class: 'del',
      onclick: guard(async () => {
        if (
          !(await confirmYes(
            'フォルダ「' + leafName(path) + '」を解除しますか？',
            '中身は消えず、1つ上に残ります。',
          ))
        )
          return;
        const to = parentPath(path),
          up = Date.now(),
          site = folderMap.get(path)?.url || '',
          nx = items.map(x => {
            const g = rebasePath(x.folder, path, to);
            return g == x.folder
              ? x
              : {
                  ...x,
                  folder: g,
                  url: x.url || (x.folder == path && site != siteOfFolder(to) ? site : ''),
                  up,
                };
          });
        assertNoNameClash(nx);
        /* 受け継いでいたサイトは、中のものと中のフォルダに書き写して残す */
        const nf = rebaseFolders(path, to, true);
        if (site && site != siteOfFolder(to))
          for (const k of childFolders(path)) {
            const n = rebasePath(k, path, to);
            if (!folderMap.get(k).url && !folderMap.has(n)) nf.set(n, { url: site, up });
          }
        await commit(nx, { label: 'フォルダ「' + path + '」の解除', folders: nf });
        markChanged();
        showList(to || null);
        toast('フォルダを解除しました。中身は' + (to ? '「' + to + '」' : '一覧') + 'に残っています。');
      }),
    },
    'フォルダだけ解除（中身は残す）',
  );
  const deleteButton = el(
    'button',
    {
      id: 'fwipe',
      type: 'button',
      class: 'del',
      onclick: guard(async () => {
        if (!(await deleteSelection([path], []))) return;
        currentFolder = parentPath(path) || null;
        backToList();
      }),
    },
    'フォルダを中身ごと削除',
  );
  renderPage(
    path ? 'フォルダ設定' : 'フォルダを作る',
    backToList,
    'list',
    el(
      'form',
      {
        oninput: () => (dirty = true),
        onsubmit: guard(async () => {
          const nm = normalizePath(nameInput.value),
            up = Date.now();
          if (!nm) throw Error('フォルダの名前を入力してください。');
          const v = joinPath(parentSelect.value, nm);
          if (path && v != path && isUnder(v, path)) throw Error('フォルダを、その中には移せません。');
          if (v != path && folderMap.has(v)) throw Error('同じ場所に、同じ名前のフォルダがあります。');
          const mv = path
              ? v != path
                ? [[path, v]]
                : []
              : [...selectedKeys]
                  .filter(k => k[0] == 'f')
                  .map(k => [k.slice(2), joinPath(v, leafName(k.slice(2)))]),
            to = p => {
              for (const [a, b] of mv) if (isUnder(p, a)) return rebasePath(p, a, b);
              return p;
            },
            nx = items.map(x => {
              const g = selectedKeys.has('i:' + x.id) ? v : to(x.folder);
              return g == x.folder ? x : { ...x, folder: g, up };
            });
          assertNoNameClash(nx);
          const nf = new Map([...folderMap].map(([p, o]) => [to(p), to(p) == p ? o : { ...o, up }])),
            url = siteInput.value.trim(),
            was = nf.get(v);
          if (!was || was.url != url) nf.set(v, { url, up });
          await commit(nx, {
            label: 'フォルダ「' + v + '」の' + (path ? '変更' : '作成'),
            folders: nf,
            trash: mv.length
              ? trashItems.map(d => ({ ...d, x: { ...d.x, folder: to(d.x.folder) } }))
              : undefined,
          });
          markChanged();
          query = '';
          showList(v);
          toast('フォルダを保存しました');
        }),
      },
      el(
        'label',
        {},
        'フォルダの名前',
        withClearButton(nameInput, { canRestore: true, what: 'フォルダの名前' }),
      ),
      el('label', {}, '作る場所', parentSelect),
      el(
        'label',
        {},
        'サイト（中のもの全部に使う）',
        withClearButton(siteInput, { canRestore: true, what: 'サイト' }),
      ),
      suggestButton,
      el(
        'p',
        { class: 'mut' },
        '後から追加したものにも効きます。1件ずつ別のサイトを入れたものは、そちらを優先します。',
      ),
      ...(path
        ? [el('p', { class: 'mut' }, '中身を別の場所に移すときは、一覧の「…」の「移動」を使います。')]
        : [
            el(
              'div',
              {},
              el('p', { style: 'font-weight:700' }, '入れるものを選ぶ（なしでも作れます）'),
              el(
                'p',
                { class: 'mut' },
                '「作る場所」に今あるものだけが出ます。ほかの場所のものは、作ったあとに移動できます。',
              ),
              contentsBox,
            ),
          ]),
      el(
        'div',
        { class: 'two bar' },
        el('button', { type: 'button', id: 'fno', onclick: backToList }, 'やめる'),
        el('button', { id: 'fsave', class: 'main' }, '保存'),
      ),
      ...(path ? [releaseButton, deleteButton] : []),
    ),
  );
  view = {
    kind: 'folder',
    re: () => (path && !folderMap.has(path) ? showList() : showFolderForm(path, parent)),
  };
}
