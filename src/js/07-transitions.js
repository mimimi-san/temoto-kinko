/* 画面を切り替えるときの動き。奥へ進むと右から、戻ると右へ抜ける（iPhoneのほかのアプリと同じ向き）
   切り替えそのものは今までどおりその場で終わらせ、前の画面の抜け殻を使って見た目だけを動かす。
   だから、途中で何が起きても finishSlide() を呼べば、いつでも正しい画面だけが残る */
let motionEnabled = readStore('-motion') != 'off',
  slide = null,
  pendingSlide = null,
  goingBack = false,
  pressBlocked = false,
  dialogGhost = null;
const SLIDE_MS = 300,
  SLIDE_EASE = 'cubic-bezier(.32,.72,0,1)',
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
    me = (slide = { ghost, animations: [], timer: 0 });
  me.animations =
    dir > 0
      ? [scroller.animate(x('100%', '0'), o), ghost.animate(x('0', '-28%'), o)]
      : [scroller.animate(x('-28%', '0'), o), ghost.animate(x('0', '100%'), o)];
  me.animations.push($('ttl').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }));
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
  const fade = { duration: 200, fill: 'both' };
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
};
/**
 * 動いている間は、押しても反応させない。2本の指で同時に押したときも、先の1つだけが効く。
 * 動いている間に触れた指は、動きが終わってから離しても無視する。払ってスクロールするのは止めない。
 */
function watchPresses() {
  addEventListener(
    'pointerdown',
    e => {
      if (!e.isTrusted) return;
      pressBlocked = !!slide;
      if (pressBlocked) e.stopImmediatePropagation();
    },
    true,
  );
  for (const n of ['pointerup', 'click'])
    addEventListener(
      n,
      e => {
        if (!e.isTrusted || !(slide || pressBlocked)) return;
        e.stopImmediatePropagation();
        if (n == 'click') e.preventDefault();
      },
      true,
    );
  addEventListener(
    'touchend',
    e => {
      if (e.isTrusted && e.cancelable && (slide || pressBlocked)) e.preventDefault();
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
  document.addEventListener('visibilitychange', () => document.hidden && stopAllMotion());
  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth != width) stopAllMotion();
    width = innerWidth;
  });
}
