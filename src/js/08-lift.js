/**
 * 長押しで持ち上げて運ぶ。フォルダに重ねて離すと中へ入り、ファイルに重ねて離すと、
 * 重ねた相手と一緒に新しいフォルダになる。パソコンでは、マウスで引っぱると持ち上がる。
 */
const LIFT_HOLD_MS = 420,
  LIFT_SCALE = 0.72,
  /* 重ねてから、受け取れる印が出るまで。通りすぎただけで反応しないようにする */
  LIFT_DWELL = { f: 110, i: 320 };
let activeLift = null;
/* 画面の端に近いほど速く流す。上は負、下は正、端から遠ければ0（1秒あたりのpx） */
function edgeScrollSpeed(y) {
  const EDGE = 84,
    MIN = 90,
    MAX = 620,
    box = scroller.getBoundingClientRect(),
    bar = $('view').querySelector(':scope > .bar'),
    bottom = Math.min(box.bottom, bar?.getBoundingClientRect().top ?? box.bottom),
    near = y < box.top + EDGE ? y - box.top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
  return {
    top: box.top,
    bottom,
    speed: near && Math.sign(near) * (MIN + (MAX - MIN) * Math.min(1, Math.abs(near) / EDGE) ** 1.5),
  };
}
/**
 * @param list 行の並び（ul）
 * @param folder 今いるフォルダ
 * @param carriedWith 押した行のキーから、一緒に運ぶキーの並びを返す
 */
function enableLift(list, folder, carriedWith) {
  const rowOf = li => li.querySelector('.row[data-k]'),
    keyOf = li => rowOf(li)?.dataset.k,
    /* 運べるのは、フォルダとパスワードの行だけ。検索の結果は場所がばらばらなので運ばない */
    canLift = li => !!li && /^[fi]:/.test(keyOf(li) || '') && !(view.kind == 'list' && query.trim());

  function lift(li, x, y) {
    const key = keyOf(li),
      keys = carriedWith(key),
      rows = [...list.children].filter(e => rowOf(e)),
      carried = rows.filter(e => keys.includes(keyOf(e))),
      view0 = scroller.getBoundingClientRect(),
      /* 見えている行だけカードにする。4枚まで。押した行がいちばん上 */
      shown = [li, ...carried.filter(e => e != li)].filter(e => {
        const r = e.getBoundingClientRect();
        return e == li || (r.bottom > view0.top && r.top < view0.bottom);
      }),
      layer = el('div', { class: 'lift', 'aria-hidden': 'true' }),
      offset = scroller.scrollTop - view0.top,
      places = rows.map(e => {
        const r = e.getBoundingClientRect();
        return { li: e, key: keyOf(e), top: r.top + offset, bottom: r.bottom + offset };
      }),
      ease = canAnimate() ? 0.28 : 1,
      TILT = [-2.5, 3, -5, 6];
    const cards = shown.slice(0, 4).map((e, n) => {
      const r = rowOf(e).getBoundingClientRect(),
        width = Math.min(250, r.width),
        card = el(
          'div',
          { class: 'card2' },
          ...[...rowOf(e).children].filter(c => c.tagName != 'EM').map(c => c.cloneNode(true)),
        );
      card.classList.toggle('fo', rowOf(e).classList.contains('fo'));
      card.style.width = width + 'px';
      layer.prepend(card);
      return {
        card,
        width,
        n,
        home: e,
        /* 指とカードの左上との差。小さくなっても、指の下に来るようにする */
        dx: Math.min(x - r.left, width * 0.6),
        dy: n ? r.height / 2 : y - r.top,
        x: r.left,
        y: r.top,
        s: 1,
        r: 0,
      };
    });
    const badge = keys.length > 1 ? el('b', { class: 'cnt' }, String(keys.length)) : null;
    if (badge) layer.append(badge);
    document.body.append(layer);
    document.body.classList.add('lifting');
    for (const e of carried) e.classList.add('lifted');

    const me = {
      x,
      y,
      moved: false,
      target: null,
      ready: false,
      since: 0,
      id: 0,
      last: performance.now(),
      scroll: scroller.scrollTop,
    };
    const paint = c =>
        (c.card.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${c.r}deg) scale(${c.s})`),
      markTarget = on => {
        const p = me.target;
        if (!p || me.ready == on) return;
        me.ready = on;
        p.li.classList.toggle('drop', on);
        if (p.key[0] != 'i') return;
        /* ファイルに重ねたら、フォルダになることを見せる */
        const icon = rowOf(p.li).querySelector('i');
        if (on) {
          p.icon = icon.textContent;
          icon.replaceChildren(folderIcon());
        } else icon.textContent = p.icon;
        rowOf(p.li).classList.toggle('fo', on);
      },
      findTarget = area => {
        if (me.y < area.top || me.y > area.bottom) return null;
        const at = me.y - scroller.getBoundingClientRect().top + scroller.scrollTop,
          p = places.find(q => at >= q.top && at < q.bottom);
        return p && !keys.includes(p.key) ? p : null;
      },
      step = now => {
        if (activeLift != handle) return;
        if (!list.isConnected || !session) return end();
        const dt = Math.min(32, now - me.last) / 1000,
          area = edgeScrollSpeed(me.y);
        me.last = now;
        if (area.speed && me.moved) {
          const max = scroller.scrollHeight - scroller.clientHeight;
          me.scroll = Math.max(0, Math.min(max, me.scroll + area.speed * dt));
          scroller.scrollTop = me.scroll;
        } else me.scroll = scroller.scrollTop;
        const p = findTarget(area);
        if (p != me.target) {
          markTarget(false);
          me.target = p;
          me.since = now;
        } else if (p && !me.ready && now - me.since > LIFT_DWELL[p.key[0]]) markTarget(true);
        const k = ease == 1 ? 1 : 1 - (1 - ease) ** (dt * 60);
        for (const c of cards) {
          /* 動かすまでは、その場で少し浮かせるだけ */
          const s = me.moved ? LIFT_SCALE : 1.03,
            tx = me.moved ? me.x - c.dx * s + c.n * 3 : c.x,
            ty = me.moved ? me.y - (c.n ? cards[0].dy : c.dy) * s - 14 + c.n * 3 : c.y,
            speed = c.n ? k * 0.75 : ease == 1 ? 1 : Math.min(1, k * 2);
          c.x += (tx - c.x) * speed;
          c.y += (ty - c.y) * speed;
          c.s += (s - c.s) * k;
          c.r += ((me.moved && cards.length > 1 ? TILT[c.n] : 0) - c.r) * k;
          paint(c);
        }
        if (badge) {
          const c = cards[0];
          badge.style.transform = `translate(${c.x + c.width * c.s - 14}px, ${c.y - 12}px)`;
        }
        me.id = requestAnimationFrame(step);
      },
      /* 片付ける。to があれば、そこへ吸い込まれるように、なければ元の場所へ戻るように消す */
      end = (to = null, quick = false) => {
        if (activeLift != handle) return;
        cancelAnimationFrame(me.id);
        markTarget(false);
        activeLift = null;
        document.body.classList.remove('lifting');
        for (const e of carried) e.classList.remove('lifted');
        setTimeout(() => (dragSelect.active = false));
        if (quick || !canAnimate() || !session) return layer.remove();
        badge?.remove();
        const goal = to && rowOf(to).querySelector('i').getBoundingClientRect();
        for (const c of cards) {
          const r = c.home.isConnected ? rowOf(c.home).getBoundingClientRect() : null,
            back = r && !goal;
          c.card.animate(
            {
              transform: goal
                ? `translate(${goal.left}px, ${goal.top}px) scale(.15)`
                : `translate(${r ? r.left : c.x}px, ${r ? r.top : c.y}px)`,
              opacity: back ? 0.4 : 0,
            },
            { duration: goal ? 200 : 260, easing: SLIDE_EASE, fill: 'both' },
          );
        }
        setTimeout(() => layer.remove(), goal ? 200 : 260);
      };
    const handle = (activeLift = {
      move(nx, ny) {
        if (Math.hypot(nx - x, ny - y) > 6) me.moved = true;
        me.x = nx;
        me.y = ny;
      },
      drop() {
        const p = me.ready && me.moved ? me.target : null;
        end(p?.li);
        if (p) dropOn(p.key, keys, folder);
      },
      cancel: quick => end(null, quick),
    });
    dragSelect.active = true;
    me.id = requestAnimationFrame(step);
  }

  /* 指 */
  let timer = 0,
    finger = null,
    start = null;
  const stopWaiting = () => {
      clearTimeout(timer);
      timer = 0;
    },
    touchOf = e => [...e.changedTouches].find(t => t.identifier === finger);
  list.addEventListener(
    'touchstart',
    e => {
      stopWaiting();
      if (e.touches.length > 1 || e.defaultPrevented || pressBlocked || activeLift) return;
      const li = e.target.closest('.row') && e.target.closest('li'),
        t = e.touches[0];
      if (!canLift(li)) return;
      finger = t.identifier;
      start = { x: t.clientX, y: t.clientY, top: scroller.scrollTop };
      timer = setTimeout(() => {
        timer = 0;
        if (!li.isConnected || !session || slide || !$('dlg').hidden || scroller.scrollTop != start.top)
          return;
        lift(li, start.x, start.y);
      }, LIFT_HOLD_MS);
    },
    { passive: true },
  );
  list.addEventListener(
    'touchmove',
    e => {
      const t = touchOf(e);
      if (activeLift) {
        if (e.cancelable) e.preventDefault();
        if (t) activeLift.move(t.clientX, t.clientY);
      } else if (timer && t && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 9) stopWaiting();
    },
    { passive: false },
  );
  list.addEventListener(
    'touchend',
    e => {
      stopWaiting();
      if (!activeLift || !touchOf(e)) return;
      /* 離したときに、行を押したことにならないようにする */
      if (e.cancelable) e.preventDefault();
      finger = null;
      activeLift.drop();
    },
    { passive: false },
  );
  list.addEventListener('touchcancel', () => {
    stopWaiting();
    finger = null;
    activeLift?.cancel();
  });
  /* 長押しで、ブラウザのメニューを出さない */
  list.addEventListener('contextmenu', e => {
    if (finger != null || activeLift) e.preventDefault();
  });

  /* マウス */
  let skipClick = false;
  list.addEventListener('mousedown', e => {
    if (e.button || e.defaultPrevented || activeLift) return;
    const li = e.target.closest('.row') && e.target.closest('li'),
      sx = e.clientX,
      sy = e.clientY;
    if (!canLift(li)) return;
    const onMove = m => {
        if (!m.buttons) return onUp();
        if (!activeLift) {
          if (Math.hypot(m.clientX - sx, m.clientY - sy) < 7) return;
          skipClick = true;
          lift(li, sx, sy);
        }
        activeLift?.move(m.clientX, m.clientY);
      },
      onUp = () => {
        removeEventListener('mousemove', onMove);
        removeEventListener('mouseup', onUp);
        if (skipClick) activeLift?.drop();
        setTimeout(() => (skipClick = false));
      };
    addEventListener('mousemove', onMove);
    addEventListener('mouseup', onUp);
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
const splitKeys = keys => ({
  folders: keys.filter(k => k[0] == 'f').map(k => k.slice(2)),
  ids: keys.filter(k => k[0] == 'i').map(k => k.slice(2)),
});
/* 運んだものを離したとき */
const dropOn = (targetKey, keys, folder) =>
  guard(async () => {
    const { folders, ids } = splitKeys(keys);
    if (targetKey[0] == 'f') return moveSelection(folders, ids, targetKey.slice(2), folder);
    const path = await askNewFolder(folder, keys.length + 1);
    if (!path || !session) return;
    await moveSelection(folders, [...ids, targetKey.slice(2)], path, folder, {
      label: 'フォルダ「' + path + '」の作成',
      done: 'フォルダ「' + leafName(path) + '」を作って、' + (keys.length + 1) + '個を入れました',
    });
  })();
/* 新しいフォルダの名前を聞く。空のままなら「名称未設定フォルダ」にする */
async function askNewFolder(folder, count) {
  const DEFAULT_NAME = '名称未設定フォルダ';
  let name = '',
    problem = '';
  for (;;) {
    const i = el('input', { id: 'gname', autocomplete: 'off', placeholder: DEFAULT_NAME, value: name }),
      answer = showDialog(
        'フォルダの名前',
        problem || count + '個を、新しいフォルダに入れます。',
        [
          ['作る', () => i.value.trim() || ' ', 'main'],
          ['やめる', null],
        ],
        [withClearButton(i, { canRestore: true, what: 'フォルダの名前' })],
      );
    i.enterKeyHint = 'done';
    i.onkeydown = e => {
      if (e.key == 'Enter' && !e.isComposing) i.blur();
    };
    /* 指を離した流れの中で選ばないと、iPhoneはキーボードを出さない */
    i.focus({ preventScroll: true });
    const v = await answer;
    if (v == null || !session) return null;
    name = normalizePath(v);
    if (!name) {
      name = DEFAULT_NAME;
      for (let n = 2; folderMap.has(joinPath(folder, name)); n++) name = DEFAULT_NAME + ' ' + n;
    }
    if (!folderMap.has(joinPath(folder, name))) return joinPath(folder, name);
    problem = '「' + name + '」は、もうあります。別の名前にしてください。';
  }
}
