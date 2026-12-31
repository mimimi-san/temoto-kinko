/* 補足の説明。薄い字で出す */
const mutedText = text => el('p', { class: 'mut' }, text);
/* 項目に合ったキーボードを出す。IDやパスワードは英字、電話番号はテンキー */
const INPUT_MODES = {
    user: 'email',
    lid: 'email',
    mail: 'email',
    pw: 'email',
    tel: 'tel',
    url: 'url',
    pin: 'email',
    card: 'numeric',
    exp: 'numeric',
    cvc: 'numeric',
    pw2: 'email',
    rec: 'email',
  },
  setKeyboard = (i, k) => {
    i.inputMode = INPUT_MODES[k] || 'text';
    return i;
  };
/**
 * 名前やフォルダ名など、日本語も入れる1行の欄。
 * ふつうの入力欄だと、iPhoneが「ログイン名」や「氏名」の欄だと思い込み、変換の候補の代わりに
 * 自動入力の案内を出してしまう。自動入力の対象にならない複数行の欄を、1行に見せて使う
 */
const textBox = props => {
  const i = el('textarea', {
    rows: 1,
    autocomplete: 'off',
    autocapitalize: 'off',
    enterKeyHint: 'done',
    ...props,
  });
  i.classList.add('one');
  i.wrap = 'off';
  i.addEventListener('keydown', e => {
    if (e.key != 'Enter' || e.isComposing || e.keyCode == 229) return;
    e.preventDefault();
    i.blur();
  });
  i.addEventListener('input', e => {
    if (!e.isComposing && /[\r\n]/.test(i.value)) i.value = i.value.replace(/\s*[\r\n]+\s*/g, ' ');
  });
  return i;
};
/* 直前の操作を取り消す。戻した分は新しい変更として扱う */
async function undoVault() {
  const last = undoStack[undoStack.length - 1];
  if (!last) return;
  const before = { items: new Set(items), folders: folderMap },
    now = Date.now(),
    current = new Map(items.map(x => [x.id, JSON.stringify(x)]));
  await commit(
    last.items.map(x => (current.get(x.id) === JSON.stringify(x) ? x : { ...x, up: now })),
    {
      folders: new Map(
        [...last.folders].map(([path, v]) => [
          path,
          JSON.stringify(v) == JSON.stringify(folderMap.get(path)) ? v : { ...v, up: now },
        ]),
      ),
      trash: last.trash,
    },
  );
  undoStack.pop();
  if (last.undoDraft && !importDraft?.cards) {
    importDraft = last.undoDraft;
    saveImportDraft();
  }
  markChanged();
  showList();
  toast('元に戻しました：' + last.label);
  sendRowsAway();
  /* 戻ってきたものを示す */
  markRows([
    ...items.filter(x => !before.items.has(x)).map(x => 'i:' + x.id),
    ...[...folderMap.keys()].filter(p => !before.folders.has(p)).map(p => 'f:' + p),
  ]);
}
/* 中身を差し替える。前からあるものは動かさず、変わったところだけに触る */
function replaceChanged(box, next) {
  const keep = new Set(next);
  for (const e of [...box.children]) if (!keep.has(e)) e.remove();
  let at = box.firstChild;
  for (const e of next) e == at ? (at = at.nextSibling) : box.insertBefore(e, at);
}
let toastTimer;
const toast = m => {
  $('toast')
    .getAnimations?.()
    .forEach(a => a.id == 'out' && a.cancel());
  $('toast').textContent = m;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (!canAnimate()) return ($('toast').hidden = true);
    $('toast')
      .animate({ opacity: 0 }, { id: 'out', duration: 220 })
      .finished.then(
        () => ($('toast').hidden = true),
        () => {},
      );
  }, 3500);
};
const el = (t, p = {}, ...c) => {
  const e = document.createElement(t);
  for (const k in p)
    k == 'class' ? (e.className = p[k]) : k.includes('-') ? e.setAttribute(k, p[k]) : (e[k] = p[k]);
  e.append(...c);
  return e;
};
/* はい・いいえの確認。出た直後の0.4秒は受け付けず、同じ場所を続けて押しても進まないようにする */
let dialogResolve = null;
function closeDialog(v = null) {
  const f = dialogResolve;
  dialogResolve = null;
  fadeOutDialog();
  $('dlg').hidden = true;
  $('dlg').className = '';
  $('dlg').firstElementChild.replaceChildren();
  if (f) f(v);
}
function showDialog(title, message, buttons, extra) {
  closeDialog();
  dropDialogGhost();
  document.activeElement?.blur?.();
  const openedAt = Date.now(),
    mk = ([l, v, c]) =>
      el(
        'button',
        {
          type: 'button',
          class: c || '',
          'data-v': String(v),
          onclick: () => {
            if (Date.now() - openedAt > 400) closeDialog(typeof v == 'function' ? v() : v);
          },
        },
        l,
      ),
    b = buttons.map(mk);
  $('dlg').firstElementChild.replaceChildren(
    el('p', { id: 'dmsg', class: 'st1' }, title),
    ...(message ? [el('p', {}, message)] : []),
    ...(extra || []),
    el('div', { class: buttons.length == 2 && !extra ? 'two' : 'stack' }, ...b),
  );
  $('dlg').hidden = false;
  $('dlg').onclick = e => {
    if (e.target == $('dlg') && Date.now() - openedAt > 400) closeDialog();
  };
  return new Promise(f => (dialogResolve = f));
}
/* 下から出る大きな画面。閉じたときの答えを返す */
function openSheet(className, ...content) {
  closeDialog();
  dropDialogGhost();
  document.activeElement?.blur?.();
  const openedAt = Date.now();
  $('dlg').firstElementChild.replaceChildren(...content);
  $('dlg').className = className;
  $('dlg').hidden = false;
  $('dlg').onclick = e => {
    if (e.target == $('dlg') && Date.now() - openedAt > 400) closeDialog();
  };
  return new Promise(resolve => (dialogResolve = resolve));
}
const confirmYes = (msg, sub, danger = true) =>
  showDialog(msg, sub, [
    ['いいえ', false],
    ['はい', true, danger ? 'del' : 'main'],
  ]);
/**
 * 入力の間違いは、間違えている欄を赤い枠にして、すぐ下に理由を出す。上に重ねて出すと、直したい欄が隠れてしまう。
 * throw fieldError(欄, 理由, 直し方) と書けば、guard が出す。欄に触ると消える
 * @param fix 押すだけで直せるときのボタン {label, go}
 */
const fieldError = (field, message, fix) => Object.assign(Error(message), { field, fix });
/* 空のままなら、その欄を知らせて止める */
const requireText = (input, message) => {
  if (!input.value.trim()) throw fieldError(input, message);
};
function clearFieldErrors() {
  for (const e of document.querySelectorAll('.ferr')) e.remove();
  for (const e of document.querySelectorAll('[aria-invalid]')) e.removeAttribute('aria-invalid');
}
function showFieldError(input, message, fix) {
  clearFieldErrors();
  if (!input.isConnected) return showProblem(message);
  const box = el(
    'div',
    { class: 'ferr', role: 'alert' },
    el('p', { class: 'err' }, message),
    ...(fix
      ? [
          el(
            'button',
            {
              type: 'button',
              onclick: () => {
                clearFieldErrors();
                fix.go();
              },
            },
            fix.label,
          ),
        ]
      : []),
  );
  input.setAttribute('aria-invalid', 'true');
  (input.closest('.sr') || input).after(box);
  input.addEventListener('input', clearFieldErrors, { once: true });
  /* 欄と理由の両方が見えていなければ、見える所まで送る */
  const area = input.closest('#view') ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight },
    bar = $('view').querySelector('.bar')?.getBoundingClientRect().top || Infinity;
  if (
    input.getBoundingClientRect().top < area.top + 30 ||
    box.getBoundingClientRect().bottom > Math.min(area.bottom, bar)
  )
    input.scrollIntoView({ block: 'center' });
}
/* 欄に関係のない失敗。すぐ消えると読めないので、押すまで残す */
function showProblem(message) {
  if (!session) return toast(message);
  $('toast').hidden = true;
  showDialog('できませんでした', message, [['わかりました', 'ok', 'main']]);
}
const guard = f => async e => {
  e?.preventDefault?.();
  if (busy) return;
  busy = true;
  clearFieldErrors();
  try {
    await f(e);
  } catch (x) {
    if (x.field) showFieldError(x.field, x.message, x.fix);
    else
      showProblem(
        x.name == 'QuotaExceededError'
          ? '保存できませんでした。端末の空き容量を確認してください。'
          : x.message || '失敗しました。',
      );
  } finally {
    busy = false;
  }
};
