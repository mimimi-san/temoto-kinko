/*END*/
const SAMPLE_TEXT =
  '# Twitter\n名前: 本アカ\nユーザー名: さんぷる\nユーザーID: sample_main\nパスワード: Abcd-1234\n\n名前: 趣味アカ\nID: sample_sub\nパスワード: Efgh-5678\n電話番号: 090-0000-0000\nメモ: 予備のアカウント\n\n#\n名前: 通販サイト\nメール: sample@example.com\nパスワード: Ijkl-9012\nサイト: https://example.com';

/* 画面 */
/* 別のタブへ移るとき、今の画面を入力の途中のまま取っておく。ロックすると消える */
const isTextField = e => !!e && /^(INPUT|TEXTAREA)$/.test(e.tagName) && !/checkbox|range|file/.test(e.type);
function stashPage() {
  if (!currentTab || currentTab == 'help') return;
  const v = $('view'),
    h = $('sheet');
  tabPages[currentTab] = {
    y: scroller.scrollTop,
    ta: [...v.querySelectorAll('textarea')].map(x => [x, x.scrollTop]),
    t: $('ttl').textContent,
    b: $('back').onclick,
    bh: $('back').hidden,
    d: dirty || [...v.querySelectorAll('input[type=password]')].some(x => x.value),
    raw: dirty,
    sh: h.hidden,
    V: view,
    rev: revision,
  };
  removeBottomPad();
  tabPages[currentTab].n = [...v.childNodes];
  tabPages[currentTab].sn = [...h.childNodes];
  tabPages[currentTab].hn = [...$('hd').childNodes];
  v.replaceChildren();
  h.replaceChildren();
}
const markCurrentTab = () => {
  for (const b of $('tabs').children)
    b.dataset.t == currentTab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
};
function switchTab(tab) {
  stopAllMotion();
  stopMomentum();
  if (tab == currentTab) return;
  const p = tabPages[tab];
  if (tab == 'help') return showHelp();
  if (!p) return { list: () => showList(null), imp: showImport, set: showSettings }[tab]();
  if (p.V.re && (p.V.old || (p.rev != revision && !p.d))) {
    p.V.re();
    scroller.scrollTop = p.y;
    return;
  }
  saveHelpState();
  inHelp = false;
  hideSnack();
  stashPage();
  delete tabPages[tab];
  currentTab = tab;
  view = p.V;
  dirty = p.raw;
  $('ttl').textContent = p.t;
  $('back').onclick = p.b;
  $('back').hidden = p.bh;
  $('view').replaceChildren(...p.n);
  $('sheet').replaceChildren(...p.sn);
  $('hd').replaceChildren(...p.hn);
  $('sheet').hidden = p.sh;
  document.body.classList.toggle('sh', !p.sh);
  markCurrentTab();
  scroller.scrollTop = p.y;
  for (const [x, y] of p.ta) x.scrollTop = y;
}
/* 使い方のボタンや取り込みの後など、ほかのタブから開くとき。入力の途中の画面は壊さない */
function openInTab(tab, kind, f) {
  const p = currentTab != tab && tabPages[tab];
  if (p && (p.d || (kind && p.V.kind == kind))) {
    switchTab(tab);
    if (kind && view.kind != kind)
      toast('入力の途中の画面があります。保存か破棄をしてから、もう一度選んでください。');
    return;
  }
  f();
}
const returnToList = f => openInTab('list', '', () => showList(f));
/* 指で払ったあとの勢いを止める。残っていると、画面を替えたり一番上に戻したりしても、また動いてしまう。
   一瞬だけスクロールできなくすると、iPhoneもそこで止める */
let momentumStop = null;
function stopMomentum() {
  stopGlide();
  const me = (momentumStop = { y: null, end: performance.now() + 80 }),
    hold = () => {
      if (momentumStop != me) return;
      const done = performance.now() >= me.end;
      if (done) {
        scroller.style.overflowY = '';
        momentumStop = null;
      }
      /* なめらかに動かし始めたら、位置はそちらに任せる */
      if (gliding) me.y = null;
      if (me.y != null && scroller.scrollTop != me.y) scroller.scrollTop = me.y;
      if (!done) requestAnimationFrame(hold);
    };
  scroller.style.overflowY = 'hidden';
  /* 位置は、このあと呼んだ側が決める。決まったところを覚えて、止まるまで押さえておく */
  queueMicrotask(() => {
    if (!gliding) me.y = scroller.scrollTop;
    requestAnimationFrame(hold);
  });
}
/* 同じ画面を作り直すとき、見えていた行を同じ高さに残す。上の案内が増えても、行が消えても、ずれない */
const rowsOf = () => [...$('view').querySelectorAll('[data-k]')];
function holdPlace() {
  const y = scroller.scrollTop,
    box = scroller.getBoundingClientRect(),
    before = rowsOf().map(e => {
      const { top, bottom, left, width } = e.getBoundingClientRect();
      return { key: e.dataset.k, li: e.closest('li') || e, top, bottom, left, width };
    }),
    first = before.findIndex(r => r.bottom > box.top),
    onScreen = before.filter(r => r.bottom > box.top && r.top < box.bottom);
  return () => {
    scroller.scrollTop = y;
    const now = new Map(rowsOf().map(e => [e.dataset.k, e])),
      /* 一番上に見えていた行がなくなったら、次に残っている行をその高さへ詰める */
      kept = y && first >= 0 && before.slice(first).find(r => now.has(r.key));
    if (kept) scroller.scrollTop += now.get(kept.key).getBoundingClientRect().top - before[first].top;
    animateRows(
      new Map(before.map(r => [r.key, r.top])),
      now,
      onScreen.filter(r => !now.has(r.key)),
    );
  };
}
function renderPage(t, back, tab, ...c) {
  prepareSlide(tab);
  stopMomentum();
  /* 一覧を離れるときの位置を覚えておき、戻ったときに使う */
  if (currentTab == 'list' && view.kind == 'list') listScroll[view.f] = scroller.scrollTop;
  saveHelpState();
  inHelp = false;
  removeBottomPad();
  if (currentTab != tab) stashPage();
  delete tabPages[tab];
  currentTab = tab;
  view = {};
  dirty = false;
  hideSnack();
  $('sheet').hidden = true;
  $('sheet').replaceChildren();
  document.body.classList.remove('sh');
  $('ttl').textContent = t;
  $('hd').replaceChildren();
  $('back').hidden = !back;
  $('back').onclick = () => {
    if (!dirty) return back();
    confirmYes('保存せずに戻りますか？', '入力した内容は消えます。').then(ok => {
      if (ok && session) back();
    });
  };
  markCurrentTab();
  $('view').replaceChildren(...c);
  scroller.scrollTop = 0;
}
