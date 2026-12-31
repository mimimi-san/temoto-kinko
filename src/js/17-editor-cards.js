/* カード1件の表示 */
const lineName = (card, line) => secretLineNames(card).get(line) || KIND_NAMES[line.k];
/* 文字を直している行 */
function lineEditor(ed, cardIndex, lineIndex) {
  const card = ed.draft.cards[cardIndex],
    line = card.lines[lineIndex],
    isMemo = line.k == 'memo',
    isFree = !INPUT_MODES[line.k],
    /* 日本語も入れる欄は、変換の候補が出るように複数行の欄を使う（textBox と同じ理由） */
    input = el(isFree ? 'textarea' : 'input', {
      id: 'eline',
      value: line.v,
      ...(isFree ? { rows: 1 } : {}),
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: isFree,
      enterKeyHint: 'done',
      'aria-label': '文字を直す',
    }),
    finish = async () => {
      if (!ed.editing) return;
      ed.editing = null;
      const value = fitValue(line.k, isMemo ? input.value.trim() : oneLine(input.value)),
        before = line.v,
        yomi = line.k == 'name' && card.lines.find(x => x.k == 'yomi'),
        keepsYomi = yomi && value && isManualYomi(before, yomi.v);
      if (value == before) return renderEditor(ed);
      applyEdit(ed, '文字の修正', () => {
        line.v = line.raw = value;
        delete line.lab;
        line.set = 1;
        if (!value) card.lines.splice(lineIndex, 1);
        resetChecks(card);
        if (value && yomi && !keepsYomi) card.lines = card.lines.filter(x => x != yomi);
      });
      if (keepsYomi) await askCardYomi(ed, card, value, yomi);
    };
  if (!isFree) input.setAttribute('autocorrect', 'off');
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key == 'Escape') {
      ed.editing = null;
      renderEditor(ed);
    } else if (e.key == 'Enter' && !isMemo) {
      e.preventDefault();
      finish();
    }
  };
  ed.finishEditing = finish;
  setKeyboard(input, line.k);
  return el(
    'div',
    { class: 'edl k-' + line.k },
    el('i', {}, lineName(card, line)),
    withClearButton(input, { canRestore: true }),
  );
}
/* 名前を変えたとき、手で付けたよみがなをどうするか尋ねる */
async function askCardYomi(ed, card, name, yomi) {
  const answer = await askYomiChange(name, yomi.v),
    /* 尋ねている間に、カードや行がなくなっていないか確かめる */
    cardIndex = ed.draft.cards.indexOf(card),
    lineIndex = cardIndex < 0 ? -1 : card.lines.indexOf(yomi);
  if (!session || !answer || answer == 'keep' || lineIndex < 0) return;
  if (answer == 'auto')
    return applyEdit(ed, 'よみがなを自動に変更', () => {
      card.lines.splice(lineIndex, 1);
      resetChecks(card);
    });
  ed.editing = [cardIndex, lineIndex];
  ed.selected = null;
  renderEditor(ed);
}
function lineRow(ed, cardIndex, lineIndex) {
  if (ed.editing?.[0] == cardIndex && ed.editing[1] == lineIndex) return lineEditor(ed, cardIndex, lineIndex);
  const line = ed.draft.cards[cardIndex].lines[lineIndex],
    isSelected = ed.selected?.[0] == cardIndex && ed.selected[1] == lineIndex;
  return el(
    'button',
    {
      class: 'ln k-' + line.k + (isSelected ? ' on' : ''),
      'aria-pressed': String(isSelected),
      onclick: () => {
        if (hasUnsavedText(ed)) return;
        closeEditorPanels(ed);
        if (!isSelected) ed.selected = [cardIndex, lineIndex];
        renderEditor(ed);
      },
    },
    el('i', {}, lineName(ed.draft.cards[cardIndex], line)),
    el('span', {}, line.v),
  );
}
/* 項目を足す欄。欄は1つのまま、種類は下のパネルのボタンで変える（欄を作り直さないので、キーボードが閉じない） */
function addField(ed, card) {
  const label = el('i', { id: 'adl' }),
    input = el('textarea', {
      id: 'adv',
      rows: 1,
      autocomplete: 'off',
      autocapitalize: 'off',
      'aria-label': '内容',
    }),
    box = el('div', { class: 'edl adf' }, label, input);
  let kind;
  const pickKind = picked => {
      kind = picked;
      const isMemo = kind == 'memo',
        isFree = !INPUT_MODES[kind];
      label.textContent = KIND_NAMES[kind];
      box.className = 'edl adf k-' + kind;
      input.placeholder = isMemo ? '内容（改行できます）' : '内容';
      input.enterKeyHint = isMemo ? 'enter' : 'done';
      setKeyboard(input, kind);
      input.spellcheck = isFree;
      input.setAttribute('autocorrect', isFree ? 'on' : 'off');
      for (const b of $('sheet').querySelectorAll('.adks button'))
        b.className = b.dataset.k == kind ? 'main' : '';
    },
    add = () => {
      const value = kind == 'memo' ? input.value.trim() : fitValue(kind, oneLine(input.value));
      if (!value) return showFieldError(input, '内容を入力してください。');
      applyEdit(ed, KIND_NAMES[kind] + 'の追加', () => {
        card.lines.push({ k: kind, v: value, raw: value, set: 1, hand: 1 });
        resetChecks(card);
      });
    };
  input.onkeydown = e => {
    if (kind != 'memo' && e.key == 'Enter' && !e.isComposing) {
      e.preventDefault();
      add();
    }
  };
  ed.addForm = {
    pickKind,
    add,
    kinds: card.fp
      ? ['url', 'yomi'].filter(k => !cardValue(card, k))
      : FIELD_KEYS.filter(k => !SINGLE_USE(k) || !card.lines.some(line => line.k == k)),
  };
  pickKind(card.fp ? ed.addForm.kinds[0] : 'memo');
  return box;
}
/* カードの下のボタン */
function cardButtons(ed, cardIndex, entry) {
  const card = ed.draft.cards[cardIndex],
    button = (cls, text, onclick) => el('button', { class: cls, onclick }, text),
    openAddField = () => {
      if (ed.addingTo == cardIndex) return $('adv').focus({ preventScroll: true });
      if (hasUnsavedText(ed)) return;
      closeEditorPanels(ed);
      ed.addingTo = cardIndex;
      renderEditor(ed);
    },
    openFolderPicker = () => {
      if (hasUnsavedText(ed)) return;
      closeEditorPanels(ed);
      renderEditor(ed);
      chooseCardFolder(ed, cardIndex);
    },
    /* まとめて編集では、保存するまで印を付けておくだけにする */
    toggleDelete = () => {
      if (hasUnsavedText(ed)) return;
      applyEdit(ed, quoted(entry.name) + 'の' + (card.del ? '削除の取りやめ' : '削除'), () => {
        ed.anchorIndex = cardIndex;
        ed.selected = ed.editing = null;
        card.del = !card.del;
      });
    },
    removeCard = () =>
      applyEdit(ed, quoted(entry.name) + 'の削除', () => {
        ed.anchorIndex = cardIndex;
        ed.selected = ed.editing = null;
        ed.draft.cards.splice(cardIndex, 1);
      });
  /* 削除の印を付けたものは、取りやめることだけができる */
  if (card.del) return el('div', { class: 'cf' }, button('del dl1', '削除をやめる', toggleDelete));
  return el(
    'div',
    { class: 'cf' },
    ...(card.fp && cardValue(card, 'url') && cardValue(card, 'yomi')
      ? []
      : [button('adb', '項目を足す', openAddField)]),
    button(
      'fob',
      card.fp ? '場所: ' + (entry.folder || 'いちばん上') : 'フォルダ: ' + (entry.folder || 'なし'),
      openFolderPicker,
    ),
    ...(card.fp
      ? []
      : [ed.isBulk ? button('del dl1', '削除', toggleDelete) : button('del dl1', '削除', removeCard)]),
  );
}
function cardHead(ed, card, entry) {
  const include = el('input', {
    type: 'checkbox',
    checked: entry.on,
    disabled: !!entry.dup,
    'aria-label': entry.name + 'を追加する',
    onchange: () => applyEdit(ed, quoted(entry.name) + 'の選択', () => (card.on = include.checked)),
  });
  return el(
    ed.isBulk ? 'div' : 'label',
    { class: 'ch' },
    ...(ed.isBulk ? [] : [include]),
    ...(card.fp ? [el('i', { class: 'fic', 'aria-hidden': 'true' }, folderIcon())] : []),
    el('b', {}, entry.name),
    el('small', { class: 'yo' }, entry.yomi || predictYomi(entry.name).y || 'よみがななし'),
    ...(ed.isBulk && entry.ch
      ? [el('small', { class: 'tagc' }, card.del ? '削除' : card.id ? '変更あり' : '新しい1件')]
      : []),
    ...(entry.folder && !card.fp ? [el('small', { class: 'tagf' }, entry.folder)] : []),
  );
}
/* 絞り込みに合うか。操作している最中のカードは、合わなくなっても隠さない */
function isCardShown(ed, cardIndex, entry, words) {
  const card = ed.draft.cards[cardIndex],
    active = [ed.selected?.[0], ed.editing?.[0], ed.addingTo, ed.anchorIndex];
  if (active.includes(cardIndex)) return true;
  if (ed.viewFilter == 'w' && !entry.warn.length) return false;
  if (ed.viewFilter == 'c' && !entry.ch) return false;
  if (ed.viewFilter == 'y' && (entry.yomi || predictYomi(entry.name).ok)) return false;
  return (
    !words ||
    normalizeText(
      [...[...BASE_KEYS, 'folder'].map(k => entry[k]), ...secretsOf(entry).flatMap(s => [s.n, s.v])].join(
        ' ',
      ),
    ).includes(words) ||
    matchesQuery(entry, ed.filterText)
  );
}
/* カード1件。前と同じ内容なら、作っておいたものを使い回す。絞り込みで隠すものは [] */
function renderCard(ed, cardIndex, entry, words) {
  if (!isCardShown(ed, cardIndex, entry, words)) return [];
  const card = ed.draft.cards[cardIndex],
    isTyping = ed.editing?.[0] == cardIndex || ed.addingTo == cardIndex,
    inheritedSite = entry.url ? '' : siteOfFolder(entry.folder),
    signature = JSON.stringify([
      card,
      cardIndex,
      inheritedSite,
      entry.on,
      entry.ch,
      entry.warn,
      entry.name,
      entry.folder,
      ed.selected?.[0] == cardIndex && ed.selected[1],
      isTyping,
    ]),
    rendered = ed.renderedCards.get(card);
  ed.visibleCards.add(card);
  if (rendered?.signature == signature && !isTyping) return [rendered.element];

  const numberThis = () => {
      if (hasUnsavedText(ed)) return;
      ed.anchorIndex = cardIndex;
      ed.selected = ed.editing = null;
      applyEdit(ed, quoted(entry.name) + 'に番号を付ける', () =>
        numberDuplicates(ed.draft.cards, evaluateCards(ed.draft.cards, ed.isBulk), ed.isBulk, card),
      );
    },
    element = el(
      'section',
      { class: 'card' + (entry.on ? '' : ' off'), card },
      cardHead(ed, card, entry),
      ...card.lines.map((_, lineIndex) => lineRow(ed, cardIndex, lineIndex)),
      ...(inheritedSite
        ? [
            el(
              'p',
              { class: 'mut fu' },
              'サイトURL: ' + inheritedSite + (card.fp ? '（上のフォルダの設定）' : '（フォルダの設定）'),
            ),
          ]
        : []),
      ...entry.warn.map(text => el('p', { class: 'err' }, text)),
      ...(entry.dup && !entry.same && !card.fp
        ? [el('button', { class: 'num1', onclick: numberThis }, '名前に番号を付ける')]
        : []),
      ...(ed.addingTo == cardIndex ? [addField(ed, card)] : []),
      cardButtons(ed, cardIndex, entry),
    );
  ed.renderedCards.set(card, { signature, element });
  return [element];
}
