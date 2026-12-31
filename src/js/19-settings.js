/* 設定 */
const passwordField = (id, label) => {
    const input = el('input', {
      id,
      type: 'password',
      autocomplete: 'off',
      'aria-label': label,
    });
    return [el('label', {}, label, withClearButton(input, { what: label })), input];
  },
  settingSection = (title, ...children) => el('section', { class: 's' }, el('h2', {}, title), ...children);
/**
 * 並べて選ぶボタン。選んでいるものを黄色にする
 * @param choices [値, 文字, id] の並び
 */
function choiceButtons(label, choices, current, choose) {
  const buttons = choices.map(([value, text, id]) =>
      el(
        'button',
        {
          type: 'button',
          id,
          onclick: () => {
            choose(value);
            mark();
          },
        },
        text,
      ),
    ),
    mark = () =>
      buttons.forEach((b, i) => {
        const on = choices[i][0] === current();
        b.className = on ? 'main' : '';
        b.setAttribute('aria-pressed', String(on));
      });
  mark();
  return el(
    'div',
    { class: choices.length == 3 ? 'three eq' : 'two', role: 'group', 'aria-label': label },
    ...buttons,
  );
}
const onOffButtons = (label, id, current, choose) =>
  choiceButtons(
    label,
    [
      [true, 'つける', id + '-on'],
      [false, 'つけない', id + '-off'],
    ],
    current,
    choose,
  );

const versionSection = () =>
  el(
    'section',
    { class: 's' },
    el('p', { class: 'ver' }, el('b', {}, 'バージョン 第' + APP_VERSION + '版'), ' (' + APP_DATE + ')'),
    el('button', { id: 'upd', onclick: guard(e => updateApp(e.currentTarget)) }, '更新を確認する'),
    mutedText('新しい版に切り替わると、マスターパスワードの入力画面に戻ります。中身はそのままです。'),
  );
const undoSection = () => {
  const last = undoStack[undoStack.length - 1];
  return settingSection(
    '操作を元に戻す',
    mutedText(
      last
        ? '直前の操作: ' + last.label
        : '戻せる操作はありません。ロックすると、それまでの操作は戻せなくなります。',
    ),
    ...(last ? [el('button', { id: 'uv2', onclick: guard(undoVault) }, '元に戻す')] : []),
  );
};
const trashSection = () =>
  settingSection(
    '最近削除した項目',
    mutedText(
      trashItems.length
        ? trashItems.length + '件あります。削除してから' + TRASH_DAYS + '日間は、元に戻せます。'
        : 'ありません。削除したものは、ここに' + TRASH_DAYS + '日間残ります。',
    ),
    ...(trashItems.length
      ? [el('button', { id: 'strash', onclick: () => showTrash('set') }, '最近削除した項目を見る')]
      : []),
  );
function backupSection() {
  const formBox = el('div', { class: 'slot' }),
    exportedAt = +readStore('-bk');
  return settingSection(
    'バックアップ',
    mutedText(
      (exportedAt
        ? '前回の書き出し: ' + new Date(exportedAt).toLocaleDateString('ja-JP') + '。'
        : 'まだ書き出していません。') +
        '暗号化されたまま書き出します。開くにはその時点のマスターパスワードが必要です。',
    ),
    el('button', { id: 'exp', class: 'main', onclick: exportBackup }, '書き出す'),
    el(
      'button',
      { id: 'imp', onclick: () => pickFile(text => formBox.replaceChildren(backupForm(text))) },
      'バックアップを読み込む',
    ),
    formBox,
  );
}
const themeSection = () =>
  settingSection(
    '画面の色',
    choiceButtons(
      '画面の色',
      [
        ['', '自動', 'th-auto'],
        ['light', 'ライト', 'th-light'],
        ['dark', 'ダーク', 'th-dark'],
      ],
      () => theme,
      value => {
        theme = value;
        applyTheme();
        writeStore('-theme', value);
      },
    ),
    mutedText('「自動」は、スマホの設定に合わせて切り替わります。'),
  );
const motionSection = () =>
  settingSection(
    '画面の動き',
    onOffButtons(
      '画面の動き',
      'mo',
      () => motionEnabled,
      on => {
        motionEnabled = on;
        applyMotion();
        tryStore('-motion', on ? 'on' : 'off');
      },
    ),
    mutedText(
      reducedMotion.matches
        ? 'スマホの「視差効果を減らす」がオンなので、今は動きません。'
        : '画面が横に動くのが気になるときは「つけない」にしてください。',
    ),
  );
const hapticSection = () =>
  settingSection(
    '振動',
    onOffButtons(
      '振動',
      'ha',
      () => hapticsEnabled,
      on => {
        hapticsEnabled = on;
        setUpHaptics();
        tryStore('-haptic', on ? 'on' : 'off');
      },
    ),
    mutedText(
      '下のタブや、行を横に払って出たボタンを押したときと、並べ替えたときに、ちょんと軽く振動します。振動しないスマホもあります。',
    ),
  );
function lockSection() {
  const minutes = el(
      'select',
      {
        id: 'mins',
        onchange: () => {
          lockMinutes = +minutes.value;
          writeStore('-mins', lockMinutes);
        },
      },
      ...[1, 3, 10].map(m => el('option', { value: m, selected: m == lockMinutes }, m + '分')),
    ),
    offline = mutedText('オフライン利用: 未準備（公開したアドレスで開くと準備されます）');
  try {
    navigator.serviceWorker?.ready
      .then(() => (offline.textContent = 'オフライン利用: 準備完了。機内モードでも開けます。'))
      .catch(() => {});
  } catch {}
  return settingSection(
    'ロックとオフライン',
    el('label', {}, '操作しないとき自動でロックするまで', minutes),
    offline,
  );
}
/* マスターパスワードを変える。本番の前に、新しいパスワードだけで開けることと、中身が同じことを確かめる */
async function changeMasterPassword(newPassword) {
  const salt = toBase64(randomBytes(16)),
    newSession = {
      key: await deriveKey(newPassword, fromBase64(salt), KDF_ITERATIONS),
      salt,
      iter: KDF_ITERATIONS,
    },
    content = packVault(items, folderMap, trashItems),
    shape = v => JSON.stringify(packVault(v.items, v.F, v.T)),
    trial = await decryptVault(await encryptVault(newSession, content), newPassword);
  if (shape(trial) != shape(unpackVault(content)))
    throw Error('確認に失敗したため、変更していません。今までのマスターパスワードで開きます。');
  await commit(items, { newSession });
  saveImportDraft();
  if (bulkDraft?.dirty) saveBulkDraft();
  else bulkDraft = null;
  tryStore('-ch', Date.now());
}
function masterPasswordSection() {
  const [oldLabel, oldInput] = passwordField('o', '今のマスターパスワード'),
    [newLabel, newInput] = passwordField('n1', '新しいマスターパスワード'),
    [againLabel, againInput] = passwordField('n2', 'もう一度入力');
  return settingSection(
    'マスターパスワードの変更',
    el(
      'form',
      {
        noValidate: true,
        onsubmit: guard(async () => {
          requireText(oldInput, '今のマスターパスワードを入力してください。');
          const problem = weakPasswordReason(newInput.value);
          if (problem) throw fieldError(newInput, problem);
          if (newInput.value != againInput.value)
            throw fieldError(againInput, '2つの入力が一致していません。');
          await decryptVault(readStore(''), oldInput.value).catch(() => {
            throw fieldError(oldInput, '今のマスターパスワードが違います。');
          });
          await changeMasterPassword(newInput.value);
          view.old = true;
          returnToList();
          toast('変更しました。バックアップも取り直してください。');
        }),
      },
      oldLabel,
      newLabel,
      againLabel,
      el('button', { id: 'chg' }, '変更する'),
    ),
  );
}
function showSettings() {
  renderPage(
    '設定',
    null,
    'set',
    versionSection(),
    trashSection(),
    undoSection(),
    backupSection(),
    themeSection(),
    motionSection(),
    hapticSection(),
    lockSection(),
    masterPasswordSection(),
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
