/*YOMI*/
/* よみがなの予測。通信せず、この表と規則だけで決める。書式は「よみ:名前や別の呼び方,…」 */
const YOMI_DICTIONARY = `ついったー:twitter,x,旧twitter,えっくす
いんすたぐらむ:instagram,insta,インスタ
ふぇいすぶっく:facebook,fb,フェイスブック
てぃっくとっく:tiktok,ティックトック
らいん:line,ライン
ゆーちゅーぶ:youtube,ユーチューブ,ようつべ
でぃすこーど:discord,ディスコード
すれっず:threads,スレッズ
ぴくしぶ:pixiv,ピクシブ
ぴんたれすと:pinterest
すなっぷちゃっと:snapchat
れでぃっと:reddit
たんぶらー:tumblr
ますとどん:mastodon
みすきー:misskey
ぶるーすかい:bluesky
みくしぃ:mixi,ミクシィ
びーりある:bereal
りんくといん:linkedin,リンクトイン
うぉんてっどりー:wantedly
すらっく:slack
ちゃっとわーく:chatwork
ずーむ:zoom
すかいぷ:skype
てれぐらむ:telegram
しぐなる:signal
わっつあっぷ:whatsapp
かかおとーく:kakaotalk,カカオ
ぐーぐる:google,グーグル
じーめーる:gmail,ジーメール
ぐーぐるどらいぶ:google drive
あっぷる:apple,アップル
あっぷるあいでぃー:apple id,apple account
あいくらうど:icloud
まいくろそふと:microsoft,ms,マイクロソフト
あうとるっく:outlook
わんどらいぶ:onedrive
おふぃす:office,office365,microsoft365
うぃんどうず:windows
ちーむず:teams
やふー:yahoo,yahoo!,ヤフー
やふーじゃぱん:yahoo japan,yahoo!japan
やふおく:ヤフオク,yahoo!オークション
あまぞん:amazon,アマゾン
らくてん:楽天,rakuten
らくてんいちば:楽天市場
らくてんもばいる:楽天モバイル
らくてんかーど:楽天カード
らくてんしょうけん:楽天証券
らくてんぎんこう:楽天銀行
らくてんとらべる:楽天トラベル
めるかり:mercari,メルカリ
らくま:rakuma,ラクマ
ぺいぺい:paypay,ペイペイ
らいんぺい:line pay
めるぺい:メルペイ,merpay
でぃーばらい:d払い
えーゆーぺい:au pay
ぐーぐるぺい:google pay
あっぷるぺい:apple pay
ぺいぱる:paypal,ペイパル
ぞぞたうん:zozotown,zozo
しーいん:shein
てむ:temu
ゆにくろ:uniqlo,ユニクロ
じーゆー:gu
むじるしりょうひん:無印良品,muji,無印
にとり:nitori,ニトリ
いけあ:ikea
よどばしかめら:ヨドバシカメラ,ヨドバシ,yodobashi
びっくかめら:ビックカメラ,ビッカメ,biccamera
やまだでんき:ヤマダ電機,ヤマダデンキ
どんきほーて:ドンキホーテ,ドンキ,majica
あめぶろ:アメブロ,ameba,アメーバ
のーと:note
はてな:hatena,はてなブログ
わーどぷれす:wordpress
くっくぱっど:cookpad,クックパッド
くらしる:kurashiru
たべろぐ:食べログ,tabelog
ほっとぺっぱー:ホットペッパー,hotpepper
ほっとぺっぱーびゅーてぃー:ホットペッパービューティー
りくるーと:リクルート,recruit
りくるーとあいでぃー:リクルートid
ぐるなび:gurunavi
うーばーいーつ:uber eats,ubereats,ウーバーイーツ
うーばー:uber
でまえかん:出前館
うぉると:wolt
まくどなるど:mcdonald's,マクドナルド,マック,マクド
すたーばっくす:starbucks,スターバックス,スタバ
もすばーがー:モスバーガー
すきや:すき家
よしのや:吉野家
せぶんいれぶん:セブンイレブン,セブン-イレブン,7-eleven
ふぁみりーまーと:ファミリーマート,ファミマ,ファミペイ
ろーそん:lawson,ローソン
いおん:イオン,aeon,ワオン,waon
ねっとふりっくす:netflix,ネトフリ
あまぷら:amazon prime,prime video,アマプラ,プライムビデオ
ふーるー:hulu
でぃずにーぷらす:disney+,disney plus,ディズニープラス
ゆーねくすと:u-next,unext
あべま:abema,abematv
でぃーあにめすとあ:dアニメストア,dアニメ
にこにこどうが:ニコニコ動画,ニコニコ,niconico
てぃーばー:tver
だぞーん:dazn
ついっち:twitch,ツイッチ
すぽてぃふぁい:spotify
あっぷるみゅーじっく:apple music
らいんみゅーじっく:line music
きんどる:kindle
ぴっこま:piccoma
らいんまんが:lineマンガ
しょうねんじゃんぷぷらす:少年ジャンプ+
にんてんどー:nintendo,任天堂,ニンテンドー
にんてんどーあかうんと:ニンテンドーアカウント,nintendo account
にんてんどーすいっち:nintendo switch,switch,スイッチ
ぷれいすてーしょん:playstation,ps4,ps5,プレステ
ぴーえすえぬ:psn
えっくすぼっくす:xbox
すちーむ:steam,スチーム
えぴっくげーむず:epic games,epic
ふぉーとないと:fortnite
えーぺっくすれじぇんず:apex,apex legends
う゛ぁろらんと:valorant
らいおっとげーむず:riot games,riot
まいんくらふと:minecraft,マイクラ
げんしん:原神,genshin
ほよばーす:hoyoverse,hoyolab
ぽけもん:pokemon,pokémon,ポケモン
ぽけもんごー:pokemon go,ポケモンgo
もんすたーすとらいく:モンスト
ぱずるあんどどらごんず:パズドラ
うまむすめ:ウマ娘
ぷろじぇくとせかい:プロセカ
ふぇいとぐらんどおーだー:fgo
ろぶろっくす:roblox
すくうぇあえにっくす:square enix,スクエニ
ばんだいなむこ:バンダイナムコ,バンナム,bandai namco
かぷこん:capcom
こなみ:konami
せが:sega
いーえー:ea
ゆーびーあいそふと:ubisoft
ぶりざーど:blizzard
でぃーえむえむ:dmm
どこも:docomo,ドコモ
でぃーあかうんと:dアカウント
でぃーぽいんと:dポイント
でぃーかーど:dカード
えーゆー:au
えーゆーあいでぃー:au id
そふとばんく:softbank,ソフトバンク
わいもばいる:y!mobile,ymobile,ワイモバイル
ゆーきゅーもばいる:uq mobile
あはも:ahamo
ぽぼ:povo
らいんも:linemo
まいねお:mineo
あいあいじぇーみお:iijmio
しぇあふる:シェアフル
たいみー:タイミー,timee
ばいとる:バイトル
たうんわーく:タウンワーク
いんでぃーど:indeed
まいなび:マイナビ
りくなび:リクナビ
はろーわーく:ハローワーク
まいなぽーたる:マイナポータル
まいなんばー:マイナンバー
いーたっくす:e-tax,etax
みついすみともぎんこう:三井住友銀行,smbc
みついすみともかーど:三井住友カード,vpass
みつびしゆーえふじぇいぎんこう:三菱ufj銀行,mufg
みずほぎんこう:みずほ銀行,mizuho
りそなぎんこう:りそな銀行
ゆうちょぎんこう:ゆうちょ銀行,ゆうちょ
すみしんえすびーあいねっとぎんこう:住信sbiネット銀行
えすびーあいしょうけん:sbi証券
そにーぎんこう:ソニー銀行
じぶんぎんこう:じぶん銀行,auじぶん銀行
せぶんぎんこう:セブン銀行
まねふぉわーど:マネーフォワード,money forward
じぇーしーびー:jcb
びざ:visa
えぽすかーど:エポスカード,epos
せぞんかーど:セゾンカード
びゅーかーど:ビューカード
すいか:suica
ぱすも:pasmo
いこか:icoca
えきねっと:えきねっと,eki-net
すまーといーえっくす:スマートex
じゃるまいれーじばんく:jal,ジャル
あな:ana
じゃらん:じゃらん,jalan
えあびーあんどびー:airbnb
ぶっきんぐどっとこむ:booking.com
えくすぺでぃあ:expedia
くろねこめんばーず:クロネコメンバーズ,ヤマト運輸,クロネコヤマト
さがわきゅうびん:佐川急便
ゆうびんきょく:郵便局,日本郵便
ぎっとはぶ:github
ぎっとらぼ:gitlab
くろーど:claude,クロード
あんそろぴっく:anthropic
ちゃっとじーぴーてぃー:chatgpt,チャッピー
おーぷんえーあい:openai
じぇみに:gemini
こぱいろっと:copilot
のーしょん:notion
とれろ:trello
ふぃぐま:figma
きゃんば:canva
あどび:adobe,アドビ
どろっぷぼっくす:dropbox
えばーのーと:evernote
えーだぶりゅーえす:aws
へろく:heroku
ばーせる:vercel
ねっとりふぁい:netlify
くらうどふれあ:cloudflare
どっかー:docker
きーた:qiita
ぜん:zenn
すたっくおーばーふろー:stack overflow
ぱいざ:paiza
あっとこーだー:atcoder
ぷろげーと:progate
どっといんすとーる:ドットインストール
ゆーでみー:udemy
でゅおりんご:duolingo
すたでぃさぷり:スタディサプリ,スタサプ
ていーぽいんと:tポイント
ぶいぽいんと:vポイント
ぽんた:ponta
しまむら:しまむら
あだるとこんてんつまーけっと:dlsite
ぶーす:booth
すずり:suzuri
べいす:base
すとあーず:stores
しょっぴふぁい:shopify
ばんだいちゃんねる:バンダイチャンネル
てぃけっとぴあ:チケットぴあ,ぴあ
いーぷらす:e+,イープラス
ろーちけ:ローチケ
とーほーしねまず:tohoシネマズ
らうんどわん:ラウンドワン,round1
たいとー:タイトー,taito
なむこ:ナムコ,namco
たいこのたつじん:太鼓の達人
こなすて:コナステ
じーのーと:gnote
わいふぁい:wi-fi,wifi
るーたー:ルーター,router
ぴん:pin
めーる:mail,email
げーむ:game,games
しょっぷ:shop
すとあ:store
かーど:card
ばんく:bank
ぺい:pay
あぷり:app
うぇぶ:web
おんらいん:online
くらうど:cloud
みゅーじっく:music
びでお:video
ぶっく:book,books
ふぉと:photo
くらぶ:club
ぽいんと:point
めんばー:member
さぽーと:support
さーばー:server
てすと:test
めいん:main
さぶ:sub
あかうんと:account
あいでぃー:id
さんぷる:sample
ほーむ:home
すくーる:school
くらす:class
びじねす:business
にゅーす:news
じゃぱん:japan
まいぺーじ:マイページ
ぎんこう:銀行
しょうけん:証券
ほけん:保険
しんようきんこ:信用金庫
でんき:電気
でんりょく:電力
がす:ガス
すいどう:水道
がっこう:学校
だいがく:大学
こうこう:高校
せんもんがっこう:専門学校
かいしゃ:会社
かぶしきがいしゃ:株式会社
しごと:仕事
しごとよう:仕事用
こじん:個人
こじんよう:個人用
かぞく:家族
じぶん:自分
ほんあか:本アカ,本垢
さぶあか:サブアカ,サブ垢
うらあか:裏アカ,裏垢
しゅみあか:趣味アカ,趣味垢
ゆうじん:友人
ともだち:友達
しゅみ:趣味
ほん:本
あか:垢
つうはん:通販
かいもの:買い物
どうが:動画
おんがく:音楽
えいが:映画
まんが:漫画
しょうせつ:小説
しゃしん:写真
りょこう:旅行
よやく:予約
かんり:管理
かんりしゃ:管理者
びょういん:病院
しか:歯科
びよういん:美容院,美容室
くすり:薬
やっきょく:薬局
しやくしょ:市役所
くやくしょ:区役所
とうきょう:東京
おおさか:大阪
きょうと:京都
なごや:名古屋
ふくおか:福岡
ほっかいどう:北海道
おきなわ:沖縄
にほん:日本
こくさい:国際
ちゅうおう:中央
しんぶん:新聞
でんわ:電話
けいたい:携帯
むせん:無線
じたく:自宅
しょくば:職場
でんししょせき:電子書籍
かいいん:会員
とうろく:登録
とくてん:特典
しけん:試験
けんてい:検定
えいけん:英検
しゅうかつ:就活
てんしょく:転職
しゅうしょく:就職
きゅうよ:給与
きんたい:勤怠
たいこ:太鼓
ふめん:譜面
たいこさんじろう:太鼓さん次郎`;
const toHiragana = s =>
    s
      .replace(/う゛/g, 'ゔ')
      .normalize('NFKC')
      .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)),
  normalizeName = s => toHiragana(s).toLowerCase().trim();
/* 検索用にそろえる: カタカナ・長音・小さい字・記号の違いをなくす */
const SMALL_KANA = {
  ぁ: 'あ',
  ぃ: 'い',
  ぅ: 'う',
  ぇ: 'え',
  ぉ: 'お',
  っ: 'つ',
  ゃ: 'や',
  ゅ: 'ゆ',
  ょ: 'よ',
  ゎ: 'わ',
};
const foldForSearch = s =>
  normalizeName(s)
    .replace(/[ぁぃぅぇぉっゃゅょゎ]/g, c => SMALL_KANA[c])
    .replace(/[\sー\-‐−–—・.。、,'’!！_\/／()（）「」]/g, '');
const yomiByName = new Map(),
  aliasesByName = new Map();
for (const l of YOMI_DICTIONARY.split('\n')) {
  const i = l.indexOf(':'),
    y = toHiragana(l.slice(0, i)),
    a = l.slice(i + 1).split(',');
  for (const n of [y, ...a]) {
    const k = normalizeName(n);
    if (!yomiByName.has(k)) {
      yomiByName.set(k, y);
      aliasesByName.set(k, [y, ...a]);
    }
  }
}
const longestName = Math.max(...[...yomiByName.keys()].map(k => k.length)),
  LETTER_YOMI = Object.fromEntries(
    'えー びー しー でぃー いー えふ じー えいち あい じぇー けー える えむ えぬ おー ぴー きゅー あーる えす てぃー ゆー ぶい だぶりゅー えっくす わい ぜっと'
      .split(' ')
      .map((y, i) => [String.fromCharCode(97 + i), y]),
  );
const ROMAJI = {};
{
  const v = 'aiueo';
  for (const [c, k] of Object.entries({
    '': 'あいうえお',
    k: 'かきくけこ',
    c: 'か_く_こ',
    s: 'さしすせそ',
    t: 'たちつてと',
    n: 'なにぬねの',
    h: 'はひふへほ',
    f: '__ふ__',
    m: 'まみむめも',
    y: 'や_ゆ_よ',
    r: 'らりるれろ',
    w: 'わ____',
    g: 'がぎぐげご',
    z: 'ざじずぜぞ',
    j: '_じ___',
    d: 'だ__でど',
    b: 'ばびぶべぼ',
    p: 'ぱぴぷぺぽ',
  }))
    [...k].forEach((x, i) => {
      if (x != '_') ROMAJI[c + v[i]] = x;
    });
  for (const [c, k] of Object.entries({
    ky: 'き',
    sy: 'し',
    ty: 'ち',
    ny: 'に',
    hy: 'ひ',
    my: 'み',
    ry: 'り',
    gy: 'ぎ',
    by: 'び',
    py: 'ぴ',
    jy: 'じ',
  }))
    for (const [x, y] of [
      ['a', 'ゃ'],
      ['u', 'ゅ'],
      ['o', 'ょ'],
    ])
      ROMAJI[c + x] = k + y;
  for (const [c, k] of [
    ['sh', 'し'],
    ['ch', 'ち'],
    ['j', 'じ'],
  ])
    for (const [x, y] of [
      ['a', 'ゃ'],
      ['u', 'ゅ'],
      ['o', 'ょ'],
      ['e', 'ぇ'],
      ['i', ''],
    ])
      ROMAJI[c + x] = k + y;
  ROMAJI.tsu = 'つ';
  ROMAJI.fa = 'ふぁ';
  ROMAJI.fi = 'ふぃ';
  ROMAJI.fe = 'ふぇ';
  ROMAJI.fo = 'ふぉ';
}
function romajiToKana(w) {
  let o = '';
  for (let i = 0; i < w.length;) {
    let hit = 0;
    for (let n = 3; n; n--) {
      const k = w.slice(i, i + n);
      if (k.length == n && ROMAJI[k]) {
        o += ROMAJI[k];
        i += n;
        hit = 1;
        break;
      }
    }
    if (hit) continue;
    if (w[i] == 'n' && !/[aiueoy]/.test(w[i + 1] || '')) {
      o += 'ん';
      i++;
      continue;
    }
    if (w[i] == w[i + 1] && /[kstpgdbcz]/.test(w[i])) {
      o += 'っ';
      i++;
      continue;
    }
    return '';
  }
  return o;
}
/* 戻り値 {y:よみ, ok:全部読めたか} */
const yomiCache = new Map();
function predictYomi(name) {
  if (yomiCache.has(name)) return yomiCache.get(name);
  const o = name.normalize('NFKC'),
    s = normalizeName(name);
  let y = '',
    ok = true;
  for (let i = 0; i < s.length;) {
    let hit = 0;
    for (let n = Math.min(longestName, s.length - i); n; n--) {
      const k = s.slice(i, i + n);
      if (!yomiByName.has(k)) continue;
      if (
        (/[a-z0-9]/.test(k[0]) && /[a-z]/.test(s[i - 1] || '')) ||
        (/[a-z]$/.test(k) && /[a-z]/.test(s[i + n] || ''))
      )
        continue;
      if (/^[ぁ-ゖー]+$/.test(k)) continue;
      y += yomiByName.get(k);
      i += n;
      hit = 1;
      break;
    }
    if (hit) continue;
    const c = s[i];
    if (/[ぁ-ゖー0-9]/.test(c)) {
      y += c;
      i++;
      continue;
    }
    if (/[a-z]/.test(c)) {
      const w = s.slice(i).match(/^[a-z]+/)[0],
        up = o.trim().length == s.length && /^[A-Z]+$/.test(o.trim().slice(i, i + w.length)),
        spell = [...w].map(x => LETTER_YOMI[x]).join('');
      const r =
        (up && w.length <= 4) || w.length == 1 ? spell : romajiToKana(w) || (w.length <= 3 ? spell : '');
      if (r) y += r;
      else ok = false;
      i += w.length;
      continue;
    }
    if (/[\u3400-\u9fff々]/.test(c)) ok = false;
    i++;
  }
  const r = { y, ok: ok && !!y };
  if (yomiCache.size > 5000) yomiCache.clear();
  yomiCache.set(name, r);
  return r;
}
/* 並び替えに使うよみがな。一部しか読めなかった自動のよみがなは使わない */
const sortYomi = (name, y = '') => {
  const r = predictYomi(name);
  return y && y != r.y ? y : r.ok ? r.y : '';
};
const effectiveYomi = x => x.yomi || predictYomi(x.name).y;
/* 手で付けたよみがなか。予測と同じなら自動とみなし、名前と一緒に変える */
const isManualYomi = (name, y) => !!y && y != predictYomi(name).y;
/* 別の呼び方(ツイッター⇔Twitter⇔X)でも探せるようにする */
const aliasMatchers = [...aliasesByName].map(([k, a]) => [
    k,
    a,
    /^[ぁ-ゖー]+$/.test(k)
      ? k.length > 3
        ? 0
        : null
      : /^[a-z0-9 ]+$/.test(k)
        ? new RegExp('(^|[^a-z])' + k + '($|[^a-z])')
        : 0,
  ]),
  aliasCache = new Map();
const aliasesOf = n => {
  const s = normalizeName(n);
  if (aliasCache.has(s)) return aliasCache.get(s);
  const o = [...(aliasesByName.get(s) || [])];
  for (const [k, a, x] of aliasMatchers)
    if (k.length > 1 && x !== null && s.includes(k) && (!x || x.test(s))) o.push(...a);
  if (aliasCache.size > 5000) aliasCache.clear();
  aliasCache.set(s, o);
  return o;
};
var searchCache = new WeakMap();
const yomiOfFolders = path => {
  const found = [];
  for (let q = path; q; q = parentPath(q)) found.push(folderMap.get(q)?.yomi);
  return found.filter(Boolean);
};
function matchesQuery(x, q) {
  let t = searchCache.get(x);
  if (!t) {
    t = [
      normalizeText(
        [
          x.name,
          x.uname,
          x.user,
          x.lid,
          x.mail,
          x.tel,
          typeof effectiveSite == 'function' ? effectiveSite(x) : x.url,
          x.folder,
        ].join('\n'),
      ),
      [
        x.name,
        effectiveYomi(x),
        x.folder,
        x.folder && predictYomi(x.folder).y,
        /* 上のフォルダも含めて、手で入れたよみがな */
        ...(x.folder && typeof folderMap != 'undefined' ? yomiOfFolders(x.folder) : []),
        ...aliasesOf(x.name),
        ...(x.folder ? aliasesOf(x.folder) : []),
        x.uname,
        ...(typeof linkedAccounts == 'function'
          ? linkedAccounts(x).flatMap(y => [y.name, effectiveYomi(y)])
          : []),
      ]
        .filter(Boolean)
        .map(foldForSearch)
        .join('\n'),
    ];
    searchCache.set(x, t);
  }
  const f = foldForSearch(q);
  return t[0].includes(normalizeText(q)) || (!!f && t[1].includes(f));
}
/*YEND*/
