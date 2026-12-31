/* 1件の追加と編集 */
/* 全部の種類の文字が入るまで作り直す。読み間違えやすい文字（0とO、1とlなど）は使わない */
function generatePassword(length, withSymbols) {
  const sets = [
      'abcdefghijkmnopqrstuvwxyz',
      'ABCDEFGHJKLMNPQRSTUVWXYZ',
      '23456789',
      ...(withSymbols ? ['!#$%&*+-=?@_'] : []),
    ],
    all = sets.join(''),
    /* 余りで選ぶときに、特定の文字だけが出やすくならないようにする */
    limit = 256 - (256 % all.length);
  for (;;) {
    let password = '';
    while (password.length < length)
      for (const byte of randomBytes(64))
        if (byte < limit && password.length < length) password += all[byte % all.length];
    if (sets.every(set => [...set].some(c => password.includes(c)))) return password;
  }
}
/* 「パスワードを自動で作る」の囲み */
function passwordGenerator(use) {
  const length = el('input', {
      id: 'len',
      type: 'range',
      min: 8,
      max: 40,
      value: 20,
      'aria-label': '文字数',
    }),
    lengthText = el('b', {}, '20文字'),
    symbols = el('input', { id: 'sym', type: 'checkbox', checked: true });
  length.oninput = () => (lengthText.textContent = length.value + '文字');
  return el(
    'details',
    { class: 'gen' },
    el('summary', { id: 'gopen' }, 'パスワードを自動で作る'),
    el('div', { class: 'chk' }, lengthText, length),
    el('label', { class: 'chk' }, symbols, '記号を入れる'),
    el(
      'button',
      {
        id: 'gen',
        type: 'button',
        class: 'wide',
        onclick: () => use(generatePassword(+length.value, symbols.checked)),
      },
      '作って入れる',
    ),
  );
}
/* 「ログインに使うアカウント」の囲み。選ぶたびに onChange(連携先の並び) を呼ぶ */
function linkChooser(item, onChange) {
  const box = el('div', { class: 'lb' });
  let ids = item ? linkIds(item) : [];
  const choose = async () => {
      const picked = await pickAccounts(
        'ログインに使うアカウントを選ぶ',
        'いくつでも選べます。',
        ids,
        new Set(item ? [item.id] : []),
      );
      if (!picked || !session) return;
      if (picked.join() != ids.join()) dirty = true;
      ids = picked;
      draw();
    },
    draw = () => {
      const linked = ids.map(itemById).filter(Boolean),
        names = linked.map(x => (x.folder ? x.folder + ' › ' : '') + x.name).join('、');
      onChange(linked);
      box.replaceChildren(
        el('p', { class: 'lbt' }, 'ログインに使うアカウント（連携）'),
        mutedText(
          linked.length
            ? names + 'の内容を使います。下の欄に入れた項目だけは、そちらが優先されます。'
            : 'YouTubeのように、Googleなど別のアカウントでログインするものは、ここで選ぶだけで使えます。',
        ),
        el(
          'button',
          { type: 'button', id: 'lsel', onclick: choose },
          linked.length ? '連携先を変える' : '連携先を選ぶ',
        ),
      );
    };
  draw();
  return { box, value: () => ids.join(',') };
}
/* 編集の欄。free は日本語も入れる欄 */
const EDIT_FIELDS = {
  name: { id: 'n', label: '名前', free: true },
  user: { id: 'u', label: 'ユーザーID' },
  mail: { id: 'em', label: 'メールアドレス' },
  pw: { id: 'p', label: 'パスワード' },
  url: { id: 'w', label: 'サイトURL' },
  memo: { id: 'm', label: 'メモ', area: true },
  yomi: { id: 'yo', label: 'よみがな（検索用）', free: true },
  uname: { id: 'un', label: 'ユーザー名', free: true },
  lid: { id: 'ld', label: 'ログインID' },
  tel: { id: 'tl', label: '電話番号' },
  ...Object.fromEntries(
    EXTRA_KEYS.map(k => [k, { id: 'x-' + k, label: EXTRA_KINDS[k].full, free: k == 'ans' }]),
  ),
};
function editField(kind, value) {
  const { id, label, free, area } = EDIT_FIELDS[kind],
    props = { id, value: value || '', 'aria-label': label },
    input = free
      ? textBox(props)
      : el(area ? 'textarea' : 'input', {
          ...props,
          autocomplete: 'off',
          autocapitalize: 'off',
          spellcheck: !!area,
        });
  if (INPUT_MODES[kind]) setKeyboard(input, kind);
  if (['pw', 'pw2', 'rec'].includes(kind)) input.classList.add('mono');
  /* 全角で打たれた英数字は、欄を離れたときに半角へ直す */
  if (HALF_KINDS.includes(kind))
    input.addEventListener('change', () => (input.value = fitValue(kind, input.value)));
  return { input, label: el('label', {}, label, withClearButton(input, { canRestore: true, what: label })) };
}
/* パスワードのほかの番号や合言葉。使うものだけを、種類から選んで足す */
function extraFields(fields) {
  const box = el('div', { class: 'xf' }),
    hidden = () => EXTRA_KEYS.filter(k => fields[k].label.hidden),
    addButton = el(
      'button',
      {
        type: 'button',
        id: 'xadd',
        onclick: () =>
          showMenu(
            '何を足しますか？',
            '1件に、それぞれ1つずつ入れられます',
            hidden().map(k => ({
              id: 'xa-' + k,
              label: EXTRA_KINDS[k].full,
              icon: EXTRA_KINDS[k].icon || 'key',
              go: () => {
                fields[k].label.hidden = false;
                addButton.hidden = !hidden().length;
                fields[k].input.focus({ preventScroll: true });
              },
            })),
          ),
      },
      lineIcon('plus', 20),
      '暗証番号・カード番号などを足す',
    );
  for (const k of EXTRA_KEYS) fields[k].label.hidden = !fields[k].input.value;
  addButton.hidden = !hidden().length;
  box.append(...EXTRA_KEYS.map(k => fields[k].label), addButton);
  return box;
}
/* ふつうは使わない文字があれば、保存の前に1回だけ確かめる。入力に戻るなら false */
async function confirmLetters(entry, item) {
  const odd = [...HALF_KINDS, 'pw'].filter(
    k => (entry[k] || '') != (item?.[k] || '') && hasOddLetters(k, entry[k] || ''),
  );
  if (!odd.length) return true;
  const canFix = odd.includes('pw') && !hasOddLetters('pw', toHalfWidth(entry.pw)),
    answer = await showDialog(
      '打ち間違いではありませんか？',
      odd.map(k => EDIT_FIELDS[k].label).join('・') +
        'に、ふつうは使わない文字（全角の文字など）が入っています。サイトで本当にこの文字を使っているなら、そのまま保存できます。',
      [
        ...(canFix ? [['パスワードを半角に直して保存', 'half', 'main']] : []),
        ['このまま保存', 'keep', canFix ? '' : 'main'],
        ['入力に戻る', null],
      ],
    );
  if (!answer || !session) return false;
  if (answer == 'half') entry.pw = toHalfWidth(entry.pw);
  return true;
}
/* 名前を変えたとき、手で付けたよみがなをどうするか尋ねる。戻り値: true | false（やめた） | 'edit'（自分で直す） */
async function confirmYomi(entry, item) {
  if (!item || entry.name == item.name || !entry.yomi || entry.yomi != item.yomi) return true;
  const answer = isManualYomi(item.name, item.yomi) ? await askYomiChange(entry.name, item.yomi) : 'auto';
  if (!answer || !session) return false;
  if (answer == 'auto') entry.yomi = '';
  return answer == 'edit' ? 'edit' : true;
}
/* 連携先と同じ内容を二重に持たないようにする。前からある重なりは、何度も尋ねない */
async function confirmLinkedCopies(entry, item) {
  const known = item ? sameAsLinked(item) : [],
    same = sameAsLinked(entry);
  if (same.every(k => known.includes(k))) return true;
  const answer = await showDialog(
    '連携先と同じ内容です',
    same.map(k => LINK_FIELDS[k]).join('・') +
      'が、連携先と同じです。こちらを空にしておくと、連携先を直すだけで両方に反映されます。',
    [
      ['同じところを空にして保存', 'clear', 'main'],
      ['両方に残して保存', 'keep'],
      ['入力に戻る', null],
    ],
  );
  if (!answer || !session) return false;
  if (answer == 'clear') Object.assign(entry, clearSameAsLinked(entry));
  return true;
}
/* 追加（item なし）と編集の画面 */
function showEditForm(item) {
  const currentPlace = item ? item.folder : currentFolder || '',
    fields = Object.fromEntries(Object.keys(EDIT_FIELDS).map(k => [k, editField(k, item?.[k])])),
    input = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.input])),
    showInheritedSite = () => {
      const site = siteOfFolder(folder.value);
      input.url.placeholder = site ? '空ならフォルダの設定: ' + site : '例: https://example.com';
    },
    folder = folderField(
      'fsel',
      'フォルダ',
      { title: '入れるフォルダ', current: currentPlace },
      showInheritedSite,
    ),
    /* 空の欄には、連携先のどれが使われるかを薄く出す */
    links = linkChooser(item, linked => {
      for (const k of Object.keys(LINK_FIELDS)) {
        const from = linked.find(x => x[k]);
        input[k].placeholder = from
          ? '空なら' + from.name + 'のもの' + (k == 'pw' ? '' : ': ' + from[k])
          : ' ';
      }
    }),
    showAutoYomi = () => {
      const { y } = predictYomi(input.name.value.trim());
      input.yomi.placeholder = y ? '空なら自動: ' + y : '例: ついったー';
    };
  input.name.addEventListener('input', showAutoYomi);
  showAutoYomi();
  showInheritedSite();

  /* たまにしか使わない欄は畳んでおく。中身があるときは開いておく */
  const moreFields = el(
      'details',
      { class: 'gen mf', open: !!item && !!(item.yomi || item.uname || item.lid || item.tel) },
      el('summary', { id: 'mf' }, 'ほかの項目（電話番号・よみがななど）'),
      fields.yomi.label,
      fields.uname.label,
      fields.lid.label,
      fields.tel.label,
    ),
    leave = () => (item ? showDetail(item.id) : backToList()),
    discard = async () => {
      if (
        dirty &&
        !(await confirmYes(
          item ? '変更を破棄しますか？' : '入力を破棄しますか？',
          item ? '元の内容に戻ります。' : '入力した内容は消えます。',
        ))
      )
        return;
      if (!session) return;
      const wasDirty = dirty;
      leave();
      if (wasDirty) toast(item ? '変更を破棄しました' : '入力を破棄しました');
    },
    readEntry = path => {
      const entry = {
        id: item?.id || crypto.randomUUID(),
        folder: path,
        links: links.value(),
        up: Date.now(),
      };
      /* パスワードとメモは、前後の空白も含めてそのまま残す */
      for (const k of FIELD_KEYS)
        entry[k] = k == 'pw' || k == 'memo' ? input[k].value : fitValue(k, input[k].value.trim());
      /* 足せる項目は、入れたものだけを残す */
      for (const k of EXTRA_KEYS) if (!entry[k]) delete entry[k];
      return entry;
    },
    save = async () => {
      const path = folder.value;
      const entry = readEntry(path);
      if (!entry.name) throw fieldError(input.name, '名前を入力してください。');
      const next = [...items.filter(x => x.id != entry.id), entry];
      if (hasNameClash(next)) {
        const taken = new Set(items.map(nameKey)),
          free = numberedName(entry.name, path, k => taken.has(k));
        throw fieldError(
          input.name,
          placeText(path) +
            'には、もう「' +
            entry.name +
            '」があります。名前か、入れるフォルダを変えてください。',
          {
            label: '「' + free + '」にする',
            go: () => {
              input.name.value = free;
              dirty = true;
              showAutoYomi();
            },
          },
        );
      }
      if (!(await confirmLetters(entry, item))) return;
      const yomi = await confirmYomi(entry, item);
      if (!yomi) return;
      if (yomi == 'edit') {
        moreFields.open = true;
        input.yomi.focus();
        return;
      }
      if (!(await confirmLinkedCopies(entry, item))) return;
      await commit(next, { label: '「' + entry.name + '」の' + (item ? '変更' : '追加') });
      markChanged();
      /* 新しく作ったら、それがある場所の一覧に戻って示す */
      if (!item) {
        query = '';
        showList(path || null);
        return reportChange('「' + shortName(entry.name) + '」を' + placeQuoted(path) + 'に追加しました', {
          action: { id: 'sgo', label: '開く', go: () => showDetail(entry.id) },
          marked: ['i:' + entry.id],
        });
      }
      if (!query && path != (currentFolder || '')) currentFolder = path || null;
      showDetail(entry.id);
      const users = linkUsers(entry).length;
      reportChange(users ? '保存しました。連携している' + users + '件にも反映されます' : '保存しました');
    };
  renderPage(
    item ? '編集' : '追加',
    leave,
    'list',
    el(
      'form',
      { noValidate: true, oninput: () => (dirty = true), onsubmit: guard(save) },
      fields.name.label,
      links.box,
      fields.user.label,
      fields.mail.label,
      fields.pw.label,
      passwordGenerator(password => {
        input.pw.value = password;
        dirty = true;
      }),
      extraFields(fields),
      fields.url.label,
      el('div', { class: 'flabel' }, el('b', {}, 'フォルダ'), folder),
      fields.memo.label,
      moreFields,
      el(
        'div',
        { class: 'two bar' },
        el(
          'button',
          { id: 'drop', type: 'button', class: 'del', onclick: discard },
          item ? '変更を破棄' : '入力を破棄',
        ),
        el('button', { id: 'save', class: 'main' }, '保存'),
      ),
    ),
  );
  view = { kind: 'edit', re: () => showEditForm(item && itemById(item.id)) };
}
