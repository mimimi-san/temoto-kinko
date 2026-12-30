/* 使い方。図は本物と同じ部品で描く。1つの手順には、操作を1つ、赤枠を1か所だけ */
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
    /* 押すところに付ける赤枠 */
    mk = n => {
      n.classList.add('mk');
      return n;
    },
    two = (...n) => el('div', { class: 'two' }, ...n),
    inp = (l, v) => el('label', {}, l, el('input', { value: v, readOnly: true })),
    line = (k, v) => el('div', { class: 'ln k-' + k }, el('i', {}, KIND_NAMES[k]), el('span', {}, v)),
    chk = (t, on, s) =>
      el(
        'div',
        { class: 'pick' },
        el('input', { type: 'checkbox', checked: on }),
        el('span', {}, el('b', {}, t), el('small', {}, s)),
      ),
    /* 一覧の1行。hit は 'row'（行）か 'more'（…）で、赤枠を付ける場所 */
    it = (t, s, { folder, hit, checked } = {}) => {
      const row = el(
          'div',
          { class: 'row' + (folder ? ' fo' : '') + (checked == null ? '' : ' sl') },
          ...(checked == null ? [] : [el('em', {})]),
          el('i', {}, folder ? folderIcon() : t[0]),
          el('b', {}, t),
          el('span', {}, s),
        ),
        more = el('span', { class: 'mo' }, lineIcon('more'));
      if (checked != null) row.setAttribute('aria-checked', String(checked));
      if (hit == 'more') mk(more);
      const box = el('div', { class: 'it' }, row, ...(checked == null ? [more] : []));
      return hit == 'row' ? mk(box) : box;
    },
    /* 下から出るメニュー */
    menu = (rows, hit) =>
      el(
        'div',
        { class: 'psheet' },
        ...rows.map(([t, ic, bad], k) => {
          const r = el('div', { class: 'mi' + (bad ? ' bad' : '') }, lineIcon(ic), t);
          return k == hit ? mk(r) : r;
        }),
      ),
    /* 画面の下のメニュー。本物から写すので、絵と並びがいつも同じになる */
    tabs = hit =>
      el(
        'div',
        { class: 'ptabs' },
        ...[...$('tabs').querySelectorAll('button')].map((b, k) => {
          const c = el('span', {});
          c.append(...[...b.childNodes].filter(n => n.tagName != 'LABEL').map(n => n.cloneNode(true)));
          return k == hit ? mk(c) : c;
        }),
      ),
    /* 画面の上の黄色い帯 */
    head = (t, hit) => {
      const lock = el('span', {}, $('lock').firstElementChild.cloneNode(true)),
        more = el('span', {}, lineIcon('more'));
      mk(hit == 'lock' ? lock : more);
      return el('div', { class: 'mh' }, el('b', {}, t), lock, more);
    },
    say = (t, b) => el('div', { class: 'msnack' }, el('span', {}, t), mk(bt(b))),
    gate = (...n) => el('div', { class: 'mg' }, ...n),
    plusRows = [
      ['パスワードを追加', 'key'],
      ['フォルダを作る', 'folder'],
      ['メモからまとめて取り込む', 'paste'],
    ],
    placeRows = [
      ['選んで移動・連携・削除', 'check'],
      ['まとめて編集', 'multi'],
    ],
    pressPlus = () => {
      const plus = el('span', { class: 'mplus' }, $('plus').firstElementChild.cloneNode(true));
      return ['「一覧」を開いて、右下の「＋」を押します。', el('div', {}, mk(plus), tabs())];
    },
    pressMore = () => ['一覧の右上の「…」を押します。', head('てもと金庫', 'more')],
    openSettings = () => ['下の「設定」を押します。', tabs(3)];
  /**
   * 説明1つ。steps は [文, ...図] の並び、notes は手順のあとに添える補足
   */
  const h = (title, lead, steps, button, go, notes = []) => {
    const x = el(
      'details',
      { class: 'h', open: helpState.o.includes(title) },
      el('summary', {}, title),
      el('p', {}, lead),
      ...steps.map(([s, ...n], i) => {
        const p = el('div', { class: 'pic', 'aria-hidden': 'true' }, ...n);
        p.inert = true;
        return el(
          'div',
          { class: 'step' },
          el('b', { class: 'no' }, String(i + 1)),
          el('p', {}, s),
          ...(n.length ? [p] : []),
        );
      }),
      ...(notes.length
        ? [
            el(
              'div',
              { class: 'gen tips' },
              el('b', {}, '知っておくと便利'),
              el('ul', {}, ...notes.map(t => el('li', {}, t))),
            ),
          ]
        : []),
      ...(button ? [el('button', { class: 'main', onclick: go }, button)] : []),
    );
    x.addEventListener('toggle', () => {
      if (!x.isConnected) return;
      helpState.o = helpState.o.filter(o => o != title);
      if (x.open) helpState.o.push(title);
      $('hclose').hidden = !helpState.o.length;
      saveHelpState();
    });
    return x;
  };
  const group = t => el('h3', { class: 'hg' }, t),
    toList = ['一覧を開く', () => goTab('list')],
    toSettings = ['設定を開く', () => goTab('set')];
  loadHelpState();
  const y = helpState.y;
  renderPage(
    '使い方',
    null,
    'help',
    el('p', { class: 'mut' }, '知りたいことを押すと、図で説明します。赤い枠が、押すところです。'),
    el(
      'button',
      {
        id: 'hclose',
        hidden: !helpState.o.length,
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
      { class: 'hgs' },
      group('入れる'),
      h(
        'パスワードを追加する',
        '1件ずつ、手で入れます。',
        [
          pressPlus(),
          ['「パスワードを追加」を押します。', menu(plusRows, 0)],
          [
            'わかるところだけ入れます。必ずいるのは名前だけで、ほかは空でも保存できます。',
            inp('名前', 'Twitter'),
            inp('ユーザーID', 'sample_id'),
            inp('パスワード', 'Abcd-1234'),
          ],
          ['「保存」を押します。', two(bt('入力を破棄', 'del'), mk(bt('保存', 'main')))],
        ],
        '追加を開く',
        () => openInTab('list', 'edit', () => showEditForm()),
        [
          '文字を入れている間は「保存」が隠れます。キーボードを閉じると出ます。',
          '欄の右の×を押すと、入れた文字が全部消えます。',
          '「パスワードを自動で作る」を押すと、人に当てられにくいパスワードを作れます。',
          'ユーザーIDとログインIDは、サイトに書いてある呼び方のほうに入れてください。',
          'ID・メールアドレス・電話番号・サイトURLは、全角で打っても半角に直ります。パスワードに全角が入っているときは、直すかどうかを保存の前に尋ねます。',
        ],
      ),
      h(
        'メモからまとめて取り込む',
        'メモに書いてあるパスワードを、一度に全部入れます。',
        [
          ['メモアプリで、文章を全部コピーします。'],
          ['下の「取り込み」を押します。', tabs(1)],
          ['「貼り付ける」を押します。', two(mk(bt('貼り付ける', 'main')), bt('ファイルを選ぶ'))],
          [
            '「次へ（整える）」を押します。どれが名前で、どれがパスワードかを、アプリが見分けます。',
            two(bt('空にする'), mk(bt('次へ（整える）', 'main'))),
          ],
          [
            '左に、見分けた結果が出ます。違っている行があれば押します。全部合っていれば、手順7に進みます。',
            line('name', 'Twitter'),
            line('user', 'sample_id'),
            mk(line('memo', 'さんぷる')),
          ],
          [
            '下に出るボタンから、正しいものを選びます。',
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
          ['「追加する」を押します。', two(bt('元に戻す'), mk(bt('5件を追加する', 'main')))],
        ],
        '取り込みを開く',
        () => goTab('imp'),
        [
          '決まった書き方にそろえなくても、いろいろな書き方を読み取れます。読み取れる例は、すぐ下の「取り込める書き方」にあります。',
          'いらない行は「使わない」を選びます。1件まるごといらないときは「削除」を押します。',
          '途中でほかの画面に移っても、続きからできます。',
        ],
      ),
      h(
        '取り込める書き方',
        'メモの書き方は、人によって違っていて大丈夫です。たとえば次の3つは、どれもそのまま読み取れます。混ざっていても構いません。',
        FORMAT_EXAMPLES.map(([title, text]) => [title, el('pre', {}, text)]),
        '取り込みを開く',
        () => goTab('imp'),
        [
          '1件ごとに、空の行を1つ入れてください。空の行がないと、1件につながることがあります。',
          '1行目は、サイトやアプリの名前にしてください。',
          '見分けが外れることもあります。次の画面で、行を押して直せます。',
        ],
      ),
      group('使う'),
      h(
        'コピーして使う',
        'IDとパスワードをコピーして、ログイン画面に貼り付けます。',
        [
          ['一覧で、使いたいものを押します。', it('Twitter', 'sample_id', { hit: 'row' })],
          [
            'コピーしたい行を押します。行のどこを押してもコピーできます。',
            mk(fieldRow('ユーザーID', 'sample_id')[0]),
            passwordRow('Abcd-1234')[0],
          ],
          ['ログイン画面の欄を長押しして、「ペースト」を押します。'],
        ],
        ...toList,
        [
          '一覧の「…」からも、開かずにコピーできます。「IDをコピー」を押すと、画面の下にパスワードのコピーボタンが残るので、続けて使えます。',
          'パスワードの中身を見るときは「表示」を押します。',
          'コピーしたパスワードは、30秒後に消そうとします。スマホによっては残ることがあります。',
        ],
      ),
      h(
        '探す',
        '名前の一部を入れるだけで見つかります。',
        [
          [
            '一覧の上の欄に、文字を入れます。隠れているときは、一覧を少し下へ引くと出てきます。',
            mk(el('div', { class: 'sr' }, el('input', { value: 'ついったー', readOnly: true }))),
            it('Twitter', 'sample_id'),
          ],
        ],
        ...toList,
        [
          '下のほうを見ているときは、画面のいちばん上（時計のあたり）か、その下の黄色い帯を押すと、一番上に戻ります。どの画面でも使えます。',
          'ひらがなでもカタカナでも見つかります。「Twitter」は「ついったー」でも出ます。',
          'ID・メールアドレス・電話番号・サイト・フォルダの名前でも探せます。',
          '読み方が違うときは、編集の「ほかの項目」で「よみがな」を直せます。',
          'よみがなを付けられなかったものは、「まとめて編集」の表示を切り替えると、まとめて見つかります。',
        ],
      ),
      h(
        '直す・消す',
        '1件ずつ直したり、消したりします。',
        [
          ['一覧で、直したいものの「…」を押します。', it('Twitter', 'sample_id', { hit: 'more' })],
          [
            '直すなら「編集」、消すなら「削除」を押します。',
            menu(
              [
                ['編集', 'edit'],
                ['移動', 'move'],
                ['削除', 'del', 1],
              ],
              0,
            ),
          ],
          ['直したら「保存」を押します。', two(bt('変更を破棄', 'del'), mk(bt('保存', 'main')))],
        ],
        ...toList,
        [
          'やめるときは「変更を破棄」を押します。元のままになります。',
          '削除の前には必ず確認が出ます。間違えて消しても、' + TRASH_DAYS + '日間は戻せます。',
        ],
      ),
      h(
        'GoogleやTwitterでログインするもの',
        'YouTubeのようにGoogleでログインするものは、Googleとつないでおけます。これを「連携」と呼びます。同じパスワードを何度も入れなくて済みます。',
        [
          ['先に、Googleのアカウントを1件入れておきます。', it('Google', 'sample@example.com')],
          ['YouTubeの編集画面で「連携先を選ぶ」を押し、Googleを選んで保存します。', mk(bt('連携先を選ぶ'))],
          [
            'YouTubeを開くと、黄色い枠の中にGoogleのIDとパスワードが出ます。押すとコピーできます。',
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
        ...toList,
        [
          'Googleのパスワードを直すと、つないだもの全部に反映されます。',
          'ユーザー名だけ違うようなときは、違うところだけ入れます。入れたほうが優先されます。',
          'たくさんあるときは、一覧の右上の「…」から「選んで移動・連携・削除」を開くと、まとめてつなげます。',
        ],
      ),
      group('整理する'),
      h(
        'フォルダに分ける',
        'フォルダを作って、中にしまえます。フォルダの中に、フォルダも作れます。',
        [
          pressPlus(),
          ['「フォルダを作る」を押します。', menu(plusRows, 1)],
          [
            '名前を入れます。一緒に入れたいものがあれば、印を付けます。',
            inp('フォルダの名前', 'SNS'),
            chk('Twitter', true, 'sample_main'),
            chk('通販', false, 'sample_shop'),
          ],
          ['「保存」を押します。', two(bt('やめる'), mk(bt('保存', 'main')))],
        ],
        'フォルダを作る',
        () => openInTab('list', 'folder', () => showFolderForm(null)),
        [
          '一覧の行を長押しすると持ち上がります。別の行に重ねて離すと、2つを入れた新しいフォルダができます。フォルダに重ねると、その中へ入ります。',
          'フォルダの中に作るときは、そのフォルダを開いてから「＋」を押します。',
          '名前や場所を変えるときは、フォルダの「…」から「フォルダ設定」を開きます。',
          'フォルダをなくすときも「フォルダ設定」です。中身を残すか、中身ごと消すかを選べます。',
        ],
      ),
      h(
        'まとめて移動・削除する',
        'いくつも選んで、一度に動かしたり消したりします。',
        [
          pressMore(),
          ['「選んで移動・連携・削除」を押します。', menu(placeRows, 0)],
          [
            '動かしたいものを押して、印を付けます。',
            it('Twitter', 'sample_id', { checked: true, hit: 'row' }),
            it('通販', 'sample_shop', { checked: false }),
          ],
          [
            '下の「移動」を押します。消すときは「削除」を押します。',
            el('div', { class: 'three eq' }, mk(bt('移動', 'main')), bt('連携'), bt('削除', 'del')),
          ],
          [
            '入れたいフォルダを選んで、「ここに移動」を押します。今いる場所のまわりが、はじめから開いています。左の「›」を押すと、中のフォルダも出ます。',
            mk(bt('ここに移動', 'main')),
          ],
        ],
        ...toList,
        [
          '左の四角を上下になぞると、なぞったところを続けて選べます。画面の端までなぞると、一覧が自動で動きます。',
          'なぞりすぎたら、指を離さずに戻ると、その分が外れます。',
          '選んだ行のどれかを長押しすると、選んだもの全部をまとめて運べます。フォルダに重ねると中へ入り、別の行に重ねると、その行も一緒に新しいフォルダになります。',
          '移動先に同じ名前のものがあるときは、どうするか聞きます。',
        ],
      ),
      h(
        'まとめて編集する',
        '何件も続けて直すときに使います。今開いているフォルダの中のものが並びます。',
        [
          pressMore(),
          ['「まとめて編集」を押します。', menu(placeRows, 1)],
          ['直したい行を押します。', line('name', 'Twitter'), mk(line('pw', 'Abcd-1234'))],
          ['下の「文字を直す」を押して、直します。', two(mk(bt('文字を直す')), bt('ここから別の1件'))],
          [
            '全部直したら「保存」を押します。押すまで、元の内容は変わりません。',
            two(bt('元に戻す'), mk(bt('3件の変更を保存', 'main'))),
          ],
        ],
        'まとめて編集を開く',
        () => openInTab('list', 'bulk', () => openBulkEdit()),
        ['「パスワード」を「メモ」に変えるように、行の種類を変えることもできます。'],
      ),
      h(
        '同じサイトをまとめて設定する',
        'フォルダにサイトのアドレスを入れると、中のもの全部に使われます。1件ずつ入れなくて済みます。',
        [
          ['フォルダの「…」を押します。', it('Twitter', '3件', { folder: 1, hit: 'more' })],
          [
            '「フォルダ設定」を押します。',
            menu(
              [
                ['フォルダ設定（名前・場所・サイトURL）', 'gear'],
                ['中をまとめて編集', 'multi'],
              ],
              0,
            ),
          ],
          ['サイトURLを入れて、保存します。', mk(inp('サイトURL（中のもの全部に使う）', 'https://x.com/'))],
        ],
        ...toList,
        [
          'あとから入れたものにも使われます。',
          '1件だけ別のサイトにするときは、その1件の編集でサイトURLを入れます。',
        ],
      ),
      h(
        '同じ名前があるとき',
        '同じフォルダの中では、同じ名前は1つしか使えません。フォルダが違えば使えます。',
        [
          [
            '赤い文字の注意が出たら、名前を変えるか、別のフォルダに入れます。',
            line('name', '本アカ'),
            el(
              'p',
              { class: 'err' },
              'フォルダ「Twitter」に同じ名前があります。名前を変えるか、フォルダで分けてください',
            ),
          ],
          [
            'たくさんあるときは、このボタンを押します。「本アカ 2」のように番号が付きます。',
            mk(bt('同じ名前に番号を付ける')),
          ],
        ],
      ),
      group('間違えたとき'),
      h(
        '操作を元に戻す',
        '追加・変更・削除・移動を、なかったことにできます。',
        [
          [
            '画面の下に出る「元に戻す」を押します。12秒ほど出ています。',
            say('「Twitter」の削除', '元に戻す'),
          ],
          ['消えてしまったら、設定の「操作を元に戻す」のボタンを押します。', mk(bt('元に戻す'))],
        ],
        ...toSettings,
        ['新しい操作から順に、20回分まで戻せます。', 'ロックすると、それまでの操作は戻せなくなります。'],
      ),
      h(
        '削除したものを戻す',
        '削除したものは、' + TRASH_DAYS + '日間とってあります。過ぎると、自動で完全に消えます。',
        [
          openSettings(),
          ['「最近削除した項目を見る」を押します。', mk(bt('最近削除した項目を見る'))],
          [
            '戻したいものの「復元」を押します。元のフォルダに戻ります。',
            two(mk(bt('復元')), bt('完全に削除', 'del')),
          ],
        ],
        ...toSettings,
        [
          '名前を押して印を付けると、いくつもまとめて戻せます。',
          '印を付けずに下のボタンを押すと、全部が対象になります。',
          '一覧のいちばん下からも開けます。',
        ],
      ),
      group('守る'),
      h(
        'バックアップを取る',
        'スマホが壊れたり、なくしたりしたときのために、控えを作っておきます。中身は暗号になっているので、そのままでは読めません。',
        [
          openSettings(),
          [
            '「書き出す」を押して、保存する場所を選びます。iPhoneなら「“ファイル”に保存」です。',
            mk(bt('書き出す', 'main')),
          ],
          ['できたファイルを、パソコンやUSBメモリにもコピーしておきます。'],
        ],
        ...toSettings,
        [
          'パソコンとAndroidのChromeやEdgeでは、2回目からは前に保存したフォルダが開きます。',
          '保存する場所を選ぶ画面が出ないブラウザでは、「ダウンロード」フォルダに入ります。',
          '登録や変更をしたら、取り直してください。取り直していないと、一覧の上に知らせが出ます。',
        ],
      ),
      h(
        'バックアップから戻す',
        'バックアップを取ったときのマスターパスワードが必要です。',
        [
          [
            '金庫が空のときは、最初の画面で「バックアップから復元」を押し、ファイルを選びます。',
            gate(
              inp('マスターパスワード', ''),
              bt('金庫を作る', 'blk'),
              mk(bt('バックアップから復元', 'lnk')),
            ),
          ],
          [
            '今の中身に足すときは、設定の「バックアップを読み込む」を押します。',
            mk(bt('バックアップを読み込む')),
          ],
        ],
        ...toSettings,
        [
          '同じものがあるときは、新しいほうが残ります。',
          '削除したものも、バックアップに入っていれば戻ります。',
        ],
      ),
      h(
        'ロックする',
        'ほかの人に見られないように、すぐ閉じます。',
        [['右上の鍵を押します。', head('てもと金庫', 'lock')]],
        ...toSettings,
        ['何もしないでいると、自動でも閉じます。閉じるまでの時間は、設定で変えられます。'],
      ),
      h(
        'マスターパスワードを変える',
        '金庫を開けるときのパスワードを変えます。',
        [
          openSettings(),
          [
            'いちばん下で、今のものを1回、新しいものを2回入れます。',
            inp('今のマスターパスワード', '••••••••••••'),
            inp('新しいマスターパスワード', '••••••••••••••'),
            inp('もう一度入力', '••••••••••••••'),
          ],
          ['「変更する」を押します。', mk(bt('変更する'))],
        ],
        ...toSettings,
        ['前に取ったバックアップは、前のマスターパスワードでしか開きません。変えたら、取り直してください。'],
      ),
      h(
        'マスターパスワードを忘れたとき',
        '忘れると、作った人にも中身を取り出せません。まず、紙に書いた控えを探してください。',
        [
          [
            '見つからなければ、最初の画面で「マスターパスワードを忘れた」を押し、金庫を消してやり直します。',
            gate(
              inp('マスターパスワード', ''),
              bt('開ける', 'blk'),
              mk(bt('マスターパスワードを忘れた', 'lnk')),
            ),
          ],
        ],
        null,
        null,
        ['消した中身は戻せません。マスターパスワードを覚えているバックアップがあれば、そこから戻せます。'],
      ),
      h(
        '画面の色を変える',
        '明るい画面と暗い画面を選べます。',
        [
          openSettings(),
          [
            '「画面の色」で、好きなほうを押します。',
            el('div', { class: 'three eq' }, bt('自動', 'main'), bt('ライト'), mk(bt('ダーク'))),
          ],
        ],
        ...toSettings,
        [
          '「自動」にすると、スマホの設定に合わせて切り替わります。',
          '画面が横に動くのが気になるときは、すぐ下の「画面の動き」で「つけない」を押します。',
        ],
      ),
      h(
        'アプリを新しくする',
        '新しい版があれば、切り替えます。中身はそのまま残ります。',
        [openSettings(), ['「更新を確認する」を押します。', mk(bt('更新を確認する'))]],
        ...toSettings,
        [
          '切り替わると、マスターパスワードを入れる画面に戻ります。',
          '先にバックアップを取っておくと安心です。',
        ],
      ),
    ),
    el('p', { class: 'mut hver' }, 'てもと金庫 第' + APP_VERSION + '版'),
  );
  inHelp = true;
  scroller.scrollTop = y;
}
