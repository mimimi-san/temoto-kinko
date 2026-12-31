/* 選択: フォルダとパスワードをまとめて移動・連携・削除する */
const selectableRow = (key, icon, name, detail, toggle) =>
  el(
    'li',
    { class: 'it' },
    el(
      'button',
      {
        type: 'button',
        class: 'row sl' + (key[0] == 'f' ? ' fo' : ''),
        role: 'checkbox',
        'data-k': key,
        onclick: toggle,
      },
      el('em', { 'aria-hidden': 'true' }),
      el('i', { 'aria-hidden': 'true' }, icon),
      el('b', {}, name),
      el('span', {}, detail),
    ),
  );
function showSelection(folder) {
  const keepPlace = holdPlace(),
    rowData = [
      ...childFolders(folder).map(p => ['f:' + p, folderIcon(), leafName(p), folderSummary(p)]),
      ...items
        .filter(x => x.folder == folder)
        .sort(compareByName)
        .map(x => ['i:' + x.id, [...x.name][0] || '?', x.name, itemSubtitle(x)]),
    ],
    keys = rowData.map(([key]) => key);
  if (!keys.length) return toast('選べるものがありません。');
  const selectedKeys = new Set(),
    selection = () => splitKeys(keys.filter(k => selectedKeys.has(k))),
    listEl = el(
      'ul',
      {},
      ...rowData.map(row =>
        selectableRow(...row, () => {
          toggleKey(selectedKeys, row[0]);
          refresh();
        }),
      ),
    ),
    rows = [...listEl.children].map(li => [li, li.firstChild, li.firstChild.dataset.k]),
    allButton = el('button', {
      type: 'button',
      id: 'sall',
      onclick: () => {
        toggleAll(selectedKeys, keys);
        refresh();
      },
    }),
    moveButton = el(
      'button',
      {
        type: 'button',
        id: 'smove',
        class: 'main',
        onclick: () => showMovePicker(selection().folders, selection().ids, folder),
      },
      '移動',
    ),
    linkButton = el(
      'button',
      { type: 'button', id: 'slink', onclick: guard(() => linkSelection(selection().ids)) },
      '連携',
    ),
    deleteButton = el(
      'button',
      {
        type: 'button',
        id: 'sdel',
        class: 'del',
        onclick: guard(async () => {
          const done = await deleteSelection(selection().folders, selection().ids);
          if (!done) return;
          showList();
          reportChange(done);
        }),
      },
      '削除',
    ),
    refresh = () => {
      const count = selectedKeys.size;
      markSelected(rows, selectedKeys);
      $('ttl').textContent = count ? count + '個を選択中' : '選択';
      allButton.textContent = toggleAllText(count);
      moveButton.disabled = deleteButton.disabled = !count;
      linkButton.disabled = !selection().ids.length;
    };
  renderPage(
    '選択',
    null,
    'list',
    ...(folder ? [breadcrumb(folder, path => showList(path || null))] : []),
    listEl,
    el('div', { class: 'bar three eq solo' }, moveButton, linkButton, deleteButton),
  );
  view = { kind: 'sel', f: folder || '', re: () => showList() };
  $('hd').append(allButton, el('button', { type: 'button', id: 'sdone', onclick: () => showList() }, '完了'));
  refresh();
  /* 一覧で見ていた位置のまま、選択に入る */
  keepPlace();
  enableDragSelect(listEl, keys, selectedKeys, refresh);
  /* 選んだ行を長押ししたら、選んだもの全部。選んでいない行なら、その1つだけを運ぶ */
  enableLift(listEl, folder || '', key =>
    selectedKeys.has(key) ? keys.filter(k => selectedKeys.has(k)) : [key],
  );
  animateChecksIn(listEl);
}
/* 選んだものに、ログインに使うアカウントをまとめて付ける */
async function linkSelection(itemIds) {
  const ids = new Set(itemIds),
    accounts = await pickAccounts(
      'ログインに使うアカウントを選ぶ',
      '選んだ' + ids.size + '件に、連携先として追加します。',
      [],
      ids,
    );
  if (!accounts?.length || !session) return;
  const up = Date.now(),
    linked = items.map(x =>
      ids.has(x.id) ? { ...x, links: [...new Set([...linkIds(x), ...accounts])].join(','), up } : x,
    ),
    copies = linked.filter(x => ids.has(x.id) && sameAsLinked(x).length).length,
    answer = copies
      ? await showDialog(
          '連携先と同じ内容があります',
          copies +
            '件に、連携先と同じIDやパスワードが入っています。空にしておくと、連携先を直すだけで全部に反映されます。',
          [
            ['同じところを空にする', 'clear', 'main'],
            ['両方に残す', 'keep'],
            ['やめる', null],
          ],
        )
      : 'keep';
  if (!answer || !session) return;
  await commit(
    linked.map(x => (answer == 'clear' && ids.has(x.id) ? clearSameAsLinked(x) : x)),
    { label: ids.size + '件の連携' },
  );
  markChanged();
  showList();
  reportChange(ids.size + '件に連携を設定しました', { marked: itemIds.map(id => 'i:' + id) });
}
/* 選んだものを、フォルダは中身ごと、確かめてから削除する。削除したら、知らせる文を返す */
async function deleteSelection(folderPaths, itemIds) {
  const ids = new Set([
      ...itemIds,
      ...items.filter(x => folderPaths.some(p => isUnder(x.folder, p))).map(x => x.id),
    ]),
    users = items.filter(x => !ids.has(x.id) && linkIds(x).some(i => ids.has(i))).length;
  if (
    !(await confirmYes(
      folderPaths.length
        ? 'フォルダ' + folderPaths.length + '個と、中のものを含む' + ids.size + '件を削除しますか？'
        : ids.size + '件を削除しますか？',
      (ids.size ? '「最近削除した項目」に移り、' + TRASH_DAYS + '日間は元に戻せます。' : '') +
        (users ? '\nほかの' + users + '件が、ログインの連携に使っています。' : ''),
    )) ||
    !session
  )
    return '';
  await commit(
    items.filter(x => !ids.has(x.id)),
    {
      label: (folderPaths.length ? 'フォルダを含む' : '') + ids.size + '件の削除',
      folders: new Map([...folderMap].filter(([p]) => !folderPaths.some(q => isUnder(p, q)))),
    },
  );
  markChanged();
  return folderPaths.length
    ? 'フォルダ' + folderPaths.length + '個を中身ごと削除しました'
    : ids.size + '件を削除しました';
}
/* 移動先を選んで移す。source は今の場所 */
async function showMovePicker(folderPaths, itemIds, source) {
  const picked = await pickFolder({
    title: folderPaths.length + itemIds.length + '個の移動先',
    current: source || '',
    moving: folderPaths,
    confirmText: 'ここに移動',
    mustChange: true,
  });
  if (picked && session) await guard(() => moveSelection(folderPaths, itemIds, picked.path, source))();
}
/* 名前が重なったときに尋ねる。残りがあれば、まとめて同じ答えにできる */
async function askNameClash(incoming, existing, clashState, remaining) {
  if (clashState.all) return clashState.all;
  const same = fieldsSignature({ ...incoming, folder: existing.folder }) == fieldsSignature(existing),
    c = el('input', { type: 'checkbox', id: 'sameall' }),
    v = await showDialog(
      same ? '全く同じものがすでにあります' : '同じ名前のものがすでにあります',
      placeName(existing.folder) +
        'に「' +
        existing.name +
        '」があります。' +
        (same ? '' : '中身は違います。上書きすると、今あるものは「最近削除した項目」に移ります。'),
      [
        ['上書きする', 'over', 'main'],
        ['番号を付けて両方残す', 'both'],
        clashState.skip ? [clashState.skip, 'skip'] : ['やめる', null],
      ],
      remaining() > 0 ? [el('label', { class: 'chk' }, c, '残りも同じようにする')] : undefined,
    );
  if (!v) return null;
  if (c.checked) clashState.all = v;
  return v;
}
/**
 * 1件を target.items に加える。同じ場所に同じ名前があれば尋ねる。
 * 戻り値: 'placed' | 'skipped' | null（やめた、またはロックされた）
 * @param target.items 加える先。上書きや連携先の付け替えで置き換わる
 * @param target.overwritten 上書きされ「最近削除した項目」に移すもの
 * @param remaining このあとに残っている、名前の重なりの数を返す関数
 * @param target.reserved 番号を付けるときに避ける、これから加える予定のもの
 */
async function placeItem(target, incoming, clashState, remaining) {
  const existing = placedByName(target).get(nameKey(incoming));
  if (!existing) {
    addPlaced(target, incoming);
    return 'placed';
  }
  const answer = await askNameClash(incoming, existing, clashState, remaining);
  if (!answer || !session) return null;
  if (answer == 'skip') return 'skipped';
  if (answer == 'both') {
    target.usedNames ??= new Set([...target.items, ...target.reserved].map(nameKey));
    incoming.name = numberedName(incoming.name, incoming.folder, k => target.usedNames.has(k));
    target.usedNames.add(nameKey(incoming));
  } else {
    const others = target.items.filter(x => x != existing);
    target.items = replaceLinkTarget(others, existing.id, incoming.id);
    target.byName = null;
    [incoming] = replaceLinkTarget([incoming], existing.id, incoming.id);
    if (fieldsSignature(existing) != fieldsSignature(incoming))
      target.overwritten.push(...toTrash([existing], incoming.up));
  }
  addPlaced(target, incoming);
  return 'placed';
}
/* 名前から引ける表。何百件もまとめて動かすとき、1件ごとに全部と比べないようにする */
function placedByName(target) {
  if (!target.byName) {
    target.byName = new Map();
    for (const x of target.items) {
      const k = nameKey(x);
      if (!target.byName.has(k)) target.byName.set(k, x);
    }
  }
  return target.byName;
}
function addPlaced(target, x) {
  const map = placedByName(target),
    k = nameKey(x);
  target.items.push(x);
  if (!map.has(k)) map.set(k, x);
}
const countClashes = (list, target) => list.filter(x => placedByName(target).has(nameKey(x))).length;

/* 移すフォルダごとの行き先を決める。同じ名前があれば尋ねる。やめたときは null */
async function planFolderMoves(folderPaths, destination, itemCount) {
  const moves = new Map();
  for (const path of folderPaths) {
    let target = joinPath(destination, leafName(path));
    if (target == path) continue;
    if (folderMap.has(target)) {
      const answer = await showDialog(
        '同じ名前のフォルダがあります',
        '移動先に「' + leafName(path) + '」があります。',
        [
          ['中身を1つにまとめる', 'merge', 'main'],
          ['番号を付けて別に残す', 'both'],
          folderPaths.length + itemCount > 1 ? ['このフォルダは移動しない', 'skip'] : ['やめる', null],
        ],
      );
      if (!answer || !session) return null;
      if (answer == 'skip') continue;
      if (answer == 'both') {
        let n = 2;
        while (folderMap.has(target + ' ' + n)) n++;
        target += ' ' + n;
      }
    }
    moves.set(path, target);
  }
  return moves;
}
/* 移したあとの、フォルダの設定。まとめるときは移動先のサイトを優先する */
function foldersAfterMove(movePath, destination, up) {
  const folders = new Map();
  for (const [path, v] of folderMap) {
    const to = movePath(path),
      merged = folders.get(to);
    if (merged) folders.set(to, folderInfo(merged.url || v.url, merged.yomi || v.yomi, up));
    else folders.set(to, to == path ? v : { ...v, up });
  }
  if (destination && !folders.has(destination)) folders.set(destination, { url: '', up });
  return folders;
}
/* 移したことを知らせ、移したものか、行き先のフォルダを枠で示す */
function reportMove(movedKeys, destination, { isNewFolder, byHand }) {
  const [onlyKey] = movedKeys,
    { folders: movedFolders, ids: movedItems } = splitKeys([onlyKey]),
    what =
      movedKeys.length == 1
        ? '「' +
          shortName(movedFolders.length ? leafName(movedFolders[0]) : itemById(movedItems[0]).name) +
          '」'
        : movedKeys.length + '個';
  if (isNewFolder)
    reportChange('フォルダ' + placeQuoted(destination) + 'を作って、' + movedKeys.length + '個を入れました', {
      action: showPlaceAction('フォルダを開く', destination, movedKeys),
      marked: ['f:' + destination],
    });
  else {
    reportChange(what + 'を' + placeQuoted(destination) + 'に移動しました', {
      action: showPlaceAction('移動先を表示', destination, movedKeys),
      /* 指で運んだときは、もうフォルダに入る動きを見せている */
      movedTo: byHand ? undefined : destination,
    });
    /* 行き先のフォルダが見えていれば、そこに入ったことを枠で示す */
    if (destination) markRows(['f:' + destination], { mayScroll: false });
  }
}
async function moveSelection(
  folderPaths,
  itemIds,
  destination,
  source,
  { isNewFolder = false, byHand = false } = {},
) {
  const up = Date.now(),
    moves = await planFolderMoves(folderPaths, destination, itemIds.length);
  if (!moves) return;
  const movePath = path => {
      for (const [from, to] of moves) if (isUnder(path, from)) return rebasePath(path, from, to);
      return path;
    },
    movedIds = new Set(itemIds),
    newFolderOf = x => (movedIds.has(x.id) ? destination : movePath(x.folder)),
    moving = items.filter(x => newFolderOf(x) != x.folder),
    planned = moving.map(x => ({ ...x, folder: newFolderOf(x), up }));

  const folders = foldersAfterMove(movePath, destination, up);

  /* 移動でサイトの設定が外れるものは、移動先に設定がなければ書き写して残す */
  if (!siteOfFolder(destination)) {
    for (const [from, to] of moves)
      if (!folders.get(to).url) folders.set(to, { ...folders.get(to), url: siteOfFolder(from), up });
    planned.forEach((x, i) => {
      if (movedIds.has(x.id)) x.url ||= siteOfFolder(moving[i].folder);
    });
  }

  const movingSet = new Set(moving),
    target = { items: items.filter(x => !movingSet.has(x)), overwritten: [], reserved: planned },
    clashState = { skip: planned.length + moves.size > 1 ? 'これは移動しない' : '' };
  const movedKeys = [...moves.values()].map(path => 'f:' + path);
  let moved = 0;
  for (let i = 0; i < planned.length; i++) {
    const remaining = () => countClashes(planned.slice(i + 1), target),
      result = await placeItem(target, planned[i], clashState, remaining);
    if (!result) return;
    if (result == 'placed') {
      moved++;
      if (movedIds.has(planned[i].id)) movedKeys.push('i:' + planned[i].id);
    } else addPlaced(target, moving[i]);
  }
  if (!moved && !moves.size) {
    showList(source || null);
    return toast('移動するものはありませんでした。');
  }

  const isSingle = moved + moves.size == 1,
    singleName = moving[0]?.name || leafName([...moves.keys()][0] || '');
  await commit(target.items, {
    label: isNewFolder
      ? 'フォルダ「' + destination + '」の作成'
      : isSingle
        ? '「' + singleName + '」の移動'
        : folderPaths.length
          ? 'フォルダを含む移動'
          : moved + '件の移動',
    folders,
    trash: [
      ...target.overwritten,
      ...trashItems.map(d => ({ ...d, x: { ...d.x, folder: movePath(d.x.folder) } })),
    ],
  });
  markChanged();
  showList(source || null);
  reportMove(movedKeys, destination, { isNewFolder, byHand });
}
