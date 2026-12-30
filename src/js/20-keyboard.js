/* キーボードの扱い。画面酔いを防ぐため、瞬間的に飛ぶ動きをなくす
 入力欄を選んだとき: 上寄り〜中央へなめらかに動かす。はじめから見やすい位置にあれば動かさない
 閉じるとき: 一覧は動かさず、先に全体の高さへ戻す。キーボードだけが下へ消えて見える */
let revealTimers = [],
  keyboardHeight = 0,
  bottomPad = null,
  gliding = null,
  fitTimer = 0;
const touchPointer = matchMedia('(pointer:coarse)'),
  reducedMotion = matchMedia('(prefers-reduced-motion:reduce)'),
  layoutHeight = () => document.documentElement.clientHeight,
  scrollerOf = a => (isTextField(a) ? a.closest('#scr,#gate') : null),
  stickyBarOf = (sc, a) => [...sc.querySelectorAll('.bar')].find(x => x.offsetHeight && !x.contains(a));
/* スマホの入力中は下のボタンを隠すので、場所を取らないものとして数える */
const barHeight = b => (b && !touchPointer.matches ? b.offsetHeight : 0);
const removeBottomPad = () => {
  if (bottomPad) {
    bottomPad.remove();
    bottomPad = null;
  }
};
/* なめらかに動かす。指で触れたらその場で止める */
function stopGlide(jump) {
  if (!gliding) return;
  cancelAnimationFrame(gliding.id);
  if (jump) gliding.sc.scrollTop = gliding.to;
  gliding = null;
}
function glide(sc, to, from = sc.scrollTop) {
  stopGlide();
  const d = to - from;
  if (Math.abs(d) < 3 || reducedMotion.matches) {
    sc.scrollTop = to;
    return;
  }
  const t0 = performance.now(),
    D = Math.min(360, 200 + Math.abs(d) * 0.35),
    g = (gliding = { sc, to, id: 0 }),
    f = () => {
      if (gliding != g) return;
      const k = Math.min(1, (performance.now() - t0) / D);
      sc.scrollTop = from + d * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
      if (k < 1) g.id = requestAnimationFrame(f);
      else gliding = null;
    };
  sc.scrollTop = from;
  g.id = requestAnimationFrame(f);
}
/* 欄をどこまで動かすか。見やすい範囲にあれば null */
function targetScroll(a, sc, open) {
  const y = gliding && gliding.sc == sc ? gliding.to - sc.scrollTop : 0,
    r = a.getBoundingClientRect(),
    v = sc.getBoundingClientRect(),
    sh = $('sheet'),
    b = stickyBarOf(sc, a),
    t = v.top,
    z =
      (open
        ? v.bottom
        : (keyboardHeight ? layoutHeight() - keyboardHeight : layoutHeight() * 0.54) -
          (sc == scroller && !sh.hidden ? sh.offsetHeight : 0)) - barHeight(b),
    h = z - t,
    top = r.top - y,
    bot = r.bottom - y,
    c = (top + bot) / 2;
  if (r.height > h * 0.8) return top >= t && top < t + h * 0.3 ? null : sc.scrollTop + y + top - t - 12;
  if (top >= t + 8 && bot <= z - 8 && c <= t + h * 0.62) return null;
  return Math.max(0, sc.scrollTop + y + c - t - h * 0.38);
}
/* 一番下の欄でも上げられるように、足りない分だけ余白を足す */
function ensureScrollRoom(sc, to, a) {
  const over = to - (sc.scrollHeight - sc.clientHeight);
  if (over <= 0) return;
  const b = stickyBarOf(sc, a);
  if (!bottomPad) {
    bottomPad = el('div', { 'aria-hidden': 'true' });
    b ? b.before(bottomPad) : (sc == scroller ? $('view') : sc.firstElementChild).append(bottomPad);
  }
  bottomPad.style.height = bottomPad.offsetHeight + over + 4 + 'px';
}
/* 直前の位置を覚えておき、ブラウザが先に飛ばしたときも、元の位置からなめらかに動かす */
for (const q of [scroller, document.getElementById('gate')])
  q.addEventListener('scroll', () => (q.y0 = q.scrollTop), { passive: true });
function bringFieldIntoView() {
  const a = document.activeElement,
    sc = scrollerOf(a);
  if (!sc) return;
  const from = gliding || sc.y0 == null ? sc.scrollTop : sc.y0;
  let to = targetScroll(a, sc, fitToKeyboard.on);
  if (to === null) {
    if (Math.abs(sc.scrollTop - from) < 3) return;
    to = sc.scrollTop;
  }
  ensureScrollRoom(sc, to, a);
  if (fitToKeyboard.on) return glide(sc, to, from);
  stopGlide();
  sc.scrollTop = to;
  requestAnimationFrame(() => {
    if (document.activeElement == a) glide(sc, to, from);
  });
}
const revealField = () => {
  const a = document.activeElement,
    sc = scrollerOf(a);
  if (!sc || gliding) return;
  const r = a.getBoundingClientRect(),
    v = sc.getBoundingClientRect(),
    b = stickyBarOf(sc, a);
  if (r.top >= v.top && r.bottom <= v.bottom - barHeight(b)) return;
  const to = targetScroll(a, sc, true);
  if (to !== null) {
    ensureScrollRoom(sc, to, a);
    glide(sc, to);
  }
};
const cancelReveal = () => {
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
  },
  scheduleReveal = () => {
    cancelReveal();
    revealTimers = [60, 420].map(d => setTimeout(revealField, d));
  };
/* 行やカードが見える位置まで、必要な分だけなめらかに動かす */
function glideToElement(e, top = 8, low = 12, want) {
  if (!e?.isConnected) return;
  const r = e.getBoundingClientRect(),
    v = scroller.getBoundingClientRect(),
    y = gliding && gliding.sc == scroller ? gliding.to - scroller.scrollTop : 0,
    a = r.top - y - v.top,
    b = v.bottom - (r.bottom - y);
  if (want) {
    if (a >= 0 && a <= scroller.clientHeight * want) return;
    glide(scroller, Math.max(0, scroller.scrollTop + y + a - top));
    return;
  }
  if (a < top) glide(scroller, Math.max(0, scroller.scrollTop + y + a - top));
  else if (b < low) glide(scroller, scroller.scrollTop + y + Math.min(low - b, a - top));
}
const visualView = window.visualViewport;
/* 2本指の拡大・縮小を止める。iPhoneは設定だけでは止まらないので、動きそのものを受け付けない */
for (const n of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(n, e => e.preventDefault(), { passive: false });
document.addEventListener(
  'touchmove',
  e => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('dblclick', e => e.preventDefault());
function fitToKeyboard() {
  if (!visualView || visualView.scale > 1.01) return;
  const R = document.documentElement.style,
    d = layoutHeight() - visualView.height,
    kb = isTextField(document.activeElement) && d > 100;
  if (kb) {
    const first = keyboardHeight != d;
    keyboardHeight = d;
    R.setProperty('--vh', visualView.height + 'px');
    R.setProperty('--vt', Math.max(0, visualView.offsetTop) + 'px');
    if (first || !fitToKeyboard.on) scheduleReveal();
    fitToKeyboard.on = true;
  } else {
    /* キーボードだけが閉じて欄の選択が残ったら、選択も外す。隠した下のボタンとメニューを戻すため */
    if (fitToKeyboard.on)
      setTimeout(() => {
        if (!fitToKeyboard.on && isTextField(document.activeElement)) document.activeElement.blur();
      }, 300);
    fitToKeyboard.on = false;
    R.removeProperty('--vh');
    if (visualView.offsetTop < 1 || d <= 100) R.removeProperty('--vt');
    if (d <= 100 && scrollY && !statusTap.on) scrollTo(0, 0);
  }
}
if (visualView) {
  visualView.addEventListener('resize', fitToKeyboard);
  visualView.addEventListener('scroll', fitToKeyboard);
}
addEventListener('focusin', e => {
  if (!isTextField(e.target)) return;
  clearTimeout(fitTimer);
  if (touchPointer.matches) {
    fitToKeyboard();
    bringFieldIntoView();
  }
});
/* 欄から欄へ移るときは一瞬だけ選択が外れる。閉じたと早合点して画面の高さを変えない */
addEventListener('focusout', () => {
  cancelReveal();
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitToKeyboard, 60);
});
/* iPhoneが自動で画面をずらすのを止めるため、欄に触れたらこちらで選択する。長押しと、選択済みの欄はそのまま */
let touchStartPoint = null;
document.addEventListener(
  'touchstart',
  e => {
    stopGlide();
    touchStartPoint =
      e.touches.length == 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
  },
  { passive: true, capture: true },
);
document.addEventListener(
  'touchend',
  e => {
    const a = e.target,
      q = e.changedTouches[0];
    if (
      !touchStartPoint ||
      e.defaultPrevented ||
      !isTextField(a) ||
      a.readOnly ||
      a.disabled ||
      a == document.activeElement ||
      Date.now() - touchStartPoint.t > 450 ||
      Math.hypot(q.clientX - touchStartPoint.x, q.clientY - touchStartPoint.y) > 10 ||
      !e.cancelable
    )
      return;
    e.preventDefault();
    a.focus({ preventScroll: true });
    try {
      if (a.id != 'src') a.setSelectionRange(a.value.length, a.value.length);
    } catch {}
  },
  { passive: false },
);
for (const n of ['touchmove', 'wheel'])
  addEventListener(
    n,
    () => {
      cancelReveal();
      stopGlide();
      if (bottomPad && !isTextField(document.activeElement)) {
        const sc = bottomPad.closest('#scr,#gate');
        if (!sc || sc.scrollTop <= sc.scrollHeight - bottomPad.offsetHeight - sc.clientHeight)
          removeBottomPad();
      }
    },
    { passive: true, capture: true },
  );
/* 下のパネルで入力中に一覧を動かしたら、キーボードを閉じる。入力した文字は残る */
scroller.addEventListener(
  'touchmove',
  () => {
    const a = document.activeElement;
    if (a && $('sheet').contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) a.blur();
  },
  { passive: true },
);
/* 一番上へ戻る。動きは付けず、すぐ切り替える */
function jumpToTop() {
  if (!session || !$('dlg').hidden || scroller.scrollTop < 1) return;
  stopMomentum();
  scroller.scrollTop = 0;
}
/* 時計のあたりを押すと、一番上へ戻る（ホーム画面から開いたiPhoneだけ）。
   押したことはアプリに届かず、iPhoneがページ全体を一番上へゆっくり動かすだけ。
   そこで、ページ全体を見えない分だけ下げておき、触っていないのに上へ動き出したら、押されたとみなす。
   見える部品は全部固定してあるので、画面は動かない */
const statusTap = {
  offset: 40,
  allowed: isIOS && isStandalone(),
  on: false,
  quietUntil: 0,
  fingers: 0,
  lastTouch: 0,
  settleTimer: 0,
  stuck: 0,
  start: null,
  log: [],
  /* 金庫を開けていて、入力中でないときだけ使う。入力中はキーボードの動きに影響しないよう元の形にする */
  sync() {
    const on = this.allowed && !!session && !document.body.classList.contains('kb');
    if (on == this.on) return;
    this.on = on;
    document.documentElement.classList.toggle('tap', on);
    if (on) this.settle(0, 300);
    else {
      clearTimeout(this.settleTimer);
      scrollTo(0, 0);
    }
  },
  /* 待つ位置へ戻す。iPhoneの動きを途中で打ち消さないよう、落ち着くまで待つ */
  settle(wait, quiet) {
    this.quietUntil = Date.now() + wait + quiet;
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      if (this.on && Math.abs(scrollY - this.offset) > 0.5) scrollTo(0, this.offset);
    }, wait);
  },
  note(text) {
    const d = new Date();
    this.log = [d.toLocaleTimeString('ja-JP') + ' ' + text, ...this.log].slice(0, 6);
    this.onlog?.();
  },
  onScroll() {
    if (!this.on || scrollY > this.offset - 1) return;
    /* 見張りを休んでいる間にずれたら、落ち着いてから待つ位置へ戻すだけ */
    if (Date.now() < this.quietUntil) return this.settle(400, 200);
    /* 触った知らせが途切れたままのことがあるので、古いものは数えない */
    const touching = this.fingers > 0 && Date.now() - this.lastTouch < 1500,
      typing = fitToKeyboard.on || isTextField(document.activeElement);
    this.note(
      '上へ動いた ' +
        this.offset +
        '→' +
        Math.round(scrollY) +
        (touching ? '（指あり）' : typing ? '（入力中）' : ''),
    );
    if (!touching && !typing) jumpToTop();
    this.settle(700, 200);
  },
  /* 一覧のスクロールをじゃましていたら、開き直すまで止める */
  checkStuck(t) {
    const from = this.start;
    this.start = null;
    if (!from) return;
    const d = from.y - t.clientY,
      room = d > 0 ? scroller.scrollHeight - scroller.clientHeight - from.top : from.top;
    if (Math.abs(d) < 80 || Math.abs(t.clientX - from.x) > 40 || room < 60) return;
    this.stuck = Math.abs(scroller.scrollTop - from.top) < 1 ? this.stuck + 1 : 0;
    if (this.stuck < 3) return;
    this.allowed = false;
    this.note('スクロールのじゃまになったので止めました');
    this.sync();
  },
};
/* 前の版が残した「止めた」の印は使わない */
removeStore('-tap');
if (statusTap.allowed) {
  addEventListener('scroll', e => e.target == document && statusTap.onScroll(), {
    passive: true,
    capture: true,
  });
  for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel'])
    addEventListener(
      n,
      e => {
        statusTap.fingers = e.touches.length;
        statusTap.lastTouch = Date.now();
        const t = e.changedTouches[0];
        if (n == 'touchstart')
          statusTap.start =
            e.touches.length == 1 && scroller.contains(e.target) && !e.target.closest('input,textarea,select')
              ? { y: t.clientY, x: t.clientX, top: scroller.scrollTop }
              : null;
        else if (n == 'touchend') statusTap.checkStuck(t);
      },
      { passive: true, capture: true },
    );
  const watch = new MutationObserver(() => statusTap.sync());
  watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  watch.observe($('app'), { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', () => statusTap.on && statusTap.settle(400, 300));
  document.addEventListener('visibilitychange', () => statusTap.on && statusTap.settle(400, 300));
}
/* 時計のすぐ下の黄色い帯でも、同じように戻る */
{
  const band = document.querySelector('header');
  let press = null;
  /* 入力中かどうかは、押した瞬間に見る。指を離すころには欄の選択が外れていることがある */
  band.addEventListener('pointerdown', e => {
    press =
      e.target.closest('button') || isTextField(document.activeElement)
        ? null
        : { x: e.clientX, y: e.clientY, at: Date.now() };
  });
  band.addEventListener('pointerup', e => {
    const p = press;
    press = null;
    if (p && Date.now() - p.at < 500 && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10) jumpToTop();
  });
}
/* 左端から右へ払うと、戻る。ホーム画面から開いたときだけ（Safariでは、ブラウザの戻る操作とぶつかる） */
{
  let from = null;
  addEventListener(
    'touchstart',
    e => {
      const t = e.touches[0];
      from =
        e.touches.length == 1 && t.clientX < 24 && isStandalone() ? { x: t.clientX, y: t.clientY } : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchend',
    e => {
      const t = e.changedTouches[0],
        ok = from && t.clientX - from.x > 80 && Math.abs(t.clientY - from.y) < 60;
      from = null;
      if (ok && session && $('dlg').hidden && !$('back').hidden) $('back').click();
    },
    { passive: true },
  );
}
/* 文字の入力中は、下のメニューを隠す(スマホだけ) */
if (matchMedia('(pointer:coarse)').matches) {
  let kt;
  const f = e => /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/checkbox|range|file/.test(e.target.type);
  addEventListener('focusin', e => {
    if (f(e)) {
      clearTimeout(kt);
      document.body.classList.add('kb');
    }
  });
  addEventListener('focusout', () => {
    clearTimeout(kt);
    kt = setTimeout(() => document.body.classList.remove('kb'), 250);
  });
}
