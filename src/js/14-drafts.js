/* 取り込みの下書き。途中の作業も暗号化して端末に残す */
let draftQueue = Promise.resolve(),
  draftTimer;
const waitingDrafts = new Map();
function queueDraftSave(k, d) {
  clearTimeout(draftTimer);
  const s = session;
  if (!s) return;
  /* 前の保存を待っている間にまた変わったら、最後の内容を1回だけ保存する */
  const waiting = waitingDrafts.get(k);
  if (waiting?.s == s) {
    waiting.d = d;
    return;
  }
  const job = { s, d };
  waitingDrafts.set(k, job);
  draftQueue = draftQueue
    .then(async () => {
      if (waitingDrafts.get(k) == job) waitingDrafts.delete(k);
      const d = job.d;
      if (d) writeStore(k, await encryptVault(s, d));
      else removeStore(k);
    })
    .catch(() => toast('途中の作業を保存できませんでした。'));
}
const saveImportDraft = () =>
    queueDraftSave('-draft', importDraft && (importDraft.text || importDraft.cards) ? importDraft : null),
  saveBulkDraft = () => queueDraftSave('-edit', bulkDraft),
  editorHistories = new WeakMap();
async function loadDraft(k) {
  const t = readStore(k);
  if (!t) return null;
  try {
    const o = JSON.parse(t);
    if (o.salt != session.salt) throw 0;
    return JSON.parse(
      textDecoder.decode(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: fromBase64(o.iv), additionalData: authData(o) },
          session.key,
          fromBase64(o.data),
        ),
      ),
    );
  } catch {
    removeStore(k);
    return null;
  }
}
async function loadAllDrafts() {
  const d = await loadDraft('-draft'),
    b = await loadDraft('-edit');
  importDraft = typeof d?.text == 'string' ? d : null;
  bulkDraft = Array.isArray(b?.cards) ? b : null;
  for (const c of bulkDraft?.cards || [])
    if (c.f) {
      const a = JSON.parse(c.f);
      if (a.length == 9) {
        a.splice(3, 0, '');
        a.splice(1, 0, '');
        c.f = JSON.stringify(a);
      }
    }
}
