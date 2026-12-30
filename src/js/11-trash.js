const daysLeft = d => Math.max(1, Math.ceil(TRASH_DAYS - (Date.now() - d.at) / DAY_MS));
async function restoreOne(d) {
  let x = { ...d.x };
  if (x.folder && !folderMap.has(x.folder)) {
    const sel = el(
        'select',
        { id: 'rsel', 'aria-label': '戻す場所' },
        el('option', { value: '' }, 'フォルダなし'),
        ...folderOptions(''),
      ),
      v = await showDialog(
        '元のフォルダがありません',
        '「' +
          x.name +
          '」は「' +
          x.folder +
          '」に入っていましたが、今はそのフォルダがありません。どこに戻しますか？',
        [
          ['選んだ場所に戻す', () => ({ to: sel.value }), 'main'],
          ['元のフォルダを作り直して戻す', { to: x.folder }],
          ['やめる', null],
        ],
        [el('label', {}, '戻す場所', sel)],
      );
    if (!v || !session) return;
    x.folder = v.to;
  }
  const res = await restoreEntries([[d, x]], {});
  if (!res) return;
  showTrash();
  toast((x.folder ? '「' + x.folder + '」' : '一覧') + 'に復元しました');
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
/* 完全に消すときは、元に戻す用の控えからも消す */
async function purgeTrash(ds) {
  const gone = new Set(ds);
  await commit(items, { trash: trashItems.filter(t => !gone.has(t)) });
  undoStack = [];
  markChanged();
  afterTrash();
  toast(ds.length + '件を完全に削除しました');
}
/* 復元や完全な削除のあと。残りがあれば同じ位置のまま、一覧から開いて空になったら一覧へ */
const afterTrash = () => (trashItems.length || view.tab == 'set' ? showTrash() : showList(null));
/* 一覧の一番下と、設定の両方から開く。戻ると、開いた元の画面に戻る */
function showTrash(tab = view.tab || 'list') {
  const hold = view.kind == 'trash' ? holdPlace() : null,
    settingsY = view.kind == 'set' ? scroller.scrollTop : view.y || 0;
  const a = [...trashItems].sort((x, y) => y.at - x.at),
    many = a.length > 1,
    keyOf = d => 't:' + d.x.id + d.at,
    keys = a.map(keyOf),
    /* 1件だけ戻したあとも、ほかの選択は残す */
    selectedKeys = new Set(
      [...((view.kind == 'trash' && view.sel) || [])].filter(k => many && keys.includes(k)),
    ),
    listEl = el('ul'),
    allButton = el('button', { type: 'button', id: 'sall' }),
    restoreButton = el('button', { type: 'button', id: 'rall', class: 'main' }),
    purgeButton = el('button', { type: 'button', id: 'wall', class: 'del' }),
    /* 何も選んでいなければ、全部が対象 */
    targets = () => (selectedKeys.size ? a.filter(d => selectedKeys.has(keyOf(d))) : a),
    refresh = () => {
      const n = selectedKeys.size,
        what = n ? n + '件を' : 'すべて';
      markSelected(rows, selectedKeys);
      $('ttl').textContent = n ? n + '件を選択中' : '最近削除した項目';
      allButton.textContent = n == a.length ? '全部外す' : '全部選ぶ';
      restoreButton.textContent = what + '復元';
      purgeButton.textContent = what + '完全に削除';
    };
  allButton.onclick = () => {
    const off = selectedKeys.size == a.length;
    selectedKeys.clear();
    if (!off) keys.forEach(k => selectedKeys.add(k));
    refresh();
  };
  restoreButton.onclick = guard(async () => {
    const ds = targets(),
      all = ds.length == a.length;
    if (ds.length == 1) return restoreOne(ds[0]);
    const lost = ds.some(d => d.x.folder && !folderMap.has(d.x.folder));
    /* 選んだものを元の場所へ戻すだけなら、尋ねずに進める（あとから元に戻せる） */
    if (
      (all || lost) &&
      !(await confirmYes(
        ds.length + (all ? '件すべてを復元しますか？' : '件を復元しますか？'),
        lost ? 'なくなったフォルダは作り直して、元の場所に戻します。' : '元の場所に戻します。',
        false,
      ))
    )
      return;
    if (!session) return;
    const n = await restoreEntries(
      ds.map(d => [d, d.x]),
      { skip: 'これは復元しない' },
    );
    if (!n) return;
    afterTrash();
    toast(n + '件を復元しました');
  });
  purgeButton.onclick = guard(async () => {
    const ds = targets();
    if (
      (await confirmYes(
        ds.length == 1
          ? '「' + ds[0].x.name + '」を完全に削除しますか？'
          : ds.length + (ds.length == a.length ? '件すべてを' : '件を') + '完全に削除しますか？',
        '元に戻せなくなります。書き出したバックアップの中のものは残ります。',
      )) &&
      session
    )
      await purgeTrash(ds);
  });
  const nameRow = d => {
    const inner = [
      el('i', { 'aria-hidden': 'true' }, [...d.x.name][0] || '?'),
      el('b', {}, d.x.name),
      el(
        'span',
        {},
        [d.x.folder || 'フォルダなし', d.x.user || d.x.lid || d.x.uname || d.x.mail || d.x.tel]
          .filter(Boolean)
          .join(' / '),
      ),
      el('span', {}, 'あと' + daysLeft(d) + '日で消えます'),
    ];
    if (!many) return el('div', { class: 'row' }, ...inner);
    return el(
      'button',
      {
        type: 'button',
        class: 'row sl',
        role: 'checkbox',
        onclick: () => {
          const k = keyOf(d);
          selectedKeys.has(k) ? selectedKeys.delete(k) : selectedKeys.add(k);
          refresh();
        },
      },
      el('em', { 'aria-hidden': 'true' }),
      ...inner,
    );
  };
  listEl.append(
    ...a.map(d =>
      el(
        'li',
        { class: 'tr', 'data-k': keyOf(d) },
        nameRow(d),
        el(
          'div',
          { class: 'two' },
          el('button', { class: 'rs', onclick: guard(() => restoreOne(d)) }, '復元'),
          el(
            'button',
            {
              class: 'del wp',
              onclick: guard(async () => {
                if (
                  (await confirmYes(
                    '「' + d.x.name + '」を完全に削除しますか？',
                    '元に戻せなくなります。書き出したバックアップの中のものは残ります。',
                  )) &&
                  session
                )
                  await purgeTrash([d]);
              }),
            },
            '完全に削除',
          ),
        ),
      ),
    ),
  );
  const rows = many ? [...listEl.children].map(li => [li, li.querySelector('.sl'), li.dataset.k]) : [];
  renderPage(
    '最近削除した項目',
    tab == 'set'
      ? () => {
          showSettings();
          scroller.scrollTop = settingsY;
        }
      : () => {
          currentFolder = null;
          backToList();
        },
    tab,
    el(
      'p',
      { class: 'mut' },
      '削除してから' +
        TRASH_DAYS +
        '日たつと、自動で完全に消えます。' +
        (many ? '名前を押すか、左の四角をなぞると選べます。' : ''),
    ),
    listEl,
    ...(many ? [el('div', { class: 'two bar' }, restoreButton, purgeButton)] : []),
    ...(a.length ? [] : [el('p', {}, '最近削除した項目はありません。')]),
  );
  if (many) {
    $('hd').append(allButton);
    enableDragSelect(listEl, keys, selectedKeys, refresh);
    refresh();
  }
  view = { kind: 'trash', tab, y: settingsY, sel: selectedKeys, re: () => showTrash(tab) };
  hold?.();
}
