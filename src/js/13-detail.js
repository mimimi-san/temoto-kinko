let clipboardTimer;
async function copyText(text, name) {
  try {
    await navigator.clipboard.writeText(text);
    toast(name + 'をコピーしました');
    navigator.vibrate?.(10);
    clearTimeout(clipboardTimer);
    clipboardTimer = setTimeout(() => navigator.clipboard.writeText('').catch(() => {}), 30000);
    return true;
  } catch {
    toast('コピーできませんでした。表示して長押しでコピーしてください。');
    return false;
  }
}
const backToList = () => {
  const y = listScroll[currentFolder ?? ''] || 0;
  showList();
  scroller.scrollTop = y;
  /* さっき開いた行に色を付ける。画面の外なら、見える所まで送る */
  const row = highlightId && [...$('view').querySelectorAll('.it')].find(e => e.dataset.id == highlightId);
  if (row) {
    const r = row.getBoundingClientRect(),
      area = scroller.getBoundingClientRect();
    if (r.top < area.top || r.bottom > area.bottom) row.scrollIntoView({ block: 'center' });
    row.classList.add('hl');
  }
  highlightId = null;
};
/* 1項目の行。どこを押してもコピーできる */
const fieldRow = (label, value) =>
  value
    ? [
        el(
          'div',
          { class: 'f' },
          el(
            'button',
            { class: 'fc', 'aria-label': label + 'をコピー', onclick: () => copyText(value, label) },
            el('small', {}, label),
            el('div', {}, value),
            lineIcon('copy', 22),
          ),
        ),
      ]
    : [];
/* パスワードの行。隠しておき、「表示」で見せる */
const passwordRow = (pw, id) => secretRow('パスワード', pw, id);
/* 伏せておく行。shown は、見せるときの形（コピーするのは value のほう） */
function secretRow(label, value, id, shown = value) {
  if (!value) return [];
  const [row] = fieldRow(label, '••••••••'),
    text = row.querySelector('div'),
    show = el(
      'button',
      {
        ...(id ? { id } : {}),
        class: 'sh',
        onclick: () => {
          const on = show.textContent == '表示';
          text.textContent = on ? shown : '••••••••';
          show.textContent = on ? '隠す' : '表示';
        },
      },
      '表示',
    );
  text.className = 'mono';
  row.firstElementChild.onclick = () => copyText(value, label);
  row.append(show);
  return [row];
}
/* カード番号は、読みやすいように区切って見せる */
const readableExtra = (k, v) =>
  k == 'card' && /^\d{12,19}$/.test(v)
    ? v.length == 15
      ? v.replace(/^(\d{4})(\d{6})(\d{5})$/, '$1 $2 $3')
      : v.replace(/(\d{4})(?=\d)/g, '$1 ')
    : v;
/* パスワードのほかに足した、暗証番号やカード番号など */
const extraRows = x =>
  extrasOf(x).flatMap(k =>
    EXTRA_KINDS[k].secret
      ? secretRow(EXTRA_KINDS[k].full, x[k], '', readableExtra(k, x[k]))
      : fieldRow(EXTRA_KINDS[k].full, x[k]),
  );
/* ログインに使う項目。入力されているものだけを、いつも同じ順で出す。連携先では、skip の持つ項目を省く */
const loginRows = (x, skip = {}, showId) =>
  Object.keys(LINK_FIELDS)
    .filter(k => !skip[k])
    .flatMap(k => (k == 'pw' ? passwordRow(x.pw, showId) : fieldRow(LINK_FIELDS[k], x[k])));
/* 連携の相手を、一覧と同じ見た目の行で出す。押すと開く */
const accountRow = (y, open) =>
  el(
    'div',
    { class: 'it' },
    el(
      'button',
      { class: 'row', onclick: open },
      el('i', { 'aria-hidden': 'true' }, [...y.name][0] || '?'),
      el('b', {}, y.name),
      el('span', {}, y.folder || 'フォルダなし'),
    ),
    lineIcon('open', 22),
  );
/* 連携先1つ分の囲み。自分に入れた項目が優先なので、連携先の同じ項目は出さない */
function linkedSection(item, linkedId, open) {
  const linked = itemById(linkedId),
    deleted = trashItems.find(d => d.x.id == linkedId);
  return el(
    'section',
    { class: 'lk' },
    el('h3', {}, '連携: ログインに使うアカウント'),
    ...(linked
      ? [accountRow(linked, () => open(linked.id)), ...loginRows(linked, item)]
      : [
          el(
            'p',
            { class: 'err' },
            deleted
              ? '「' + deleted.x.name + '」は削除されています。「最近削除した項目」から復元できます。'
              : '連携先が見つかりません。編集で選び直してください。',
          ),
        ]),
  );
}
function linkUsersSection(users, open) {
  return el(
    'section',
    { class: 'lk' },
    el('h3', {}, 'このアカウントでログインするもの（' + users.length + '件）'),
    ...users.sort(compareByName).map(user => accountRow(user, () => open(user.id))),
    mutedText('ここの内容を変えると、上のもの全部に反映されます。'),
  );
}
/* 1件の画面。goBack は「戻る」を押したときの行き先 */
function showDetail(id, goBack = backToList) {
  const item = itemById(id);
  if (!item) return showList();
  if (goBack == backToList) highlightId = id;
  const users = linkUsers(item),
    /* 連携の相手を開いたときは、戻るとここに戻る */
    open = otherId => showDetail(otherId, () => showDetail(id, goBack)),
    /* 帯の題名に入りきらない長さなら、本文にも全部出す */
    isLongName = [...item.name].length > 11;
  renderPage(
    item.name,
    goBack,
    'list',
    el(
      'div',
      { class: 'stack' },
      ...(isLongName ? [el('p', { class: 'fn' }, item.name)] : []),
      ...loginRows(item, {}, 'show'),
      ...extraRows(item),
      ...linkIds(item).map(linkedId => linkedSection(item, linkedId, open)),
      ...fieldRow('サイトURL', effectiveSite(item)),
      ...fieldRow('メモ', item.memo),
      mutedText('よみがな: ' + (effectiveYomi(item) || 'なし')),
      mutedText(item.folder ? 'フォルダ: ' + item.folder : 'フォルダには入っていません'),
      ...(users.length ? [linkUsersSection(users, open)] : []),
    ),
  );
  $('hd').append(
    headerButton('edit', '編集', '', () => showEditForm(item)),
    headerButton('dm', item.name + 'のメニュー', 'more', () =>
      showMenu(item.name, placeName(item.folder), [
        { id: 'mv1', label: '移動', icon: 'move', go: () => showMovePicker([], [id], item.folder) },
        { id: 'del', label: '削除', icon: 'del', danger: 1, go: () => deleteItem(item) },
      ]),
    ),
  );
  view = { kind: 'detail', id, re: () => showDetail(id, goBack) };
  showUndoSnack();
}
