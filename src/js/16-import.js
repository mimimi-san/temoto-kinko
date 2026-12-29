/* 取り込み 1: 貼り付け */
function showImport() {
  if (importDraft?.cards?.length) return showCardEditor();
  const textArea = el('textarea', {
    id: 'src',
    class: 'big',
    value: importDraft?.text || '',
    placeholder: 'メモの文章をここに貼り付け',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: false,
    autocorrect: 'off',
    'aria-label': '取り込む文章',
  });
  textArea.setAttribute('autocorrect', 'off');
  const info = el('p', { class: 'mut', id: 'cnt', 'aria-live': 'polite' }),
    go = el(
      'button',
      {
        id: 'chk',
        class: 'main',
        onclick: () => {
          const c = parseCards(textArea.value);
          if (!c.length) return toast('先に文章を貼り付けてください。');
          importDraft = { text: textArea.value, cards: c, pasted: importDraft?.pasted };
          saveImportDraft();
          showCardEditor();
        },
      },
      '次へ（整える）',
    ),
    clearButton = el(
      'button',
      {
        id: 'clr',
        onclick: () => {
          textArea.value = '';
          refresh(true);
        },
      },
      '空にする',
    );
  const refresh = now => {
    const n = textArea.value.split('\n').filter(x => x.trim()).length;
    info.textContent = n ? n + '行あります' : 'まだ何も入っていません';
    go.disabled = !n;
    clearButton.disabled = !n;
    importDraft = { text: textArea.value, cards: null, pasted: importDraft?.pasted };
    clearTimeout(draftTimer);
    now ? saveImportDraft() : (draftTimer = setTimeout(saveImportDraft, 600));
  };
  const insert = (t, a, b) => {
    t = t.replace(/\r\n?|[\u2028\u2029]/g, '\n');
    textArea.setRangeText(t, a, b, 'end');
    importDraft = { ...importDraft, pasted: true };
    refresh(true);
    textArea.blur();
    textArea.scrollTop = 0;
    toast('貼り付けました。「次へ」を押してください。');
  };
  const end = () => {
    const v = textArea.value;
    if (v && !v.endsWith('\n\n')) textArea.value = v.replace(/\n*$/, '\n\n');
    return textArea.value.length;
  };
  textArea.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain');
    if (!t) return;
    e.preventDefault();
    insert(t, textArea.selectionStart, textArea.selectionEnd);
  });
  textArea.oninput = () => refresh();
  renderPage(
    '取り込み',
    null,
    'imp',
    el(
      'div',
      { class: 'stack' },
      el(
        'p',
        {},
        'メモを全部コピーして貼り付けるだけで始められます。見出しは付けなくて大丈夫です。次の画面で、行を押して種類を選べます。',
      ),
      el(
        'div',
        { class: 'two' },
        el(
          'button',
          {
            id: 'pst',
            class: 'main',
            onclick: async () => {
              let t;
              try {
                t = await navigator.clipboard.readText();
              } catch {
                return toast(
                  '自動で貼り付けられませんでした。下の欄を長押しして「ペースト」を選んでください。',
                );
              }
              if (!t) return toast('コピーされた文章がありません。');
              const n = end();
              insert(t, n, n);
            },
          },
          '貼り付ける',
        ),
        el(
          'button',
          {
            id: 'txt',
            onclick: () =>
              pickFile(t => {
                const n = end();
                insert(t, n, n);
              }),
          },
          'ファイルを選ぶ',
        ),
      ),
      textArea,
      info,
      el('div', { class: 'two' }, clearButton, go),
      el(
        'details',
        { class: 'gen' },
        el('summary', {}, '見出しを付けて書く方法'),
        el('pre', {}, SAMPLE_TEXT),
        el(
          'p',
          {},
          '1件ごとに空の行を1つ入れます。「# 名前」と書くと、そこから下がそのフォルダに入り、「#」だけの行でフォルダなしに戻ります。「# SNS > Twitter」のように > で区切ると、フォルダの中のフォルダになります。',
        ),
      ),
      el(
        'details',
        { class: 'gen', id: 'lbl' },
        el('summary', {}, '使える見出しの一覧'),
        el('dl', {}, ...LABEL_HELP.flatMap(([a, b]) => [el('dt', {}, a + 'の欄に入る'), el('dd', {}, b)])),
        el(
          'p',
          {},
          '見出しのあとに「：」を付けます。全角と半角、英字の大文字と小文字は、どれでも読み取れます。',
        ),
        el('p', {}, 'ここにない見出しは、その行ごとメモの欄に入ります。'),
      ),
    ),
  );
  view = { kind: 'imp', re: showImport };
  refresh();
}

/* 取り込み 2: 整える */
