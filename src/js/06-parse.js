/* 取り込み: 文章を1件ずつに分ける */
/*PARSE*/
const PATH_SEPARATOR = ' › ',
  normalizePath = s =>
    s
      .split(/\s*[›>＞]\s*/)
      .map(x => x.trim())
      .filter(Boolean)
      .join(PATH_SEPARATOR);
/* 半角の英数字と記号で作られている項目。全角で打たれた英数字は、同じ意味の半角に直す。
   パスワードは1文字違うだけで使えなくなるので、勝手には直さない */
/* パスワードのほかに、サイトで聞かれる番号や合言葉。名前は自由に付けられないようにして、探しやすさを保つ。
   1件に、それぞれ1つずつ入る。secret は、押すまで伏せておくもの */
const EXTRA_KINDS = {
    pin: { name: '暗証番号', full: '暗証番号（PIN）', secret: true },
    card: { name: 'カード番号', full: 'カード番号', secret: true, icon: 'card' },
    exp: { name: '有効期限', full: 'カードの有効期限', icon: 'card' },
    cvc: { name: 'セキュリティコード', full: 'カードのセキュリティコード', secret: true, icon: 'card' },
    pw2: { name: '取引パスワード', full: '取引・決済用のパスワード', secret: true },
    ans: { name: '秘密の質問', full: '秘密の質問の答え', secret: true },
    rec: { name: '復元コード', full: '復元コード（予備のコード）', secret: true },
  },
  EXTRA_KEYS = Object.keys(EXTRA_KINDS),
  extrasOf = x => EXTRA_KEYS.filter(k => x[k]);
const HALF_KINDS = ['user', 'lid', 'mail', 'tel', 'url', 'pin', 'card', 'exp', 'cvc'],
  toHalfWidth = s =>
    s.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' '),
  fitValue = (kind, v) => {
    if (!HALF_KINDS.includes(kind)) return v;
    const h = toHalfWidth(v);
    /* カード番号は、区切りを取って数字だけで持つ。貼り付け先で受け付けられないことがあるため */
    if (kind == 'card' && /^[\d\s-]+$/.test(h)) return h.replace(/\D/g, '');
    if (kind == 'exp') return h.replace(/^(0[1-9]|1[0-2])\s*[\/-]?\s*(\d{2}|\d{4})$/, '$1/$2');
    return kind == 'tel' ? h.replace(/[‐‑‒–—―−ー]/g, '-') : h;
  },
  /* その項目には、ふつう入らない文字があるか。使っている所もあり得るので、止めずに尋ねるだけにする */
  hasOddLetters = (kind, v) =>
    kind == 'tel'
      ? /[^\d+\-()#*,;.\/ ]/.test(v)
      : (HALF_KINDS.includes(kind) || kind == 'pw') && /[^\x20-\x7e]/.test(v);
const LABEL_PATTERNS = {
  yomi: 'よみがな|よみ|読み仮名|読みがな|読み方|読み|ふりがな|フリガナ|振り仮名|yomi',
  name: '名前|名称|タイトル|サービス名|サービス|name|title',
  uname: 'ユーザー名|ユーザーネーム|アカウント名|ニックネーム|表示名|user ?name',
  lid: 'ログインID|サインインID|login ?id|sign-?in ?id',
  user: 'ユーザーID|ユーザー|アカウントID|アカウント|user ?id|user|id',
  mail: 'メールアドレス|メアド|メール|e-?mail|mail',
  tel: '電話番号|電話|携帯電話番号|携帯電話|携帯番号|携帯|tel|phone ?number|phone',
  pin: '暗証番号|PIN ?コード|ピンコード|PIN ?番号|PIN',
  card: 'クレジットカード番号|クレジット番号|カード番号|card ?number',
  exp: 'カードの有効期限|有効期限',
  cvc: 'カードのセキュリティコード|セキュリティコード|セキュリティ番号|CVC2?|CVV2?',
  pw2: '取引用パスワード|取引パスワード|取引暗証番号|決済用パスワード|決済パスワード|第二パスワード|第2パスワード',
  ans: '秘密の質問の答え|秘密の質問|秘密の答え|合言葉',
  rec: '復元コード|リカバリーコード|バックアップコード|回復コード|回復キー|recovery ?code|backup ?codes?',
  pw: 'ログインパスワード|パスワード|パスコード|パス|password|pass|pwd|pw',
  url: 'サイト ?url|サイト|url|リンク',
  memo: 'メモ|備考|memo|note',
  folder: 'フォルダー|フォルダ|folder',
};
/* 1行ごとに作り直すと、長い文章で遅くなるので、先に作っておく */
const LABEL_MATCHERS = Object.entries(LABEL_PATTERNS).map(([k, p]) => [
  k,
  new RegExp(`^(${p})\\s*[:：=＝]\\s*(.*)$`, 'i'),
  new RegExp(`^(${p})$`, 'i'),
  new RegExp(`^(${p})\\s+(\\S+)$`, 'i'),
]);
function parseLabel(l, first) {
  for (const [k, withColon, alone, withSpace] of LABEL_MATCHERS) {
    let m = l.match(withColon);
    if (m) return [k, m[2].trim(), m[1]];
    if (!first) {
      m = l.match(alone);
      if (m) return [k, '', m[1]];
      if (k == 'user' || k == 'pw' || k == 'mail') {
        m = l.match(withSpace);
        if (m) return [k, m[2], m[1]];
      }
    }
  }
  return null;
}
const KIND_NAMES = {
  name: '名前',
  yomi: 'よみがな',
  uname: 'ユーザー名',
  user: 'ユーザーID',
  lid: 'ログインID',
  mail: 'メール',
  tel: '電話番号',
  pw: 'パスワード',
  ...Object.fromEntries(EXTRA_KEYS.map(k => [k, EXTRA_KINDS[k].name])),
  url: 'サイトURL',
  memo: 'メモ',
  folder: 'フォルダ',
  skip: '使わない',
};
const isMail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
  isUrl = s => /^https?:\/\/\S+$/i.test(s);
/* よくある形のメールアドレス。「@」の入ったパスワードと迷うところでは、こちらで見分ける */
const isPlainMail = s => /^[\w.+-]+@([a-z0-9-]{2,}\.)+[a-z]{2,}$/i.test(s);
/* 見出しのない行の種類を、並びから推測する */
function guessKinds(v) {
  v = v.map(toHalfWidth);
  const k = v.map((s, i) =>
      isUrl(s) ? 'url' : i && /^0(\d{1,4}-\d{1,4}-\d{3,4}|[789]0\d{8})$/.test(s) ? 'tel' : '',
    ),
    f = k.flatMap((x, i) => (x ? [] : [i])),
    set = x => {
      k[f.shift()] = x;
    };
  if (f.length) set('name');
  if (f.length == 1) set(isMail(v[f[0]]) ? 'mail' : 'pw');
  else if (f.length > 1) {
    if (isMail(v[f[0]])) set('mail');
    else {
      set('user');
      if (f.length > 1 ? isMail(v[f[0]]) : f.length && isPlainMail(v[f[0]])) set('mail');
    }
    if (f.length) set('pw');
  }
  /* パスワードより後ろに書いたメールアドレスも、メモにせず読み取る */
  while (f.length) set(!k.includes('mail') && isMail(v[f[0]]) ? 'mail' : 'memo');
  return k;
}
const createCard = folder => ({ folder, lines: [], note: [], on: null });
/* 文章 → カード(1件)の並び。各行は {k:種類, v:値, raw:元の行, lab:見出し} */
function parseCards(text) {
  const out = [];
  let folder = '',
    blk = [];
  const flush = () => {
    let b = blk;
    blk = [];
    const h = b[0]?.match(/^[#＃](?:\s+(.*))?$/);
    if (h) {
      folder = normalizePath(h[1] || '');
      b = b.slice(1);
    }
    if (!b.length) return;
    let c = createCard(folder),
      any = false,
      run = null;
    if (!b.some((l, i) => parseLabel(l, !i))) {
      const k = guessKinds(b);
      c.lines = b.map((s, i) => ({ k: k[i], v: s, raw: s }));
      if (!k.includes('user') && !k.includes('mail') && k.includes('pw'))
        c.note.push('IDが見当たらないので、2つ目をパスワードにしました');
      out.push(c);
      return;
    }
    const has = (...k) => c.lines.some(l => k.includes(l.k)),
      push = (k, v, raw, lab) => c.lines.push({ k, v, raw, lab });
    /* 1件にふつう1つの、パスワードか暗証番号がもう入っているか */
    const hasSecret = () => has('pw', 'pin');
    const next = same => {
      const n = c.lines.find(l => l.k == 'name')?.v;
      out.push(c);
      c = createCard(folder);
      any = false;
      if (same && n) {
        if (run?.v != n) run = { b: n, i: 1 };
        run.v = run.b + ' ' + ++run.i;
        c.lines.push({ k: 'name', v: run.v, raw: run.v, auto: 1 });
        c.note.push('名前がないので、1つ上の名前に番号を付けました');
      }
    };
    for (let i = 0; i < b.length; i++) {
      const s = b[i],
        r = parseLabel(s, !i);
      if (!r) {
        push(isUrl(s) && !has('url') ? 'url' : !has('name') && !any ? 'name' : 'memo', s, s);
        any = true;
        continue;
      }
      let [k, v, l] = r,
        raw = s;
      if (!v && i + 1 < b.length && !parseLabel(b[i + 1])) {
        v = b[++i];
        raw = l + ': ' + v;
      }
      if (k == 'folder') {
        v = normalizePath(v);
        if (has('user', 'lid', 'uname', 'mail', 'tel', 'pw', ...EXTRA_KEYS) && v != folder) next();
      } else if (k == 'name') {
        if (has('name', 'user', 'lid', 'uname', 'mail', 'tel', 'pw', ...EXTRA_KEYS)) next();
      } else if (k == 'user') {
        if (hasSecret() && c.lines.some(x => x.k == 'user' && x.lab == l)) next(1);
      } else if (k == 'mail' || k == 'uname' || k == 'lid') {
        if (has(k) && hasSecret()) next(1);
      } else if (k == 'tel') {
        if (has('tel') && hasSecret() && !has('user', 'lid', 'uname', 'mail')) next(1);
      } else if ((k == 'pw' || EXTRA_KEYS.includes(k)) && has(k)) next(1);
      if (v) push(k, v, raw, l);
      any = true;
    }
    out.push(c);
  };
  for (const x of text
    .replace(/^\ufeff/, '')
    .replace(/[\u200b\u200e\u200f\u2060\ufffc]/g, '')
    .replace(/\u00a0/g, ' ')
    .split(/\r\n|[\n\r\u2028\u2029]/)) {
    let l = x.trim().replace(/^[・•◦‣▪●○☐☑✓]\s*/, '');
    const m = l.match(/^[-*]\s+(.*)$/);
    if (m && parseLabel(m[1])) l = m[1];
    if (!l || /^[-=ー―─━_＿*＊]{3,}$/.test(l)) flush();
    else {
      if (/^[#＃](\s|$)/.test(l)) flush();
      blk.push(l);
    }
  }
  flush();
  for (const c of out) for (const l of c.lines) l.v = fitValue(l.k, l.v);
  return out.filter(c => c.lines.length);
}
/* カード → 登録する1件。同じ種類が2つあれば、あとのものはメモへ */
function cardToEntry(c) {
  const e = {
      name: '',
      yomi: '',
      uname: '',
      user: '',
      lid: '',
      mail: '',
      tel: '',
      pw: '',
      url: '',
      folder: c.folder,
    },
    memo = [],
    warn = [...c.note];
  const id = c.lines.find(l => l.k == 'user' && /id$/i.test(l.lab || ''));
  for (const l of c.lines) {
    if (l.k == 'skip' || !l.v) continue;
    if (l.k == 'memo') {
      memo.push(l.v);
      continue;
    }
    if (l.k == 'folder') {
      e.folder = normalizePath(l.v);
      continue;
    }
    if ((l.k == 'user' && id && l != id) || (l.k != 'user' && e[l.k]) || (l.k == 'user' && e.user)) {
      memo.push((l.lab || KIND_NAMES[l.k]) + ': ' + l.v);
      warn.push('「' + KIND_NAMES[l.k] + '」が2つあるので、2つ目はメモに入ります');
      continue;
    }
    e[l.k] = l.v;
  }
  e.memo = memo.join('\n');
  const who = e.user || e.lid || e.uname || e.mail || e.tel;
  if (!e.name) {
    e.name = e.url ? e.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : e.uname || who || '名前なし';
    warn.push('名前がないので、仮の名前を付けます');
  }
  if (!e.pw && !extrasOf(e).length) warn.push('パスワードがありません');
  if (/[^\x21-\x7e]/.test(e.pw)) warn.push('パスワードに全角文字か空白が入っています');
  for (const k of HALF_KINDS)
    if (e[k] && hasOddLetters(k, e[k]))
      warn.push('「' + KIND_NAMES[k] + '」に、ふつうは使わない文字が入っています');
  if (!who && !extrasOf(e).length) warn.push('ID・ユーザー名・メール・電話番号がありません');
  return { ...e, warn, ok: !!(e.pw || who || extrasOf(e).length) };
}
/* 読み取れる書き方の例。使い方と取り込みの両方で見せる */
const FORMAT_EXAMPLES = [
  ['何も付けずに並べたもの', 'Twitter\nsample@example.com\nAbcd-1234'],
  ['項目の名前と中身を、1行ずつ書いたもの', 'Twitter\nメアド\nsample@example.com\n電話番号\n090-0000-0000'],
  ['「：」で区切ったもの', 'Twitter\nID：sample_id\nPW：Abcd-1234'],
];
const LABEL_HELP = [
  ['名前', '名前、名称、タイトル、サービス名、サービス、name、title'],
  ['よみがな', 'よみがな、よみ、読み仮名、読み方、ふりがな、フリガナ、yomi'],
  ['ユーザー名', 'ユーザー名、ユーザーネーム、アカウント名、ニックネーム、表示名、username'],
  ['ユーザーID', 'ユーザーID、ID、アカウントID、アカウント、ユーザー、user、user id'],
  ['ログインID', 'ログインID、サインインID、login id、signin id、sign-in id'],
  ['メールアドレス', 'メールアドレス、メアド、メール、mail、email、e-mail'],
  ['電話番号', '電話番号、電話、携帯電話番号、携帯電話、携帯番号、携帯、TEL、phone、phone number'],
  ['パスワード', 'パスワード、ログインパスワード、パスコード、パス、PW、password、pass、pwd'],
  ['暗証番号', '暗証番号、PIN、PINコード'],
  ['カード番号', 'カード番号、クレジットカード番号、クレジット番号'],
  ['有効期限', '有効期限、カードの有効期限'],
  ['セキュリティコード', 'セキュリティコード、セキュリティ番号、CVC、CVV'],
  ['取引パスワード', '取引パスワード、取引用パスワード、決済用パスワード、第二パスワード'],
  ['秘密の質問', '秘密の質問、秘密の質問の答え、合言葉'],
  ['復元コード', '復元コード、リカバリーコード、バックアップコード、回復キー'],
  ['サイトURL', 'サイト、サイトURL、URL、リンク'],
  ['メモ', 'メモ、備考、memo、note'],
  ['フォルダ', 'フォルダ、フォルダー、folder'],
];
