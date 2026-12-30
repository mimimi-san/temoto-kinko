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
    if (d <= 100 && scrollY != (statusTap.on ? statusTap.offset : 0))
      scrollTo(0, statusTap.on ? statusTap.offset : 0);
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
   押したことはアプリに届かず、iPhoneはページ全体を一番上へ戻そうとするだけ。
   そこで、ページ全体を見えない分だけ下げておき、勝手に0へ戻ったら押されたとみなす */
const statusTap = {
  offset: 8,
  allowed: false,
  on: false,
  quietUntil: 0,
  touching: false,
  lastTouch: 0,
  stuck: 0,
  start: null,
  /* 金庫を開けていて、入力中でないときだけ使う。入力中はキーボードの動きに影響しないよう元の形にする */
  sync() {
    const on = this.allowed && !!session && !document.body.classList.contains('kb');
    if (on == this.on) return;
    this.on = on;
    document.documentElement.classList.toggle('tap', on);
    this.quiet(600);
    if (on) this.reset();
    else scrollTo(0, 0);
  },
  /* 向きを変えたときなど、押していないのに位置がずれる間は見張りを休む */
  quiet(ms) {
    this.quietUntil = Date.now() + ms;
    setTimeout(() => this.reset(), ms - 100);
  },
  disable() {
    this.allowed = false;
    this.sync();
    tryStore('-tap', 'off');
  },
  reset() {
    if (this.on && !this.touching && !fitToKeyboard.on && Math.abs(scrollY - this.offset) > 0.5)
      scrollTo(0, this.offset);
  },
};
statusTap.allowed = isIOS && isStandalone() && readStore('-tap') != 'off';
if (statusTap.allowed) {
  let settle = 0;
  addEventListener(
    'scroll',
    e => {
      if (e.target != document || !statusTap.on) return;
      const now = Date.now(),
        idle = !statusTap.touching && now - statusTap.lastTouch > 400 && now > statusTap.quietUntil;
      if (idle && scrollY < 1 && !fitToKeyboard.on && !isTextField(document.activeElement)) jumpToTop();
      clearTimeout(settle);
      settle = setTimeout(() => statusTap.reset(), 120);
    },
    { passive: true, capture: true },
  );
  document.addEventListener(
    'touchstart',
    e => {
      const t = e.touches[0];
      statusTap.touching = true;
      statusTap.start =
        e.touches.length == 1 && scroller.contains(e.target) && !e.target.closest('input,textarea,select')
          ? { y: t.clientY, x: t.clientX, top: scroller.scrollTop }
          : null;
    },
    { passive: true, capture: true },
  );
  const end = e => {
    if (e.touches.length) return;
    statusTap.touching = false;
    statusTap.lastTouch = Date.now();
    setTimeout(() => statusTap.reset(), 500);
    /* 念のため: 払っても一覧が動かないことが続いたら、この仕組みがじゃまをしているとみて止める */
    const from = statusTap.start,
      t = e.changedTouches[0];
    if (!from || e.type != 'touchend') return;
    const d = from.y - t.clientY,
      room = d > 0 ? scroller.scrollHeight - scroller.clientHeight - from.top : from.top;
    if (Math.abs(d) < 60 || Math.abs(t.clientX - from.x) > 40 || room < 30) return;
    statusTap.stuck = Math.abs(scroller.scrollTop - from.top) < 1 ? statusTap.stuck + 1 : 0;
    if (statusTap.stuck >= 2) statusTap.disable();
  };
  document.addEventListener('touchend', end, { passive: true, capture: true });
  document.addEventListener('touchcancel', end, { passive: true, capture: true });
  const watch = new MutationObserver(() => statusTap.sync());
  watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  watch.observe($('app'), { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', () => statusTap.on && statusTap.quiet(600));
  document.addEventListener('visibilitychange', () => statusTap.on && statusTap.quiet(600));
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
