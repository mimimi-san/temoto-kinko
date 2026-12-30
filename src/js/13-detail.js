let clipboardTimer;
async function copyText(v, n) {
  try {
    await navigator.clipboard.writeText(v);
    toast(n + 'をコピーしました');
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
  const e = highlightId && [...$('view').querySelectorAll('.it')].find(x => x.dataset.id == highlightId);
  if (e) {
    const b = e.getBoundingClientRect(),
      v = scroller.getBoundingClientRect();
    if (b.top < v.top || b.bottom > v.bottom) e.scrollIntoView({ block: 'center' });
    e.classList.add('hl');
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
function passwordRow(pw, id) {
  if (!pw) return [];
  const [row] = fieldRow('パスワード', '••••••••'),
    text = row.querySelector('div'),
    show = el(
      'button',
      {
        ...(id ? { id } : {}),
        class: 'sh',
        onclick: () => {
          const on = show.textContent == '表示';
          text.textContent = on ? pw : '••••••••';
          show.textContent = on ? '隠す' : '表示';
        },
      },
      '表示',
    );
  text.className = 'mono';
  row.firstElementChild.onclick = () => copyText(pw, 'パスワード');
  row.append(show);
  return [row];
}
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
function showDetail(id, ret = backToList) {
  const x = items.find(i => i.id == id);
  if (!x) return showList();
  if (ret == backToList) highlightId = id;
  const us = linkUsers(x),
    open1 = y => accountRow(y, () => showDetail(y.id, () => showDetail(id, ret)));
  renderPage(
    x.name,
    ret,
    'list',
    el(
      'div',
      { class: 'stack' },
      ...([...x.name].length > 11 ? [el('p', { class: 'fn' }, x.name)] : []),
      ...loginRows(x, {}, 'show'),
      ...linkIds(x).map(i => {
        const y = itemById(i),
          t = trashItems.find(z => z.x.id == i);
        if (!y)
          return el(
            'section',
            { class: 'lk' },
            el('h3', {}, '連携: ログインに使うアカウント'),
            el(
              'p',
              { class: 'err' },
              t
                ? '「' + t.x.name + '」は削除されています。「最近削除した項目」から復元できます。'
                : '連携先が見つかりません。編集で選び直してください。',
            ),
          );
        return el(
          'section',
          { class: 'lk' },
          el('h3', {}, '連携: ログインに使うアカウント'),
          open1(y),
          /* 自分に入れた項目が優先。連携先の同じ項目は出さない */
          ...loginRows(y, x),
        );
      }),
      ...fieldRow('サイトURL', effectiveSite(x)),
      ...fieldRow('メモ', x.memo),
      el('p', { class: 'mut' }, 'よみがな: ' + (effectiveYomi(x) || 'なし')),
      el('p', { class: 'mut' }, x.folder ? 'フォルダ: ' + x.folder : 'フォルダには入っていません'),
      ...(us.length
        ? [
            el(
              'section',
              { class: 'lk' },
              el('h3', {}, 'このアカウントでログインするもの（' + us.length + '件）'),
              ...us.sort(compareByName).map(open1),
              el('p', { class: 'mut' }, 'ここの内容を変えると、上のもの全部に反映されます。'),
            ),
          ]
        : []),
    ),
  );
  $('hd').append(
    headerButton('edit', '編集', '', () => showEditForm(x)),
    headerButton('dm', x.name + 'のメニュー', 'more', () =>
      showMenu(x.name, placeName(x.folder), [
        { id: 'mv1', label: '移動', icon: 'move', go: () => showMovePicker([], [id], x.folder) },
        { id: 'del', label: '削除', icon: 'del', danger: 1, go: () => deleteItem(x) },
      ]),
    ),
  );
  view = { kind: 'detail', id, re: () => showDetail(id, ret) };
  showUndoSnack();
}
function generatePassword(n, sym) {
  const sets = [
      'abcdefghijkmnopqrstuvwxyz',
      'ABCDEFGHJKLMNPQRSTUVWXYZ',
      '23456789',
      ...(sym ? ['!#$%&*+-=?@_'] : []),
    ],
    all = sets.join(''),
    lim = 256 - (256 % all.length);
  for (;;) {
    let s = '';
    while (s.length < n)
      for (const b of randomBytes(64)) if (b < lim && s.length < n) s += all[b % all.length];
    if (sets.every(k => [...k].some(c => s.includes(c)))) return s;
  }
}
function showEditForm(item) {
  const mk = (id, l, v, p = {}) => {
    const o = { id, value: v || '', 'aria-label': l },
      i = p.free
        ? textBox(o)
        : el(p.area ? 'textarea' : 'input', {
            ...o,
            autocomplete: 'off',
            autocapitalize: 'off',
            spellcheck: !!p.area,
          });
    return [el('label', {}, l, withClearButton(i, { canRestore: true, what: l })), i];
  };
  const [a, n] = mk('n', '名前', item?.name, { free: 1 }),
    [by, yo] = mk('yo', 'よみがな（検索用）', item?.yomi, { free: 1 }),
    [bn, un] = mk('un', 'ユーザー名', item?.uname, { free: 1 }),
    [b, u] = mk('u', 'ユーザーID', item?.user),
    [bl, ld] = mk('ld', 'ログインID', item?.lid),
    [bm, em] = mk('em', 'メールアドレス', item?.mail),
    [bt, tl] = mk('tl', '電話番号', item?.tel),
    [c, p] = mk('p', 'パスワード', item?.pw),
    [d, w] = mk('w', 'サイトURL', item?.url),
    [e, m] = mk('m', 'メモ', item?.memo, { area: 1 });
  n.required = true;
  const yh = () => {
    const v = predictYomi(n.value.trim());
    yo.placeholder = v.y ? '空なら自動: ' + v.y : '例: ついったー';
  };
  n.addEventListener('input', yh);
  yh();
  setKeyboard(u, 'user');
  setKeyboard(ld, 'lid');
  setKeyboard(em, 'mail');
  setKeyboard(tl, 'tel');
  setKeyboard(p, 'pw');
  setKeyboard(w, 'url');
  p.classList.add('mono');
  /* 全角で打たれた英数字は、欄を離れたときに半角へ直す */
  const halfFields = [
    ['user', u, 'ユーザーID'],
    ['lid', ld, 'ログインID'],
    ['mail', em, 'メールアドレス'],
    ['tel', tl, '電話番号'],
    ['url', w, 'サイトURL'],
  ];
  for (const [k, i] of halfFields) i.addEventListener('change', () => (i.value = fitValue(k, i.value)));
  /* ふつうは使わない文字があれば、保存の前に1回だけ確かめる。入力に戻るなら false */
  const checkLetters = async () => {
    for (const [k, i] of halfFields) i.value = fitValue(k, i.value);
    const odd = [...halfFields, ['pw', p, 'パスワード']].filter(
      ([k, i]) => i.value != (item?.[k] || '') && hasOddLetters(k, i.value),
    );
    if (!odd.length) return true;
    const canFix = odd.some(([k]) => k == 'pw') && !hasOddLetters('pw', toHalfWidth(p.value)),
      v = await showDialog(
        '打ち間違いではありませんか？',
        odd.map(o => o[2]).join('・') +
          'に、ふつうは使わない文字（全角の文字など）が入っています。サイトで本当にこの文字を使っているなら、そのまま保存できます。',
        [
          ...(canFix ? [['パスワードを半角に直して保存', 'half', 'main']] : []),
          ['このまま保存', 'keep', canFix ? '' : 'main'],
          ['入力に戻る', null],
        ],
      );
    if (!v || !session) return false;
    if (v == 'half') p.value = toHalfWidth(p.value);
    return true;
  };
  let links = item ? linkIds(item) : [];
  const linkBox = el('div', { class: 'lb' }),
    renderLinks = () => {
      const a = links.map(itemById).filter(Boolean);
      /* 空の欄には、連携先のどれが使われるかを薄く出す */
      for (const [k, input] of Object.entries({ uname: un, user: u, lid: ld, mail: em, tel: tl, pw: p })) {
        const y = a.find(y => y[k]);
        input.placeholder = y ? '空なら' + y.name + 'のもの' + (k == 'pw' ? '' : ': ' + y[k]) : ' ';
      }
      linkBox.replaceChildren(
        el('p', { style: 'font-weight:700;font-size:15px' }, 'ログインに使うアカウント（連携）'),
        el(
          'p',
          { class: 'mut' },
          a.length
            ? a.map(y => (y.folder ? y.folder + ' › ' : '') + y.name).join('、') +
                'の内容を使います。下の欄に入れた項目だけは、そちらが優先されます。'
            : 'YouTubeのように、Googleなど別のアカウントでログインするものは、ここで選ぶだけで使えます。',
        ),
        el(
          'button',
          {
            type: 'button',
            id: 'lsel',
            onclick: async () => {
              const v = await pickAccounts(
                'ログインに使うアカウントを選ぶ',
                'いくつでも選べます。',
                links,
                new Set(item ? [item.id] : []),
              );
              if (!v || !session) return;
              if (v.join() != links.join()) dirty = true;
              links = v;
              renderLinks();
            },
          },
          a.length ? '連携先を変える' : '連携先を選ぶ',
        ),
      );
    };
  renderLinks();
  const now = item ? item.folder : currentFolder || '',
    nf = textBox({
      id: 'nf',
      placeholder: '例: Twitter（SNS > Twitter で中に作成）',
      hidden: true,
      'aria-label': '新しいフォルダの名前',
    }),
    pickF = () => (sel.value == '-' ? '' : sel.value == '+' ? normalizePath(nf.value) : sel.value),
    uh = () => {
      const h = siteOfFolder(pickF());
      w.placeholder = h ? '空ならフォルダの設定: ' + h : '例: https://example.com';
    },
    sel = el(
      'select',
      {
        id: 'fsel',
        onchange: () => {
          nf.hidden = sel.value != '+';
          if (!nf.hidden) {
            if (!nf.value && now) nf.value = now + ' > ';
            nf.focus();
          }
          uh();
        },
      },
      el('option', { value: '-' }, 'なし'),
      ...folderOptions(now),
      el('option', { value: '+' }, '新しいフォルダを作る…'),
    );
  const len = el('input', { id: 'len', type: 'range', min: 8, max: 40, value: 20, 'aria-label': '文字数' }),
    out = el('b', {}, '20文字'),
    sy = el('input', { id: 'sym', type: 'checkbox', checked: true }),
    go = () => {
      out.textContent = len.value + '文字';
      p.value = generatePassword(+len.value, sy.checked);
      dirty = true;
    };
  /* たまにしか使わない欄は畳んでおく。中身があるときは開いておく */
  const moreFields = el(
    'details',
    { class: 'gen mf', open: !!item && !!(item.yomi || item.uname || item.lid || item.tel) },
    el('summary', { id: 'mf' }, 'ほかの項目（電話番号・よみがななど）'),
    by,
    bn,
    bl,
    bt,
  );
  const leave = () => (item ? showDetail(item.id) : backToList());
  const dl = item ? '変更を破棄' : '入力を破棄',
    drop = el(
      'button',
      {
        id: 'drop',
        type: 'button',
        class: 'del',
        onclick: async () => {
          if (
            dirty &&
            !(await confirmYes(
              item ? '変更を破棄しますか？' : '入力を破棄しますか？',
              item ? '元の内容に戻ります。' : '入力した内容は消えます。',
            ))
          )
            return;
          if (!session) return;
          const d = dirty;
          leave();
          if (d) toast(item ? '変更を破棄しました' : '入力を破棄しました');
        },
      },
      dl,
    );
  len.oninput = () => (out.textContent = len.value + '文字');
  nf.addEventListener('input', uh);
  uh();
  renderPage(
    item ? '編集' : '追加',
    leave,
    'list',
    el(
      'form',
      {
        oninput: () => (dirty = true),
        onsubmit: guard(async () => {
          const g = pickF();
          if (sel.value == '+' && (!g || (now && g == now && nf.value.trim().endsWith('>'))))
            throw Error('新しいフォルダの名前を入力してください。');
          if (n.value.trim() && !(await checkLetters())) return;
          const o = {
            id: item?.id || crypto.randomUUID(),
            name: n.value.trim(),
            yomi: yo.value.trim(),
            uname: un.value.trim(),
            user: u.value.trim(),
            lid: ld.value.trim(),
            mail: em.value.trim(),
            tel: tl.value.trim(),
            pw: p.value,
            url: w.value.trim(),
            memo: m.value,
            folder: g,
            links: links.join(','),
            up: Date.now(),
          };
          if (!o.name) throw Error('名前を入力してください。');
          if (item && o.name != item.name && o.yomi && o.yomi == item.yomi) {
            const v = isManualYomi(item.name, item.yomi) ? await askYomiChange(o.name, item.yomi) : 'auto';
            if (!v || !session) return;
            if (v == 'edit') {
              moreFields.open = true;
              yo.focus();
              return;
            }
            if (v == 'auto') o.yomi = '';
          }
          /* 連携先と同じ内容を二重に持たないようにする。前からある重なりは、何度も尋ねない */
          const known = item ? sameAsLinked(item) : [],
            same = sameAsLinked(o);
          if (same.some(k => !known.includes(k))) {
            const v = await showDialog(
              '連携先と同じ内容です',
              same.map(k => LINK_FIELDS[k]).join('・') +
                'が、連携先と同じです。こちらを空にしておくと、連携先を直すだけで両方に反映されます。',
              [
                ['同じところを空にして保存', 'clear', 'main'],
                ['両方に残して保存', 'keep'],
                ['入力に戻る', null],
              ],
            );
            if (!v || !session) return;
            if (v == 'clear') Object.assign(o, clearSameAsLinked(o));
          }
          const nx = [...items.filter(i => i.id != o.id), o];
          assertNoNameClash(nx);
          await commit(nx, { label: '「' + o.name + '」の' + (item ? '変更' : '追加') });
          markChanged();
          if (!query && g != (currentFolder || '')) currentFolder = g || null;
          showDetail(o.id);
          {
            const n = linkUsers(o).length;
            toast(n ? '保存しました。連携している' + n + '件にも反映されます' : '保存しました');
          }
        }),
      },
      a,
      linkBox,
      b,
      bm,
      c,
      el(
        'details',
        { class: 'gen' },
        el('summary', { id: 'gopen' }, 'パスワードを自動で作る'),
        el('div', { class: 'chk' }, out, len),
        el('label', { class: 'chk' }, sy, '記号を入れる'),
        el('button', { id: 'gen', type: 'button', onclick: go }, '作って入れる'),
      ),
      d,
      el('label', {}, 'フォルダ', sel),
      withClearButton(nf, { canRestore: true, what: 'フォルダの名前' }),
      e,
      moreFields,
      el('div', { class: 'two bar' }, drop, el('button', { id: 'save', class: 'main' }, '保存')),
    ),
  );
  view = { kind: 'edit', re: () => showEditForm(item && items.find(i => i.id == item.id)) };
}
