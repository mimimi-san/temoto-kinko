/* 更新: 新しい版を確かめ、準備ができたら読み込み直す */
const hasNewerVersion = async () =>
  (await caches.keys()).some(k => +k.match(/^temoto-kinko-v(\d+)$/)?.[1] > APP_VERSION);
/* 新しい版のファイルが全部そろうまで待つ */
const waitForInstall = worker =>
  new Promise((resolve, reject) => {
    const fail = () =>
        reject(
          Error(
            '更新を準備できませんでした。今の版はそのまま使えます。少し時間をおいて、もう一度押してください。',
          ),
        ),
      check = () => (worker.state == 'activated' ? resolve() : worker.state == 'redundant' && fail());
    worker.addEventListener('statechange', check);
    check();
    setTimeout(fail, 60000);
  });
async function updateApp(button) {
  const registration = await navigator.serviceWorker?.getRegistration?.();
  if (!registration) throw Error('この開き方では更新できません。公開したアドレスから開いてください。');
  button.disabled = true;
  button.textContent = '確認しています…';
  try {
    let isOnline = true;
    try {
      await registration.update();
    } catch {
      isOnline = false;
      if (!(await hasNewerVersion()))
        throw Error('確認できませんでした。通信できる状態で、もう一度押してください。');
    }
    const worker = isOnline && (registration.installing || registration.waiting);
    if (worker) {
      button.textContent = '準備しています…';
      await waitForInstall(worker);
    }
    if (!(await hasNewerVersion())) return toast('最新の版です（第' + APP_VERSION + '版）');
    try {
      sessionStorage.setItem(STORAGE_KEY + '-up', '1');
    } catch {}
    lockVault();
    location.reload();
  } finally {
    button.disabled = false;
    button.textContent = '更新を確認する';
  }
}
