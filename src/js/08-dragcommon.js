/* なぞって選ぶ・持ち上げて運ぶ・並べ替えるの、どれでも使う部品 */
/* 画面の端に近いほど速く流す。上は負、下は正、端から遠ければ0（1秒あたりのpx） */
function edgeScrollSpeed(y) {
  const EDGE = 84,
    MIN = 90,
    MAX = 620,
    box = scroller.getBoundingClientRect(),
    top = findBarBottom(),
    bar = $('view').querySelector(':scope > .bar'),
    bottom = Math.min(box.bottom, bar?.getBoundingClientRect().top ?? box.bottom),
    near = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
  return {
    top,
    bottom,
    speed: near && Math.sign(near) * (MIN + (MAX - MIN) * Math.min(1, Math.abs(near) / EDGE) ** 1.5),
  };
}
/**
 * 指が画面の端にあれば、一覧を少し流す。毎コマ呼ぶ
 * @param drag {y, moved, scroll, last}。scroll と last は、ここで書き換える
 * @returns dt は前のコマからの秒数、area は指を受け付ける範囲
 */
function scrollAtEdge(drag, now) {
  const dt = Math.min(32, now - drag.last) / 1000,
    area = edgeScrollSpeed(drag.y);
  drag.last = now;
  /* 端の近くから始めたときに、いきなり流れないよう、動かすまでは待つ */
  if (area.speed && drag.moved) {
    const max = scroller.scrollHeight - scroller.clientHeight;
    drag.scroll = Math.max(0, Math.min(max, drag.scroll + area.speed * dt));
    scroller.scrollTop = drag.scroll;
  } else drag.scroll = scroller.scrollTop;
  return { dt, area };
}
/* マウスで動かして離したときに、行を押したことにしない。戻り値の active が true の間だけ止める */
function blockClicks(list) {
  const block = { active: false };
  list.addEventListener(
    'click',
    e => {
      if (!block.active) return;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  return block;
}
