/* M: true なら登録済みのまとめて編集、なければ取り込み */
function showCardEditor(isBulk) {
  $('toast').hidden = true;
  let selected = null,
    editing = null,
    folderCard = null,
    viewFilter = false,
    kindClash = null,
    addingTo = null,
    addForm = null,
    finishEditing = null,
    wasTyping = false,
    anchorIndex = -1,
    filterText = '',
    visibleCards = new Set();
  const draft = isBulk ? bulkDraft : importDraft,
    getCards = () => draft.cards,
    saveDraft = () => {
      if (isBulk) {
        draft.dirty = true;
        saveBulkDraft();
      } else saveImportDraft();
    },
    history = editorHistories.get(draft) || { past: [], next: [] },
    renderedCards = new WeakMap();
  editorHistories.set(draft, history);
  const host = el('div', { class: 'cards' });
  const sheetEl = $('sheet'),
    submitButton = el('button', { id: 'impok', class: 'main' }),
    bar = el('div', { class: 'bar three' }),
    summary = el('p', { id: 'sum' }),
    numberButton = el('button', { id: 'nums', hidden: true }, '同じ名前に番号を付ける'),
    deleteUncheckedButton = el('button', { id: 'offdel', class: 'del', hidden: true }),
    startOverButton = el(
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
    );
  /* カード1枚ずつの控え。変わっていないカードは前の控えと同じ文字列を使い回し、100回分ためても増えないようにする */
  const snapshot = () => {
    const last = (history.past.at(-1) || history.next.at(-1))?.c || [],
      pool = new Map(last.map(t => [t, t]));
    return {
      c: getCards().map(c => {
        const t = JSON.stringify(c);
        return pool.get(t) || t;
      }),
      sel: selected,
    };
  };
  /* 控えから戻す。今と同じ内容のカードはそのまま使い、画面も作り直さない */
  const cardsFrom = list => {
    const now = new Map();
    for (const c of getCards()) {
      const t = JSON.stringify(c);
      now.has(t) ? now.get(t).push(c) : now.set(t, [c]);
    }
    return list.map(t => now.get(t)?.shift() || JSON.parse(t));
  };
  const applyEdit = (what, f) => {
    history.past.push({ ...snapshot(), what });
    if (history.past.length > 100) history.past.shift();
    history.next = [];
    kindClash = addingTo = null;
    f();
    draft.cards = getCards().filter(c => c.lines.length || c.id || c.fp);
    saveDraft();
    render();
  };
  const stepHistory = (a, b, m) => {
    const h = a.pop();
    if (!h) return;
    b.push({ ...snapshot(), what: h.what });
    draft.cards = cardsFrom(h.c);
    selected = h.sel;
    editing = folderCard = kindClash = addingTo = null;
    saveDraft();
    render();
    toast(m + '：' + h.what);
  };
  const undoButtons = () => [
    el(
      'button',
      {
        id: 'undo',
        disabled: !history.past.length,
        onclick: () => stepHistory(history.past, history.next, '元に戻しました'),
      },
      '元に戻す',
    ),
    el(
      'button',
      {
        id: 'rdo',
        disabled: !history.next.length,
        onclick: () => stepHistory(history.next, history.past, 'やり直しました'),
      },
      'やり直す',
    ),
  ];
  const resetChecks = c => {
    c.note = [];
    c.on = null;
  };
  const splitCard = (ci, li) => {
    const c = getCards()[ci],
      n = createCard(c.folder);
    n.lines = c.lines.splice(li);
    resetChecks(c);
    getCards().splice(ci + 1, 0, n);
    selected = [ci + 1, 0];
    return n;
  };
  const shorten = t => (t.length > 14 ? t.slice(0, 14) + '…' : t);
  /* 同じ種類がすでにあれば、勝手に変えずに尋ねる */
  function changeKind(k, how) {
    const [ci, li] = selected,
      c = getCards()[ci],
      l = c.lines[li],
      un = l.k == 'skip' && k == 'skip';
    if (un) k = l.pk || 'memo';
    if (l.k == k && how != 'cut') {
      kindClash = null;
      return render();
    }
    const o = !['memo', 'skip'].includes(k) && c.lines.find(x => x != l && x.k == k);
    if (o && !how) {
      kindClash = { k, o, l };
      return render();
    }
    applyEdit(
      un
        ? '「' + shorten(l.v) + '」をまた使う'
        : how == 'cut'
          ? '「' + shorten(l.v) + '」から別の1件'
          : '「' + shorten(l.v) + '」を' + KIND_NAMES[k] + 'に変更',
      () => {
        if (how == 'cut') {
          const n = splitCard(ci, li);
          reguessKinds(n);
          if (n.lines[0].k != 'name') setLineKind(n.lines[0], 'name');
        } else {
          if (o) {
            setLineKind(o, l.k == 'skip' ? 'memo' : l.k);
            o.hand = 1;
          }
          if (k == 'skip') l.pk = l.k;
          setLineKind(l, k);
          l.hand = 1;
          resetChecks(c);
        }
      },
    );
  }
  /* その1件の名前が画面に見えるようにする。キーボードが閉じた後にも確かめる */
  const showCard = i => {
    const f = () => {
      if (session && host.isConnected)
        glideToElement(
          [...host.children].find(x => x.card === getCards()[i]),
          8,
          12,
          0.45,
        );
    };
    requestAnimationFrame(f);
    setTimeout(f, 450);
  };
  const sameShapeCards = c => {
    if (c.fp) return [];
    const n = c.lines.length,
      p = c.lines.map(l => l.k).join();
    return getCards().filter(
      x =>
        x != c &&
        !x.fp &&
        (!isBulk || (x.seq && x.seq == c.seq)) &&
        !x.lines.some(l => l.hand) &&
        x.lines.length == n &&
        x.lines.map(l => l.k).join() != p,
    );
  };
  /* 項目を足す。欄は1つのまま、種類は下のパネルのボタンで変える(欄を作り直さないので、キーボードが閉じない) */
  const autoGrow = i => {
    const f = () => {
      i.style.height = '0';
      i.style.height = Math.max(42, i.scrollHeight + 2) + 'px';
    };
    i.addEventListener('input', f);
    f();
  };
  function renderAddField(c) {
    const lab = el('i', { id: 'adl' }),
      i = el('textarea', {
        id: 'adv',
        rows: 1,
        autocomplete: 'off',
        autocapitalize: 'off',
        'aria-label': '内容',
      });
    let k = 'memo';
    const ok = () => {
      const v = k == 'memo' ? i.value.trim() : fitValue(k, i.value.replace(/\s*\n\s*/g, ' ').trim());
      if (!v) return toast('内容を入力してください。');
      applyEdit(KIND_NAMES[k] + 'の追加', () => {
        c.lines.push({ k, v, raw: v, set: 1, hand: 1 });
        resetChecks(c);
      });
    };
    const box = el('div', { class: 'edl adf' }, lab, i),
      pickK = x => {
        k = x;
        lab.textContent = KIND_NAMES[k];
        box.className = 'edl adf k-' + k;
        i.placeholder = k == 'memo' ? '内容（改行できます）' : '内容';
        i.enterKeyHint = k == 'memo' ? 'enter' : 'done';
        setKeyboard(i, k);
        i.spellcheck = !INPUT_MODES[k];
        i.setAttribute('autocorrect', INPUT_MODES[k] ? 'off' : 'on');
        for (const b of $('sheet').querySelectorAll('.adks button'))
          b.className = b.dataset.k == k ? 'main' : '';
      };
    i.onkeydown = e => {
      if (k != 'memo' && e.key == 'Enter' && !e.isComposing) {
        e.preventDefault();
        ok();
      }
    };
    addForm = {
      pickK,
      ok,
      ks: c.fp
        ? ['url']
        : ['name', 'yomi', 'uname', 'user', 'lid', 'mail', 'tel', 'pw', 'url', 'memo'].filter(
            x => x == 'memo' || !c.lines.some(l => l.k == x),
          ),
    };
    pickK(c.fp ? 'url' : 'memo');
    return box;
  }
  /* 書きかけの文字があるときは、ほかの行を押しても消さない */
  const hasUnsavedText = () => {
    const t = editing ? $('eline') : addingTo != null ? $('adv') : null;
    if (!t) return false;
    const was = editing ? getCards()[editing[0]].lines[editing[1]].v : '';
    if (t.value.trim() == was.trim()) return false;
    toast(
      editing ? '先に「決定」か「やめる」を押してください。' : '先に「足す」か「やめる」を押してください。',
    );
    return true;
  };
  /* カード1件。前と同じ内容なら、作っておいたものを使い回す。絞り込みで隠すものは [] */
  function renderCard(c, ci, e, words) {
    const isActive =
      selected?.[0] == ci || editing?.[0] == ci || folderCard == ci || addingTo == ci || anchorIndex == ci;
    if (
      !isActive &&
      ((viewFilter == 'w' && !e.warn.length) ||
        (viewFilter == 'c' && !e.ch) ||
        (viewFilter == 'y' && (c.fp || e.yomi || predictYomi(e.name).ok)) ||
        (words &&
          !normalizeText([...FIELD_KEYS, 'folder'].map(k => e[k]).join(' ')).includes(words) &&
          !matchesQuery(e, filterText)))
    )
      return [];
    visibleCards.add(c);
    const fu = e.url ? '' : siteOfFolder(e.folder),
      sig = JSON.stringify([
        c,
        ci,
        fu,
        e.on,
        e.ch,
        e.warn,
        e.name,
        e.folder,
        selected?.[0] == ci && selected[1],
        editing?.[0] == ci && editing[1],
        addingTo == ci,
      ]),
      old = renderedCards.get(c);
    if (old?.sig == sig && editing?.[0] != ci && addingTo != ci) return [old.el];
    const cb = el('input', {
      type: 'checkbox',
      checked: e.on,
      disabled: !!e.dup,
      'aria-label': e.name + 'を追加する',
      onchange: () => applyEdit('「' + shorten(e.name) + '」の選択', () => (c.on = cb.checked)),
    });
    const box = el(
      'section',
      { class: 'card' + (e.on ? '' : ' off'), card: c },
      el(
        isBulk ? 'div' : 'label',
        { class: 'ch' },
        ...(isBulk ? [] : [cb]),
        ...(c.fp ? [el('i', { class: 'fic', 'aria-hidden': 'true' }, folderIcon())] : []),
        el('b', {}, e.name),
        ...(c.fp ? [] : [el('small', { class: 'yo' }, e.yomi || predictYomi(e.name).y || 'よみがななし')]),
        ...(isBulk && e.ch
          ? [el('small', { class: 'tagc' }, c.del ? '削除' : c.id ? '変更あり' : '新しい1件')]
          : []),
        ...(e.folder && !c.fp ? [el('small', { class: 'tagf' }, e.folder)] : []),
      ),
      ...c.lines.map((l, li) => {
        if (editing?.[0] == ci && editing[1] == li) {
          const ml = l.k == 'memo',
            free = ['name', 'yomi', 'uname', 'memo', 'skip'].includes(l.k),
            i = el(free ? 'textarea' : 'input', {
              id: 'eline',
              value: l.v,
              ...(free ? { rows: 1 } : {}),
              autocomplete: 'off',
              autocapitalize: 'off',
              spellcheck: free,
              enterKeyHint: 'done',
              'aria-label': '文字を直す',
            }),
            done = async () => {
              if (!editing) return;
              editing = null;
              const v = fitValue(l.k, ml ? i.value.trim() : i.value.replace(/\s*\n\s*/g, ' ').trim()),
                was = l.v,
                yl = l.k == 'name' && c.lines.find(z => z.k == 'yomi');
              if (v == was) return render();
              applyEdit('文字の修正', () => {
                l.v = l.raw = v;
                delete l.lab;
                l.set = 1;
                if (!v) c.lines.splice(li, 1);
                resetChecks(c);
                if (v && yl && !isManualYomi(was, yl.v)) c.lines = c.lines.filter(z => z != yl);
              });
              if (v && yl && isManualYomi(was, yl.v)) {
                const a = await askYomiChange(v, yl.v),
                  k = getCards().find(z => z === c),
                  n = k?.lines.indexOf(yl);
                if (!session || !a || a == 'keep' || !(n >= 0)) return;
                if (a == 'auto')
                  applyEdit('よみがなを自動に変更', () => {
                    c.lines.splice(n, 1);
                    resetChecks(c);
                  });
                else {
                  editing = [getCards().indexOf(c), n];
                  selected = null;
                  render();
                }
              }
            };
          if (!free) i.setAttribute('autocorrect', 'off');
          i.onkeydown = k => {
            if (k.key == 'Escape' && !k.isComposing) {
              editing = null;
              render();
            } else if (k.key == 'Enter' && !ml && !k.isComposing) {
              k.preventDefault();
              done();
            }
          };
          finishEditing = done;
          setKeyboard(i, l.k);
          return el(
            'div',
            { class: 'edl k-' + l.k },
            el('i', {}, KIND_NAMES[l.k]),
            withClearButton(i, { canRestore: true }),
          );
        }
        const on = selected?.[0] == ci && selected[1] == li;
        return el(
          'button',
          {
            class: 'ln k-' + l.k + (on ? ' on' : ''),
            'aria-pressed': String(on),
            onclick: () => {
              if (hasUnsavedText()) return;
              selected = on ? null : [ci, li];
              editing = folderCard = kindClash = addingTo = null;
              render();
            },
          },
          el('i', {}, KIND_NAMES[l.k]),
          el('span', {}, l.v),
        );
      }),
      ...(fu
        ? [
            el(
              'p',
              { class: 'mut fu' },
              'サイトURL: ' + fu + (c.fp ? '（上のフォルダの設定）' : '（フォルダの設定）'),
            ),
          ]
        : []),
      ...e.warn.map(w => el('p', { class: 'err' }, w)),
      ...(e.dup && !e.same && !c.fp
        ? [
            el(
              'button',
              {
                class: 'num1',
                onclick: () => {
                  if (hasUnsavedText()) return;
                  anchorIndex = ci;
                  selected = editing = folderCard = null;
                  applyEdit('「' + shorten(e.name) + '」に番号を付ける', () =>
                    numberDuplicates(getCards(), evaluateCards(getCards(), isBulk), isBulk, c),
                  );
                },
              },
              '名前に番号を付ける',
            ),
          ]
        : []),
      ...(addingTo == ci ? [renderAddField(c)] : []),
      el(
        'div',
        { class: 'cf' },
        ...(c.fp && cardValue(c, 'url')
          ? []
          : [
              el(
                'button',
                {
                  class: 'adb',
                  onclick: () => {
                    if (addingTo == ci) return $('adv').focus({ preventScroll: true });
                    if (hasUnsavedText()) return;
                    addingTo = ci;
                    selected = editing = folderCard = null;
                    render();
                  },
                },
                c.fp ? 'サイトURLを足す' : '項目を足す',
              ),
            ]),
        el(
          'button',
          {
            class: 'fob',
            onclick: () => {
              if (hasUnsavedText()) return;
              folderCard = folderCard == ci ? null : ci;
              selected = editing = addingTo = null;
              render();
              showCard(ci);
            },
          },
          c.fp ? '場所: ' + (e.folder || 'いちばん上') : 'フォルダ: ' + (e.folder || 'なし'),
        ),
        ...(c.fp
          ? []
          : isBulk
            ? [
                el(
                  'button',
                  {
                    class: 'del dl1',
                    onclick: () => {
                      if (hasUnsavedText()) return;
                      applyEdit('「' + shorten(e.name) + '」の' + (c.del ? '削除の取りやめ' : '削除'), () => {
                        anchorIndex = ci;
                        selected = editing = null;
                        c.del = !c.del;
                      });
                    },
                  },
                  c.del ? '削除をやめる' : '削除',
                ),
              ]
            : [
                el(
                  'button',
                  {
                    class: 'del dl1',
                    onclick: () =>
                      applyEdit('「' + shorten(e.name) + '」の削除', () => {
                        anchorIndex = ci;
                        selected = editing = folderCard = null;
                        getCards().splice(ci, 1);
                      }),
                  },
                  '削除',
                ),
              ]),
      ),
    );
    renderedCards.set(c, { sig, el: box });
    return [box];
  }
  /* まとめて編集の「保存」。n は変更、d は削除の件数 */
  async function saveBulkChanges(result, n, d) {
    const E = result.entries;
    const bad = E.filter(e => e.bad).length;
    if (bad)
      throw Error(
        '名前が重なるなど、直すところが' +
          bad +
          '件あるため保存できません。「確認が必要なものだけ」で表示できます。',
      );
    if (
      d &&
      !(await confirmYes(
        d + '件を本当に削除しますか？',
        'ほかの変更と一緒に保存します。削除したものは「最近削除した項目」に移り、' +
          TRASH_DAYS +
          '日間は元に戻せます。',
      ))
    )
      return;
    const change = bulkChange(getCards(), result);
    await commit(change.items, {
      label: 'まとめて編集（' + (n + d) + '件）',
      folders: change.folders,
      trash: change.trash,
    });
    markChanged();
    const f = change.movePath(draft.scope);
    bulkDraft = null;
    saveBulkDraft();
    query = '';
    showList(f || null);
    toast(n + d + '件の変更を保存しました');
  }
  /* 取り込みの「追加する」。チェックのないものは下書きに残す */
  async function addCheckedCards(E) {
    const up = Date.now(),
      add = E.filter(e => e.on),
      rest = getCards().filter((c, i) => {
        c.on = E[i].dup ? null : false;
        return !E[i].on && !E[i].same;
      }),
      sk = E.filter(e => e.same).length,
      before = { text: importDraft.text, cards: JSON.parse(JSON.stringify(getCards())) };
    if (importDraft.pasted) navigator.clipboard?.writeText('').catch(() => {});
    await commit([...items, ...add.map(e => entryToItem(e, up))], {
      label: add.length + '件の取り込み',
      undoDraft: before,
    });
    markChanged();
    importDraft = rest.length ? { text: '', cards: rest } : null;
    saveImportDraft();
    query = '';
    view.old = true;
    returnToList(null);
    toast(
      add.length +
        '件を追加しました' +
        (sk ? '。同じもの' + sk + '件は省きました' : '') +
        (rest.length ? '。残り' + rest.length + '件は「取り込み」にあります' : ''),
    );
  }
  /* 項目を足すときのパネル。押しても入力欄の選択が外れないようにする */
  function renderAddPanel() {
    const hold = b => {
      b.onmousedown = b.onpointerdown = e => e.preventDefault();
      return b;
    };
    return sheetEl.replaceChildren(
      el(
        'div',
        { class: 'kinds adks' },
        ...addForm.ks.map(k =>
          hold(
            el(
              'button',
              {
                type: 'button',
                class: k == 'memo' || (k == addForm.ks[0] && addForm.ks.length == 1) ? 'main' : '',
                'data-k': k,
                onclick: () => addForm.pickK(k),
              },
              KIND_NAMES[k],
            ),
          ),
        ),
      ),
      el(
        'div',
        { class: 'two' },
        el(
          'button',
          {
            id: 'adno',
            onclick: () => {
              addingTo = null;
              render();
            },
          },
          'やめる',
        ),
        hold(el('button', { id: 'adok', class: 'main', onclick: () => addForm.ok() }, '足す')),
      ),
    );
  }
  function renderFolderPanel(closeButton) {
    const ci0 = folderCard,
      c = getCards()[folderCard],
      i = textBox({
        id: 'fnew2',
        placeholder: '新しいフォルダ（SNS > Twitter も可）',
        'aria-label': '新しいフォルダの名前',
      });
    let pickd = cardToEntry(c).folder;
    const all = [
        ...new Set([...allFolders(), ...getCards().map(k => cardToEntry(k).folder)].filter(Boolean)),
      ].sort(comparePaths),
      ch = el('div', { class: 'chips' }),
      dc = () =>
        ch.replaceChildren(
          ...['', ...all]
            .filter(n => !c.fp || !n || !isUnder(n, c.fp))
            .map(n =>
              el(
                'button',
                {
                  class: n == pickd && !i.value ? 'main' : '',
                  onclick: () => {
                    pickd = n;
                    i.value = '';
                    dc();
                  },
                },
                n || (c.fp ? 'いちばん上' : 'なし'),
              ),
            ),
        );
    dc();
    i.addEventListener('input', dc);
    const set = all => {
      document.activeElement?.blur?.();
      applyEdit('フォルダの変更', () => {
        const v = normalizePath(i.value) || pickd;
        (all
          ? getCards()
              .slice(folderCard)
              .filter(k => visibleCards.has(k) && !k.fp)
          : [c]
        ).forEach(k => {
          k.folder = v;
          k.lines = k.lines.filter(l => l.k != 'folder');
        });
        folderCard = null;
        if (all)
          toast(
            'ここから下の' +
              getCards()
                .slice(ci0)
                .filter(k => visibleCards.has(k)).length +
              '件を、同じフォルダにしました',
          );
      });
      showCard(ci0);
    };
    return sheetEl.replaceChildren(
      el(
        'div',
        { class: 'st' },
        el('b', {}, c.fp ? 'フォルダを置く場所' : '入れるフォルダ'),
        ...undoButtons(),
        closeButton,
      ),
      ch,
      i,
      el(
        'div',
        { class: 'two' },
        el(
          'button',
          {
            id: 'fone',
            class: 'main',
            onclick: () => {
              const v = normalizePath(i.value) || pickd;
              if (c.fp && v && isUnder(v, c.fp)) return toast('フォルダを、その中には移せません。');
              set(false);
            },
          },
          c.fp ? 'ここに置く' : 'この1件だけ',
        ),
        ...(c.fp ? [] : [el('button', { id: 'fall', onclick: () => set(true) }, 'ここから下も全部')]),
      ),
    );
  }
  /* 行を選んだときのパネル: 種類の変更、分割、つなげる */
  function renderKindPanel(closeButton) {
    const [ci, li] = selected,
      c = getCards()[ci],
      m = sameShapeCards(c),
      l = c.lines[li],
      parts = (
        l.v.includes('\n') ? l.v.split(/\s*\n\s*/) : l.v.split(/[\s\u3000]+|\s*[\/／]\s*(?!\/)/)
      ).filter(Boolean),
      sp = !isUrl(l.v) && parts.length > 1;
    const top = el('div', { class: 'st' }, ...undoButtons(), el('span', { style: 'flex:1' }), closeButton);
    if (kindClash?.l == l) {
      const { k, o } = kindClash,
        ok = l.k == 'skip' ? 'memo' : l.k;
      return sheetEl.replaceChildren(
        top,
        el(
          'p',
          {},
          'この1件には、すでに' + KIND_NAMES[k] + '「',
          el('b', {}, o.v),
          '」があります。「',
          el('b', {}, l.v),
          '」をどうしますか？',
        ),
        el(
          'div',
          { class: 'stack', style: 'gap:8px' },
          ...(k == 'name' && li
            ? [
                el(
                  'button',
                  { id: 'qcut', class: 'main', onclick: () => changeKind(k, 'cut') },
                  'ここから別の1件にする',
                ),
              ]
            : []),
          el(
            'button',
            { id: 'qswap', onclick: () => changeKind(k, 'swap') },
            '入れ替える（「' + shorten(o.v) + '」は' + KIND_NAMES[ok] + 'にする）',
          ),
          el(
            'button',
            {
              id: 'qno',
              onclick: () => {
                kindClash = null;
                render();
              },
            },
            '変えない',
          ),
        ),
      );
    }
    if (c.fp)
      return sheetEl.replaceChildren(
        top,
        el(
          'button',
          {
            id: 'aed',
            onclick: () => {
              editing = selected;
              selected = null;
              render();
            },
          },
          l.k == 'name' ? '名前を直す' : 'サイトURLを直す',
        ),
      );
    sheetEl.replaceChildren(
      top,
      el(
        'div',
        { class: 'kinds' },
        ...['name', 'yomi', 'uname', 'user', 'lid', 'mail', 'tel', 'pw', 'url', 'memo', 'skip'].map(k =>
          el(
            'button',
            {
              class:
                l.k == k
                  ? 'main'
                  : !['memo', 'skip'].includes(k) && c.lines.some(z => z.k == k)
                    ? 'used'
                    : '',
              'data-k': k,
              onclick: () => changeKind(k),
            },
            k == 'skip' && l.k == 'skip' ? '使う' : KIND_NAMES[k],
          ),
        ),
      ),
      el(
        'div',
        { class: 'acts' },
        el(
          'button',
          {
            id: 'aed',
            onclick: () => {
              editing = selected;
              selected = null;
              render();
            },
          },
          '文字を直す',
        ),
        ...(li
          ? [el('button', { id: 'acut', onclick: () => changeKind('name', 'cut') }, 'ここから別の1件')]
          : ci && !isBulk
            ? [
                el(
                  'button',
                  {
                    id: 'ajoin',
                    onclick: () =>
                      applyEdit('上の1件とつなげる', () => {
                        const p = getCards()[ci - 1],
                          n = p.lines.length;
                        for (const z of c.lines)
                          if (z.k != 'memo' && z.k != 'skip' && p.lines.some(y => y.k == z.k))
                            setLineKind(z, 'memo');
                        p.lines.push(...c.lines);
                        c.lines = [];
                        resetChecks(p);
                        selected = [ci - 1, n];
                      }),
                  },
                  '上の1件とつなげる',
                ),
              ]
            : []),
        ...(sp
          ? [
              el(
                'button',
                {
                  id: 'asp',
                  onclick: () =>
                    applyEdit('行を分ける', () => {
                      const ls = parts.map(v => ({ k: 'memo', v, raw: v }));
                      c.lines.splice(li, 1, ...ls);
                      resetChecks(c);
                      if (!c.lines.some(z => z.lab || z.set)) {
                        const g = guessKinds(c.lines.map(z => z.raw));
                        c.lines.forEach((z, i) => (z.k = g[i]));
                      }
                    }),
                },
                parts.length + 'つに分ける',
              ),
            ]
          : []),
        ...(m.length
          ? [
              el(
                'button',
                {
                  class: 'smb',
                  onclick: () =>
                    applyEdit(m.length + '件に同じ並びを使用', () => {
                      const p = c.lines.map(l => l.k);
                      for (const x of m) {
                        x.lines.forEach((l, i) => setLineKind(l, p[i]));
                        resetChecks(x);
                      }
                      toast(m.length + '件に同じ並びを使いました。手で直したものは変えていません。');
                    }),
                },
                (isBulk ? '同じ形のほかの' : 'この並びをほかの') + m.length + '件にも使う',
              ),
            ]
          : []),
      ),
    );
  }
  function render() {
    stopGlide(true);
    const y0 = scroller.scrollTop;
    if (isTextField(document.activeElement) && host.contains(document.activeElement))
      document.activeElement.blur();
    if (wasTyping) fitToKeyboard();
    const result = evaluateCards(getCards(), isBulk),
      E = result.entries;
    anchorIndex = selected?.[0] ?? folderCard ?? editing?.[0] ?? addingTo ?? anchorIndex;
    const A = getCards()[anchorIndex],
      find = () => [...host.children].find(x => x.card === A) || host.children[anchorIndex],
      was = find()?.getBoundingClientRect().top,
      w1 = normalizeText(filterText.trim());
    visibleCards = new Set();
    replaceChanged(
      host,
      getCards().flatMap((c, ci) => renderCard(c, ci, E[ci], w1)),
    );
    const now = find()?.getBoundingClientRect().top;
    if (was != null && now != null) scroller.scrollTop += now - was;
    const goal = was != null && now != null ? y0 + now - was : y0;
    if (isBulk) {
      const d = getCards().filter(c => c.del && c.id).length,
        n = getCards().filter((c, i) => E[i].ch && !c.del).length,
        w = E.filter(e => e.warn.length).length;
      summary.textContent =
        (visibleCards.size < E.length
          ? E.length + '件のうち' + visibleCards.size + '件を表示中。'
          : E.length + '件あります。') +
        (n || d ? '変更' + n + '件、削除' + d + '件。' : 'まだ変更はありません。') +
        (w ? '確認してほしいものが' + w + '件あります。' : '');
      submitButton.textContent = d
        ? (n ? '変更' + n + '件と' : '') + '削除' + d + '件を保存'
        : n + '件の変更を保存';
      submitButton.disabled = !(n + d);
      submitButton.onclick = guard(() => saveBulkChanges(result, n, d));
    } else {
      const off = E.filter(e => !e.on).length;
      deleteUncheckedButton.hidden = !off;
      deleteUncheckedButton.textContent = 'チェックのない' + off + '件を削除';
      deleteUncheckedButton.onclick = () => {
        applyEdit('チェックのない' + off + '件の削除', () => {
          selected = editing = folderCard = null;
          anchorIndex = -1;
          draft.cards = getCards().filter((c, i) => E[i].on);
        });
        toast(off + '件を削除しました。「元に戻す」で戻せます。');
      };
      startOverButton.hidden = !!E.length;
      const n = E.filter(e => e.on).length,
        w = E.filter(e => e.warn.length).length;
      summary.textContent = !E.length
        ? '残っているものはありません。'
        : E.length +
          '件あります。' +
          (w ? '確認してほしいものが' + w + '件あります。' : 'このまま追加できます。');
      submitButton.textContent = n + '件を追加する';
      submitButton.disabled = !n;
      submitButton.onclick = guard(() => addCheckedCards(E));
    }
    const dn = E.filter((e, i) => e.dup && !e.same && !getCards()[i].fp).length;
    numberButton.hidden = !dn;
    numberButton.onclick = () => {
      let n = 0;
      applyEdit('同じ名前に番号を付ける', () => (n = numberDuplicates(getCards(), result, isBulk)));
      toast(n + '件の名前に番号を付けました。「元に戻す」で戻せます。');
    };
    renderSheet();
    {
      const o = host.querySelector('.on');
      if (o) glideToElement(o, 48, 16);
    }
    if (wasTyping && !editing && addingTo == null && scroller.scrollTop < goal - 1) {
      const h = goal - (scroller.scrollHeight - scroller.clientHeight) + 4;
      if (!bottomPad) {
        bottomPad = el('div', { 'aria-hidden': 'true' });
        bar.before(bottomPad);
      }
      bottomPad.style.height = bottomPad.offsetHeight + Math.max(0, h) + 'px';
      scroller.scrollTop = goal;
    }
    wasTyping = !!editing || addingTo != null;
    if (addingTo != null) {
      const i = $('adv');
      autoGrow(i);
      i.focus({ preventScroll: true });
    }
    if (editing) {
      const i = $('eline');
      if (i.tagName == 'TEXTAREA') autoGrow(i);
      i.focus({ preventScroll: true });
    }
  }
  function renderSheet() {
    bar.hidden = !!selected || folderCard != null || !!editing || addingTo != null;
    bar.replaceChildren(...(bar.hidden ? [] : [...undoButtons(), submitButton]));
    sheetEl.hidden = !selected && folderCard == null && !editing && addingTo == null;
    document.body.classList.toggle('sh', !sheetEl.hidden);
    if (sheetEl.hidden) return sheetEl.replaceChildren();
    if (addingTo != null) return renderAddPanel();
    if (editing)
      return sheetEl.replaceChildren(
        el(
          'div',
          { class: 'two' },
          el(
            'button',
            {
              id: 'ecan',
              onclick: () => {
                editing = null;
                render();
              },
            },
            'やめる',
          ),
          el('button', { id: 'edone', class: 'main', onclick: () => finishEditing() }, '決定'),
        ),
      );
    const x = el(
      'button',
      {
        class: 'cls',
        onclick: () => {
          selected = folderCard = null;
          render();
        },
      },
      '閉じる',
    );
    if (folderCard != null) return renderFolderPanel(x);
    renderKindPanel(x);
  }
  const rowsPerCard = el(
    'select',
    { id: 'num', 'aria-label': '1件の行数' },
    ...[2, 3, 4, 5, 6].map(n => el('option', { value: n, selected: n == 3 }, n + '行ごと')),
  );
  const restartButton = el(
    'button',
    {
      id: 'redo',
      class: 'del',
      onclick: async () => {
        if (!(await confirmYes('貼り付けからやり直しますか？', '整えた内容は消えます。')) || !session) return;
        importDraft = importDraft.text ? { text: importDraft.text, cards: null } : null;
        saveImportDraft();
        showImport();
      },
    },
    '貼り付けからやり直す',
  );
  const needsCheckBox = el('input', {
    id: 'only',
    type: 'checkbox',
    onchange: () => {
      viewFilter = needsCheckBox.checked ? 'w' : '';
      anchorIndex = -1;
      render();
    },
  });
  if (isBulk) {
    const drop = el(
        'button',
        {
          id: 'bdrop',
          class: 'del',
          onclick: async () => {
            if (
              (draft.cards.some(isCardAltered) &&
                !(await confirmYes(
                  '変更を全部破棄しますか？',
                  'まとめて編集で直した内容は消え、元のまま戻ります。',
                ))) ||
              !session
            )
              return;
            bulkDraft = null;
            saveBulkDraft();
            showList();
            toast('変更を破棄しました');
          },
        },
        '変更を破棄して終わる',
      ),
      fs = el('input', {
        id: 'bq',
        type: 'search',
        placeholder: '名前・ID・メモなどで絞り込む',
        autocomplete: 'off',
        autocapitalize: 'off',
        'aria-label': '絞り込み',
        oninput: () => {
          filterText = fs.value;
          selected = editing = folderCard = addingTo = kindClash = null;
          anchorIndex = -1;
          render();
        },
      }),
      vw = el(
        'select',
        {
          id: 'bv',
          'aria-label': '表示するもの',
          onchange: () => {
            viewFilter = vw.value;
            selected = editing = folderCard = addingTo = kindClash = null;
            anchorIndex = -1;
            render();
          },
        },
        el('option', { value: '' }, 'すべて表示'),
        el('option', { value: 'w' }, '確認が必要なものだけ'),
        el('option', { value: 'c' }, '変更したものだけ'),
        el('option', { value: 'y' }, 'よみがなを自動で付けきれなかったもの'),
      );
    renderPage(
      'まとめて編集',
      () => {
        if (!draft.cards.some(isCardAltered)) {
          bulkDraft = null;
          saveBulkDraft();
        }
        showList();
      },
      'list',
      el(
        'div',
        { class: 'stack' },
        summary,
        el(
          'p',
          { class: 'mut' },
          (draft.scope ? '「' + draft.scope + '」' : 'いちばん上') +
            'にあるフォルダとパスワードだけを直せます。フォルダの中のものは、そのフォルダを開いてから「まとめて編集」を押してください。「保存」を押すまで、元の内容は変わりません。',
        ),
        withClearButton(fs, { focus: false, cls: 'cx sx', what: '検索の文字' }),
        vw,
        numberButton,
        drop,
        host,
        bar,
      ),
    );
    view = { kind: 'bulk', re: () => (bulkDraft ? openBulkEdit(bulkDraft.scope) : showList()) };
    return render();
  }
  renderPage(
    '整える',
    null,
    'imp',
    el(
      'div',
      { class: 'stack' },
      summary,
      el(
        'p',
        { class: 'mut' },
        '種類が違う行を押して、下から選び直します。1件の途中に別のサービスが混ざっていたら、その行を押して「ここから別の1件」を選びます。間違えても「元に戻す」で戻せます。途中でやめても、続きから再開できます。',
      ),
      el(
        'details',
        { class: 'gen' },
        el('summary', { id: 'bulk' }, 'まとめて直す'),
        el('label', { class: 'chk' }, needsCheckBox, '確認が必要なものだけ表示'),
        el('p', {}, '空の行がなく、1件の行数が決まっている文章は、行数で区切れます。'),
        el(
          'div',
          { class: 'two' },
          rowsPerCard,
          el(
            'button',
            {
              id: 'numgo',
              onclick: async () => {
                if (
                  (getCards().some(c => c.lines.some(l => l.hand)) &&
                    !(await confirmYes(
                      '行数で区切り直しますか？',
                      '手で直した分も変わります。「元に戻す」で戻せます。',
                      false,
                    ))) ||
                  !session
                )
                  return;
                applyEdit('行数で区切り直す', () => {
                  const r = getCards().flatMap(c => c.lines.filter(l => !l.auto).map(l => l.raw)),
                    n = +rowsPerCard.value,
                    o = [];
                  for (let i = 0; i < r.length; i += n) o.push(r.slice(i, i + n).join('\n'));
                  draft.cards = parseCards(o.join('\n\n'));
                  selected = null;
                });
              },
            },
            '区切り直す',
          ),
        ),
        restartButton,
      ),
      numberButton,
      deleteUncheckedButton,
      startOverButton,
      host,
      bar,
    ),
  );
  view = { kind: 'tidy', re: showImport };
  render();
}
