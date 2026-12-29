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
/* 画面の下に置く、IDとパスワードのコピー */
const copyBar = y =>
  el(
    'div',
    { class: 'bar cb' },
    ...(loginId(y) ? [el('button', { id: 'cid', onclick: () => copyLoginId(y) }, 'IDをコピー')] : []),
    ...(y.pw
      ? [
          el(
            'button',
            { id: 'cpw', class: 'main', onclick: () => copyText(y.pw, 'パスワード') },
            'パスワードをコピー',
          ),
        ]
      : []),
  );
function showDetail(id, ret = backToList) {
  const x = items.find(i => i.id == id);
  if (!x) return showList();
  if (ret == backToList) highlightId = id;
  const us = linkUsers(x),
    open1 = y => el('button', { onclick: () => showDetail(y.id, () => showDetail(id, ret)) }, '開く');
  /* 行のどこを押してもコピーできる。小さなボタンを狙わなくてよい */
  const f = (n, v, go, extra = [], body) =>
    v
      ? [
          el(
            'div',
            { class: 'f' },
            el(
              'button',
              { class: 'fc', 'aria-label': n + 'をコピー', onclick: go || (() => copyText(v, n)) },
              el('small', {}, n),
              body || el('div', {}, v),
              lineIcon('copy', 22),
            ),
            ...extra,
          ),
        ]
      : [];
  const pv = el('div', { class: 'mono' }, '••••••••'),
    sh = el(
      'button',
      {
        id: 'show',
        onclick: () => {
          const on = sh.textContent == '表示';
          pv.textContent = on ? x.pw : '••••••••';
          sh.textContent = on ? '隠す' : '表示';
        },
      },
      '表示',
    );
  /* 連携しているものは、ログインに使うアカウントのほうをコピーする */
  const main = [x, ...linkedAccounts(x)].find(y => y.pw || loginId(y));
  renderPage(
    x.name,
    ret,
    'list',
    el(
      'div',
      { class: 'stack' },
      ...([...x.name].length > 11 ? [el('p', { class: 'fn' }, x.name)] : []),
      ...f('ユーザー名', x.uname),
      ...f('ユーザーID', x.user),
      ...f('ログインID', x.lid),
      ...f('メールアドレス', x.mail),
      ...f('電話番号', x.tel),
      ...f('パスワード', x.pw, null, [sh], pv),
      ...linkIds(x).map(i => {
        const y = items.find(z => z.id == i),
          t = trashItems.find(z => z.x.id == i);
        if (!y)
          return el(
            'div',
            { class: 'lk' },
            el('small', {}, 'ログインに使うアカウント'),
            el(
              'p',
              { class: 'err' },
              t
                ? '「' + t.x.name + '」は削除されています。「最近削除した項目」から復元できます。'
                : '連携先が見つかりません。編集で選び直してください。',
            ),
          );
        const v = y.user || y.lid || y.mail || y.uname || y.tel,
          w = el('span', { class: 'mono' }, '••••••••'),
          h = el(
            'button',
            {
              onclick: () => {
                const o = h.textContent == '表示';
                w.textContent = o ? y.pw : '••••••••';
                h.textContent = o ? '隠す' : '表示';
              },
            },
            '表示',
          );
        return el(
          'div',
          { class: 'lk' },
          el('small', {}, 'ログインに使うアカウント'),
          el('div', { class: 'lh' }, el('b', {}, (y.folder ? y.folder + ' › ' : '') + y.name), open1(y)),
          ...(v
            ? [
                el(
                  'div',
                  { class: 'lr' },
                  el('span', {}, v),
                  el('button', { onclick: () => copyLoginId(y) }, 'コピー'),
                ),
              ]
            : []),
          ...(y.pw
            ? [
                el(
                  'div',
                  { class: 'lr' },
                  w,
                  h,
                  el(
                    'button',
                    { class: 'main', onclick: () => copyText(y.pw, y.name + 'のパスワード') },
                    'コピー',
                  ),
                ),
              ]
            : []),
        );
      }),
      ...f('サイト', effectiveSite(x)),
      ...f('メモ', x.memo),
      el('p', { class: 'mut' }, 'よみがな: ' + (effectiveYomi(x) || 'なし')),
      el('p', { class: 'mut' }, x.folder ? 'フォルダ: ' + x.folder : 'フォルダには入っていません'),
      ...(us.length
        ? [
            el(
              'div',
              { class: 'lk' },
              el('small', {}, 'このアカウントでログインするもの（' + us.length + '件）'),
              ...us
                .sort(compareByName)
                .map(y =>
                  el(
                    'div',
                    { class: 'lr' },
                    el('span', {}, (y.folder ? y.folder + ' › ' : '') + y.name),
                    open1(y),
                  ),
                ),
              el('p', { class: 'mut' }, 'ここの内容を変えると、上のもの全部に反映されます。'),
            ),
          ]
        : []),
    ),
    ...(main ? [copyBar(main)] : []),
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
  view = { kind: 'detail', re: () => showDetail(id, ret) };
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
    const i = el(p.area ? 'textarea' : 'input', {
      id,
      value: v || '',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: false,
    });
    return [el('label', {}, l, i), i];
  };
  const [a, n] = mk('n', '名前', item?.name),
    [by, yo] = mk('yo', 'よみがな（検索用）', item?.yomi),
    [bn, un] = mk('un', 'ユーザー名', item?.uname),
    [b, u] = mk('u', 'ユーザーID', item?.user),
    [bl, ld] = mk('ld', 'ログインID', item?.lid),
    [bm, em] = mk('em', 'メールアドレス', item?.mail),
    [bt, tl] = mk('tl', '電話番号', item?.tel),
    [c, p] = mk('p', 'パスワード', item?.pw),
    [d, w] = mk('w', 'サイト', item?.url),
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
  let links = item ? linkIds(item) : [];
  const linkBox = el('div', { class: 'lb' }),
    renderLinks = () => {
      const a = links.map(i => items.find(y => y.id == i)).filter(Boolean);
      linkBox.replaceChildren(
        el('p', { style: 'font-weight:700;font-size:15px' }, 'ログインに使うアカウント（連携）'),
        el(
          'p',
          { class: 'mut' },
          a.length
            ? a.map(y => (y.folder ? y.folder + ' › ' : '') + y.name).join('、')
            : 'Googleなど別のアカウントでログインするときに選びます。',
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
    nf = el('input', {
      id: 'nf',
      placeholder: '例: Twitter（SNS > Twitter で中に作成）',
      autocomplete: 'off',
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
    { class: 'gen mf', open: !!item && !!(item.yomi || item.uname || item.lid || item.tel || links.length) },
    el('summary', { id: 'mf' }, 'ほかの項目（連携・電話番号など）'),
    by,
    bn,
    bl,
    bt,
    linkBox,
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
      nf,
      e,
      moreFields,
      el('div', { class: 'two bar' }, drop, el('button', { id: 'save', class: 'main' }, '保存')),
    ),
  );
  view = { kind: 'edit', re: () => showEditForm(item && items.find(i => i.id == item.id)) };
}
