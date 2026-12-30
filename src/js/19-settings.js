/* 更新: 新しい版を確かめ、準備ができたら読み込み直す */
const hasNewerVersion = async () =>
  (await caches.keys()).some(k => +k.match(/^temoto-kinko-v(\d+)$/)?.[1] > APP_VERSION);
async function updateApp(btn) {
  const g = await navigator.serviceWorker?.getRegistration?.();
  if (!g) throw Error('この開き方では更新できません。公開したアドレスから開いてください。');
  btn.disabled = true;
  btn.textContent = '確認しています…';
  try {
    {
      let on = true;
      try {
        await g.update();
      } catch {
        on = false;
        if (!(await hasNewerVersion()))
          throw Error('確認できませんでした。通信できる状態で、もう一度押してください。');
      }
      const n = on && (g.installing || g.waiting);
      if (n) {
        btn.textContent = '準備しています…';
        await new Promise((ok, ng) => {
          const e = () =>
              Error(
                '更新を準備できませんでした。今の版はそのまま使えます。少し時間をおいて、もう一度押してください。',
              ),
            c = () => (n.state == 'activated' ? ok() : n.state == 'redundant' && ng(e()));
          n.addEventListener('statechange', c);
          c();
          setTimeout(() => ng(e()), 60000);
        });
      }
    }
    if (!(await hasNewerVersion())) return toast('最新の版です（第' + APP_VERSION + '版）');
    try {
      sessionStorage.setItem(STORAGE_KEY + '-up', '1');
    } catch {}
    lockVault();
    location.reload();
  } finally {
    btn.disabled = false;
    btn.textContent = '更新を確認する';
  }
}

/* 設定 */
/**
 * 保存先を選ぶ画面を出して書き出す（パソコンやAndroidのChrome・Edge）。
 * id を付けると、ブラウザが前回のフォルダを覚えていて、次はそこを開く。
 * @returns 読み返して同じなら true、読み返せなければ false、やめたら null
 */
async function saveWithPicker(text, name) {
  let handle;
  try {
    handle = await window.showSaveFilePicker({
      id: 'temoto-kinko-backup',
      suggestedName: name,
      types: [{ description: 'てもと金庫のバックアップ', accept: { 'application/json': ['.json'] } }],
    });
  } catch (x) {
    if (x.name == 'AbortError') return null;
    throw Error('保存先を選ぶ画面を開けませんでした。もう一度押してください。');
  }
  try {
    const w = await handle.createWritable();
    await w.write(text);
    await w.close();
  } catch {
    throw Error('書き出せませんでした。別の場所を選んで、もう一度書き出してください。');
  }
  let saved;
  try {
    saved = await (await handle.getFile()).text();
  } catch {
    return false;
  }
  if (saved !== text) throw Error('正しく保存できませんでした。もう一度書き出してください。');
  return true;
}
const exportBackup = guard(async () => {
  const t = readStore('');
  /* 壊れたものを控えとして渡さないよう、開けることを確かめてから書き出す */
  try {
    await openEnvelope(JSON.parse(t), session.key);
  } catch {
    throw Error(
      '保存されている中身を確認できなかったため、書き出していません。前のバックアップは消さないでください。',
    );
  }
  const d = new Date(),
    z = v => String(v).padStart(2, '0'),
    name = `temoto-kinko-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}.json`,
    f = new File([t], name, { type: 'application/json' });
  let checked = false;
  if (isIOS && navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f] });
    } catch (x) {
      if (x.name == 'AbortError') return;
      throw Error('書き出せませんでした。');
    }
  } else if (window.showSaveFilePicker) {
    checked = await saveWithPicker(t, name);
    if (checked === null) return;
  } else {
    const u = URL.createObjectURL(f),
      a = el('a', { href: u, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 6e4);
  }
  tryStore('-bk', Date.now());
  revision++;
  toast(
    checked
      ? '書き出しました。正しく保存できたことも確かめました。'
      : '書き出しました。保存先にあるか確認してください。',
  );
});
/* 振動は手元のiPhoneでしか確かめられないので、作り方の違うボタンを並べて、どれが振動するか試せるようにする */
function hapticTest() {
  const a = el('button', { class: 'ht' }),
    b = el('div', { class: 'ht' }),
    c = el('button', { class: 'ht' }),
    plain = makeSwitch();
  a.type = c.type = 'button';
  a.append('1 タブと同じ作り', el('label', { class: 'tick' }, makeSwitch()));
  b.append('2 外からかぶせる', el('label', { class: 'tick' }, makeSwitch()));
  c.append('3 スイッチを直接押す', Object.assign(makeSwitch(), { className: 'tickd' }));
  plain.className = 'htp';
  return el(
    'details',
    { class: 'gen', id: 'hapt' },
    el('summary', {}, '振動しないときの確認'),
    el('p', {}, '1〜4を順に押して、ちょんと来た番号を教えてください。押しても画面は変わりません。'),
    el('div', { class: 'stack' }, a, b, c, el('label', { class: 'ht htl' }, '4 ふつうのスイッチ', plain)),
    el(
      'p',
      { class: 'mut' },
      'スイッチ部品: ' +
        ('switch' in plain ? (plain.switch ? '使える' : '印が付かない') : 'このスマホにはない'),
    ),
  );
}
function showSettings() {
  const sel = el(
    'select',
    {
      id: 'mins',
      onchange: () => {
        lockMinutes = +sel.value;
        writeStore('-mins', lockMinutes);
      },
    },
    ...[1, 3, 10].map(v => el('option', { value: v, selected: v == lockMinutes }, v + '分')),
  );
  const markTheme = () => {
      for (const b of themeButtons) {
        const on = b.dataset.v == theme;
        b.className = on ? 'main' : '';
        b.setAttribute('aria-pressed', String(on));
      }
    },
    themeButtons = [
      ['', '自動'],
      ['light', 'ライト'],
      ['dark', 'ダーク'],
    ].map(([v, label]) =>
      el(
        'button',
        {
          type: 'button',
          id: 'th-' + (v || 'auto'),
          'data-v': v,
          onclick: () => {
            theme = v;
            applyTheme();
            markTheme();
            writeStore('-theme', v);
          },
        },
        label,
      ),
    );
  markTheme();
  /* 「つける」「つけない」の2択。get で今の状態を、set で切り替えを受け取る */
  const onOff = (prefix, get, set) => {
    const mark = () => {
        for (const b of buttons) {
          const on = (b.dataset.v == 'on') == get();
          b.className = on ? 'main' : '';
          b.setAttribute('aria-pressed', String(on));
        }
      },
      buttons = [
        ['on', 'つける'],
        ['off', 'つけない'],
      ].map(([v, label]) =>
        el(
          'button',
          {
            type: 'button',
            id: prefix + v,
            'data-v': v,
            onclick: () => {
              set(v == 'on', v);
              mark();
            },
          },
          label,
        ),
      );
    mark();
    return buttons;
  };
  const motionButtons = onOff(
      'mo-',
      () => motionEnabled,
      (on, v) => {
        motionEnabled = on;
        applyMotion();
        tryStore('-motion', v);
      },
    ),
    hapticButtons = onOff(
      'ha-',
      () => hapticsEnabled,
      (on, v) => {
        hapticsEnabled = on;
        setUpHaptics();
        tryStore('-haptic', v);
      },
    );
  const pwf = (id, l) => {
    const i = el('input', { id, type: 'password', autocomplete: 'off', required: true, 'aria-label': l });
    return [el('label', {}, l, withClearButton(i, { what: l })), i];
  };
  const [a, o] = pwf('o', '今のマスターパスワード'),
    [b, n] = pwf('n1', '新しいマスターパスワード'),
    [c, r] = pwf('n2', 'もう一度入力'),
    off = el('p', { class: 'mut' }, 'オフライン利用: 未準備（公開したアドレスで開くと準備されます）');
  try {
    navigator.serviceWorker?.ready
      .then(() => (off.textContent = 'オフライン利用: 準備完了。機内モードでも開けます。'))
      .catch(() => {});
  } catch {}
  const slot = el('div');
  renderPage(
    '設定',
    null,
    'set',
    el('p', { class: 'ver' }, el('b', {}, 'バージョン 第' + APP_VERSION + '版'), ' (' + APP_DATE + ')'),
    el(
      'section',
      { class: 's' },
      el('h2', {}, '最近削除した項目'),
      el(
        'p',
        { class: 'mut' },
        trashItems.length
          ? trashItems.length + '件あります。削除してから' + TRASH_DAYS + '日間は、元に戻せます。'
          : 'ありません。削除したものは、ここに' + TRASH_DAYS + '日間残ります。',
      ),
      ...(trashItems.length
        ? [el('button', { id: 'strash', onclick: () => showTrash('set') }, '最近削除した項目を見る')]
        : []),
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, 'バックアップ'),
      el(
        'p',
        { class: 'mut' },
        (+readStore('-bk')
          ? '前回の書き出し: ' + new Date(+readStore('-bk')).toLocaleDateString('ja-JP') + '。'
          : 'まだ書き出していません。') +
          '暗号化されたまま書き出します。開くにはその時点のマスターパスワードが必要です。',
      ),
      el('button', { id: 'exp', class: 'main', onclick: exportBackup }, '書き出す'),
      el(
        'button',
        {
          id: 'imp',
          onclick: () =>
            pickFile(t => {
              const [l, i] = pwf('bp', 'バックアップのマスターパスワード');
              slot.replaceChildren(
                el(
                  'form',
                  {
                    onsubmit: guard(async () => {
                      const z = await decryptVault(t, i.value),
                        m = new Map(items.map(k => [k.id, k]));
                      const hv = new Set(items.map(fieldsSignature)),
                        nk = new Set(items.map(nameKey));
                      let sk = 0,
                        rn = 0;
                      for (const k of z.items) {
                        if (!m.has(k.id)) {
                          if (hv.has(fieldsSignature(k))) {
                            sk++;
                            continue;
                          }
                          hv.add(fieldsSignature(k));
                          let y = k;
                          if (nk.has(nameKey(k))) {
                            y = {
                              ...k,
                              name: numberedName(k.name, k.folder, x => nk.has(x)),
                              up: Date.now(),
                            };
                            rn++;
                          }
                          nk.add(nameKey(y));
                          m.set(y.id, y);
                        } else if (m.get(k.id).up < k.up) m.set(k.id, k);
                      }
                      const nf = new Map(folderMap);
                      for (const [p, v] of z.F) if (!nf.has(p) || nf.get(p).up < v.up) nf.set(p, v);
                      await commit([...m.values()], { label: 'バックアップの読み込み', folders: nf });
                      tryStore('-ch', Date.now());
                      view.old = true;
                      returnToList();
                      toast(
                        '読み込みました' +
                          (sk ? '。同じもの' + sk + '件は省きました' : '') +
                          (rn ? '。名前が重なる' + rn + '件に番号を付けました' : ''),
                      );
                    }),
                  },
                  l,
                  el('button', { id: 'impgo', class: 'main' }, '今の中身に追加する'),
                ),
              );
            }),
        },
        'バックアップを読み込む',
      ),
      slot,
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, '画面の色'),
      el('div', { class: 'three eq', role: 'group', 'aria-label': '画面の色' }, ...themeButtons),
      el('p', { class: 'mut' }, '「自動」は、スマホの設定に合わせて切り替わります。'),
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, '画面の動き'),
      el('div', { class: 'two', role: 'group', 'aria-label': '画面の動き' }, ...motionButtons),
      el(
        'p',
        { class: 'mut' },
        reducedMotion.matches
          ? 'スマホの「視差効果を減らす」がオンなので、今は動きません。'
          : '画面が横に動くのが気になるときは「つけない」にしてください。',
      ),
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, 'タブを押したときの振動'),
      el('div', { class: 'two', role: 'group', 'aria-label': 'タブを押したときの振動' }, ...hapticButtons),
      el('p', { class: 'mut' }, 'ちょん、と軽く振動します。振動しないスマホもあります。'),
      ...(isIOS ? [hapticTest()] : []),
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, 'ロックとオフライン'),
      el('label', {}, '操作しないとき自動でロックするまで', sel),
      off,
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, '操作を元に戻す'),
      el(
        'p',
        { class: 'mut' },
        undoStack.length
          ? '直前の操作: ' + undoStack[undoStack.length - 1].label
          : '戻せる操作はありません。ロックすると、それまでの操作は戻せなくなります。',
      ),
      ...(undoStack.length ? [el('button', { id: 'uv2', onclick: guard(undoVault) }, '元に戻す')] : []),
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, 'アプリの更新'),
      el(
        'p',
        { class: 'mut' },
        '新しい版があれば、途中の版を飛ばして最新版に切り替えます。切り替わると、マスターパスワードの入力画面に戻ります。中身はそのままです。',
      ),
      el('button', { id: 'upd', onclick: guard(e => updateApp(e.currentTarget)) }, '更新を確認する'),
    ),
    el(
      'section',
      { class: 's' },
      el('h2', {}, 'マスターパスワードの変更'),
      el(
        'form',
        {
          onsubmit: guard(async () => {
            const w = weakPasswordReason(n.value) || (n.value != r.value && '2つの入力が一致していません。');
            if (w) throw Error(w);
            await decryptVault(readStore(''), o.value);
            const salt = toBase64(randomBytes(16));
            const newSession = {
                key: await deriveKey(n.value, fromBase64(salt), KDF_ITERATIONS),
                salt,
                iter: KDF_ITERATIONS,
              },
              content = packVault(items, folderMap, trashItems),
              shape = v => JSON.stringify(packVault(v.items, v.F, v.T));
            /* 本番の前に、新しいパスワードを一から使って開けることと、中身が同じことを確かめる */
            const trial = await decryptVault(await encryptVault(newSession, content), n.value);
            if (shape(trial) != shape(unpackVault(content)))
              throw Error('確認に失敗したため、変更していません。今までのマスターパスワードで開きます。');
            await commit(items, { newSession });
            saveImportDraft();
            if (bulkDraft?.dirty) saveBulkDraft();
            else bulkDraft = null;
            tryStore('-ch', Date.now());
            view.old = true;
            returnToList();
            toast('変更しました。バックアップも取り直してください。');
          }),
        },
        a,
        b,
        c,
        el('button', { id: 'chg' }, '変更する'),
      ),
    ),
  );
  view = { kind: 'set', re: showSettings };
}
$('tabs').onclick = e => {
  const t = e.target.closest('button')?.dataset.t;
  if (!t) return;
  if (t != currentTab || (tabMove && !tabMove.switched)) return goTab(t);
  /* 選んでいるタブをもう一度押したら、最初の画面の一番上へ */
  if (t != 'list') return view.kind == 'trash' ? showSettings() : jumpToTop();
  if (view.kind == 'list' && !view.f && !query) return jumpToTop();
  if (dirty)
    return confirmYes('保存せずに一覧へ戻りますか？', '入力した内容は消えます。').then(ok => {
      if (ok && session) {
        query = '';
        showList(null);
      }
    });
  query = '';
  showList(null);
  scroller.scrollTop = 0;
};
/* 入力の途中で鍵を押し間違えても、いきなり消えないようにする */
$('lock').onclick = async () => {
  const typing = dirty || Object.values(tabPages).some(p => p.raw);
  if (!typing || (await confirmYes('ロックしますか？', '入力の途中のものは、保存されずに消えます。')))
    lockVault();
};
