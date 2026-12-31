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
/* ログインに使う項目。連携先から受け継ぐのもこれだけ */
const LINK_FIELDS = {
    uname: 'ユーザー名',
    user: 'ユーザーID',
    lid: 'ログインID',
    mail: 'メールアドレス',
    tel: '電話番号',
    pw: 'パスワード',
  },
  sameAsLinked = x => Object.keys(LINK_FIELDS).filter(k => x[k] && linkedAccounts(x).some(y => y[k] == x[k])),
  clearSameAsLinked = x => {
    const cleared = { ...x, ...Object.fromEntries(sameAsLinked(x).map(k => [k, ''])) };
    if (!cleared.pw) {
      delete cleared.pwn;
      delete cleared.pwi;
    }
    return cleared;
  };
