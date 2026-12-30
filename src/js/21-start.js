/* 入口の2つの欄にも、×を付ける */
for (const id of ['mp', 'mp2']) {
  const input = $(id),
    spot = document.createComment('');
  input.replaceWith(spot);
  spot.replaceWith(withClearButton(input, { what: 'マスターパスワード' }));
}
/* 本体だけがなくなっていたら、1つ前の控えを使う */
if (!readStore('') && readStore('-prev')) tryStore('', readStore('-prev'));
applyMotion();
reducedMotion.addEventListener?.('change', applyMotion);
/* 自動ロック */
const isIdleTooLong = () => {
  const d = Date.now() - lastActive;
  return session && (d >= lockMinutes * 6e4 || d < -5000);
};
for (const n of ['pointerdown', 'keydown', 'input'])
  addEventListener(
    n,
    () => {
      if (isIdleTooLong()) lockVault('自動でロックしました。');
      else lastActive = Date.now();
    },
    true,
  );
watchPresses();
setUpHaptics();
tabPill();
setInterval(() => isIdleTooLong() && lockVault('自動でロックしました。'), 5000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveHelpState();
  if (!document.hidden && isIdleTooLong()) lockVault('自動でロックしました。');
  $('cover').hidden = !(document.hidden && session);
});
addEventListener('storage', e => {
  if (e.key == STORAGE_KEY && session) lockVault('別の画面で変更されたため、ロックしました。');
});
if (!globalThis.crypto?.subtle || !crypto.randomUUID) {
  $('gate').hidden = false;
  $('gform').hidden = $('restore').hidden = true;
  $('gmsg').textContent = 'この開き方では暗号化が使えません。https のアドレスから開いてください。';
} else lockVault();
try {
  if (sessionStorage.getItem(STORAGE_KEY + '-up')) {
    sessionStorage.removeItem(STORAGE_KEY + '-up');
    toast('第' + APP_VERSION + '版に更新しました');
  }
} catch {}
try {
  if (location.protocol.startsWith('http'))
    navigator.serviceWorker
      ?.register('sw.js')
      .then(g =>
        g.addEventListener('updatefound', () => {
          const n = g.installing,
            had = !!navigator.serviceWorker.controller;
          n?.addEventListener('statechange', () => {
            if (n.state == 'activated' && had && !busy)
              toast('新しい版があります。設定の「更新を確認する」で切り替わります。');
          });
        }),
      )
      .catch(() => {});
} catch {}
