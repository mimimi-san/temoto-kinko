/* 「整える」と「まとめて編集」で共通の、カードの編集。状態と、元に戻す・やり直す
   ed は編集中の1画面分の状態。17-editor-*.js の関数は、これを受け取って読み書きする */
const EDITOR_HISTORY_LIMIT = 100,
  SINGLE_USE = kind => kind != 'memo' && kind != 'skip';
function createEditor(isBulk) {
  const draft = isBulk ? bulkDraft : importDraft,
    history = editorHistories.get(draft) || { past: [], next: [] };
  editorHistories.set(draft, history);
  return {
    isBulk,
    draft,
    history,
    /* 選んでいる行と、文字を直している行。[カードの番号, 行の番号] */
    selected: null,
    editing: null,
    /* 種類のボタンに、暗証番号やカード番号なども出しているか */
    showsExtraKinds: false,
    /* 項目を足しているカードの番号 */
    addingTo: null,
    /* 位置を保つ目印にするカードの番号 */
    anchorIndex: -1,
    /* 同じ種類が2つになるとき、尋ねている内容 {kind, other, line} */
    kindClash: null,
    /* 絞り込み: '' 全部 / w 確認が必要 / c 変更した / y よみがなが付いていない */
    viewFilter: '',
    filterText: '',
    visibleCards: new Set(),
    /* 開いている入力欄の「決定」と「足す」の処理 */
    finishEditing: null,
    addForm: null,
    wasTyping: false,
    /* 作ったカードの控え。同じ内容なら使い回す */
    renderedCards: new WeakMap(),
    host: el('div', { class: 'cards' }),
    bar: el('div', { class: 'bar three' }),
    summary: el('p', { id: 'sum' }),
    submitButton: el('button', { id: 'impok', class: 'main' }),
    numberButton: el('button', { id: 'nums', hidden: true }, '同じ名前に番号を付ける'),
    deleteUncheckedButton: el('button', { id: 'offdel', class: 'del', hidden: true }),
    startOverButton: el(
      'button',
      {
        id: 'more',
        class: 'main',
        hidden: true,
        onclick: () => {
          importDraft = null;
          saveImportDraft();
          showImport();
        },
      },
      '新しく貼り付ける',
    ),
  };
}
const shorten = text => (text.length > 14 ? text.slice(0, 14) + '…' : text),
  quoted = text => '「' + shorten(text) + '」',
  /* 手を加えたカードは、読み取ったときの注意とチェックの状態を忘れる */
  resetChecks = card => {
    card.note = [];
    card.on = null;
  };
/* 選んでいるものと、開いているパネルを全部閉じる */
function closeEditorPanels(ed) {
  ed.selected = ed.editing = ed.addingTo = ed.kindClash = null;
}
function saveEditorDraft(ed) {
  if (!ed.isBulk) return saveImportDraft();
  ed.draft.dirty = true;
  saveBulkDraft();
}
/* カード1枚ずつの控え。変わっていないカードは前の控えと同じ文字列を使い回し、100回分ためても増えないようにする */
function editorSnapshot(ed) {
  const last = (ed.history.past.at(-1) || ed.history.next.at(-1))?.cards || [],
    pool = new Map(last.map(text => [text, text]));
  return {
    cards: ed.draft.cards.map(card => {
      const text = JSON.stringify(card);
      return pool.get(text) || text;
    }),
    selected: ed.selected,
  };
}
/* 控えから戻す。今と同じ内容のカードはそのまま使い、画面も作り直さない */
function restoreCards(ed, texts) {
  const current = new Map();
  for (const card of ed.draft.cards) {
    const text = JSON.stringify(card);
    current.has(text) ? current.get(text).push(card) : current.set(text, [card]);
  }
  return texts.map(text => current.get(text)?.shift() || JSON.parse(text));
}
/* 変更はすべてここを通す。what は「元に戻す」に出す名前 */
function applyEdit(ed, what, change) {
  ed.history.past.push({ ...editorSnapshot(ed), what });
  if (ed.history.past.length > EDITOR_HISTORY_LIMIT) ed.history.past.shift();
  ed.history.next = [];
  ed.kindClash = ed.addingTo = null;
  change();
  ed.draft.cards = ed.draft.cards.filter(card => card.lines.length || card.id || card.fp);
  saveEditorDraft(ed);
  renderEditor(ed);
}
function stepHistory(ed, from, to, message) {
  const step = from.pop();
  if (!step) return;
  to.push({ ...editorSnapshot(ed), what: step.what });
  ed.draft.cards = restoreCards(ed, step.cards);
  closeEditorPanels(ed);
  ed.selected = step.selected;
  saveEditorDraft(ed);
  renderEditor(ed);
  toast(message + '：' + step.what);
}
const undoButtons = ed => [
  el(
    'button',
    {
      id: 'undo',
      disabled: !ed.history.past.length,
      onclick: () => stepHistory(ed, ed.history.past, ed.history.next, '元に戻しました'),
    },
    '元に戻す',
  ),
  el(
    'button',
    {
      id: 'rdo',
      disabled: !ed.history.next.length,
      onclick: () => stepHistory(ed, ed.history.next, ed.history.past, 'やり直しました'),
    },
    'やり直す',
  ),
];
/* その行から下を、別の1件に分ける。新しいカードを返す */
function splitCard(ed, cardIndex, lineIndex) {
  const card = ed.draft.cards[cardIndex],
    added = createCard(card.folder);
  added.lines = card.lines.splice(lineIndex);
  resetChecks(card);
  ed.draft.cards.splice(cardIndex + 1, 0, added);
  ed.selected = [cardIndex + 1, 0];
  return added;
}
function cutHere(ed) {
  const [cardIndex, lineIndex] = ed.selected,
    line = ed.draft.cards[cardIndex].lines[lineIndex];
  applyEdit(ed, quoted(line.v) + 'から別の1件', () => {
    const added = splitCard(ed, cardIndex, lineIndex);
    reguessKinds(added);
    if (added.lines[0].k != 'name') setLineKind(added.lines[0], 'name');
  });
}
/* 選んでいる行の種類を変える。同じ種類がすでにあれば、swap が付いていない限り、変えずに尋ねる */
function changeKind(ed, kind, { swap = false } = {}) {
  const [cardIndex, lineIndex] = ed.selected,
    card = ed.draft.cards[cardIndex],
    line = card.lines[lineIndex],
    isReuse = line.k == 'skip' && kind == 'skip';
  if (isReuse) kind = line.pk || 'memo';
  if (line.k == kind) {
    ed.kindClash = null;
    return renderEditor(ed);
  }
  const other = SINGLE_USE(kind) && card.lines.find(x => x != line && x.k == kind);
  if (other && !swap) {
    ed.kindClash = { kind, other, line };
    return renderEditor(ed);
  }
  applyEdit(
    ed,
    isReuse ? quoted(line.v) + 'をまた使う' : quoted(line.v) + 'を' + KIND_NAMES[kind] + 'に変更',
    () => {
      if (other) {
        setLineKind(other, line.k == 'skip' ? 'memo' : line.k);
        other.hand = 1;
      }
      if (kind == 'skip') line.pk = line.k;
      setLineKind(line, kind);
      line.hand = 1;
      resetChecks(card);
    },
  );
}
/* 行の数が同じで、種類の並びだけが違うカード。手で直したものは除く */
function sameShapeCards(ed, card) {
  if (card.fp) return [];
  const kindsOf = c => c.lines.map(line => line.k).join();
  return ed.draft.cards.filter(
    other =>
      other != card &&
      !other.fp &&
      (!ed.isBulk || (other.seq && other.seq == card.seq)) &&
      !other.lines.some(line => line.hand) &&
      other.lines.length == card.lines.length &&
      kindsOf(other) != kindsOf(card),
  );
}
const cardElement = (ed, card) => [...ed.host.children].find(e => e.card === card);
/* その1件の名前が画面に見えるようにする。キーボードが閉じた後にも確かめる */
function showCard(ed, cardIndex) {
  const show = () => {
    if (session && ed.host.isConnected)
      glideToElement(cardElement(ed, ed.draft.cards[cardIndex]), 8, 12, 0.45);
  };
  requestAnimationFrame(show);
  setTimeout(show, 450);
}
/* 書きかけの文字があるときは、ほかの行を押しても消さない */
function hasUnsavedText(ed) {
  const input = ed.editing ? $('eline') : ed.addingTo != null ? $('adv') : null;
  if (!input) return false;
  const before = ed.editing ? ed.draft.cards[ed.editing[0]].lines[ed.editing[1]].v : '';
  if (input.value.trim() == before.trim()) return false;
  toast(
    ed.editing ? '先に「決定」か「やめる」を押してください。' : '先に「足す」か「やめる」を押してください。',
  );
  return true;
}
/* 欄の高さを、中の文字に合わせる */
function autoGrow(input) {
  const fit = () => {
    input.style.height = '0';
    input.style.height = Math.max(42, input.scrollHeight + 2) + 'px';
  };
  input.addEventListener('input', fit);
  fit();
}
const oneLine = text => text.replace(/\s*\n\s*/g, ' ').trim();
