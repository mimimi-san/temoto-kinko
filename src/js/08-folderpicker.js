/**
 * フォルダを選ぶ画面。下から出て、枝を開きながら選ぶ。
 * 一番上から探さなくて済むように、今の場所まで枝を開き、そこを真ん中に出す。
 * すぐ上に親、並びに同じ所のフォルダ、すぐ下に中のフォルダが見える。
 *
 * @param options.title 題名
 * @param options.current 今の場所（いちばん上は ''）
 * @param options.moving 運んでいるフォルダ。自分の中には入れられないので、選べなくする
 * @param options.extraPaths まだ保存していないフォルダ
 * @param options.confirmText 決めるボタンの文字
 * @param options.mustChange 今と同じ場所では決められないようにする
 * @param options.extraButton もう1つの決めるボタンの文字
 * @returns {path, isExtra}。やめたら null
 */
const FILTER_FROM = 8;
function pickFolder({
  title,
  current,
  moving = [],
  extraPaths = [],
  confirmText = 'ここに入れる',
  mustChange = false,
  extraButton,
}) {
  const paths = new Set(),
    addPath = path => {
      for (let p = path; p; p = parentPath(p)) paths.add(p);
    },
    opened = new Set(['']),
    openUpTo = path => {
      for (let p = path; p; p = parentPath(p)) opened.add(p);
    },
    isMoving = path => moving.some(p => isUnder(path, p));
  [...allFolders(), ...extraPaths, current].forEach(addPath);
  openUpTo(current);
  let selected = current;

  const tree = el('div', { class: 'ftree' }),
    pathText = el('span', { id: 'fpath' }),
    filter = el('input', {
      id: 'fq',
      type: 'search',
      placeholder: 'フォルダの名前で絞り込む',
      autocomplete: 'off',
      autocapitalize: 'off',
      'aria-label': 'フォルダの絞り込み',
    }),
    newName = textBox({ id: 'mname', placeholder: '例: Twitter', 'aria-label': '新しいフォルダの名前' }),
    confirmButton = el('button', { type: 'button', id: 'mgo', class: 'main' }, confirmText),
    newButton = el(
      'button',
      { type: 'button', id: 'mnew', class: 'fnewb' },
      lineIcon('folder', 22),
      'この中に新しいフォルダを作る',
    ),
    newForm = el(
      'div',
      { class: 'fnewf', hidden: true },
      withClearButton(newName, { canRestore: true, what: 'フォルダの名前' }),
      el('button', { type: 'button', id: 'mmake', class: 'main', onclick: () => makeFolder() }, '作る'),
    );

  const childrenOf = path => [...paths].filter(p => parentPath(p) == path).sort(comparePaths),
    select = path => {
      selected = path;
      opened.add(path);
      draw();
    },
    toggle = path => {
      opened.has(path) ? opened.delete(path) : opened.add(path);
      draw();
    },
    /* 1行。detail は、絞り込んだときに出す場所 */
    row = (path, depth, detail) => {
      const hasChildren = path && !detail && childrenOf(path).length,
        isOpen = opened.has(path),
        line = el(
          'div',
          { class: 'fline' + (path == selected ? ' on' : '') },
          hasChildren
            ? el(
                'button',
                {
                  type: 'button',
                  class: 'fopen' + (isOpen ? ' isopen' : ''),
                  'aria-expanded': String(isOpen),
                  'aria-label': leafName(path) + 'の中を' + (isOpen ? '閉じる' : '開く'),
                  onclick: () => toggle(path),
                },
                lineIcon('open', 20),
              )
            : el('span', { class: 'fopen' }),
          el(
            'button',
            {
              type: 'button',
              class: 'row fo' + (detail ? '' : ' single'),
              'data-p': path,
              'aria-pressed': String(path == selected),
              disabled: isMoving(path),
              onclick: () => select(path),
            },
            el('i', { 'aria-hidden': 'true' }, folderIcon()),
            el('b', {}, path ? leafName(path) : 'いちばん上'),
            ...(detail ? [el('span', {}, detail)] : []),
            ...(path == current ? [el('em', {}, '今ここ')] : []),
          ),
        );
      line.style.setProperty('--depth', depth);
      return line;
    },
    branch = (path, depth) => [
      row(path, depth),
      ...(opened.has(path) && !isMoving(path) ? childrenOf(path).flatMap(p => branch(p, depth + 1)) : []),
    ],
    found = words =>
      [...paths]
        .filter(p => matchesQuery({ name: leafName(p), yomi: folderMap.get(p)?.yomi, folder: '' }, words))
        .sort(comparePaths)
        .map(p => row(p, 0, parentPath(p) || 'いちばん上')),
    /* 新しいフォルダの名前が入っていれば、今と違う場所になるので決められる */
    updateConfirm = () => {
      const isNew = !newForm.hidden && !!newName.value.trim();
      confirmButton.disabled = mustChange && selected == current && !isNew;
    },
    draw = () => {
      const words = filter.value.trim(),
        rows = words ? found(words) : branch('', 0);
      tree.replaceChildren(...(rows.length ? rows : [mutedText('見つかりません。')]));
      pathText.textContent = selected || 'いちばん上（フォルダなし）';
      updateConfirm();
    },
    /* 選んでいる行を、枝の真ん中に出す */
    showSelected = () => {
      const line = tree.querySelector('.fline.on');
      if (line) tree.scrollTop = line.offsetTop - (tree.clientHeight - line.offsetHeight) / 2;
    },
    /* 名前を入れた新しいフォルダを枝に加える。実際に作るのは、決めたあと */
    makeFolder = () => {
      const name = normalizePath(newName.value);
      if (!name) {
        showFieldError(newName, 'フォルダの名前を入力してください。');
        return false;
      }
      const path = joinPath(selected, name);
      if (paths.has(path)) {
        const free = numberedFolder(path, p => paths.has(p));
        showFieldError(
          newName,
          placeText(parentPath(path)) + 'には、もう「' + leafName(path) + '」があります。',
          {
            label: '「' + leafName(free) + '」にする',
            go: () => {
              newName.value = name + free.slice(path.length);
              updateConfirm();
            },
          },
        );
        return false;
      }
      addPath(path);
      openUpTo(path);
      newName.value = filter.value = '';
      newForm.hidden = true;
      newButton.hidden = false;
      document.activeElement?.blur?.();
      select(path);
      showSelected();
      return true;
    },
    finish = isExtra => {
      /* 名前を入れたまま「作る」を押し忘れていたら、作ってから決める */
      if (!newForm.hidden && newName.value.trim() && !makeFolder()) return;
      closeDialog({ path: selected, isExtra });
    };
  filter.oninput = () => {
    if (!filter.value.trim()) openUpTo(selected);
    draw();
    filter.value.trim() ? (tree.scrollTop = 0) : showSelected();
  };
  filter.onkeydown = e => {
    if (e.key == 'Enter' && !e.isComposing) filter.blur();
  };
  newButton.onclick = () => {
    newButton.hidden = true;
    newForm.hidden = false;
    newName.focus({ preventScroll: true });
  };
  newName.addEventListener('input', updateConfirm);
  confirmButton.onclick = () => finish(false);

  const answer = openSheet(
    'menu fsheet',
    el('div', { class: 'mhd' }, el('b', { id: 'dmsg' }, title), pathText),
    ...(paths.size >= FILTER_FROM
      ? [
          el(
            'div',
            { class: 'ffind' },
            withClearButton(filter, { focus: false, cls: 'cx sx', what: '絞り込みの文字' }),
          ),
        ]
      : []),
    tree,
    el(
      'div',
      { class: 'ffoot' },
      newButton,
      newForm,
      ...(extraButton
        ? [el('button', { type: 'button', id: 'mall', onclick: () => finish(true) }, extraButton)]
        : []),
      el(
        'div',
        { class: 'two' },
        el('button', { type: 'button', id: 'mno', onclick: () => closeDialog() }, 'やめる'),
        confirmButton,
      ),
    ),
  );
  draw();
  showSelected();
  return answer;
}
/* 入力の画面に置く、フォルダを選ぶ欄。押すと pickFolder を開く。value が今選んでいる道のり */
function folderField(id, label, options, onChange) {
  const field = el('button', {
      type: 'button',
      id,
      class: 'ffield',
      onclick: async () => {
        const picked = await pickFolder({ ...options, current: field.value });
        if (!picked || !session || picked.path == field.value) return;
        clearFieldErrors();
        dirty = true;
        show(picked.path);
        onChange?.();
      },
    }),
    show = path => {
      field.value = path;
      field.replaceChildren(
        folderIcon(),
        el('span', {}, path || options.noneText || 'なし'),
        ...(path && !folderMap.has(path) ? [el('small', {}, '新しく作る')] : []),
        lineIcon('open', 20),
      );
      field.setAttribute('aria-label', label + ': ' + (path || options.noneText || 'なし'));
    };
  show(options.current);
  return field;
}
