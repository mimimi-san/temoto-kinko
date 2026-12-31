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
  /* タブの印の動き。Documentsの録画から測った値。[時刻ms, 進んだ割合, 横の大きさ, 縦の大きさ] */
  TAB_MS = 400,
  TAB_SWITCH_MS = 170,
  TAB_STEPS = [
    [0, 0, 1, 1],
    [33, 0.1, 1.04, 1.04],
    [67, 0.27, 1.1, 1.08],
    [100, 0.5, 1.16, 1.12],
    [133, 0.69, 1.2, 1.15],
    [167, 0.87, 1.22, 1.17],
    [200, 0.95, 1.21, 1.17],
    [250, 0.99, 1.14, 1.12],
    [300, 1, 1.07, 1.06],
    [350, 1, 1.02, 1.02],
    [400, 1, 1, 1],
  ],
  SLIDE_EASE = 'cubic-bezier(.36,.66,.04,1)',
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
    longLists: visiblePartOfLists(),
  });
  queueMicrotask(() => {
    if (pendingSlide != p) return;
    pendingSlide = null;
    const dir = session && currentTab == tab ? slideDirection(p.from, view, p.back) : 0;
    if (dir) startSlide(p, dir);
  });
}
/* 長い一覧で、画面に見えている範囲を調べる */
function visiblePartOfLists() {
  const box = scroller.getBoundingClientRect(),
    MARGIN = 150;
  return [...$('view').querySelectorAll('ul, .cards')]
    .filter(l => l.childElementCount > 40)
    .map(list => {
      const kids = [...list.children],
        firstWhere = f => {
          let lo = 0,
            hi = kids.length;
          while (lo < hi) {
            const m = (lo + hi) >> 1;
            f(kids[m].getBoundingClientRect()) ? (hi = m) : (lo = m + 1);
          }
          return lo;
        },
        from = firstWhere(r => r.bottom > box.top - MARGIN),
        to = firstWhere(r => r.top > box.bottom + MARGIN),
        above =
          from && from < kids.length
            ? kids[from].getBoundingClientRect().top - kids[0].getBoundingClientRect().top
            : 0;
      return { list, kids, from, to, above, gap: parseFloat(getComputedStyle(list).rowGap) || 0 };
    });
}
/* 前の画面の抜け殻からは、見えない行を外す。何百行も二重に持つと、遅くなりメモリーも使う */
function dropHiddenRows({ list, kids, from, to, above, gap }) {
  if (list.isConnected || from >= to) return;
  kids.forEach((e, i) => (i < from || i >= to) && e.remove());
  if (above)
    list.prepend(el(kids[0].tagName, { style: `height:${above - gap}px;min-height:0;padding:0;border:0` }));
}
function startSlide(p, dir) {
  p.longLists.forEach(dropHiddenRows);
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
  dropLeavingRows();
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
  const at = d.firstElementChild.getBoundingClientRect();
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  document.body.append(g);
  /* キーボードが閉じると画面の高さが変わる。写しがずり落ちないよう、今の場所に止めておく */
  Object.assign(g.style, { top: 0, height: '100lvh' });
  if (!d.className.includes('menu'))
    Object.assign(box.style, {
      position: 'absolute',
      margin: 0,
      left: at.left + 'px',
      top: at.top + 'px',
      width: at.width + 'px',
      height: at.height + 'px',
      maxHeight: 'none',
    });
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
  activeLift?.cancel(true);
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
 * 下のタブを押したとき。選んでいる印を動かし、着く直前に画面を切り替える。
 * 切り替えるまでに別のタブを押したら、今の位置からそちらへ向かう。
 */
function goTab(tab) {
  if (!canAnimate()) return switchTab(tab);
  if (tabMove?.to == tab || (!tabMove && tab == currentTab)) return;
  const nav = $('tabs'),
    markOf = t => nav.querySelector(`[data-t="${t}"] .tp`),
    base = nav.getBoundingClientRect(),
    from = (tabMove ? tabMove.pill : markOf(currentTab))?.getBoundingClientRect(),
    to = markOf(tab).getBoundingClientRect();
  if (!from?.width || !to.width) return switchTab(tab);
  stopAllMotion();
  stopMomentum();
  const pill = tabPill(),
    grown = from.width / to.width - 1,
    dx = from.left + from.width / 2 - to.left - to.width / 2;
  Object.assign(pill.style, {
    left: to.left - base.left - nav.clientLeft + 'px',
    top: to.top - base.top - nav.clientTop + 'px',
    width: to.width + 'px',
    height: to.height + 'px',
  });
  nav.classList.add('tm');
  nav.querySelector(`[data-t="${tab}"]`).classList.add('tn');
  const me = (tabMove = { to: tab, pill, timers: [], switched: tab == currentTab });
  me.animation = pill.animate(
    TAB_STEPS.map(([t, p, w, h]) => ({
      offset: t / TAB_MS,
      transform: `translateX(${dx * (1 - p)}px) scale(${w + grown * Math.max(0, 1 - t / 133)}, ${h})`,
    })),
    { duration: TAB_MS, fill: 'both' },
  );
  me.timers = [
    setTimeout(() => {
      if (tabMove != me || me.switched || !session) return;
      me.switched = true;
      /* 切り替えの処理はほかの動きを止めるので、この印だけは続きを動かせるよう外しておく */
      tabMove = null;
      switchTab(tab);
      tabMove = me;
    }, TAB_SWITCH_MS),
    setTimeout(() => tabMove == me && dropTabMove(), TAB_MS),
  ];
}
/* 動く印は1つを使い回す。押すたびに作り直すと、作りたての一瞬だけ形が崩れることがある */
function tabPill() {
  let pill = $('tabs').querySelector('.tpill');
  if (!pill) $('tabs').prepend((pill = el('i', { class: 'tpill', 'aria-hidden': 'true' })));
  return pill;
}
function dropTabMove() {
  const m = tabMove;
  if (!m) return;
  tabMove = null;
  m.timers.forEach(clearTimeout);
  m.animation.cancel();
  $('tabs').classList.remove('tm');
  $('tabs').querySelector('.tn')?.classList.remove('tn');
}
/* 一覧を作り直したあと、残った行を元の高さから今の高さへ滑らせる。増えた行は、ふわっと出す。
   動かすのは画面に見える行だけなので、何千件あっても、かかる時間は変わらない */
const GAP_DELAY_MS = 130;
/* 移動先を選ぶ画面などが下がりきるまで待つ。先に動くと、隠れて見えない */
const dialogDelay = () => (dialogGhost ? 210 : 0);
function animateRows(old, now, gone) {
  if (!canAnimate() || !old.size) return;
  const box = scroller.getBoundingClientRect(),
    seen = y => y > box.top - 80 && y < box.bottom,
    moves = [],
    places = new Map();
  for (const [k, e] of now) {
    const y = e.getBoundingClientRect().top,
      y0 = old.get(k);
    if (seen(y)) places.set(k, y);
    if (y0 == null ? !seen(y) : Math.abs(y0 - y) < 1 || !(seen(y) || seen(y0))) continue;
    moves.push([
      e.closest('li') || e,
      y0 == null || Math.abs(y0 - y) > box.height
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: `translateY(${y0 - y}px)` }, { transform: 'none' }],
    ]);
  }
  /* 消える行があるときは、それが動き出してから隙間を詰める */
  const timing = {
    duration: 340,
    easing: SLIDE_EASE,
    delay: gone.length ? GAP_DELAY_MS + dialogDelay() : 0,
    fill: 'backwards',
  };
  for (const [e, frames] of moves) e.animate(frames, timing);
  if (!gone.length) return;
  const waiting = (leavingRows = { gone, places });
  queueMicrotask(() => leavingRows == waiting && (leavingRows = null));
}
/**
 * 一覧からなくなった行の動き。移したときは、行き先へ吸い込まれるように小さくなる。
 * 行き先のフォルダが見えていればそのフォルダへ、見えていなければ下の案内へ向かう。
 * 消したときなど、行き先がなければその場で薄くなる。何件あっても、見えていた行だけを決まった時間で動かす。
 * 一覧を作り直した、同じ処理の中で呼ぶ
 */
const LEAVE_MS = 400,
  LEAVE_STAGGER_MS = 180;
let leavingRows = null,
  leavingLayer = null;
function sendRowsAway(destination = null) {
  const waiting = leavingRows;
  leavingRows = null;
  if (!waiting || !canAnimate()) return;
  const { gone, places } = waiting,
    box = scroller.getBoundingClientRect(),
    /* 行の中で、縮むときの中心にする所（頭文字の四角のあたり） */
    CENTER_X = 40,
    goal = destination == null ? null : goalOfMove(destination, places),
    list = el('ul', {}),
    layer = el('div', { class: 'away', 'aria-hidden': 'true' }, list);
  layer.inert = true;
  Object.assign(layer.style, { top: scroller.offsetTop + 'px', height: scroller.offsetHeight + 'px' });
  /* 位置は、画面に付けて親が変わる前に測ったものを使う */
  gone.forEach(({ li, top, bottom, left, width }) => {
    li.classList.remove('hl', 'mark', 'lifted', 'drop', 'swiping', 'left');
    li.querySelector('.sw')?.remove();
    li.style.cssText = `top:${top - box.top}px;left:${left - box.left}px;width:${width}px;height:${bottom - top}px`;
    list.append(li);
  });
  $('app').append(layer);
  leavingLayer = layer;
  const step = Math.min(30, LEAVE_STAGGER_MS / gone.length),
    wait = dialogDelay(),
    animations = gone.map(({ li, top, bottom, left }, i) => {
      if (!goal) return li.animate({ opacity: [1, 0] }, { duration: 200, delay: wait, fill: 'both' });
      const dx = goal.x - left - CENTER_X,
        dy = goal.y - (top + bottom) / 2;
      li.classList.add('fly');
      return li.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dx * 0.55}px, ${dy * 0.55}px) scale(.55)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0 },
        ],
        { duration: LEAVE_MS, delay: wait + i * step, easing: 'ease-in-out', fill: 'both' },
      );
    }),
    end = () => leavingLayer == layer && dropLeavingRows();
  Promise.allSettled(animations.map(a => a.finished)).then(end);
  /* 終わりの知らせが来なくても、必ず片付ける */
  setTimeout(end, wait + LEAVE_MS + LEAVE_STAGGER_MS + 250);
}
/* 向かう先の点。フォルダが案内に隠れているなら、案内のほうへ向かう */
function goalOfMove(destination, places) {
  const box = scroller.getBoundingClientRect(),
    snack = $('snack').hidden ? null : $('snack').getBoundingClientRect(),
    y = places.get('f:' + destination);
  if (y > box.top - 20 && y + 50 < (snack?.top ?? box.bottom)) return { x: box.left + 40, y: y + 31 };
  return snack
    ? { x: snack.left + snack.width / 2, y: snack.top + 40 }
    : { x: box.left + box.width / 2, y: box.bottom };
}
function dropLeavingRows() {
  leavingLayer?.remove();
  leavingLayer = null;
}
/**
 * 動いている間は、押しても反応させない。2本の指で同時に押したときも、先の1つだけが効く。
 * 動いている間に触れた指は、動きが終わってから離しても無視する。払ってスクロールするのは止めない。
 */
function watchPresses() {
  const locked = e =>
    (slide && performance.now() - slide.at < LOCK_MS) ||
    /* タブの印が動いている間は、別のタブだけ押せる */
    (tabMove && !tabMove.switched && !e.target.closest?.('#tabs [data-t]')) ||
    /* 一番上へ動いている途中に触れたら、止めるだけにする */
    (gliding?.toTop && !e.target.closest?.('#tabs, #plus'));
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
/**
 * 下のタブ・＋・横に払って出たボタンを押したときの、ちょんという軽い振動。
 * iPhoneのWebアプリには振動の命令がない。本物のスイッチ部品を指で押したときだけ振動するので、
 * 透明なスイッチのラベルをボタンの上に重ねておく。Androidは短く振動させる。
 */
let hapticsEnabled = readStore('-haptic') != 'off';
/* 本物のスイッチ部品。switch は属性として付ける。プロパティに空文字を入れると、iPhoneでは「付けない」になる */
function makeSwitch() {
  const sw = document.createElement('input');
  sw.type = 'checkbox';
  sw.setAttribute('switch', '');
  sw.tabIndex = -1;
  /* ラベルから渡される2つ目のクリックで、ボタンが2回押されたことにならないようにする */
  sw.addEventListener('click', e => e.stopPropagation());
  return sw;
}
/* 命令で振動させる。Androidだけで効く */
function vibrate() {
  if (!hapticsEnabled || isIOS) return;
  try {
    navigator.vibrate?.(8);
  } catch {}
}
/* ボタンを、押すとちょんとなるようにする */
function addTick(button) {
  if (!isIOS || !hapticsEnabled) return;
  const sw = makeSwitch();
  sw.removeAttribute('tabindex');
  /* 押して入力欄が開いたとき、スイッチが選ばれるとキーボードが閉じてしまうので、すぐ欄に返す */
  sw.addEventListener('focus', e => e.relatedTarget?.focus({ preventScroll: true }));
  button.append(el('label', { class: 'tick', 'aria-hidden': 'true' }, sw));
}
/**
 * 指で動かしている間の、ちょん。
 * iPhoneでは、プログラムから振動させる方法がなく、本物のスイッチを指でなぞって切り替えたときだけ鳴る
 * （指がスイッチの真ん中を越えると切り替わる）。そこで、つまみに見えないスイッチを重ねておき、
 * 鳴らしたいときに、スイッチのほうを指の反対側へずらす。
 * @returns {start(x), move(x), tick(), end()}  x は指の横の位置
 */
const TRACK_WIDTH = 400,
  /* 指を置く所。スイッチの端の近くで追い始められると、切り替わる位置が真ん中からずれて鳴らなくなるので、端は避ける */
  TRACK_OFF = 100,
  TRACK_ON = 300,
  /* 触れてからしばらくは、スイッチが指を追っていない。その間に何度入れ替わっても、追い始めた所で1回だけ鳴らす */
  TRACK_WAIT_MS = 240;
function dragHaptics(grip) {
  let sw = null,
    left = 0,
    since = 0,
    isOn = false,
    lastX = 0,
    timer = 0;
  /* 毎回、切れた状態の新しいスイッチから始める。前の状態が残っていると、追い始めの位置の決まりが変わるため */
  const renew = () => {
      sw?.remove();
      sw = makeSwitch();
      sw.className = 'gsw';
      /* 見えないスイッチの切り替わりを、入力の変更と間違えないようにする */
      for (const n of ['input', 'change']) sw.addEventListener(n, e => e.stopPropagation());
      grip.append(sw);
    },
    place = () => {
      sw.style.transform = `translateX(${lastX - left - (isOn ? TRACK_ON : TRACK_OFF)}px)`;
    };
  if (isIOS) renew();
  return {
    start(x) {
      if (!sw) return;
      clearTimeout(timer);
      sw.disabled = !hapticsEnabled;
      left = grip.getBoundingClientRect().left;
      since = performance.now();
      isOn = sw.checked;
      lastX = x;
      sw.style.width = TRACK_WIDTH + 'px';
      place();
    },
    move(x) {
      lastX = x;
      if (sw) place();
    },
    tick() {
      if (!hapticsEnabled) return;
      if (!sw) return vibrate();
      isOn = performance.now() - since < TRACK_WAIT_MS ? !sw.checked : !isOn;
      place();
    },
    end() {
      /* 指を離したときの、スイッチ自身の後始末が済んでから取り替える */
      if (sw) timer = setTimeout(renew, 60);
    },
  };
}
function setUpHaptics() {
  for (const b of [...$('tabs').querySelectorAll('button'), $('plus')]) {
    b.querySelector('.tick')?.remove();
    addTick(b);
  }
}
for (const n of ['tabs', 'plus'])
  $(n).addEventListener('click', e => {
    if (e.isTrusted && e.target.closest('button:not([aria-current])')) vibrate();
  });
