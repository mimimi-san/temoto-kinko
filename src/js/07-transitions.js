/* 画面を切り替えるときの動き。奥へ進むと右から、戻ると右へ抜ける（iPhoneのほかのアプリと同じ向き）
   切り替えそのものは今までどおりその場で終わらせ、前の画面の抜け殻を使って見た目だけを動かす。
   だから、途中で何が起きても finishSlide() を呼べば、いつでも正しい画面だけが残る */
let motionEnabled = readStore('-motion') != 'off',
  slide = null,
  pendingSlide = null,
  goingBack = false,
  pressBlocked = false,
  dialogGhost = null,
  tabMove = null;
/* 長さと緩急は、iPhone標準の画面切り替えに近いもの。はじめに大きく動き、最後はゆっくり止まる
   LOCK_MS を過ぎれば見た目はほぼ動き終わっているので、止まりきる前でも次を押せるようにする */
const SLIDE_MS = 480,
  LOCK_MS = 300,
  TAB_MS = 260,
  SLIDE_EASE = 'cubic-bezier(.36,.66,.04,1)',
  SOFT_EASE = 'cubic-bezier(.4,0,.2,1)',
  canAnimate = () => motionEnabled && !reducedMotion.matches && !document.hidden && !!scroller.animate;
/* 画面の深さ。大きいほうへ移るときは「進む」、小さいほうへは「戻る」 */
const pageDepth = v =>
  ({
    list: 10 + (v.f ? v.f.split(PATH_SEPARATOR).length : 0),
    sel: 10 + (v.f ? v.f.split(PATH_SEPARATOR).length : 0),
    tidy: 10,
    trash: 40,
    detail: 40,
    edit: 50,
    folder: 50,
    bulk: 50,
    move: 60,
  })[v.kind] || 0;
const slideDirection = (from, to, back) => {
  if (!from.kind || !to.kind) return 0;
  const d = pageDepth(to) - pageDepth(from);
  if (from.kind == 'detail' && to.kind == 'detail') return back ? -1 : from.id == to.id ? 0 : 1;
  return Math.sign(d);
};
/* renderPage が画面を差し替える直前に呼ぶ。動かすかどうかは、新しい画面が決まってから判断する */
function prepareSlide(tab) {
  finishSlide();
  if (pendingSlide || !session || $('app').hidden || currentTab != tab || !view.kind || !canAnimate()) return;
  const p = (pendingSlide = {
    from: view,
    back: goingBack,
    top: scroller.offsetTop,
    height: scroller.offsetHeight,
    y: scroller.scrollTop,
    padding: getComputedStyle($('view')).padding,
    nodes: [...$('view').childNodes],
  });
  queueMicrotask(() => {
    if (pendingSlide != p) return;
    pendingSlide = null;
    const dir = session && currentTab == tab ? slideDirection(p.from, view, p.back) : 0;
    if (dir) startSlide(p, dir);
  });
}
function startSlide(p, dir) {
  const shell = el('main', { class: 'pad' }, ...p.nodes.filter(n => !n.isConnected)),
    ghost = el('div', { class: 'gh', 'aria-hidden': 'true' }, shell);
  ghost.inert = true;
  shell.style.padding = p.padding;
  for (const n of shell.querySelectorAll('[id]')) n.removeAttribute('id');
  for (const n of shell.querySelectorAll('.solo')) n.classList.remove('solo');
  Object.assign(ghost.style, { top: p.top + 'px', height: p.height + 'px' });
  $('app').append(ghost);
  ghost.scrollTop = p.y;
  document.body.classList.add('mv', dir > 0 ? 'mvf' : 'mvb');
  const o = { duration: SLIDE_MS, easing: SLIDE_EASE, fill: 'both' },
    x = (a, b) => [{ transform: `translateX(${a})` }, { transform: `translateX(${b})` }],
    me = (slide = { ghost, animations: [], timer: 0, at: performance.now() });
  me.animations =
    dir > 0
      ? [scroller.animate(x('100%', '0'), o), ghost.animate(x('0', '-28%'), o)]
      : [scroller.animate(x('-28%', '0'), o), ghost.animate(x('0', '100%'), o)];
  /* 題名も同じ向きに少しだけ動かし、どちらへ移ったかを伝える */
  me.animations.push(
    $('ttl').animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1 }], {
      duration: 340,
      easing: SLIDE_EASE,
    }),
  );
  const end = () => slide == me && finishSlide();
  Promise.allSettled(me.animations.map(a => a.finished)).then(end);
  /* 終わりの知らせが来なくても、必ず片付ける */
  me.timer = setTimeout(end, SLIDE_MS + 250);
}
/* 動きをその場で終わらせる。ロックや画面の回転、続けての切り替えでも呼ぶ */
function finishSlide() {
  const s = slide;
  if (!s) return;
  slide = null;
  clearTimeout(s.timer);
  for (const a of s.animations) a.cancel();
  s.ghost.remove();
  document.body.classList.remove('mv', 'mvf', 'mvb');
}
/* メニューや確認を閉じるとき。本物はすぐ消し、写しだけを動かして消す */
function fadeOutDialog() {
  const d = $('dlg');
  dropDialogGhost();
  if (d.hidden || !session || !canAnimate()) return;
  const g = d.cloneNode(true),
    box = g.firstElementChild,
    y = d.firstElementChild.scrollTop;
  for (const n of [g, ...g.querySelectorAll('[id]')]) n.removeAttribute('id');
  g.classList.add('dg');
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  document.body.append(g);
  box.scrollTop = y;
  dialogGhost = g;
  const end = () => dialogGhost == g && dropDialogGhost();
  const fade = { duration: 240, fill: 'both' };
  let last;
  if (d.className.includes('menu')) {
    /* メニューは透けさせずに下げ、後ろの暗さだけを薄くする */
    const shade = el('i', { class: 'dgb' });
    g.style.background = 'none';
    g.prepend(shade);
    shade.animate({ opacity: 0 }, fade);
    last = box.animate({ transform: 'translateY(100%)' }, { ...fade, easing: 'ease-in' });
  } else last = g.animate({ opacity: 0 }, fade);
  last.finished.then(end, end);
  setTimeout(end, 400);
}
function dropDialogGhost() {
  dialogGhost?.remove();
  dialogGhost = null;
}
/* 設定とスマホの「視差効果を減らす」に合わせて、メニューなどの動きも入り切りする */
const applyMotion = () =>
  document.documentElement.classList.toggle('an', motionEnabled && !reducedMotion.matches);
const stopAllMotion = () => {
  pendingSlide = null;
  finishSlide();
  dropDialogGhost();
  dropTabMove();
};
/* 途中でほかのアプリへ移ったときなど。押したタブへの移動は済ませてから止める */
const settleMotion = () => {
  const to = tabMove?.to;
  stopAllMotion();
  if (to && session && to != currentTab) switchTab(to);
};
/**
 * 下のタブを押したとき。選んでいる印を先に動かし、着いてから画面を切り替える。
 * 動いている途中で別のタブを押したら、今の位置からそちらへ向かう。
 */
function goTab(tab) {
  if (!canAnimate()) return switchTab(tab);
  if (tabMove?.to == tab || (!tabMove && tab == currentTab)) return;
  const nav = $('tabs'),
    markOf = t => nav.querySelector(`[data-t="${t}"] .li`),
    base = nav.getBoundingClientRect(),
    from = (tabMove ? tabMove.pill : markOf(currentTab))?.getBoundingClientRect(),
    to = markOf(tab).getBoundingClientRect();
  if (!from?.width || !to.width) return switchTab(tab);
  stopAllMotion();
  stopMomentum();
  const pill = el('i', { class: 'tpill', 'aria-hidden': 'true' }),
    dx = from.left - to.left,
    stretch = 1 + Math.min(0.35, Math.abs(dx) / 600);
  Object.assign(pill.style, {
    left: to.left - base.left - nav.clientLeft + 'px',
    top: to.top - base.top - nav.clientTop + 'px',
    width: to.width + 'px',
    height: to.height + 'px',
  });
  nav.prepend(pill);
  nav.classList.add('tm');
  nav.querySelector(`[data-t="${tab}"]`).classList.add('tn');
  const me = (tabMove = { to: tab, pill, timer: 0 }),
    end = () => {
      if (tabMove != me) return;
      dropTabMove();
      if (!session || tab == currentTab) return;
      switchTab(tab);
      for (const n of [$('view'), $('ttl')])
        n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    };
  pill
    .animate(
      [
        { transform: `translateX(${dx}px)` },
        { transform: `translateX(${dx * 0.42}px) scaleX(${stretch})`, offset: 0.45 },
        { transform: 'none' },
      ],
      { duration: TAB_MS, easing: SOFT_EASE, fill: 'both' },
    )
    .finished.then(end, () => {});
  me.timer = setTimeout(end, TAB_MS + 200);
}
function dropTabMove() {
  const m = tabMove;
  if (!m) return;
  tabMove = null;
  clearTimeout(m.timer);
  m.pill.remove();
  $('tabs').classList.remove('tm');
  $('tabs').querySelector('.tn')?.classList.remove('tn');
}
/* 一覧を作り直したあと、残った行を元の高さから今の高さへ滑らせる。増えた行は、ふわっと出す */
function animateRows(before, now) {
  if (!canAnimate() || !before.length) return;
  const box = scroller.getBoundingClientRect(),
    old = new Map(before),
    seen = y => y > box.top - 80 && y < box.bottom,
    moves = [];
  for (const [k, e] of now) {
    const y = e.getBoundingClientRect().top,
      y0 = old.get(k);
    if (y0 == null ? !seen(y) : Math.abs(y0 - y) < 1 || !(seen(y) || seen(y0))) continue;
    moves.push([
      e.closest('li') || e,
      y0 == null || Math.abs(y0 - y) > box.height
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: `translateY(${y0 - y}px)` }, { transform: 'none' }],
    ]);
  }
  for (const [e, frames] of moves) e.animate(frames, { duration: 340, easing: SLIDE_EASE });
}
/**
 * 動いている間は、押しても反応させない。2本の指で同時に押したときも、先の1つだけが効く。
 * 動いている間に触れた指は、動きが終わってから離しても無視する。払ってスクロールするのは止めない。
 */
function watchPresses() {
  const locked = e =>
    (slide && performance.now() - slide.at < LOCK_MS) ||
    /* タブの印が動いている間は、別のタブだけ押せる */
    (tabMove && !e.target.closest?.('#tabs [data-t]')) ||
    /* 一番上へ動いている途中に触れたら、止めるだけにする */
    (gliding?.toTop && !e.target.closest?.('#tabs'));
  addEventListener(
    'pointerdown',
    e => {
      if (!e.isTrusted) return;
      pressBlocked = !!locked(e);
      if (pressBlocked) e.stopImmediatePropagation();
    },
    true,
  );
  for (const n of ['pointerup', 'click'])
    addEventListener(
      n,
      e => {
        if (!e.isTrusted || !(pressBlocked || (n == 'click' && locked(e)))) return;
        e.stopImmediatePropagation();
        if (n == 'click') e.preventDefault();
      },
      true,
    );
  addEventListener(
    'touchend',
    e => {
      if (e.isTrusted && e.cancelable && pressBlocked) e.preventDefault();
    },
    { capture: true, passive: false },
  );
  /* 「戻る」で切り替わったことを、その処理の間だけ覚えておく */
  $('back').addEventListener(
    'click',
    () => {
      goingBack = true;
      setTimeout(() => (goingBack = false));
    },
    true,
  );
  document.addEventListener('visibilitychange', () => document.hidden && settleMotion());
  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth != width) settleMotion();
    width = innerWidth;
  });
}
