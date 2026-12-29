/* 使い方。図は本物と同じ部品で描くので、見た目が実際の画面とそろう */
const loadHelpState = () => {
  if (!helpState) {
    try {
      helpState = JSON.parse(readStore('-help'));
    } catch {}
    if (!Array.isArray(helpState?.o)) helpState = { o: [], y: 0 };
  }
  return helpState;
};
const saveHelpState = () => {
  if (!inHelp) return;
  helpState.y = scroller.scrollTop;
  try {
    writeStore('-help', JSON.stringify(helpState));
  } catch {}
};
function showHelp() {
  const bt = (t, c) => el('button', { type: 'button', class: c || '' }, t),
    mk = n => el('span', { class: 'mk' }, n),
    two = (...n) => el('div', { class: 'two' }, ...n);
  const inp = (l, v, m) => {
      const x = el('label', {}, l, el('input', { value: v, readOnly: true }));
      return m ? mk(x) : x;
    },
    line = (k, v) => el('div', { class: 'ln k-' + k }, el('i', {}, KIND_NAMES[k]), el('span', {}, v)),
    chk = (t, on, s) =>
      el(
        'div',
        { class: 'pick' },
        el('input', { type: 'checkbox', checked: on }),
        el('span', {}, el('b', {}, t), el('small', {}, s)),
      );
  const it = (t, s, b, fo) =>
    el(
      'div',
      { class: 'it' },
      el(
        'div',
        { class: 'row' + (fo ? ' fo' : '') },
        el('i', {}, fo ? folderIcon() : t[0]),
        el('b', {}, t),
        el('span', {}, s),
      ),
      ...(b ? [b] : []),
    );
  const menu = (rows, i) =>
    el(
      'div',
      {},
      ...rows.map(([t, ic], k) => {
        const r = el('div', { class: 'mi' }, lineIcon(ic), t);
        return k == i ? mk(r) : r;
      }),
    );
  /* 下の真ん中の＋と、そこから出るメニュー */
  const plus = i => [
    el(
      'div',
      { class: 'pp' },
      el('span', {}, '一覧'),
      el('span', {}, '取り込み'),
      mk(el('span', {}, '＋')),
      el('span', {}, '使い方'),
      el('span', {}, '設定'),
    ),
    menu(
      [
        ['パスワードを追加', 'key'],
        ['フォルダを作る', 'folder'],
        ['メモからまとめて取り込む', 'paste'],
      ],
      i,
    ),
  ];
  /* 右上の「…」と、そこから出るメニュー */
  const place = i => [
    el('div', { class: 'mh' }, el('b', {}, 'てもと金庫'), mk(lineIcon('more'))),
    menu(
      [
        ['選んで移動・連携・削除', 'check'],
        ['まとめて編集', 'multi'],
        ['フォルダ設定（名前・場所・サイト）', 'gear'],
      ],
      i,
    ),
  ];
  const tab = i =>
    el(
      'div',
      { class: 'mt' },
      ...['一覧', '取り込み', '＋', '使い方', '設定'].map((t, k) =>
        k == i ? mk(el('span', { class: 'cur' }, t)) : el('span', {}, t),
      ),
    );
  const say = (t, b) => el('div', { class: 'warn' }, el('span', {}, t), mk(bt(b))),
    gt = (...n) => el('div', { class: 'mg' }, ...n);
  const h = (t, d, steps, b, f) => {
    const x = el(
      'details',
      { class: 'h', open: helpState.o.includes(t) },
      el('summary', {}, t),
      el('p', {}, d),
      ...steps.map(([s, ...n], i) => {
        const p = el('div', { class: 'pic', 'aria-hidden': 'true' }, ...n);
        p.inert = true;
        return el(
          'div',
          { class: 'step' },
          el('b', { class: 'no' }, String(i + 1)),
          el('div', {}, el('p', {}, s), p),
        );
      }),
      ...(b ? [el('button', { class: 'main', onclick: f }, b)] : []),
    );
    x.addEventListener('toggle', () => {
      if (!x.isConnected) return;
      helpState.o = helpState.o.filter(o => o != t);
      if (x.open) helpState.o.push(t);
      saveHelpState();
    });
    return x;
  };
  loadHelpState();
  const y = helpState.y;
  renderPage(
    '使い方',
    null,
    'help',
    el(
      'p',
      { class: 'mut' },
      '押すと、図つきの説明が開きます。別の画面と行き来しても、どちらの画面も途中のまま残ります。',
    ),
    el(
      'button',
      {
        id: 'hclose',
        onclick: () => {
          helpState.o = [];
          for (const d of $('view').querySelectorAll('details.h')) d.open = false;
          scroller.scrollTop = 0;
        },
      },
      '全部閉じる',
    ),
    el(
      'div',
      { style: 'margin-top:12px' },
      h(
        'パスワードを追加する',
        '1件ずつ手で登録します。',
        [
          ['下の真ん中の＋を押して、「パスワードを追加」を選びます。', ...plus(0)],
          [
            'わかるところだけ入力します。名前だけは必須です。ユーザーIDとログインIDは、サイトで使われている呼び方のほうに入れます。メモは改行できます。',
            inp('名前', 'Twitter'),
            inp('ユーザーID', 'sample_id'),
            inp('パスワード', 'Abcd-1234'),
          ],
          [
            '「保存」を押します。「パスワードを自動で作る」を使うと、推測されにくいものを作れます。',
            two(bt('入力を破棄', 'del'), mk(bt('保存', 'main'))),
          ],
        ],
        '追加を開く',
        () => openInTab('list', 'edit', () => showEditForm()),
      ),
      h(
        'メモからまとめて取り込む',
        'メモの文章を貼り付けて、一度に登録します。見出しを書き足す必要はありません。',
        [
          ['メモを全部コピーしてから、「取り込み」を開きます。', tab(1)],
          [
            '「貼り付ける」を押して、「次へ」を押します。',
            two(mk(bt('貼り付ける', 'main')), bt('ファイルを選ぶ')),
            two(bt('空にする'), mk(bt('次へ（整える）', 'main'))),
          ],
          [
            '種類が違う行を押します。',
            line('name', 'Twitter'),
            line('user', 'sample_id'),
            mk(line('memo', 'さんぷる')),
          ],
          [
            '下に出るボタンから、正しい種類を選びます。',
            el(
              'div',
              { class: 'kinds' },
              bt('名前', 'used'),
              mk(bt('ユーザー名', 'main')),
              bt('ユーザーID', 'used'),
              bt('メール'),
              bt('電話番号'),
              bt('パスワード'),
            ),
          ],
          [
            'よければ追加します。いらない行は「使わない」にします。もう一度押して「使う」を選ぶと、元に戻ります。1件まるごといらないときは「削除」で消せます。途中でやめても、続きから再開できます。',
            two(bt('元に戻す'), mk(bt('5件を追加する', 'main'))),
          ],
        ],
        '取り込みを開く',
        () => switchTab('imp'),
      ),
      h(
        'まとめて編集する',
        '今いる場所にあるフォルダとパスワードを一覧にして、続けて直します。フォルダは名前・場所・サイトを直せます。中のものを直すときは、そのフォルダを開いてから押します。',
        [
          ['右上の「…」を押して、「まとめて編集」を選びます。', ...place(1)],
          ['直したい行を押します。', line('name', 'Twitter'), mk(line('pw', 'Abcd-1234'))],
          [
            '文字を変えるなら「文字を直す」、種類を変えるなら上のボタンを押します。',
            two(mk(bt('文字を直す')), bt('ここから別の1件')),
          ],
          [
            '最後に保存します。押すまで、元の内容は変わりません。',
            two(bt('元に戻す'), mk(bt('3件の変更を保存', 'main'))),
          ],
        ],
        'まとめて編集を開く',
        () => openInTab('list', 'bulk', () => openBulkEdit()),
      ),
      h(
        '操作を元に戻す',
        '追加・変更・削除・フォルダ・取り込みを、直前のものから順に20回分まで戻せます。ロックすると戻せなくなります。',
        [
          [
            '操作の直後に、画面の下に出る「元に戻す」を押します。12秒ほどで消えます。',
            say('「Twitter」の削除', '元に戻す'),
          ],
          ['消えたあとは、「設定」の「操作を元に戻す」から戻せます。', mk(bt('元に戻す'))],
          [
            '整える画面とまとめて編集では、下のボタンで戻せます。「やり直す」で取り消しも取り消せます。',
            el('div', { class: 'three' }, mk(bt('元に戻す')), bt('やり直す'), bt('5件を追加する', 'main')),
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h(
        'コピーして使う',
        'コピーしたパスワードは30秒後に消そうとしますが、端末によっては残ります。',
        [
          [
            '名前を押すと、入れてある項目が出ます。どの行も、押すだけでコピーできます。',
            it('Twitter', 'sample_id'),
            mk(fieldRow('ユーザーID', 'sample_id')[0]),
            passwordRow('Abcd-1234')[0],
          ],
          [
            '開かずにコピーするときは、「…」の「IDをコピー」を押します。貼り付けて戻ると、画面の下に、次に押すパスワードのボタンが残っています。',
            say('次は「Twitter」のパスワード', 'コピー'),
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h(
        'フォルダに分ける',
        'フォルダの中にもフォルダを作れます。',
        [
          ['下の真ん中の＋を押して、「フォルダを作る」を選びます。', ...plus(1)],
          [
            '名前を決めます。今その場所にあるものを、一緒に入れることもできます。',
            inp('フォルダの名前', 'Twitter'),
            mk(chk('本アカ', true, 'sample_main')),
            chk('通販', false, 'sample_shop'),
          ],
          [
            '中にもう1つ作るときは、フォルダを開いてから、同じように＋を押します。',
            it('SNS', '2件・フォルダ1', null, 1),
          ],
          [
            '名前・場所・サイトは、フォルダの「…」の「フォルダ設定」で変えられます。',
            it('SNS', '2件', mk(lineIcon('more')), 1),
          ],
          [
            'いらなくなったら、「フォルダ設定」の下のボタンを使います。フォルダだけをなくすことも、中身ごと削除することもできます。',
            bt('フォルダだけ解除（中身は残す）', 'del'),
            bt('フォルダを中身ごと削除', 'del'),
          ],
        ],
        'フォルダを作る',
        () => openInTab('list', 'folder', () => showFolderForm(null)),
      ),
      h(
        'まとめて移動・削除する',
        'フォルダもパスワードも、選んでから移動や削除ができます。',
        [
          ['一覧の行を長押しするか、右上の「…」から選びます。', ...place(0)],
          [
            '動かしたいものを押して選び、「移動」を押します。',
            el('div', { class: 'three eq' }, mk(bt('移動', 'main')), bt('連携'), bt('削除', 'del')),
          ],
          [
            '移動先のフォルダを開いて「ここに移動」を押します。同じ名前があるときは、どうするか尋ねます。',
            mk(bt('ここに移動', 'main')),
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h(
        'GoogleやTwitterでログインするもの',
        'YouTubeのようにGoogleでログインするものは、連携先を選ぶだけで使えます。IDやパスワードを入れる必要はありません。ユーザー名だけ違うようなときは、違う項目だけ入れると、そちらが優先されます。Googleのほうを1回直すと、連携しているもの全部に反映されます。',
        [
          ['まず、Googleなどのアカウントを1件登録します。', it('Google', 'sample@example.com')],
          ['ログインする側の編集画面で「連携先を選ぶ」を押し、Googleを選びます。', mk(bt('連携先を選ぶ'))],
          [
            'たくさんあるときは、行を長押しして選び、「連携」を押します。',
            el('div', { class: 'three eq' }, bt('移動', 'main'), mk(bt('連携')), bt('削除', 'del')),
          ],
          [
            '開くと、連携先の今のIDとパスワードが出て、そのままコピーできます。',
            el(
              'section',
              { class: 'lk' },
              el('h3', {}, '連携: ログインに使うアカウント'),
              accountRow({ name: 'Google', folder: '' }),
              fieldRow('メールアドレス', 'sample@example.com')[0],
              passwordRow('Abcd-1234')[0],
            ),
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h(
        '同じサイトをまとめて設定する',
        'フォルダにサイトを設定すると、中のもの全部に使われます。後から追加したものや、中のフォルダにも効きます。',
        [
          [
            'フォルダの「…」から「フォルダ設定」を開き、サイトを入れて保存します。',
            mk(inp('サイト（中のもの全部に使う）', 'https://x.com/')),
          ],
          [
            '中のものを開くと、設定したサイトが出ます。別のサイトにしたいものだけ、編集で入れてください。そちらが優先されます。',
            fieldRow('サイト', 'https://x.com/')[0],
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h('同じ名前があるとき', '同じフォルダの中では、同じ名前を2つ使えません。フォルダが違えば使えます。', [
        [
          'この注意が出たら、名前を変えるか、フォルダで分けます。',
          line('name', '本アカ'),
          el(
            'p',
            { class: 'err' },
            'フォルダ「Twitter」に同じ名前があります。名前を変えるか、フォルダで分けてください',
          ),
        ],
        [
          '数が多いときは、まとめて「本アカ 2」のように番号を付けられます。',
          mk(bt('同じ名前に番号を付ける')),
        ],
      ]),
      h(
        '探す',
        '名前・ユーザー名・ユーザーID・ログインID・メールアドレス・電話番号・サイト・フォルダの一部で探せます。よみがなや別の呼び方でも探せるので、「Twitter」は「ついったー」でも「ツイッター」でも見つかります。',
        [
          [
            '検索欄に文字を入れます。右の×で、一度に消せます。',
            el(
              'div',
              { class: 'sr' },
              el('input', { value: 'ついったー', readOnly: true }),
              el('span', { class: 'mk sxm' }, '×'),
            ),
            it('Twitter', 'sample_id'),
          ],
          [
            'よみがなは自動で付き、名前を変えると一緒に変わります。自分で入れたものがあるときは、名前を変えたときにどうするか尋ねます。',
            mk(inp('よみがな（検索用）', 'ついったー')),
          ],
          [
            '自動で付けきれなかったものは、「まとめて編集」の表示を切り替えると、まとめて見つかります。',
            el('div', { class: 'gen', style: 'padding:12px' }, 'よみがなを自動で付けきれなかったもの'),
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h(
        '直す・消す',
        '削除と破棄は、押し間違いを防ぐため「はい・いいえ」で確認します。',
        [
          [
            '一覧の「…」を押し、「編集」か「削除」を選びます。',
            it('Twitter', 'sample_id', mk(lineIcon('more'))),
            menu(
              [
                ['編集', 'edit'],
                ['移動', 'move'],
                ['削除', 'del'],
              ],
              0,
            ),
          ],
          [
            '編集中は「保存」で反映、「変更を破棄」で元のまま戻ります。',
            two(mk(bt('変更を破棄', 'del')), mk(bt('保存', 'main'))),
          ],
        ],
        '一覧を開く',
        () => switchTab('list'),
      ),
      h(
        '削除したものを戻す',
        '削除したものは' + TRASH_DAYS + '日間「最近削除した項目」に残ります。過ぎると自動で完全に消えます。',
        [
          [
            '「設定」の「最近削除した項目を見る」を押します。一覧のいちばん下からも開けます。',
            mk(bt('最近削除した項目を見る')),
          ],
          [
            '「復元」か「すべて復元」を押すと、元のフォルダに戻ります。フォルダがなくなっていたり、同じ名前のものがあったりするときは、どうするか尋ねます。',
            two(mk(bt('復元', 'main')), bt('完全に削除', 'del')),
          ],
        ],
        '設定を開く',
        () => switchTab('set'),
      ),
      h(
        'バックアップを取る',
        'スマホの故障や紛失に備えます。暗号化したまま保存されます。',
        [
          ['「設定」を開きます。', tab(4)],
          ['「書き出す」を押し、「ファイル」アプリなどに保存します。', mk(bt('書き出す', 'main'))],
          [
            'パソコンやUSBメモリなど、スマホの外にもコピーします。登録や変更をしたら取り直します。',
            say('バックアップしていない変更があります。', '書き出す'),
          ],
        ],
        '設定を開く',
        () => switchTab('set'),
      ),
      h(
        'バックアップから戻す',
        '書き出したときのマスターパスワードが必要です。',
        [
          [
            '金庫が空になったときは、最初の画面で「バックアップから復元」を押します。',
            gt(inp('マスターパスワード', ''), bt('金庫を作る', 'blk'), mk(bt('バックアップから復元', 'lnk'))),
          ],
          [
            '今の中身に足すときは、設定の「バックアップを読み込む」を使います。同じものは新しいほうが残り、削除したものは戻ります。',
            mk(bt('バックアップを読み込む')),
          ],
        ],
        '設定を開く',
        () => switchTab('set'),
      ),
      h(
        'ロックする',
        '操作しないと自動でも閉じます。時間は設定で変えられます。',
        [
          [
            '右上の鍵の形を押します。',
            el(
              'div',
              { class: 'mh' },
              el('b', {}, 'てもと金庫'),
              mk($('lock').firstElementChild.cloneNode(true)),
            ),
          ],
        ],
        '設定を開く',
        () => switchTab('set'),
      ),
      h(
        'マスターパスワードを変える',
        '前に書き出したバックアップは、前のマスターパスワードで開きます。変えたら取り直してください。',
        [
          [
            '「設定」のいちばん下で、今のものと新しいものを入力します。',
            inp('今のマスターパスワード', '••••••••••••'),
            inp('新しいマスターパスワード', '••••••••••••••'),
            mk(bt('変更する')),
          ],
        ],
        '設定を開く',
        () => switchTab('set'),
      ),
      h('マスターパスワードを忘れたとき', '中身は誰にも取り出せません。紙の控えを探してください。', [
        [
          '見つからないときは、最初の画面で金庫を消します。覚えているマスターパスワードのバックアップがあれば、そのあと復元できます。',
          gt(inp('マスターパスワード', ''), bt('開ける', 'blk'), mk(bt('マスターパスワードを忘れた', 'lnk'))),
        ],
      ]),
      h(
        'アプリを新しくする',
        '先にバックアップを取っておくと安心です。中身はそのままです。',
        [
          [
            '「設定」の「更新を確認する」を押します。新しい版があれば、その場で切り替わります。',
            mk(bt('更新を確認する')),
          ],
        ],
        '設定を開く',
        () => switchTab('set'),
      ),
    ),
    el('p', { class: 'mut', style: 'margin-top:16px' }, 'てもと金庫 第' + APP_VERSION + '版'),
  );
  inHelp = true;
  scroller.scrollTop = y;
}
