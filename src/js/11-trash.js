const daysLeft = d => Math.max(1, Math.ceil(TRASH_DAYS - (Date.now() - d.at) / DAY_MS));
async function restoreOne(d) {
  let x = { ...d.x };
  if (x.folder && !folderMap.has(x.folder)) {
    const answer = await showDialog(
      '元のフォルダがありません',
      '「' +
        x.name +
        '」は「' +
        x.folder +
        '」に入っていましたが、今はそのフォルダがありません。どこに戻しますか？',
      [
        ['元のフォルダを作り直して戻す', 'remake', 'main'],
        ['戻す場所を選ぶ', 'pick'],
        ['やめる', null],
      ],
    );
    if (!answer || !session) return;
    if (answer == 'pick') {
      const picked = await pickFolder({ title: '戻す場所', current: '', confirmText: 'ここに戻す' });
      if (!picked || !session) return;
      x.folder = picked.path;
    }
  }
  if (await restoreEntries([[d, x]], {})) reportRestore([x]);
}
/* entries は [控え, 戻す内容] の並び。戻した件数を返す */
async function restoreEntries(entries, clashState) {
  const up = Date.now(),
    planned = entries.map(([, x]) => ({ ...x, up })),
    target = { items: [...items], overwritten: [], reserved: planned },
    restored = new Set();
  for (let i = 0; i < planned.length; i++) {
    const [record] = entries[i],
      remaining = () => countClashes(planned.slice(i + 1), target);
    if (record.site && !siteOfFolder(planned[i].folder)) planned[i].url ||= record.site;
    const result = await placeItem(target, planned[i], clashState, remaining);
    if (!result) return 0;
    if (result == 'placed') restored.add(record);
  }
  if (!restored.size) return 0;
  await commit(target.items, {
    label: restored.size == 1 ? '「' + entries[0][1].name + '」の復元' : restored.size + '件の復元',
    trash: [...target.overwritten, ...trashItems.filter(d => !restored.has(d))],
  });
  markChanged();
  return restored.size;
}
/* 復元したものが全部同じ場所なら、そこを開くボタンを出す */
function reportRestore(restored) {
  const folders = new Set(restored.map(x => itemById(x.id)?.folder ?? x.folder)),
    folder = folders.size == 1 ? [...folders][0] : '',
    keys = restored.map(x => 'i:' + x.id);
  afterTrash();
  /* 一覧に戻っていて、そこにあるものなら、開くボタンはいらない */
  const isHere = view.kind == 'list' && !folder;
  reportChange(
    restored.length == 1
      ? '「' + shortName(restored[0].name) + '」を' + placeQuoted(folder) + 'に戻しました'
      : restored.length + '件を復元しました',
    { action: isHere ? undefined : showPlaceAction('戻した場所を表示', folder, keys), marked: keys },
  );
}
/* 完全に消すときは、元に戻す用の控えからも消す */
async function purgeTrash(ds) {
  const gone = new Set(ds);
  await commit(items, { trash: trashItems.filter(t => !gone.has(t)) });
  undoStack = [];
  markChanged();
  afterTrash();
  sendRowsAway();
  toast(ds.length + '件を完全に削除しました');
}
/* 復元や完全な削除のあと。残りがあれば同じ位置のまま、一覧から開いて空になったら一覧へ */
const afterTrash = () => (trashItems.length || view.tab == 'set' ? showTrash() : showList(null));
const trashKey = d => 't:' + d.x.id + d.at;
/* 確かめてから、完全に消す */
async function confirmPurge(records) {
  const isAll = records.length == trashItems.length,
    question =
      records.length == 1
        ? '「' + records[0].x.name + '」を完全に削除しますか？'
        : records.length + (isAll ? '件すべてを' : '件を') + '完全に削除しますか？';
  if (
    (await confirmYes(question, '元に戻せなくなります。書き出したバックアップの中のものは残ります。')) &&
    session
  )
    await purgeTrash(records);
}
async function restoreMany(records) {
  if (records.length == 1) return restoreOne(records[0]);
  const isAll = records.length == trashItems.length,
    hasLostFolder = records.some(d => d.x.folder && !folderMap.has(d.x.folder));
  /* 選んだものを元の場所へ戻すだけなら、尋ねずに進める（あとから元に戻せる） */
  if (
    (isAll || hasLostFolder) &&
    !(await confirmYes(
      records.length + (isAll ? '件すべてを復元しますか？' : '件を復元しますか？'),
      hasLostFolder ? 'なくなったフォルダは作り直して、元の場所に戻します。' : '元の場所に戻します。',
      false,
    ))
  )
    return;
  if (!session) return;
  const restored = await restoreEntries(
    records.map(d => [d, d.x]),
    { skip: 'これは復元しない' },
  );
  if (restored) reportRestore(records.map(d => d.x).filter(x => itemById(x.id)));
}
/* 1件の行。toggle があれば、押して選べる */
function trashItemRow(d, toggle) {
  const { x } = d,
    inner = [
      el('i', { 'aria-hidden': 'true' }, [...x.name][0] || '?'),
      el('b', {}, x.name),
      el(
        'span',
        {},
        [x.folder || 'フォルダなし', x.user || x.lid || x.uname || x.mail || x.tel]
          .filter(Boolean)
          .join(' / '),
      ),
      el('span', {}, 'あと' + daysLeft(d) + '日で消えます'),
    ];
  return el(
    'li',
    { class: 'tr', 'data-k': trashKey(d) },
    toggle
      ? el(
          'button',
          { type: 'button', class: 'row sl', role: 'checkbox', onclick: toggle },
          el('em', { 'aria-hidden': 'true' }),
          ...inner,
        )
      : el('div', { class: 'row' }, ...inner),
    el(
      'div',
      { class: 'two' },
      el('button', { class: 'rs', onclick: guard(() => restoreOne(d)) }, '復元'),
      el('button', { class: 'del wp', onclick: guard(() => confirmPurge([d])) }, '完全に削除'),
    ),
  );
}
/* 一覧の一番下と、設定の両方から開く。戻ると、開いた元の画面に戻る */
function showTrash(tab = view.tab || 'list') {
  const keepPlace = view.kind == 'trash' ? holdPlace() : null,
    settingsY = view.kind == 'set' ? scroller.scrollTop : view.y || 0,
    records = [...trashItems].sort((a, b) => b.at - a.at),
    canSelect = records.length > 1,
    keys = records.map(trashKey),
    /* 1件だけ戻したあとも、ほかの選択は残す */
    selectedBefore = (view.kind == 'trash' && view.sel) || [],
    selectedKeys = new Set([...selectedBefore].filter(k => canSelect && keys.includes(k))),
    /* 何も選んでいなければ、全部が対象 */
    targets = () => (selectedKeys.size ? records.filter(d => selectedKeys.has(trashKey(d))) : records),
    allButton = el('button', { type: 'button', id: 'sall' }),
    restoreButton = el('button', {
      type: 'button',
      id: 'rall',
      class: 'main',
      onclick: guard(() => restoreMany(targets())),
    }),
    purgeButton = el('button', {
      type: 'button',
      id: 'wall',
      class: 'del',
      onclick: guard(() => confirmPurge(targets())),
    }),
    listEl = el(
      'ul',
      {},
      ...records.map(d =>
        trashItemRow(
          d,
          canSelect &&
            (() => {
              toggleKey(selectedKeys, trashKey(d));
              refresh();
            }),
        ),
      ),
    ),
    rows = canSelect ? [...listEl.children].map(li => [li, li.querySelector('.sl'), li.dataset.k]) : [],
    refresh = () => {
      const count = selectedKeys.size,
        what = count ? count + '件を' : 'すべて';
      markSelected(rows, selectedKeys);
      $('ttl').textContent = count ? count + '件を選択中' : '最近削除した項目';
      allButton.textContent = toggleAllText(count);
      restoreButton.textContent = what + '復元';
      purgeButton.textContent = what + '完全に削除';
    };
  allButton.onclick = () => {
    toggleAll(selectedKeys, keys);
    refresh();
  };
  const goBack = () => {
    if (tab == 'set') {
      showSettings();
      scroller.scrollTop = settingsY;
    } else {
      currentFolder = null;
      backToList();
    }
  };
  renderPage(
    '最近削除した項目',
    goBack,
    tab,
    mutedText(
      '削除してから' +
        TRASH_DAYS +
        '日たつと、自動で完全に消えます。' +
        (canSelect ? '名前を押すか、左の四角をなぞると選べます。' : ''),
    ),
    listEl,
    ...(canSelect ? [el('div', { class: 'two bar' }, restoreButton, purgeButton)] : []),
    ...(records.length ? [] : [el('p', {}, '最近削除した項目はありません。')]),
  );
  if (canSelect) {
    $('hd').append(allButton);
    enableDragSelect(listEl, keys, selectedKeys, refresh);
    refresh();
  }
  view = { kind: 'trash', tab, y: settingsY, sel: selectedKeys, re: () => showTrash(tab) };
  keepPlace?.();
}
