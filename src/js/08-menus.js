/* 下から出るメニュー、追加の＋、コピーの流れ。よく押すものを、親指の届く画面の下に集める */
const ICON_PATHS = {
  key: 'M10.800 13.200L19 5M16 8l2.500 2.500M4 15.500a3.700 3.700 0 1 0 7.400 0a3.700 3.700 0 1 0-7.400 0',
  folder: 'M3 6h6l2 2.500h10V19H3zM12 11.500v5M9.500 14h5',
  paste: 'M8 5H5.500v15.500h13V5H16M8 3.500h8V7H8zM9 12h6M9 16h6',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  edit: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500',
  move: 'M3 6h6l2 2.500h10V19H3zM9 14h6M12.500 11.500L15 14l-2.500 2.500',
  del: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13',
  check: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M8.500 12.500l2.500 2.500 5-5.500',
  multi: 'M4 6h10M4 12h7M4 18h5M13 19l.700-3 5.300-5.500 2.500 2.500L16 18.300z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  open: 'M9 5l7 7-7 7',
  info: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 11v5.500M12 7.800v.010',
  name: 'M11 6H3.500v12H11M15 6h5.500v12H15M13 4v16M11 4h4M11 20h4',
  plus: 'M12 5v14M5 12h14',
  grip: 'M5 9h14M5 15h14',
  more: 'M5 12h.010M12 12h.010M19 12h.010',
};
const lineIcon = (name, size = 24) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('li');
  if (name == 'more') s.classList.add('dots');
  p.setAttribute('d', ICON_PATHS[name]);
  s.append(p);
  return s;
};
/**
 * 下からメニューを出す。actions は {id, label, icon, go, danger} の並び（空の項目は飛ばす）
 * details は、上に並べて見せる [見出し, 中身]
 * 選んだ処理は、押した操作の中でそのまま呼ぶ（コピーは、押した直後でないと断られるため）
 */
function showMenu(title, sub, actions, details = []) {
  closeDialog();
  dropDialogGhost();
  document.activeElement?.blur?.();
  const openedAt = Date.now(),
    ready = () => Date.now() - openedAt > 250,
    box = $('dlg').firstElementChild,
    row = a =>
      el(
        'button',
        {
          type: 'button',
          id: a.id || '',
          class: 'mi' + (a.danger ? ' bad' : ''),
          onclick: () => {
            if (!ready()) return;
            closeDialog();
            if (session) a.go();
          },
        },
        lineIcon(a.icon),
        a.label,
      );
  box.replaceChildren(
    el('div', { class: 'mhd' }, el('b', { id: 'dmsg' }, title), ...(sub ? [el('span', {}, sub)] : [])),
    ...(details.length
      ? [
          el(
            'dl',
            { class: 'info' },
            ...details.filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]),
          ),
        ]
      : []),
    ...actions.filter(Boolean).map(row),
    el('button', { type: 'button', class: 'mcl', onclick: () => ready() && closeDialog() }, '閉じる'),
  );
  $('dlg').className = 'menu';
  $('dlg').hidden = false;
  $('dlg').onclick = e => {
    if (e.target == $('dlg') && ready()) closeDialog();
  };
}
/* 下へ払って閉じる */
{
  let from = null;
  $('dlg').addEventListener(
    'touchstart',
    e => {
      from =
        $('dlg').className == 'menu' && !$('dlg').firstElementChild.scrollTop ? e.touches[0].clientY : null;
    },
    { passive: true },
  );
  $('dlg').addEventListener(
    'touchend',
    e => {
      if (from != null && e.changedTouches[0].clientY - from > 60) closeDialog();
      from = null;
    },
    { passive: true },
  );
}
const headerButton = (id, label, icon, go) =>
  el('button', { type: 'button', id, 'aria-label': label, onclick: go }, icon ? lineIcon(icon, 26) : label);

/* 一覧の右下の＋。今いる場所に加えられる。入力の途中のものは壊さない */
$('plus').onclick = () => {
  if (currentTab == 'list' && (dirty || view.kind == 'bulk'))
    return toast('先に、今の入力を保存するか破棄してください。');
  const open = (kind, f) => () => openInTab('list', kind, f);
  showMenu('追加', currentFolder ? '「' + currentFolder + '」の中に入れます' : 'いちばん上に入れます', [
    { id: 'add', label: 'パスワードを追加', icon: 'key', go: open('edit', () => showEditForm()) },
    {
      id: 'fnew',
      label: currentFolder ? 'この中にフォルダを作る' : 'フォルダを作る',
      icon: 'folder',
      go: open('folder', () => showFolderForm(null, currentFolder || '')),
    },
    { id: 'pimp', label: 'メモからまとめて取り込む', icon: 'paste', go: () => goTab('imp') },
  ]);
};
/* 右上の「…」。今いる場所にあるもの全体への操作 */
const showPlaceMenu = f =>
  showMenu(f ? leafName(f) : 'てもと金庫', 'この場所にあるもの全体への操作', [
    { id: 'selgo', label: '選んで移動・連携・削除', icon: 'check', go: () => showSelection(f || '') },
    { id: 'bulkgo', label: 'まとめて編集', icon: 'multi', go: () => openBulkEdit(f) },
    f && {
      id: 'fed',
      label: 'フォルダ設定（名前・場所・サイトURL）',
      icon: 'gear',
      go: () => showFolderForm(f),
    },
  ]);
/* 行の「…」 */
const loginId = x => x.user || x.lid || x.mail || x.uname || x.tel;
/* 連携先で補った内容。自分に入れた項目が優先で、空の項目だけを連携先から取る。owner は、その項目の持ち主 */
function withLinked(x) {
  const value = {},
    owner = {};
  for (const y of [x, ...linkedAccounts(x)])
    for (const k in LINK_FIELDS)
      if (!value[k] && y[k]) {
        value[k] = y[k];
        owner[k] = y;
      }
  return { value, owner };
}
function showItemMenu(x, details) {
  const { value, owner } = withLinked(x),
    id = loginId(value),
    whose = y => (y == x ? '' : y.name + 'の');
  showMenu(
    x.name,
    itemSubtitle(x),
    [
      id && {
        id: 'mid',
        label: whose(owner[Object.keys(value).find(k => k != 'pw' && value[k] == id)]) + 'IDをコピー',
        icon: 'copy',
        go: () => copyLoginId(x.name, id, value.pw),
      },
      value.pw && {
        id: 'mpw',
        label: whose(owner.pw) + (owner.pw.pwn || MAIN_SECRET) + 'をコピー',
        icon: 'key',
        go: () => copyText(value.pw, owner.pw.pwn || MAIN_SECRET),
      },
      ...(x.more || []).map((m, i) => ({
        id: 'mx-' + i,
        label: m.n + 'をコピー',
        icon: 'copy',
        go: () => copyText(m.v, m.n),
      })),
      { id: 'mrn', label: '名前を変える', icon: 'name', go: () => renameRow('i:' + x.id) },
      { id: 'med', label: '編集', icon: 'edit', go: () => showEditForm(x) },
      { id: 'mv1', label: '移動', icon: 'move', go: () => showMovePicker([], [x.id], x.folder) },
      { id: 'del', label: '削除', icon: 'del', danger: 1, go: () => deleteItem(x) },
    ],
    details,
  );
}
const showFolderMenu = (p, details) =>
  showMenu(
    leafName(p),
    folderSummary(p),
    [
      { id: 'frn', label: '名前を変える', icon: 'name', go: () => renameRow('f:' + p) },
      {
        id: 'ffed',
        label: 'フォルダ設定（名前・場所・サイトURL）',
        icon: 'gear',
        go: () => showFolderForm(p),
      },
      {
        id: 'fbulk',
        label: '中をまとめて編集',
        icon: 'multi',
        go: () => {
          showList(p);
          openBulkEdit(p);
        },
      },
      { id: 'fmv', label: '移動', icon: 'move', go: () => showMovePicker([p], [], parentPath(p)) },
      {
        id: 'fwp',
        label: '中身ごと削除',
        icon: 'del',
        danger: 1,
        go: () => deleteFolderFromList(p),
      },
    ],
    details,
  );
const deleteItem = guard(async x => {
  const users = linkUsers(x).length;
  if (
    !(await confirmYes(
      '「' + x.name + '」を本当に削除しますか？',
      '「最近削除した項目」に移り、' +
        TRASH_DAYS +
        '日間は元に戻せます。' +
        (users ? '\n' + users + '件が、ログインの連携に使っています。' : ''),
    )) ||
    !session
  )
    return;
  await commit(
    items.filter(i => i.id != x.id),
    { label: '「' + x.name + '」の削除' },
  );
  markChanged();
  view.kind == 'list' ? showList() : backToList();
  reportChange('「' + shortName(x.name) + '」を削除しました');
});
/* IDをコピーしたら、次に要るパスワードのボタンを画面の下に残す。ほかのアプリに貼って戻ってきても、すぐ押せる */
async function copyLoginId(name, id, pw) {
  if (!(await copyText(id, 'ID')) || !pw || !session) return;
  showSnack({
    text: '次は「' + shortName(name) + '」のパスワード',
    buttons: [{ id: 'cpn', label: 'コピー', go: () => copyText(pw, 'パスワード') }],
    ms: 120000,
  });
}
/* 連携先と全く同じ値が入っている欄。両方にあると、連携先を直してもこちらが古いまま残る */
