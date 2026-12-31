/* カードの編集の画面全体と、保存 */
/* まとめて編集の「保存」。count は {changed, deleted} */
async function saveBulkChanges(ed, result, count) {
  const bad = result.entries.filter(e => e.bad).length;
  if (bad) {
    const answer = await showDialog(
      '直すところが' + bad + '件あります',
      '名前が重なっているか、空になっています。直すと保存できます。',
      [
        ['直すところだけ表示', 'show', 'main'],
        ['閉じる', null],
      ],
    );
    if (answer && session && ed.host.isConnected) ed.showOnlyBad();
    return;
  }
  if (
    count.deleted &&
    !(await confirmYes(
      count.deleted + '件を本当に削除しますか？',
      'ほかの変更と一緒に保存します。削除したものは「最近削除した項目」に移り、' +
        TRASH_DAYS +
        '日間は元に戻せます。',
    ))
  )
    return;
  const total = count.changed + count.deleted,
    change = bulkChange(ed.draft.cards, result);
  const before = new Set(items);
  await commit(change.items, {
    label: 'まとめて編集（' + total + '件）',
    folders: change.folders,
    trash: change.trash,
  });
  markChanged();
  bulkDraft = null;
  saveBulkDraft();
  query = '';
  showList(change.movePath(ed.draft.scope) || null);
  reportChange(total + '件の変更を保存しました', {
    marked: items.filter(x => !before.has(x)).map(x => 'i:' + x.id),
  });
}
/* 取り込みの「追加する」。チェックのないものは下書きに残し、すでに同じものがあるカードは捨てる */
async function addCheckedCards(ed, entries) {
  const up = Date.now(),
    added = entries.filter(e => e.on),
    skipped = entries.filter(e => e.same).length,
    draftBefore = { text: importDraft.text, cards: JSON.parse(JSON.stringify(ed.draft.cards)) },
    rest = ed.draft.cards.filter((_, i) => !entries[i].on && !entries[i].same);
  /* 貼り付けた文章にはパスワードが入っているので、コピーした内容を消しておく */
  if (importDraft.pasted) navigator.clipboard?.writeText('').catch(() => {});
  const newItems = added.map(e => entryToItem(e, up));
  await commit([...items, ...newItems], {
    label: added.length + '件の取り込み',
    undoDraft: draftBefore,
  });
  markChanged();
  ed.draft.cards.forEach((card, i) => (card.on = entries[i].dup ? null : false));
  importDraft = rest.length ? { text: '', cards: rest } : null;
  saveImportDraft();
  query = '';
  view.old = true;
  returnToList(null);
  reportChange(
    added.length +
      '件を追加しました' +
      (skipped ? '。同じもの' + skipped + '件は省きました' : '') +
      (rest.length ? '。残り' + rest.length + '件は「取り込み」にあります' : ''),
    { marked: newItems.map(x => 'i:' + x.id) },
  );
}
/* 件数の説明と、下の「保存」ボタン（まとめて編集） */
function renderBulkSummary(ed, result) {
  const { entries } = result,
    cards = ed.draft.cards,
    changed = cards.filter((card, i) => entries[i].ch && !card.del).length,
    deleted = cards.filter(card => card.del && card.id).length,
    warned = entries.filter(e => e.warn.length).length;
  ed.summary.textContent =
    (ed.visibleCards.size < entries.length
      ? entries.length + '件のうち' + ed.visibleCards.size + '件を表示中。'
      : entries.length + '件あります。') +
    (changed || deleted ? '変更' + changed + '件、削除' + deleted + '件。' : 'まだ変更はありません。') +
    (warned ? '確認してほしいものが' + warned + '件あります。' : '');
  ed.submitButton.textContent = deleted
    ? (changed ? '変更' + changed + '件と' : '') + '削除' + deleted + '件を保存'
    : changed + '件の変更を保存';
  ed.submitButton.disabled = !(changed + deleted);
  ed.submitButton.onclick = guard(() => saveBulkChanges(ed, result, { changed, deleted }));
  ed.leaveButton.textContent = changed + deleted ? '変更を破棄して終わる' : 'まとめて編集を終わる';
  ed.leaveButton.className = changed + deleted ? 'del' : '';
  /* 「直すところだけ表示」で全部直し終えたら、何も出ていない画面にせず、全部の表示に戻す */
  if (ed.fixingOnly && !warned) {
    ed.fixingOnly = false;
    queueMicrotask(() => {
      ed.showFiltered('');
      toast('全部直りました。保存できます。');
    });
  }
}
/* 件数の説明と、下の「追加する」ボタン（取り込み） */
function renderImportSummary(ed, { entries }) {
  const checked = entries.filter(e => e.on).length,
    unchecked = entries.length - checked,
    warned = entries.filter(e => e.warn.length).length;
  ed.summary.textContent = entries.length
    ? entries.length +
      '件あります。' +
      (warned ? '確認してほしいものが' + warned + '件あります。' : 'このまま追加できます。')
    : '残っているものはありません。';
  ed.submitButton.textContent = checked + '件を追加する';
  ed.submitButton.disabled = !checked;
  ed.submitButton.onclick = guard(() => addCheckedCards(ed, entries));
  ed.startOverButton.hidden = !!entries.length;
  ed.deleteUncheckedButton.hidden = !unchecked;
  ed.deleteUncheckedButton.textContent = 'チェックのない' + unchecked + '件を削除';
  ed.deleteUncheckedButton.onclick = () => {
    applyEdit(ed, 'チェックのない' + unchecked + '件の削除', () => {
      ed.selected = ed.editing = null;
      ed.anchorIndex = -1;
      ed.draft.cards = ed.draft.cards.filter((_, i) => entries[i].on);
    });
    toast(unchecked + '件を削除しました。「元に戻す」で戻せます。');
  };
}
/* 今の状態で画面を作り直す。操作していたカードは、画面の同じ高さに残す */
function renderEditor(ed) {
  stopGlide(true);
  const startY = scroller.scrollTop,
    focused = document.activeElement;
  if (isTextField(focused) && ed.host.contains(focused)) focused.blur();
  if (ed.wasTyping) fitToKeyboard();

  ed.anchorIndex = ed.selected?.[0] ?? ed.editing?.[0] ?? ed.addingTo ?? ed.anchorIndex;
  const anchor = ed.draft.cards[ed.anchorIndex],
    anchorTop = () =>
      (cardElement(ed, anchor) || ed.host.children[ed.anchorIndex])?.getBoundingClientRect().top,
    topBefore = anchorTop(),
    result = evaluateCards(ed.draft.cards, ed.isBulk),
    words = normalizeText(ed.filterText.trim());
  ed.visibleCards = new Set();
  replaceChanged(
    ed.host,
    result.entries.flatMap((entry, i) => renderCard(ed, i, entry, words)),
  );
  const moved = (anchorTop() ?? NaN) - topBefore || 0,
    goal = startY + moved;
  if (moved) scroller.scrollTop += moved;

  ed.isBulk ? renderBulkSummary(ed, result) : renderImportSummary(ed, result);
  const duplicates = result.entries.filter((e, i) => e.dup && !e.same && !ed.draft.cards[i].fp).length;
  ed.numberButton.hidden = !duplicates;
  ed.numberButton.onclick = () => {
    let numbered = 0;
    applyEdit(ed, '同じ名前に番号を付ける', () => {
      numbered = numberDuplicates(ed.draft.cards, result, ed.isBulk);
    });
    toast(numbered + '件の名前に番号を付けました。「元に戻す」で戻せます。');
  };

  renderPanel(ed);
  const selectedRow = ed.host.querySelector('.on');
  if (selectedRow) glideToElement(selectedRow, 48, 16);
  const isTyping = !!ed.editing || ed.addingTo != null;
  if (ed.wasTyping && !isTyping) keepScrollAfterTyping(ed, goal);
  ed.wasTyping = isTyping;
  if (!isTyping) return;
  const input = $(ed.editing ? 'eline' : 'adv');
  if (input.tagName == 'TEXTAREA') autoGrow(input);
  input.focus({ preventScroll: true });
}
/* 入力が終わってキーボードが閉じると、下のほうでは見ていた場所がずれる。足りない分の余白を足して防ぐ */
function keepScrollAfterTyping(ed, goal) {
  if (scroller.scrollTop >= goal - 1) return;
  const missing = goal - (scroller.scrollHeight - scroller.clientHeight) + 4;
  if (!bottomPad) {
    bottomPad = el('div', { 'aria-hidden': 'true' });
    ed.bar.before(bottomPad);
  }
  bottomPad.style.height = bottomPad.offsetHeight + Math.max(0, missing) + 'px';
  scroller.scrollTop = goal;
}
/* 絞り込みを変えたら、開いているものを閉じて作り直す */
function filterCards(ed, filter) {
  Object.assign(ed, filter);
  closeEditorPanels(ed);
  ed.anchorIndex = -1;
  renderEditor(ed);
}
function showBulkEditor(ed) {
  const endEditing = () => {
      bulkDraft = null;
      saveBulkDraft();
    },
    hasChanges = () => ed.draft.cards.some(isCardAltered),
    search = el('input', {
      id: 'bq',
      type: 'search',
      placeholder: '名前・ID・メモなどで絞り込む',
      autocomplete: 'off',
      autocapitalize: 'off',
      'aria-label': '絞り込み',
      oninput: () => filterCards(ed, { filterText: search.value }),
    }),
    filter = el(
      'select',
      {
        id: 'bv',
        'aria-label': '表示するもの',
        onchange: () => filterCards(ed, { viewFilter: filter.value }),
      },
      el('option', { value: '' }, 'すべて表示'),
      el('option', { value: 'w' }, '確認が必要なものだけ'),
      el('option', { value: 'c' }, '変更したものだけ'),
      el('option', { value: 'y' }, 'よみがなを自動で付けきれなかったもの'),
    );
  ed.showFiltered = kind => {
    search.value = '';
    filter.value = kind;
    filterCards(ed, { filterText: '', viewFilter: kind });
  };
  ed.showOnlyBad = () => {
    ed.fixingOnly = true;
    ed.showFiltered('w');
    scroller.scrollTop = 0;
  };
  ed.leaveButton = el('button', {
    id: 'bdrop',
    onclick: async () => {
      const wasChanged = hasChanges();
      if (
        wasChanged &&
        !(await confirmYes('変更を全部破棄しますか？', 'まとめて編集で直した内容は消え、元のまま戻ります。'))
      )
        return;
      if (!session) return;
      endEditing();
      showList();
      if (wasChanged) toast('変更を破棄しました');
    },
  });
  renderPage(
    'まとめて編集',
    () => {
      if (!hasChanges()) endEditing();
      showList();
    },
    'list',
    el(
      'div',
      { class: 'stack' },
      ed.summary,
      mutedText(
        (ed.draft.scope ? '「' + ed.draft.scope + '」' : 'いちばん上') +
          'にあるフォルダとパスワードだけを直せます。フォルダの中のものは、そのフォルダを開いてから「まとめて編集」を押してください。「保存」を押すまで、元の内容は変わりません。',
      ),
      withClearButton(search, { focus: false, cls: 'cx sx', what: '検索の文字' }),
      filter,
      ed.numberButton,
      ed.leaveButton,
      ed.host,
      ed.bar,
    ),
  );
  view = { kind: 'bulk', re: () => (bulkDraft ? openBulkEdit(bulkDraft.scope) : showList()) };
}
/* 空の行がない文章を、決まった行数ごとに区切り直す */
async function recutByLines(ed, linesPerCard) {
  const isTouched = ed.draft.cards.some(card => card.lines.some(line => line.hand));
  if (
    isTouched &&
    !(await confirmYes(
      '行数で区切り直しますか？',
      '手で直した分も変わります。「元に戻す」で戻せます。',
      false,
    ))
  )
    return;
  if (!session) return;
  applyEdit(ed, '行数で区切り直す', () => {
    const lines = ed.draft.cards.flatMap(card => card.lines.filter(l => !l.auto).map(l => l.raw)),
      blocks = [];
    for (let i = 0; i < lines.length; i += linesPerCard)
      blocks.push(lines.slice(i, i + linesPerCard).join('\n'));
    ed.draft.cards = parseCards(blocks.join('\n\n'));
    ed.selected = null;
  });
}
function showImportEditor(ed) {
  const linesPerCard = el(
      'select',
      { id: 'num', 'aria-label': '1件の行数' },
      ...[2, 3, 4, 5, 6].map(n => el('option', { value: n, selected: n == 3 }, n + '行ごと')),
    ),
    onlyWarned = el('input', {
      id: 'only',
      type: 'checkbox',
      onchange: () => filterCards(ed, { viewFilter: onlyWarned.checked ? 'w' : '' }),
    }),
    restart = async () => {
      if (!(await confirmYes('貼り付けからやり直しますか？', '整えた内容は消えます。')) || !session) return;
      importDraft = importDraft.text ? { text: importDraft.text, cards: null } : null;
      saveImportDraft();
      showImport();
    };
  renderPage(
    '整える',
    null,
    'imp',
    el(
      'div',
      { class: 'stack' },
      ed.summary,
      mutedText(
        '種類が違う行を押して、下から選び直します。1件の途中に別のサービスが混ざっていたら、その行を押して「ここから別の1件」を選びます。間違えても「元に戻す」で戻せます。途中でやめても、続きから再開できます。',
      ),
      el(
        'details',
        { class: 'gen' },
        el('summary', { id: 'bulk' }, 'まとめて直す'),
        el('label', { class: 'chk' }, onlyWarned, '確認が必要なものだけ表示'),
        el('p', {}, '空の行がなく、1件の行数が決まっている文章は、行数で区切れます。'),
        el(
          'div',
          { class: 'two' },
          linesPerCard,
          el('button', { id: 'numgo', onclick: () => recutByLines(ed, +linesPerCard.value) }, '区切り直す'),
        ),
        el('button', { id: 'redo', class: 'del', onclick: restart }, '貼り付けからやり直す'),
      ),
      ed.numberButton,
      ed.deleteUncheckedButton,
      ed.startOverButton,
      ed.host,
      ed.bar,
    ),
  );
  view = { kind: 'tidy', re: showImport };
}
/* isBulk なら登録済みのまとめて編集、なければ取り込みの「整える」 */
function showCardEditor(isBulk = false) {
  $('toast').hidden = true;
  const ed = createEditor(isBulk);
  isBulk ? showBulkEditor(ed) : showImportEditor(ed);
  renderEditor(ed);
}
