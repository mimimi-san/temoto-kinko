/* カードの編集で、画面の下に出るパネル */
/* 押しても入力欄の選択が外れないようにする。外れるとキーボードが閉じてしまう */
const keepFocus = button => {
  button.onmousedown = button.onpointerdown = e => e.preventDefault();
  return button;
};
const panelHead = (ed, title, close) =>
  el(
    'div',
    { class: 'st' },
    ...(title ? [el('b', {}, title), ...undoButtons(ed)] : [...undoButtons(ed), el('b', {})]),
    close,
  );
/* ふだん使わない種類は畳んでおく。全部並べると、パネルが大きくなって選んだ行が隠れる */
const moreKindsButton = ed =>
  keepFocus(
    el(
      'button',
      {
        type: 'button',
        id: 'kmore',
        onclick: () => {
          ed.showsExtraKinds = true;
          const box = $('kmore').parentElement;
          if (ed.addingTo == null) return renderEditor(ed);
          for (const b of box.querySelectorAll('[hidden]')) b.hidden = false;
          $('kmore').remove();
        },
      },
      'ほかの種類',
    ),
  );
/* 項目を足すとき */
function addPanel(ed) {
  const { kinds, pickKind, add } = ed.addForm,
    first = kinds.includes('memo') ? 'memo' : kinds[0];
  return [
    el(
      'div',
      { class: 'kinds adks' },
      ...kinds.map(k =>
        keepFocus(
          el(
            'button',
            {
              type: 'button',
              class: k == first ? 'main' : '',
              'data-k': k,
              hidden: !ed.showsExtraKinds && EXTRA_KEYS.includes(k),
              onclick: () => pickKind(k),
            },
            KIND_NAMES[k],
          ),
        ),
      ),
      ...(ed.showsExtraKinds || !kinds.some(k => EXTRA_KEYS.includes(k)) ? [] : [moreKindsButton(ed)]),
    ),
    el(
      'div',
      { class: 'two' },
      el(
        'button',
        {
          id: 'adno',
          onclick: () => {
            ed.addingTo = null;
            renderEditor(ed);
          },
        },
        'やめる',
      ),
      keepFocus(el('button', { id: 'adok', class: 'main', onclick: add }, '足す')),
    ),
  ];
}
/* 文字を直しているとき */
const lineEditorPanel = ed => [
  el(
    'div',
    { class: 'two' },
    el(
      'button',
      {
        id: 'ecan',
        onclick: () => {
          ed.editing = null;
          renderEditor(ed);
        },
      },
      'やめる',
    ),
    el('button', { id: 'edone', class: 'main', onclick: () => ed.finishEditing() }, '決定'),
  ),
];
/* カードを入れるフォルダを選ぶ。取り込みでは、ここから下のカードも一緒に変えられる */
async function chooseCardFolder(ed, cardIndex) {
  const card = ed.draft.cards[cardIndex],
    below = () => ed.draft.cards.slice(cardIndex).filter(c => ed.visibleCards.has(c) && !c.fp),
    picked = await pickFolder({
      title: card.fp ? '置く場所' : '入れるフォルダ',
      current: cardToEntry(card).folder,
      moving: card.fp ? [card.fp] : [],
      extraPaths: ed.draft.cards.map(c => cardToEntry(c).folder),
      confirmText: card.fp ? 'ここに置く' : 'ここに入れる',
      extraButton:
        !card.fp && below().length > 1 ? 'ここから下の' + below().length + '件も同じ所に入れる' : '',
    });
  if (!picked || !session) return;
  const cards = picked.isExtra ? below() : [card];
  applyEdit(ed, 'フォルダの変更', () => {
    for (const c of cards) {
      c.folder = picked.path;
      c.lines = c.lines.filter(line => line.k != 'folder');
    }
    ed.anchorIndex = cardIndex;
  });
  if (picked.isExtra) toast('ここから下の' + cards.length + '件を、同じフォルダにしました');
}
/* 同じ種類がもうあるとき、どうするか尋ねる */
function kindClashPanel(ed, close) {
  const { kind, other, line } = ed.kindClash,
    swapped = line.k == 'skip' ? 'memo' : line.k,
    canCut = kind == 'name' && ed.selected[1] > 0;
  return [
    panelHead(ed, '', close),
    el(
      'p',
      {},
      'この1件には、すでに' + KIND_NAMES[kind] + '「',
      el('b', {}, other.v),
      '」があります。「',
      el('b', {}, line.v),
      '」をどうしますか？',
    ),
    el(
      'div',
      { class: 'stack' },
      ...(canCut
        ? [el('button', { id: 'qcut', class: 'main', onclick: () => cutHere(ed) }, 'ここから別の1件にする')]
        : []),
      el(
        'button',
        { id: 'qswap', onclick: () => changeKind(ed, kind, { swap: true }) },
        '入れ替える（' + quoted(other.v) + 'は' + KIND_NAMES[swapped] + 'にする）',
      ),
      el(
        'button',
        {
          id: 'qno',
          onclick: () => {
            ed.kindClash = null;
            renderEditor(ed);
          },
        },
        '変えない',
      ),
    ),
  ];
}
/* 上の1件とつなげる。重なる種類はメモにする */
function joinWithAbove(ed, cardIndex) {
  const card = ed.draft.cards[cardIndex],
    above = ed.draft.cards[cardIndex - 1];
  applyEdit(ed, '上の1件とつなげる', () => {
    const joinedAt = above.lines.length;
    for (const line of card.lines)
      if (SINGLE_USE(line.k) && above.lines.some(x => x.k == line.k)) setLineKind(line, 'memo');
    above.lines.push(...card.lines);
    card.lines = [];
    resetChecks(above);
    ed.selected = [cardIndex - 1, joinedAt];
  });
}
/* 1行に入っている内容を、改行・空白・「/」で分ける */
const partsOfLine = text =>
  isUrl(text)
    ? [text]
    : (text.includes('\n') ? text.split(/\s*\n\s*/) : text.split(/[\s\u3000]+|\s*[/／]\s*(?!\/)/)).filter(
        Boolean,
      );
function splitLine(ed, card, lineIndex, parts) {
  applyEdit(ed, '行を分ける', () => {
    card.lines.splice(lineIndex, 1, ...parts.map(v => ({ k: 'memo', v, raw: v })));
    resetChecks(card);
    if (card.lines.some(line => line.lab || line.set)) return;
    const kinds = guessKinds(card.lines.map(line => line.raw));
    card.lines.forEach((line, i) => (line.k = kinds[i]));
  });
}
function copyShape(ed, card, others) {
  applyEdit(ed, others.length + '件に同じ並びを使用', () => {
    for (const other of others) {
      other.lines.forEach((line, i) => setLineKind(line, card.lines[i].k));
      resetChecks(other);
    }
    toast(others.length + '件に同じ並びを使いました。手で直したものは変えていません。');
  });
}
/* 行を選んだとき: 種類の変更、分割、つなげる */
function kindPanel(ed, close) {
  const [cardIndex, lineIndex] = ed.selected,
    card = ed.draft.cards[cardIndex],
    line = card.lines[lineIndex],
    startEditing = () => {
      ed.editing = ed.selected;
      ed.selected = null;
      renderEditor(ed);
    };
  if (ed.kindClash?.line == line) return kindClashPanel(ed, close);
  if (card.fp)
    return [
      panelHead(ed, '', close),
      el('button', { id: 'aed', onclick: startEditing }, KIND_NAMES[line.k] + 'を直す'),
    ];
  const showsExtras = ed.showsExtraKinds || EXTRA_KEYS.includes(line.k),
    parts = partsOfLine(line.v),
    sameShape = sameShapeCards(ed, card),
    kindButton = k => {
      const isUsed = SINGLE_USE(k) && card.lines.some(x => x.k == k);
      return el(
        'button',
        {
          class: line.k == k ? 'main' : isUsed ? 'used' : '',
          'data-k': k,
          onclick: () => changeKind(ed, k),
        },
        k == 'skip' && line.k == 'skip' ? '使う' : KIND_NAMES[k],
      );
    };
  return [
    panelHead(ed, '', close),
    el(
      'div',
      { class: 'kinds' },
      ...[...FIELD_KEYS, 'skip'].filter(k => showsExtras || !EXTRA_KEYS.includes(k)).map(kindButton),
      ...(showsExtras ? [] : [moreKindsButton(ed)]),
    ),
    el(
      'div',
      { class: 'acts' },
      el('button', { id: 'aed', onclick: startEditing }, '文字を直す'),
      ...(lineIndex ? [el('button', { id: 'acut', onclick: () => cutHere(ed) }, 'ここから別の1件')] : []),
      ...(!lineIndex && cardIndex && !ed.isBulk
        ? [el('button', { id: 'ajoin', onclick: () => joinWithAbove(ed, cardIndex) }, '上の1件とつなげる')]
        : []),
      ...(parts.length > 1
        ? [
            el(
              'button',
              { id: 'asp', onclick: () => splitLine(ed, card, lineIndex, parts) },
              parts.length + 'つに分ける',
            ),
          ]
        : []),
      ...(sameShape.length
        ? [
            el(
              'button',
              { class: 'smb', onclick: () => copyShape(ed, card, sameShape) },
              (ed.isBulk ? '同じ形のほかの' : 'この並びをほかの') + sameShape.length + '件にも使う',
            ),
          ]
        : []),
    ),
  ];
}
/* 今の状態に合うパネルを出す。何も選んでいなければ、下のボタンの帯を出す */
function renderPanel(ed) {
  const sheet = $('sheet'),
    close = el(
      'button',
      {
        class: 'cls',
        onclick: () => {
          ed.selected = null;
          renderEditor(ed);
        },
      },
      '閉じる',
    ),
    content =
      ed.addingTo != null
        ? addPanel(ed)
        : ed.editing
          ? lineEditorPanel(ed)
          : ed.selected
            ? kindPanel(ed, close)
            : null;
  sheet.hidden = !content;
  document.body.classList.toggle('sh', !!content);
  sheet.replaceChildren(...(content || []));
  ed.bar.hidden = !!content;
  ed.bar.replaceChildren(...(content ? [] : [...undoButtons(ed), ed.submitButton]));
}
