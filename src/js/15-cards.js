/* まとめて編集: 登録済みのものをカードに直す */
const BASE_KEYS = ['name', 'yomi', 'uname', 'user', 'lid', 'mail', 'tel', 'pw', 'url', 'memo'],
  FIELD_KEYS = [...BASE_KEYS.slice(0, 8), 'sec', 'url', 'memo'],
  secretFields = x => Object.fromEntries(['pwn', 'more', 'pwi'].filter(k => x[k]).map(k => [k, x[k]])),
  /* 前の版の下書きと比べられるよう、足した項目は、入っているときだけ後ろに付ける */
  fieldsSignature = x =>
    JSON.stringify([
      ...[...BASE_KEYS, 'folder'].map(k => x[k]),
      ...(x.pwn || x.more ? [secretFields(x)] : []),
    ]);
const itemToCard = x => {
  const c = createCard(x.folder);
  c.lines = BASE_KEYS.flatMap(k =>
    k == 'pw'
      ? secretsOf(x).map(({ n, v, main }) => ({
          k: main ? 'pw' : 'sec',
          v,
          raw: v,
          set: 1,
          ...(main && n == MAIN_SECRET ? {} : { n }),
        }))
      : x[k]
        ? [{ k, v: x[k], raw: x[k], set: 1 }]
        : [],
  );
  c.id = x.id;
  c.up = x.up;
  c.links = x.links || '';
  c.f = fieldsSignature(x);
  c.seq = c.lines.map(l => l.k).join();
  return c;
};
/* 重複: 同じフォルダに同じ名前は1つだけ。前からある重なりは、名前とフォルダを変えない限り止めない */
const placeName = f => (f ? 'フォルダ「' + f + '」' : 'いちばん上'),
  nameKey = x => JSON.stringify([x.name.normalize('NFKC').trim(), x.folder]);
function hasNameClash(list) {
  const old = new Map(items.map(x => [x.id, nameKey(x)])),
    n = new Map();
  for (const x of list) {
    const k = nameKey(x);
    n.set(k, (n.get(k) || 0) + 1);
  }
  return list.find(x => n.get(nameKey(x)) > 1 && old.get(x.id) != nameKey(x));
}
function assertNoNameClash(list) {
  const x = hasNameClash(list);
  if (x)
    throw Error(
      placeName(x.folder) +
        'に、「' +
        x.name +
        '」という名前がすでにあります。名前を変えるか、別のフォルダを選んでください。',
    );
}
/* 欄の下に出す短い文での、場所の呼び方 */
const placeText = f => (f ? '「' + leafName(f) + '」の中' : '一覧');
/* まだ使われていない「名前 2」のような道のり */
/**
 * 「もう同じ名前があります」の知らせ。空いている名前にするボタンを付ける
 * @param free 空いている名前
 * @param use 押したときに、その名前を欄に入れる関数
 */
const nameTaken = (input, place, name, free, use) =>
  fieldError(input, placeText(place) + 'には、もう「' + name + '」があります。', {
    label: '「' + free + '」にする',
    go: () => use(free),
  });
const numberedFolder = (path, has) => {
  let n = 2;
  while (has(path + ' ' + n)) n++;
  return path + ' ' + n;
};
const numberedName = (name, folder, has) => {
  let n = 2;
  while (has(nameKey({ name: name + ' ' + n, folder }))) n++;
  return name + ' ' + n;
};
/* フォルダのカード。fp が元の道のり、folder が置き場所。名前とサイトを行として持つ */
const folderToCard = p => {
    const c = createCard(parentPath(p)),
      v = folderMap.get(p);
    c.fp = p;
    c.up = v.up;
    c.lines = [
      { k: 'name', v: leafName(p), raw: leafName(p), set: 1, hand: 1 },
      ...(v.yomi ? [{ k: 'yomi', v: v.yomi, raw: v.yomi, set: 1, hand: 1 }] : []),
      ...(v.url ? [{ k: 'url', v: v.url, raw: v.url, set: 1, hand: 1 }] : []),
    ];
    c.f = folderSignature(c);
    return c;
  },
  cardValue = (c, k) => c.lines.find(l => l.k == k)?.v || '',
  folderSignature = c =>
    JSON.stringify([
      cardValue(c, 'name'),
      cardValue(c, 'url'),
      c.folder,
      ...(cardValue(c, 'yomi') ? [cardValue(c, 'yomi')] : []),
    ]);
const isCardAltered = c =>
  c.fp ? folderSignature(c) != c.f : c.del || !c.id || fieldsSignature(cardToEntry(c)) != c.f;
/* 変更後の道のり。置き場所のフォルダも同時に変わっていれば、それに合わせる */
function plannedPath(c, cs, seen = []) {
  if (seen.includes(c)) throw Error('フォルダを、お互いの中には移せません。');
  let q = c.folder;
  for (const d of cs)
    if (d.fp && d != c && isUnder(q, d.fp) && q) {
      q = rebasePath(q, d.fp, plannedPath(d, cs, [...seen, c]));
      break;
    }
  return joinPath(q, normalizePath(cardValue(c, 'name')));
}
/* ---------- カードの判定と保存（画面の状態を使わない処理） ---------- */
/* 種類に合わせた値。元の行(raw)は残してあるので、何度変えても失われない */
function lineBaseValue(line) {
  if (line.lab) return parseLabel(line.raw, false)?.[1] || line.v;
  const m = line.raw.match(/^[^:：]{1,14}(?:：\s*|:\s+)(\S.*)$/);
  return m && !isUrl(line.raw) ? m[1] : line.raw;
}
function setLineKind(line, kind) {
  const isMemoLabel = line.lab && parseLabel(line.raw, false)?.[0] == 'memo';
  line.k = kind;
  /* 1つ目のパスワードにしたら、「パスワード2」のような番号の名前は外す */
  if (kind == 'pw' && /^パスワード\d*$/.test(line.n || '')) delete line.n;
  line.v = fitValue(kind, (kind != 'memo' && kind != 'skip') || isMemoLabel ? lineBaseValue(line) : line.raw);
  line.set = 1;
}
/* 見出しも手直しもないカードだけ、種類を推測し直す */
function reguessKinds(card) {
  if (card.lines.some(l => l.lab || l.set)) return;
  const kinds = guessKinds(card.lines.map(l => l.raw));
  card.lines.forEach((l, i) => {
    l.k = kinds[i];
    l.v = fitValue(l.k, l.raw);
  });
}
const CHANGED_ELSEWHERE = 'ほかの画面で変更されています。保存すると、この内容で上書きします';
/**
 * カードを1件ずつ判定する。
 * entries[i]: 登録する内容に加えて on(対象か) ch(変更あり) dup(同名) same(全く同じ) bad(保存できない) warn(注意)
 * names: 同じ場所の名前の数、outside: カードの外にある名前、paths: フォルダの変更後の道のり
 */
function evaluateCards(cards, isBulk) {
  const entries = cards.map(cardToEntry),
    cardIds = new Set(isBulk ? cards.map(c => c.id) : []),
    names = new Map(),
    outside = new Set(),
    contents = new Set();
  for (const x of items)
    if (!cardIds.has(x.id)) {
      outside.add(nameKey(x));
      names.set(nameKey(x), 1);
      contents.add(fieldsSignature(x));
    }
  if (isBulk)
    cards.forEach((c, i) => {
      if (c.del || c.fp) return;
      const key = nameKey(entries[i]);
      names.set(key, (names.get(key) || 0) + 1);
    });

  const paths = new Map();
  let isLoop = false;
  try {
    for (const c of cards) if (c.fp) paths.set(c, plannedPath(c, cards));
  } catch {
    isLoop = true;
  }

  const savedAt = new Map(items.map(x => [x.id, x.up]));
  entries.forEach((e, i) => {
    if (cards[i].fp) evaluateFolderCard(e, cards[i], paths, isLoop);
    else if (isBulk) evaluateBulkCard(e, cards[i], names, savedAt);
    else evaluateImportCard(e, cards[i], names, contents);
  });
  return { entries, names, outside, paths };
}
function evaluateFolderCard(e, card, paths, isLoop) {
  const path = paths.get(card),
    others = [...paths].filter(([c]) => c != card),
    isTaken =
      !isLoop &&
      (others.some(([, p]) => p == path) ||
        (path != card.fp && folderMap.has(path) && !others.some(([c, p]) => c.fp == path && p != path)));
  e.warn = [];
  e.on = true;
  e.ch = isCardAltered(card);
  if (!cardValue(card, 'name')) e.warn.push('フォルダの名前を入れてください');
  else if (isLoop && e.ch) e.warn.push('フォルダを、お互いの中には移せません');
  else if (isTaken) e.warn.push('同じ場所に、同じ名前のフォルダがあります');
  e.bad = !!e.warn.length;
  if (e.ch && folderMap.get(card.fp)?.up != card.up) e.warn.push(CHANGED_ELSEWHERE);
}
const sameNameWarning = e =>
  placeName(e.folder) + 'に同じ名前があります。名前を変えるか、フォルダで分けてください';
function evaluateBulkCard(e, card, names, savedAt) {
  const key = nameKey(e);
  e.on = !card.del;
  e.ch = isCardAltered(card);
  e.dup = !card.del && names.get(key) > 1;
  if (e.dup) {
    e.warn.push(sameNameWarning(e));
    /* 前からある重なりは、名前と場所を変えない限り止めない */
    const saved = card.id && JSON.parse(card.f);
    e.bad = !saved || nameKey({ name: saved[0], folder: saved[BASE_KEYS.length] }) != key;
  }
  /* 前から入っているものには、いちいち言わない */
  if (!e.ch) e.warn = e.warn.filter(w => !w.includes('ふつうは使わない文字'));
  if (card.links) e.warn = e.warn.filter(w => !/^(パスワード|ID・).*がありません$/.test(w));
  if (e.ch && card.id && savedAt.get(card.id) != card.up) e.warn.push(CHANGED_ELSEWHERE);
}
function evaluateImportCard(e, card, names, contents) {
  const key = nameKey(e);
  e.dup = names.has(key);
  e.same = contents.has(fieldsSignature(e));
  if (e.same) e.warn.push(placeName(e.folder) + 'に全く同じものがあるので、追加できません');
  else if (e.dup) e.warn.push(sameNameWarning(e));
  e.on = !e.dup && (card.on ?? e.ok);
  if (e.on) {
    names.set(key, 1);
    contents.add(fieldsSignature(e));
  }
}
function entryToItem(e, up, id = crypto.randomUUID(), links = '') {
  const x = { id };
  for (const k of BASE_KEYS) x[k] = e[k];
  Object.assign(x, secretFields(e));
  return { ...x, folder: e.folder, links, up };
}
/* まとめて編集の内容を、保存する形に直す */
function bulkChange(cards, { entries, paths }) {
  const up = Date.now(),
    byId = new Map(items.map(x => [x.id, x]));
  cards.forEach((c, i) => {
    if (c.fp || !entries[i].ch) return;
    if (c.del) {
      if (c.id) byId.delete(c.id);
      return;
    }
    const id = c.id || crypto.randomUUID();
    byId.set(id, entryToItem(entries[i], up, id, c.links ?? byId.get(id)?.links ?? ''));
  });
  const moved = cards
      .filter(c => c.fp && isCardAltered(c))
      .map(c => ({ from: c.fp, to: paths.get(c), url: cardValue(c, 'url'), yomi: cardValue(c, 'yomi') })),
    movePath = path => {
      const m = moved.find(m => path && isUnder(path, m.from));
      return m ? rebasePath(path, m.from, m.to) : path;
    },
    next = [...byId.values()].map(x =>
      movePath(x.folder) == x.folder ? x : { ...x, folder: movePath(x.folder), up },
    ),
    folders = new Map(
      [...folderMap].map(([path, v]) => [movePath(path), movePath(path) == path ? v : { ...v, up }]),
    );
  for (const m of moved) folders.set(m.to, folderInfo(m.url, m.yomi, up));
  const nextIds = new Set(next.map(x => x.id)),
    trash = [
      ...toTrash(
        items.filter(x => !nextIds.has(x.id)),
        up,
      ),
      ...trashItems.map(t => ({ ...t, x: { ...t.x, folder: movePath(t.x.folder) } })),
    ];
  return { items: next, folders, trash, movePath };
}
/* 同じ場所で重なる名前に「本アカ 2」のように番号を付け、付けた件数を返す。only があれば、その1枚だけに付ける */
function numberDuplicates(cards, { entries, names, outside }, isBulk, only) {
  const used = new Set(isBulk ? names.keys() : [...names.keys(), ...entries.map(nameKey)]),
    kept = new Set();
  let count = 0;
  cards.forEach((c, i) => {
    const e = entries[i],
      key = nameKey(e);
    if (c.fp || !e.dup || e.same || (only && c != only)) return;
    /* まとめて編集では、最初の1件は元の名前のまま残す */
    if (!only && isBulk && !kept.has(key) && !outside.has(key)) {
      kept.add(key);
      return;
    }
    const name = numberedName(e.name, e.folder, k => used.has(k));
    used.add(nameKey({ name, folder: e.folder }));
    let line = c.lines.find(l => l.k == 'name');
    if (!line) c.lines.unshift((line = { k: 'name' }));
    Object.assign(line, { v: name, raw: name, set: 1 });
    delete line.lab;
    c.note = [];
    count++;
  });
  return count;
}
function openBulkEdit(f) {
  f = f || '';
  if (bulkDraft?.dirty) {
    const m = new Map(items.map(x => [x.id, x]));
    bulkDraft.cards = bulkDraft.cards.flatMap(c => {
      if (c.fp) {
        const v = folderMap.get(c.fp);
        return v ? [isCardAltered(c) || v.up == c.up ? c : folderToCard(c.fp)] : [];
      }
      if (!c.id || isCardAltered(c)) return [c];
      const x = m.get(c.id);
      return x ? [x.up == c.up ? c : itemToCard(x)] : [];
    });
  } else {
    const a = [
      ...childFolders(f).map(folderToCard),
      ...items
        .filter(x => x.folder == f)
        .sort(compareByName)
        .map(itemToCard),
    ];
    if (!a.length) return toast(f ? 'このフォルダは空です。' : '先にパスワードを追加してください。');
    bulkDraft = { cards: a, scope: f, dirty: false };
  }
  showCardEditor(true);
}
