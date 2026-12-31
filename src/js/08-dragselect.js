/**
 * チェックの丸をなぞって、続けて選ぶ（最近のファイルアプリと同じ動き）。
 * なぞり始めた行から、今の指の行までが対象。戻ると、その分は元に戻る。
 * なぞり始めた行を選んだなら「選ぶ」、外したなら「外す」。画面の上下の端に近づくと、自動で流れる。
 * @param list 行の並び（ul）。行は keys と同じ順
 * @param selected 選んだもの（Set）。その場で書き換える
 * @param refresh 選んだものが変わったときに、見た目を直す関数
 */
const dragSelect = { active: false };
function enableDragSelect(list, keys, selected, refresh) {
  let drag = null;
  const boxOf = e => e.closest('.sl')?.querySelector('em'),
    /* 丸の右どなりまでを、なぞり始められる場所にする */
    inZone = (e, x) => {
      const b = boxOf(e);
      return !!b && x <= b.getBoundingClientRect().right + 8;
    },
    apply = to => {
      const d = drag;
      if (to == d.to) return;
      d.to = to;
      const [a, b] = d.from < to ? [d.from, to] : [to, d.from];
      selected.clear();
      for (const k of d.base) selected.add(k);
      for (let i = a; i <= b; i++) d.add ? selected.add(keys[i]) : selected.delete(keys[i]);
      refresh();
    },
    /* 指の高さにある行。行の位置は、なぞっている間は変わらないので、始めに1回だけ測る */
    rowAt = y => {
      const at = y - scroller.getBoundingClientRect().top + scroller.scrollTop;
      let lo = 0,
        hi = drag.tops.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        drag.tops[m] <= at ? (lo = m) : (hi = m - 1);
      }
      return lo;
    },
    finish = () => {
      if (!drag) return;
      cancelAnimationFrame(drag.id);
      drag = null;
      dragSelect.active = false;
      list.classList.remove('dragging');
    },
    step = now => {
      const d = drag;
      if (!d) return;
      if (!list.isConnected || !session) return finish();
      const dt = Math.min(32, now - d.last) / 1000,
        area = edgeScrollSpeed(d.y);
      d.last = now;
      /* 端の近くから始めたときに、いきなり流れないようにする */
      if (area.speed && d.moved) {
        const max = scroller.scrollHeight - scroller.clientHeight;
        d.scroll = Math.max(0, Math.min(max, d.scroll + area.speed * dt));
        scroller.scrollTop = d.scroll;
      } else d.scroll = scroller.scrollTop;
      apply(rowAt(Math.max(area.top, Math.min(area.bottom - 1, d.y))));
      d.id = requestAnimationFrame(step);
    },
    begin = (target, x, y) => {
      const li = target.closest?.('li'),
        from = [...list.children].indexOf(li);
      if (drag || from < 0 || !keys[from] || pressBlocked || !inZone(target, x)) return false;
      const offset = scroller.scrollTop - scroller.getBoundingClientRect().top;
      drag = {
        from,
        to: -1,
        base: [...selected],
        add: !selected.has(keys[from]),
        tops: [...list.children].map(e => e.getBoundingClientRect().top + offset),
        x,
        y,
        y0: y,
        moved: false,
        scroll: scroller.scrollTop,
        last: performance.now(),
        id: 0,
      };
      dragSelect.active = true;
      list.classList.add('dragging');
      apply(from);
      drag.id = requestAnimationFrame(step);
      return true;
    },
    move = (x, y) => {
      /* 画面の左端から横に払ったときは「戻る」の操作なので、選んだことにしない */
      if (!drag.moved && drag.x < 24 && x - drag.x > 14 && x - drag.x > Math.abs(y - drag.y0) * 1.5) {
        selected.clear();
        for (const k of drag.base) selected.add(k);
        refresh();
        return finish();
      }
      drag.y = y;
      if (Math.abs(y - drag.y0) > 8) drag.moved = true;
    };

  let finger = null;
  const touchOf = e => [...e.changedTouches].find(t => t.identifier === finger);
  list.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length > 1 || !e.cancelable) return;
      const t = e.touches[0];
      if (!begin(e.target, t.clientX, t.clientY)) return;
      finger = t.identifier;
      /* スクロールと、離したときのタップを止める */
      e.preventDefault();
    },
    { passive: false },
  );
  list.addEventListener(
    'touchmove',
    e => {
      const t = drag && touchOf(e);
      if (t) move(t.clientX, t.clientY);
      if (finger != null && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  for (const n of ['touchend', 'touchcancel'])
    list.addEventListener(n, e => {
      if (finger == null || !touchOf(e)) return;
      finger = null;
      finish();
    });

  /* パソコンのマウス */
  let skipClick = false;
  list.addEventListener('mousedown', e => {
    if (e.button || !begin(e.target, e.clientX, e.clientY)) return;
    skipClick = true;
    e.preventDefault();
    const onMove = m => drag && move(m.clientX, m.clientY),
      onUp = () => {
        removeEventListener('mousemove', onMove);
        finish();
        setTimeout(() => (skipClick = false));
      };
    addEventListener('mousemove', onMove);
    addEventListener('mouseup', onUp, { once: true });
  });
  list.addEventListener(
    'click',
    e => {
      if (!skipClick) return;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
}
/* 選択に入るとき、チェックの四角を左から出し、行の中身を右へよける */
function animateChecksIn(list) {
  if (!canAnimate()) return;
  const box = scroller.getBoundingClientRect();
  for (const row of list.querySelectorAll('.sl')) {
    const r = row.getBoundingClientRect();
    if (r.bottom < box.top || r.top > box.bottom) continue;
    row.animate([{ transform: 'translateX(-38px)' }, { transform: 'none' }], {
      duration: 300,
      easing: SLIDE_EASE,
    });
  }
}
/**
 * 選んだ印を付け直す。変わった行だけに触る
 * @param rows [行, 押すところ, キー] の並び
 */
function markSelected(rows, selected) {
  for (const [li, button, key] of rows) {
    const on = selected.has(key);
    if (button.getAttribute('aria-checked') === String(on)) continue;
    button.setAttribute('aria-checked', String(on));
    li.classList.toggle('on', on);
  }
}
const toggleKey = (selected, key) => (selected.has(key) ? selected.delete(key) : selected.add(key));
/* 何か選んでいれば全部外し、何も選んでいなければ全部選ぶ */
function toggleAll(selected, keys) {
  const hasAny = selected.size > 0;
  selected.clear();
  if (!hasAny) for (const k of keys) selected.add(k);
}
const toggleAllText = count => (count ? '選択を解除' : 'すべて選択');
