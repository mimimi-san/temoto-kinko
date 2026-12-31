/* バックアップの書き出しと読み込み */
/**
 * 保存先を選ぶ画面を出して書き出す（パソコンやAndroidのChrome・Edge）。
 * id を付けると、ブラウザが前回のフォルダを覚えていて、次はそこを開く。
 * @returns 読み返して同じなら true、読み返せなければ false、やめたら null
 */
async function saveWithPicker(text, name) {
  let handle;
  try {
    handle = await window.showSaveFilePicker({
      id: 'temoto-kinko-backup',
      suggestedName: name,
      types: [{ description: 'てもと金庫のバックアップ', accept: { 'application/json': ['.json'] } }],
    });
  } catch (x) {
    if (x.name == 'AbortError') return null;
    throw Error('保存先を選ぶ画面を開けませんでした。もう一度押してください。');
  }
  try {
    const w = await handle.createWritable();
    await w.write(text);
    await w.close();
  } catch {
    throw Error('書き出せませんでした。別の場所を選んで、もう一度書き出してください。');
  }
  let saved;
  try {
    saved = await (await handle.getFile()).text();
  } catch {
    return false;
  }
  if (saved !== text) throw Error('正しく保存できませんでした。もう一度書き出してください。');
  return true;
}
const exportBackup = guard(async () => {
  const text = readStore('');
  /* 壊れたものを控えとして渡さないよう、開けることを確かめてから書き出す */
  try {
    await openEnvelope(JSON.parse(text), session.key);
  } catch {
    throw Error(
      '保存されている中身を確認できなかったため、書き出していません。前のバックアップは消さないでください。',
    );
  }
  const today = new Date(),
    twoDigits = v => String(v).padStart(2, '0'),
    name = `temoto-kinko-${today.getFullYear()}${twoDigits(today.getMonth() + 1)}${twoDigits(today.getDate())}.json`,
    file = new File([text], name, { type: 'application/json' });
  let checked = false;
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (x) {
      if (x.name == 'AbortError') return;
      throw Error('書き出せませんでした。');
    }
  } else if (window.showSaveFilePicker) {
    checked = await saveWithPicker(text, name);
    if (checked === null) return;
  } else {
    const url = URL.createObjectURL(file),
      link = el('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6e4);
  }
  tryStore('-bk', Date.now());
  revision++;
  toast(
    checked
      ? '書き出しました。正しく保存できたことも確かめました。'
      : '書き出しました。保存先にあるか確認してください。',
  );
});
/**
 * 今の中身にバックアップを合わせる。何も保存しない
 * 同じ番号のものは新しいほうを残し、中身が全く同じものは省き、名前だけ重なるものには番号を付ける
 */
function mergeBackup(backup) {
  const byId = new Map(items.map(x => [x.id, x])),
    contents = new Set(items.map(fieldsSignature)),
    names = new Set(items.map(nameKey)),
    folders = new Map(folderMap);
  let skipped = 0,
    renamed = 0;
  for (const x of backup.items) {
    const current = byId.get(x.id);
    if (current) {
      if (current.up < x.up) byId.set(x.id, x);
      continue;
    }
    if (contents.has(fieldsSignature(x))) {
      skipped++;
      continue;
    }
    contents.add(fieldsSignature(x));
    let added = x;
    if (names.has(nameKey(x))) {
      added = { ...x, name: numberedName(x.name, x.folder, k => names.has(k)), up: Date.now() };
      renamed++;
    }
    names.add(nameKey(added));
    byId.set(added.id, added);
  }
  for (const [path, v] of backup.F)
    if (!folders.has(path) || folders.get(path).up < v.up) folders.set(path, v);
  return { items: [...byId.values()], folders, skipped, renamed };
}
/* 選んだファイルを開くためのパスワードを聞く欄 */
function backupForm(text) {
  const [label, input] = passwordField('bp', 'バックアップのマスターパスワード');
  return el(
    'form',
    {
      noValidate: true,
      onsubmit: guard(async () => {
        requireText(input, 'バックアップのマスターパスワードを入力してください。');
        const backup = await decryptVault(text, input.value).catch(x => {
            throw fieldError(input, x.message);
          }),
          merged = mergeBackup(backup);
        await commit(merged.items, { label: 'バックアップの読み込み', folders: merged.folders });
        tryStore('-ch', Date.now());
        view.old = true;
        returnToList();
        toast(
          '読み込みました' +
            (merged.skipped ? '。同じもの' + merged.skipped + '件は省きました' : '') +
            (merged.renamed ? '。名前が重なる' + merged.renamed + '件に番号を付けました' : ''),
        );
      }),
    },
    label,
    el('button', { id: 'impgo', class: 'main' }, '今の中身に追加する'),
  );
}
