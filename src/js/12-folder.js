/* 道のりの付け替え。中のフォルダごと動かす */
const rebasePath = (path, from, to) =>
  path == from
    ? to
    : path.startsWith(from + PATH_SEPARATOR)
      ? joinPath(to, path.slice(from.length + PATH_SEPARATOR.length))
      : path;
/* フォルダを1つなくしたあとの、残りのフォルダ。1つ上に同じ名前があれば、1つにまとめる */
function foldersWithout(path) {
  const folders = new Map(),
    up = Date.now();
  for (const [p, v] of folderMap) {
    if (p == path) continue;
    const target = rebasePath(p, path, parentPath(path)),
      merged = folders.get(target);
    if (target != p) {
      const other = merged || folderMap.get(target);
      folders.set(target, folderInfo(other?.url || v.url, other?.yomi || v.yomi, up));
    } else folders.set(p, merged ? folderInfo(v.url || merged.url, v.yomi || merged.yomi, v.up) : v);
  }
  return folders;
}
/* フォルダだけをなくし、中身は1つ上に出す。受け継いでいたサイトは、中のものと中のフォルダに書き写して残す */
async function releaseFolder(path) {
  if (
    !(await confirmYes(
      'フォルダ「' + leafName(path) + '」を解除しますか？',
      '中身は消えず、1つ上に残ります。',
    ))
  )
    return;
  const parent = parentPath(path),
    up = Date.now(),
    site = folderMap.get(path)?.url || '',
    lostSite = site != siteOfFolder(parent) ? site : '',
    next = items.map(x => {
      const folder = rebasePath(x.folder, path, parent);
      return folder == x.folder ? x : { ...x, folder, url: x.url || (x.folder == path ? lostSite : ''), up };
    });
  assertNoNameClash(next);
  const folders = foldersWithout(path);
  if (lostSite)
    for (const child of childFolders(path)) {
      const moved = rebasePath(child, path, parent);
      if (!folderMap.get(child).url && !folderMap.has(moved))
        folders.set(moved, { ...folders.get(moved), url: lostSite, up });
    }
  const inside = items.filter(x => isUnder(x.folder, path)).map(x => 'i:' + x.id);
  await commit(next, { label: 'フォルダ「' + path + '」の解除', folders });
  markChanged();
  showList(parent || null);
  reportChange('フォルダを解除しました。中身は' + placeQuoted(parent) + 'に残っています。', {
    marked: inside,
  });
}
/**
 * フォルダを作る、または名前・場所・サイトを変える
 * @param path 今の道のり。新しく作るときは null
 * @param target 作る（変えたあとの）道のり
 * @param info サイトURLと、手で入れたよみがな {url, yomi}
 * @param selectedKeys 新しく作るときに、中に入れるもの
 */
async function saveFolder(path, target, { url, yomi }, selectedKeys) {
  if (path && target != path && isUnder(target, path)) throw Error('フォルダを、その中には移せません。');
  if (target != path && folderMap.has(target)) throw Error('同じ場所に、同じ名前のフォルダがあります。');
  const up = Date.now(),
    { folders: selectedFolders } = splitKeys([...selectedKeys]),
    moves = path
      ? target != path
        ? [[path, target]]
        : []
      : selectedFolders.map(from => [from, joinPath(target, leafName(from))]),
    movePath = p => {
      const move = moves.find(([from]) => isUnder(p, from));
      return move ? rebasePath(p, ...move) : p;
    },
    next = items.map(x => {
      const folder = selectedKeys.has('i:' + x.id) ? target : movePath(x.folder);
      return folder == x.folder ? x : { ...x, folder, up };
    });
  assertNoNameClash(next);
  const folders = new Map([...folderMap].map(([p, v]) => [movePath(p), movePath(p) == p ? v : { ...v, up }]));
  const now = folders.get(target);
  if (now?.url != url || (now.yomi || '') != yomi) folders.set(target, folderInfo(url, yomi, up));
  await commit(next, {
    label: 'フォルダ「' + target + '」の' + (path ? '変更' : '作成'),
    folders,
    trash: moves.length
      ? trashItems.map(d => ({ ...d, x: { ...d.x, folder: movePath(d.x.folder) } }))
      : undefined,
  });
  markChanged();
  query = '';
  /* フォルダのある場所に戻って、作ったものを示す。フォルダを開いてから設定を変えたときは、その中に戻る */
  const isInside = path && currentFolder == path;
  showList(isInside ? target : parentPath(target) || null);
  reportChange('フォルダ' + placeQuoted(target) + (path ? 'の設定を変えました' : 'を作りました'), {
    action: isInside ? undefined : showPlaceAction('フォルダを開く', target, []),
    marked: isInside ? undefined : ['f:' + target],
  });
}
/* 「入れるものを選ぶ」の並び。作る場所に今あるものだけを出す。選んだものは selectedKeys に入る */
function contentsChooser(place, selectedKeys) {
  const row = (key, name, detail, isFolder) => {
      const checkbox = el('input', {
        type: 'checkbox',
        onchange: () => (checkbox.checked ? selectedKeys.add(key) : selectedKeys.delete(key)),
      });
      return el(
        'label',
        { class: 'pick' },
        checkbox,
        el('span', {}, el('b', {}, name), el('small', {}, detail)),
        ...(isFolder ? [el('i', { class: 'fic', 'aria-hidden': 'true' }, folderIcon())] : []),
      );
    },
    rows = [
      ...childFolders(place).map(p => row('f:' + p, leafName(p), folderSummary(p), true)),
      ...items
        .filter(x => x.folder == place)
        .sort(compareByName)
        .map(x => row('i:' + x.id, x.name, itemSubtitle(x))),
    ];
  return rows.length
    ? rows
    : [mutedText('この場所には、入れられるものがありません。空のフォルダを作れます。')];
}
/* フォルダを作る画面（path なし）と、フォルダ設定の画面 */
function showFolderForm(path, parent = '') {
  const selectedKeys = new Set(),
    initialParent = path ? parentPath(path) : parent,
    nameInput = textBox({
      id: 'fn',
      value: path ? leafName(path) : '',
      placeholder: '例: Twitter',
    }),
    placeLabel = path ? '置く場所' : '作る場所',
    placeField = folderField(
      'fpar',
      placeLabel,
      {
        title: placeLabel,
        current: initialParent,
        noneText: 'いちばん上',
        moving: path ? [path] : [],
        confirmText: 'ここにする',
      },
      () => {
        showSiteHints();
        if (!path) showContents();
      },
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
    yomiInput = textBox({ id: 'fyo', value: path ? folderMap.get(path)?.yomi || '' : '' }),
    showAutoYomi = () => {
      const { y } = predictYomi(leafName(normalizePath(nameInput.value)));
      yomiInput.placeholder = y ? '空なら自動: ' + y : '例: ついったー';
    },
    suggestButton = el('button', { type: 'button', id: 'fsg', hidden: true }),
    contentsBox = el('div', {}),
    /* 受け継ぐサイトを薄く出し、名前に合うサイトの候補があれば勧める */
    showSiteHints = () => {
      const inherited = siteOfFolder(placeField.value),
        suggestion = SITE_SUGGESTIONS[yomiByName.get(normalizeName(nameInput.value))];
      siteInput.placeholder = inherited ? '空なら上のフォルダの設定: ' + inherited : '例: https://x.com/';
      suggestButton.hidden = !suggestion || !!siteInput.value;
      if (suggestion) suggestButton.textContent = '候補を入れる: ' + suggestion;
      suggestButton.onclick = () => {
        siteInput.value = suggestion;
        dirty = true;
        showSiteHints();
      };
    },
    showContents = () => {
      selectedKeys.clear();
      contentsBox.replaceChildren(...contentsChooser(placeField.value, selectedKeys));
    };
  nameInput.addEventListener('input', showSiteHints);
  nameInput.addEventListener('input', showAutoYomi);
  showAutoYomi();
  siteInput.addEventListener('input', showSiteHints);
  showSiteHints();
  if (!path) showContents();
  const save = async () => {
    const name = normalizePath(nameInput.value);
    if (!name) throw fieldError(nameInput, 'フォルダの名前を入力してください。');
    const target = joinPath(placeField.value, name);
    if (target != path && folderMap.has(target)) {
      const free = numberedFolder(target, p => folderMap.has(p));
      throw fieldError(
        nameInput,
        placeText(parentPath(target)) + 'には、もう「' + leafName(target) + '」があります。',
        {
          label: '「' + leafName(free) + '」にする',
          go: () => {
            nameInput.value = name + free.slice(target.length);
            dirty = true;
            showSiteHints();
          },
        },
      );
    }
    if (path && target != path && isUnder(target, path))
      throw fieldError(nameInput, 'フォルダを、その中には移せません。');
    let yomi = yomiInput.value.trim();
    const oldYomi = path ? folderMap.get(path)?.yomi || '' : '';
    /* 名前だけ変えて、手で付けたよみがながそのままなら、どうするか尋ねる */
    if (path && yomi && yomi == oldYomi && leafName(target) != leafName(path)) {
      const answer = await askYomiChange(leafName(target), yomi);
      if (!answer || !session) return;
      if (answer == 'auto') yomi = '';
      if (answer == 'edit') return yomiInput.focus();
    }
    await saveFolder(path, target, { url: fitValue('url', siteInput.value.trim()), yomi }, selectedKeys);
  };
  const deleteWithContents = async () => {
    const done = await deleteSelection([path], []);
    if (!done) return;
    currentFolder = parentPath(path) || null;
    backToList();
    reportChange(done);
  };
  renderPage(
    path ? 'フォルダ設定' : 'フォルダを作る',
    backToList,
    'list',
    el(
      'form',
      { noValidate: true, oninput: () => (dirty = true), onsubmit: guard(save) },
      el(
        'label',
        {},
        'フォルダの名前',
        withClearButton(nameInput, { canRestore: true, what: 'フォルダの名前' }),
      ),
      el(
        'label',
        {},
        'よみがな（検索と並び順に使う）',
        withClearButton(yomiInput, { canRestore: true, what: 'よみがな' }),
      ),
      el('div', { class: 'flabel' }, el('b', {}, placeLabel), placeField),
      el(
        'label',
        {},
        'サイトURL（中のもの全部に使う）',
        withClearButton(siteInput, { canRestore: true, what: 'サイトURL' }),
      ),
      suggestButton,
      mutedText('後から追加したものにも効きます。1件ずつ別のサイトURLを入れたものは、そちらを優先します。'),
      ...(path
        ? [
            mutedText('中身を別の場所に移すときは、一覧の「…」の「移動」を使います。'),
            el(
              'button',
              { id: 'fdel', type: 'button', class: 'del', onclick: guard(() => releaseFolder(path)) },
              'フォルダだけ解除（中身は残す）',
            ),
            el(
              'button',
              { id: 'fwipe', type: 'button', class: 'del', onclick: guard(deleteWithContents) },
              'フォルダを中身ごと削除',
            ),
          ]
        : [
            el(
              'div',
              { class: 'fcon' },
              el('p', { class: 'lbt' }, '入れるものを選ぶ（なしでも作れます）'),
              mutedText(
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
    ),
  );
  view = {
    kind: 'folder',
    re: () => (path && !folderMap.has(path) ? showList() : showFolderForm(path, parent)),
  };
}
