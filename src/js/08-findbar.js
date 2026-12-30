/**
 * 一覧の検索欄の出し入れ。下へ送ると指と一緒に上へ流れて隠れ、上へ戻すと指と一緒に出てくる。
 *
 * 帯はCSSで「見えている範囲の上端より下へは行かない」ようにしてある（.find の sticky）。
 * ここでは、指の向きが変わったときに帯の置き場所だけを変える。
 *   上へ戻し始めた … 見えている範囲のすぐ上に置く。続けて戻すと、その分だけ下りてきて上端で止まる
 *   下へ送り始めた … 今の上端に置く。続けて送ると、その分だけ流れて隠れる
 * 動きそのものはスクロールに任せるので、遅れもがたつきもない
 */
const FIND_BAR_HEIGHT = 65,
  findBar = { bar: null, y: 0, height: 0 },
  findBarOf = () => $('view').querySelector('.find');
/* 帯の前に置いた空の箱の高さで、置き場所を決める */
function placeFindBar(bar, y) {
  bar.previousElementSibling.style.height = Math.max(0, y) + 'px';
}
/* 帯の下の端。隠れていれば、見えている範囲の上の端 */
function findBarBottom() {
  const top = scroller.getBoundingClientRect().top;
  return Math.max(top, findBarOf()?.getBoundingClientRect().bottom ?? top);
}
function resetFindBar() {
  scroller.scrollTop = 0;
  const bar = findBarOf();
  if (bar) placeFindBar(bar, 0);
}
scroller.addEventListener(
  'scroll',
  () => {
    const bar = findBarOf(),
      last = { ...findBar },
      height = scroller.scrollHeight,
      /* 端で引っぱって戻る動きを、向きが変わったと思わないようにする */
      y = Math.max(0, Math.min(scroller.scrollTop, height - scroller.clientHeight));
    Object.assign(findBar, { bar, y, height });
    /* 画面が替わったとき、案内が消えて長さが変わったとき、運んでいる間は、指で送ったのではない */
    if (!bar || bar != last.bar || height != last.height || dragSelect.active) return;
    /* 見えている範囲の上端と、帯の置き場所。どちらも一覧の先頭から測る */
    const top = scroller.getBoundingClientRect().top - bar.parentElement.getBoundingClientRect().top,
      place = bar.previousElementSibling.offsetHeight;
    if (y < last.y && place + FIND_BAR_HEIGHT < top) placeFindBar(bar, top - FIND_BAR_HEIGHT);
    else if (y > last.y && place > top) placeFindBar(bar, top);
  },
  { passive: true },
);
