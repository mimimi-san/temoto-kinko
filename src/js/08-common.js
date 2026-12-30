const normalizeText = s => s.normalize('NFKC').toLowerCase(),
  collator = new Intl.Collator('ja', { numeric: true }),
  /* 英字や数字で始まる名前はそのまま、日本語の名前はよみがなで並べる。数字は大きさの順 */
  sortKey = (name, yomi) => (/^[\x20-\x7e]/.test(name.normalize('NFKC')) ? name : yomi || name),
  compareNames = (a, ya, b, yb) => collator.compare(sortKey(a, ya), sortKey(b, yb)) || collator.compare(a, b),
  /* 並び替えでは同じものを何十回も比べるので、比べる形に直した名前を1件に1回だけ作る */
  itemSortKeys = new WeakMap(),
  itemSortKey = x => {
    let k = itemSortKeys.get(x);
    if (k?.name !== x.name || k.yomi !== x.yomi)
      itemSortKeys.set(
        x,
        (k = { name: x.name, yomi: x.yomi, key: sortKey(x.name, sortYomi(x.name, x.yomi)) }),
      );
    return k.key;
  },
  compareByName = (a, b) =>
    collator.compare(itemSortKey(a), itemSortKey(b)) ||
    collator.compare(a.name, b.name) ||
    collator.compare(a.user, b.user);
const comparePaths = (a, b) => {
    const x = a.split(PATH_SEPARATOR),
      y = b.split(PATH_SEPARATOR);
    for (let i = 0; i < x.length && i < y.length; i++) {
      const c = compareNames(x[i], sortYomi(x[i]), y[i], sortYomi(y[i]));
      if (c) return c;
    }
    return x.length - y.length;
  },
  /* 件数やフォルダの並びは、中身が変わるまで使い回す。items と folderMap は、変えるたびに新しいものへ入れ替わる */
  vaultIndex = () => {
    if (vaultIndex.items === items && vaultIndex.folders === folderMap) return vaultIndex;
    const sorted = [...folderMap.keys()].sort(comparePaths),
      children = new Map(),
      counts = new Map(),
      byId = new Map();
    for (const p of sorted) {
      const q = parentPath(p);
      children.has(q) ? children.get(q).push(p) : children.set(q, [p]);
    }
    for (const x of items) {
      if (!byId.has(x.id)) byId.set(x.id, x);
      for (let q = x.folder; q; q = parentPath(q)) counts.set(q, (counts.get(q) || 0) + 1);
    }
    return Object.assign(vaultIndex, { items, folders: folderMap, sorted, children, counts, byId });
  },
  /* ロックしたら、索引の中のパスワードも手放す */
  forgetIndex = () => {
    for (const k of Object.keys(vaultIndex)) delete vaultIndex[k];
  },
  itemById = id => vaultIndex().byId.get(id),
  allFolders = () => [...vaultIndex().sorted],
  childFolders = f => [...(vaultIndex().children.get(f || '') || [])];
/* サイト: 個別に入れたものを優先し、なければ近いフォルダの設定を受け継ぐ */
const siteOfFolder = f => {
    for (let q = f; q; q = parentPath(q)) if (folderMap.get(q)?.url) return folderMap.get(q).url;
    return '';
  },
  effectiveSite = x => x.url || siteOfFolder(x.folder);
const folderOptions = (sel, skip) =>
  allFolders()
    .filter(p => !skip || !isUnder(p, skip))
    .map(p => {
      const d = p.split(PATH_SEPARATOR).length - 1;
      return el('option', { value: p, selected: p == sel }, '　'.repeat(d) + (d ? '└ ' : '') + leafName(p));
    });
/* よく使うサイトの候補。フォルダ名から選ぶ */
/* サイトの候補。偽サイトへの誘導を避けるため、銀行・証券・カード会社と、確かでない住所は載せない */
const SITE_SUGGESTIONS = {
  ついったー: 'https://x.com/',
  いんすたぐらむ: 'https://www.instagram.com/',
  ふぇいすぶっく: 'https://www.facebook.com/',
  てぃっくとっく: 'https://www.tiktok.com/',
  ゆーちゅーぶ: 'https://www.youtube.com/',
  でぃすこーど: 'https://discord.com/',
  ぐーぐる: 'https://accounts.google.com/',
  あっぷる: 'https://account.apple.com/',
  まいくろそふと: 'https://account.microsoft.com/',
  あまぞん: 'https://www.amazon.co.jp/',
  らくてん: 'https://www.rakuten.co.jp/',
  やふー: 'https://www.yahoo.co.jp/',
  めるかり: 'https://jp.mercari.com/',
  ぎっとはぶ: 'https://github.com/',
  ねっとふりっくす: 'https://www.netflix.com/',
  すぽてぃふぁい: 'https://www.spotify.com/',
  すちーむ: 'https://store.steampowered.com/',
  ぴくしぶ: 'https://www.pixiv.net/',
  のーと: 'https://note.com/',
  にこにこどうが: 'https://www.nicovideo.jp/',
  ついっち: 'https://www.twitch.tv/',
  にんてんどー: 'https://accounts.nintendo.com/',
  にんてんどーあかうんと: 'https://accounts.nintendo.com/',
  どろっぷぼっくす: 'https://www.dropbox.com/',
  あどび: 'https://www.adobe.com/',
  ずーむ: 'https://zoom.us/',
  ちゃっとじーぴーてぃー: 'https://chatgpt.com/',
  くろーど: 'https://claude.ai/',
  すれっず: 'https://www.threads.net/',
  ぴんたれすと: 'https://jp.pinterest.com/',
  すなっぷちゃっと: 'https://www.snapchat.com/',
  れでぃっと: 'https://www.reddit.com/',
  たんぶらー: 'https://www.tumblr.com/',
  みすきー: 'https://misskey.io/',
  ぶるーすかい: 'https://bsky.app/',
  みくしぃ: 'https://mixi.jp/',
  りんくといん: 'https://www.linkedin.com/',
  うぉんてっどりー: 'https://www.wantedly.com/',
  すらっく: 'https://slack.com/',
  ちゃっとわーく: 'https://www.chatwork.com/',
  てれぐらむ: 'https://web.telegram.org/',
  わっつあっぷ: 'https://www.whatsapp.com/',
  らいん: 'https://line.me/',
  じーめーる: 'https://mail.google.com/',
  ぐーぐるどらいぶ: 'https://drive.google.com/',
  あっぷるあいでぃー: 'https://account.apple.com/',
  あいくらうど: 'https://www.icloud.com/',
  あうとるっく: 'https://outlook.live.com/',
  わんどらいぶ: 'https://onedrive.live.com/',
  おふぃす: 'https://www.office.com/',
  ちーむず: 'https://teams.microsoft.com/',
  やふーじゃぱん: 'https://www.yahoo.co.jp/',
  やふおく: 'https://auctions.yahoo.co.jp/',
  らくてんいちば: 'https://www.rakuten.co.jp/',
  らくてんもばいる: 'https://network.mobile.rakuten.co.jp/',
  らくてんとらべる: 'https://travel.rakuten.co.jp/',
  らくま: 'https://fril.jp/',
  ぺいぺい: 'https://paypay.ne.jp/',
  ぺいぱる: 'https://www.paypal.com/',
  ぞぞたうん: 'https://zozo.jp/',
  しーいん: 'https://jp.shein.com/',
  てむ: 'https://www.temu.com/',
  ゆにくろ: 'https://www.uniqlo.com/',
  むじるしりょうひん: 'https://www.muji.com/',
  いけあ: 'https://www.ikea.com/',
  よどばしかめら: 'https://www.yodobashi.com/',
  びっくかめら: 'https://www.biccamera.com/',
  あめぶろ: 'https://www.ameba.jp/',
  はてな: 'https://www.hatena.ne.jp/',
  わーどぷれす: 'https://wordpress.com/',
  くっくぱっど: 'https://cookpad.com/',
  くらしる: 'https://www.kurashiru.com/',
  たべろぐ: 'https://tabelog.com/',
  ほっとぺっぱー: 'https://www.hotpepper.jp/',
  ほっとぺっぱーびゅーてぃー: 'https://beauty.hotpepper.jp/',
  ぐるなび: 'https://www.gnavi.co.jp/',
  うーばーいーつ: 'https://www.ubereats.com/',
  うーばー: 'https://www.uber.com/',
  でまえかん: 'https://demae-can.com/',
  うぉると: 'https://wolt.com/',
  まくどなるど: 'https://www.mcdonalds.co.jp/',
  すたーばっくす: 'https://www.starbucks.co.jp/',
  せぶんいれぶん: 'https://www.sej.co.jp/',
  ふぁみりーまーと: 'https://www.family.co.jp/',
  ろーそん: 'https://www.lawson.co.jp/',
  あまぷら: 'https://www.amazon.co.jp/',
  ふーるー: 'https://www.hulu.jp/',
  でぃずにーぷらす: 'https://www.disneyplus.com/',
  ゆーねくすと: 'https://video.unext.jp/',
  あべま: 'https://abema.tv/',
  でぃーあにめすとあ: 'https://animestore.docomo.ne.jp/',
  てぃーばー: 'https://tver.jp/',
  だぞーん: 'https://www.dazn.com/',
  あっぷるみゅーじっく: 'https://music.apple.com/',
  ぴっこま: 'https://piccoma.com/',
  らいんまんが: 'https://manga.line.me/',
  しょうねんじゃんぷぷらす: 'https://shonenjumpplus.com/',
  にんてんどーすいっち: 'https://accounts.nintendo.com/',
  ぷれいすてーしょん: 'https://www.playstation.com/',
  えっくすぼっくす: 'https://www.xbox.com/',
  えぴっくげーむず: 'https://www.epicgames.com/',
  ふぉーとないと: 'https://www.fortnite.com/',
  ゔぁろらんと: 'https://playvalorant.com/',
  らいおっとげーむず: 'https://account.riotgames.com/',
  まいんくらふと: 'https://www.minecraft.net/',
  ほよばーす: 'https://www.hoyoverse.com/',
  ぽけもん: 'https://www.pokemon.co.jp/',
  ろぶろっくす: 'https://www.roblox.com/',
  すくうぇあえにっくす: 'https://jp.square-enix.com/',
  かぷこん: 'https://www.capcom.com/',
  せが: 'https://www.sega.jp/',
  いーえー: 'https://www.ea.com/',
  ゆーびーあいそふと: 'https://www.ubisoft.com/',
  ぶりざーど: 'https://battle.net/',
  でぃーえむえむ: 'https://www.dmm.com/',
  どこも: 'https://www.docomo.ne.jp/',
  えーゆー: 'https://www.au.com/',
  そふとばんく: 'https://www.softbank.jp/',
  わいもばいる: 'https://www.ymobile.jp/',
  ゆーきゅーもばいる: 'https://www.uqwimax.jp/',
  あはも: 'https://ahamo.com/',
  ぽぼ: 'https://povo.jp/',
  らいんも: 'https://www.linemo.jp/',
  まいねお: 'https://mineo.jp/',
  あいあいじぇーみお: 'https://www.iijmio.jp/',
  しぇあふる: 'https://sharefull.com/',
  たいみー: 'https://timee.co.jp/',
  ばいとる: 'https://www.baitoru.com/',
  たうんわーく: 'https://www.townwork.net/',
  いんでぃーど: 'https://jp.indeed.com/',
  まいなび: 'https://www.mynavi.jp/',
  りくなび: 'https://job.rikunabi.com/',
  はろーわーく: 'https://www.hellowork.mhlw.go.jp/',
  まいなぽーたる: 'https://myna.go.jp/',
  いーたっくす: 'https://www.e-tax.nta.go.jp/',
  まねふぉわーど: 'https://moneyforward.com/',
  えきねっと: 'https://www.eki-net.com/',
  じゃるまいれーじばんく: 'https://www.jal.co.jp/',
  あな: 'https://www.ana.co.jp/',
  じゃらん: 'https://www.jalan.net/',
  えあびーあんどびー: 'https://www.airbnb.jp/',
  ぶっきんぐどっとこむ: 'https://www.booking.com/',
  えくすぺでぃあ: 'https://www.expedia.co.jp/',
  くろねこめんばーず: 'https://www.kuronekoyamato.co.jp/',
  さがわきゅうびん: 'https://www.sagawa-exp.co.jp/',
  ぎっとらぼ: 'https://gitlab.com/',
  おーぷんえーあい: 'https://openai.com/',
  じぇみに: 'https://gemini.google.com/',
  こぱいろっと: 'https://copilot.microsoft.com/',
  のーしょん: 'https://www.notion.so/',
  とれろ: 'https://trello.com/',
  ふぃぐま: 'https://www.figma.com/',
  きゃんば: 'https://www.canva.com/',
  えばーのーと: 'https://evernote.com/',
  えーだぶりゅーえす: 'https://aws.amazon.com/',
  くらうどふれあ: 'https://www.cloudflare.com/',
  どっかー: 'https://www.docker.com/',
  きーた: 'https://qiita.com/',
  ぜん: 'https://zenn.dev/',
  すたっくおーばーふろー: 'https://stackoverflow.com/',
  ぱいざ: 'https://paiza.jp/',
  あっとこーだー: 'https://atcoder.jp/',
  ぷろげーと: 'https://prog-8.com/',
  どっといんすとーる: 'https://dotinstall.com/',
  ゆーでみー: 'https://www.udemy.com/',
  でゅおりんご: 'https://www.duolingo.com/',
  すたでぃさぷり: 'https://studysapuri.jp/',
  ぶーす: 'https://booth.pm/',
  すずり: 'https://suzuri.jp/',
  べいす: 'https://thebase.com/',
  しょっぴふぁい: 'https://www.shopify.com/',
  てぃけっとぴあ: 'https://t.pia.jp/',
  いーぷらす: 'https://eplus.jp/',
  ろーちけ: 'https://l-tike.com/',
  らうんどわん: 'https://www.round1.co.jp/',
  こなすて: 'https://p.eagate.573.jp/',
};
const markChanged = () => {
  tryStore('-ch', Date.now());
  revision++;
};
const trashIcon = () => {
  const s = folderIcon(),
    p = s.lastChild;
  s.firstChild.remove();
  p.setAttribute('d', 'M9 3h6l1 2h4v2H4V5h4zM5.5 8.500h13L17.300 21H6.700z');
  return s;
};
/* 連携: 別のアカウント(Googleなど)でログインするとき、相手を指すだけにする。相手を直せば全部に効く */
const linkIds = x => (x.links || '').split(',').filter(Boolean),
  linkedAccounts = x => linkIds(x).map(itemById).filter(Boolean),
  linkUsers = x => items.filter(y => linkIds(y).includes(x.id)),
  replaceLinkTarget = (l, a, b) =>
    l.map(x =>
      linkIds(x).includes(a)
        ? {
            ...x,
            links: [...new Set(linkIds(x).map(i => (i == a ? b : i)))].filter(i => i != x.id).join(','),
            up: Date.now(),
          }
        : x,
    );
/* アカウントを選ぶ画面。よく連携に使われるものを上に出す */
const COMMON_LOGIN_ACCOUNTS =
    /(^|[^a-z])(google|gmail|twitter|apple(\s*id)?|line|facebook|yahoo|microsoft|discord|github)([^a-z]|$)|^x$|ヤフー|グーグル|ツイッター/i,
  RECENT_LIMIT = 5;
/* 連携先に最近選んだもの。覚えるのは中身と関係のない番号だけ */
const recentAccounts = () => (readStore('-recent') || '').split(',').filter(Boolean),
  rememberAccounts = ids => {
    if (!ids.length) return;
    tryStore('-recent', [...new Set([...ids, ...recentAccounts()])].slice(0, 20).join(','));
  };
async function pickAccounts(msg, sub, current, excluded) {
  const selectedIds = new Set(current),
    useCount = new Map(),
    rest = new Set(items.filter(x => !excluded.has(x.id)).sort(compareByName)),
    /* 上の見出しに入れたものは、下の見出しには出さない */
    take = list => {
      list.forEach(x => rest.delete(x));
      return list;
    };
  for (const id of items.flatMap(linkIds)) useCount.set(id, (useCount.get(id) || 0) + 1);
  const chosen = take([...rest].filter(x => selectedIds.has(x.id))),
    recent = take(
      recentAccounts()
        .map(id => [...rest].find(x => x.id == id))
        .filter(Boolean)
        .slice(0, RECENT_LIMIT),
    ),
    /* 多くのものが連携しているほど上。次に、ログインによく使われるサービス */
    common = take([
      ...take([...rest].filter(x => useCount.has(x.id))).sort(
        (a, b) => useCount.get(b.id) - useCount.get(a.id),
      ),
      ...[...rest].filter(
        x => COMMON_LOGIN_ACCOUNTS.test(x.name) || COMMON_LOGIN_ACCOUNTS.test(leafName(x.folder)),
      ),
    ]),
    groups = [
      ['選んでいるもの', chosen],
      ['最近選んだもの', recent],
      ['よく使われるもの', common],
      ['そのほか', [...rest]],
    ].filter(([, a]) => a.length),
    searchBox = el('input', {
      id: 'pq',
      type: 'search',
      placeholder: '名前で絞り込む',
      autocomplete: 'off',
      autocapitalize: 'off',
      'aria-label': '絞り込み',
    }),
    listBox = el('div', { class: 'plist' }),
    draw = () => {
      const found = groups
        .map(([title, a]) => [
          title,
          a.filter(x => !searchBox.value.trim() || matchesQuery(x, searchBox.value)),
        ])
        .filter(([, a]) => a.length);
      const pickRow = x => {
        const c = el('input', {
          type: 'checkbox',
          checked: selectedIds.has(x.id),
          onchange: () => (c.checked ? selectedIds.add(x.id) : selectedIds.delete(x.id)),
        });
        return el(
          'label',
          { class: 'pick' },
          c,
          el(
            'span',
            {},
            el('b', {}, x.name),
            el('small', {}, [x.folder, x.user || x.lid || x.mail || x.uname].filter(Boolean).join(' / ')),
          ),
        );
      };
      listBox.replaceChildren(
        ...found.flatMap(([title, a]) => [
          ...(groups.length > 1 ? [el('h3', { class: 'pg' }, title)] : []),
          ...a.map(pickRow),
        ]),
        ...(found.length ? [] : [el('p', { class: 'mut' }, '見つかりません。')]),
      );
    };
  searchBox.oninput = draw;
  draw();
  const picked = await showDialog(
    msg,
    sub,
    [
      ['決定', () => [...selectedIds], 'main'],
      ['やめる', null],
    ],
    [searchBox, listBox],
  );
  if (picked && session) rememberAccounts(picked.filter(id => !current.includes(id)));
  return picked;
}
const askYomiChange = (name, old) => {
  const v = predictYomi(name).y;
  return showDialog(
    'よみがなも変えますか？',
    '名前が「' + name + '」に変わりました。\n今のよみがな: ' + old + '\n自動で付くよみがな: ' + (v || 'なし'),
    [
      [v ? '「' + v + '」に変える' : 'よみがなを空にする', 'auto', 'main'],
      ['今のよみがなのままにする', 'keep'],
      ['自分で入力する', 'edit'],
    ],
  );
};
/* 直前の操作を戻す案内。一覧を押し下げないよう重ねて出し、しばらくすると消える */
let snackTimer = 0;
function showUndoSnack() {
  const h = $('snack'),
    u = undoStack[undoStack.length - 1],
    left = u && !u.seen ? 12000 - (Date.now() - u.at) : 0;
  clearTimeout(snackTimer);
  document.body.classList.remove('sn');
  if (left <= 0 || query) {
    h.hidden = true;
    h.replaceChildren();
    return;
  }
  u.seen = true;
  h.replaceChildren(
    el('span', {}, u.label),
    el('button', { id: 'uv', onclick: guard(undoVault) }, '元に戻す'),
  );
  h.hidden = false;
  document.body.classList.add('sn');
  snackTimer = setTimeout(hideSnack, left);
}
const folderIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', '26');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute(
    'd',
    'M2 5.5A1.5 1.5 0 0 1 3.5 4H9l2.5 3h9A1.5 1.5 0 0 1 22 8.500V18.500A1.500 1.500 0 0 1 20.500 20h-17A1.500 1.500 0 0 1 2 18.500z',
  );
  p.setAttribute('fill', 'currentColor');
  /* 後ろの紙。フォルダの形が、小さくても分かるようにする */
  const back = document.createElementNS(s.namespaceURI, 'path');
  back.setAttribute('d', 'M2 5.500A1.500 1.500 0 0 1 3.500 4H9l2.500 3h9A1.500 1.500 0 0 1 22 8.500V10H2z');
  back.setAttribute('class', 'fb');
  p.setAttribute('d', 'M2 9h20v9.500a1.500 1.500 0 0 1-1.500 1.500h-17A1.500 1.500 0 0 1 2 18.500z');
  s.append(back, p);
  return s;
};
/**
 * 入力欄に、文字を一度で消す×を付ける。空のときの見た目は、CSSが :placeholder-shown で見分ける
 * canRestore なら、消した直後だけ「戻す」を出す。金庫を開けるパスワードでは、消した文字を覚えないよう使わない
 */
const withClearButton = (i, { canRestore = false, focus = true, cls = 'cx', what = '入力した文字' } = {}) => {
  let removed = '';
  const put = v => {
      i.value = v;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      if (focus) i.focus({ preventScroll: true });
    },
    button = (name, text, label, go) => {
      const b = el('button', { type: 'button', class: name, 'aria-label': label, onclick: go }, text);
      /* 押しても欄の選択を外さない。キーボードが閉じて画面が動くのを防ぐ */
      b.onpointerdown = b.onmousedown = e => e.preventDefault();
      return b;
    },
    back = button('cx sz', '戻す', what + 'を戻す', () => put(removed)),
    clear = button(cls, '×', what + 'を消す', () => {
      const v = i.value;
      put('');
      if (canRestore) {
        removed = v;
        back.hidden = false;
      }
    });
  back.hidden = true;
  i.placeholder ||= ' ';
  i.addEventListener('input', () => {
    removed = '';
    back.hidden = true;
  });
  return el('div', { class: 'sr' }, i, clear, back);
};
const moreButton = (name, go) =>
  el('button', { class: 'mo', 'aria-label': name + 'のメニュー', onclick: go }, lineIcon('more'));
const itemRow = (x, where) =>
  el(
    'li',
    { class: 'it', 'data-id': x.id },
    el(
      'button',
      {
        class: 'row',
        'data-k': 'i:' + x.id,
        onclick: () => {
          listScroll[currentFolder ?? ''] = scroller.scrollTop;
          showDetail(x.id);
        },
      },
      el('i', { 'aria-hidden': 'true' }, [...x.name][0] || '?'),
      el('b', {}, x.name),
      el('span', {}, [where && x.folder, itemSubtitle(x)].filter(Boolean).join(' / ')),
    ),
    moreButton(x.name, () => showItemMenu(x)),
  );
