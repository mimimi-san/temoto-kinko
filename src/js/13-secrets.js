/**
 * 編集画面の「パスワード」の囲み。いくつでも足せて、項目名を付け替え、つまみで上下に並べ替えられる。
 * 1つだけのときは、つまみや「消す」を出さず、ふつうの欄と同じに見せる。
 */
/* 項目名を選ぶ。よくある名前は押すだけで付く。同じ名前がばらばらの書き方にならないようにするため */
function chooseSecretName(current, taken) {
  const input = textBox({ id: 'sname', value: current, 'aria-label': '項目名' }),
    submit = e => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) return showFieldError(input, '項目名を入力してください。');
      if (taken.includes(name)) return showFieldError(input, 'もう「' + name + '」があります。');
      closeDialog(name);
    };
  return openSheet(
    '',
    el(
      'form',
      { noValidate: true, onsubmit: submit },
      el('p', { id: 'dmsg', class: 'st1' }, '項目名を変える'),
      withClearButton(input, { focus: false, canRestore: true, what: '項目名' }),
      mutedText('よくある名前は、押すとすぐ付きます。'),
      el(
        'div',
        { class: 'names' },
        ...['パスワード', ...SECRET_NAMES]
          .filter(name => name != current && !taken.includes(name))
          .map(name => el('button', { type: 'button', onclick: () => closeDialog(name) }, name)),
      ),
      el(
        'div',
        { class: 'two' },
        el('button', { type: 'button', id: 'sno', onclick: () => closeDialog() }, 'やめる'),
        el('button', { id: 'sok', class: 'main' }, '変える'),
      ),
    ),
  );
}
function secretsEditor(item) {
  const box = el('div', { class: 'srows' }),
    rows = [];
  let count = 0,
    linkedHint = ' ',
    /* 「作って入れる」の行き先。最後に触った行 */
    target = null;
  const flash = ({ li }) => {
      li.classList.remove('fresh');
      li.offsetWidth;
      li.classList.add('fresh');
      setTimeout(() => li.classList.remove('fresh'), 1600);
    },
    names = except => rows.filter(r => r != except).map(r => r.name),
    refresh = () => {
      const single = rows.length < 2;
      box.classList.toggle('single', single);
      if (!rows.includes(target)) target = rows.find(r => r.main) || rows[0] || null;
      for (const r of rows) {
        r.nameText.textContent = r.name;
        r.nameButton.setAttribute('aria-label', '項目名「' + r.name + '」を変える');
        r.input.setAttribute('aria-label', r.name);
        r.input.placeholder = r.main ? linkedHint : ' ';
        r.input.inputMode = /質問|答え|合言葉/.test(r.name) ? 'text' : INPUT_MODES.pw;
        r.grip.hidden = r.remove.hidden = single;
      }
      generator.hidden = !target;
      /* いくつもあるときは、どれに入れるかを選べるようにする */
      targets.hidden = single;
      targets.replaceChildren(
        el('b', {}, '入れる所'),
        ...rows.map(r =>
          el(
            'button',
            {
              type: 'button',
              class: r == target ? 'main' : '',
              'aria-pressed': String(r == target),
              onclick: () => {
                target = r;
                refresh();
              },
            },
            r.name,
          ),
        ),
      );
    },
    addRow = (name, value, main) => {
      const id = main ? 'p' : 'p' + (++count + 1),
        input = el('input', {
          id,
          value,
          class: 'mono',
          autocomplete: 'off',
          autocapitalize: 'off',
          spellcheck: false,
          onfocus: () => {
            target = row;
            refresh();
          },
        }),
        nameText = el('b', {}),
        row = {
          name,
          main,
          input,
          nameText,
          grip: el(
            'div',
            {
              class: 'grip',
              role: 'button',
              tabIndex: 0,
              'aria-label': '並べ替え。上下の矢印キーでも動かせます',
            },
            lineIcon('grip', 22),
          ),
          nameButton: el(
            'button',
            { type: 'button', class: 'snm', onclick: () => rename(row) },
            nameText,
            lineIcon('edit', 16),
          ),
          remove: el('button', { type: 'button', class: 'srm del', onclick: () => remove(row) }, '消す'),
        };
      row.li = el(
        'div',
        { class: 'srow' },
        el('div', { class: 'shd' }, row.grip, row.nameButton, row.remove),
        withClearButton(input, { canRestore: true, what: name }),
      );
      row.grip.onkeydown = e => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[e.key],
          from = rows.indexOf(row);
        if (!step || !rows[from + step]) return;
        e.preventDefault();
        moveRow(from, from + step);
        row.grip.focus();
      };
      enableRowDrag(row.grip, row.li, box, moveRow);
      rows.push(row);
      box.append(row.li);
      return row;
    },
    moveRow = (from, to) => {
      rows.splice(to, 0, ...rows.splice(from, 1));
      box.append(...rows.map(r => r.li));
      dirty = true;
    },
    rename = async row => {
      const name = await chooseSecretName(row.name, names(row));
      if (!name || !session || name == row.name) return;
      row.name = name;
      dirty = true;
      refresh();
    },
    remove = async row => {
      if (
        row.input.value &&
        !(await confirmYes('「' + row.name + '」を消しますか？', '保存するまでは、元に戻せます。'))
      )
        return;
      if (!session) return;
      const at = rows.indexOf(row);
      rows.splice(at, 1);
      /* 消したものに作るつもりだったなら、隣に移す */
      if (target == row) target = rows[Math.min(at, rows.length - 1)];
      row.li.remove();
      dirty = true;
      refresh();
    },
    targets = el('div', { class: 'names', id: 'gto', role: 'group', 'aria-label': '入れる所' }),
    generator = passwordGenerator(async password => {
      const row = target;
      if (!row) return;
      /* 手で入れたものや保存してあるものは、黙って置き換えない */
      if (
        row.input.value &&
        row.input.value != row.made &&
        !(await confirmYes(
          '「' + row.name + '」を置き換えますか？',
          '今入っているものは、新しく作ったものに変わります。',
        ))
      )
        return;
      if (!session || !rows.includes(row)) return;
      row.input.value = row.made = password;
      row.input.dispatchEvent(new Event('input', { bubbles: true }));
      flash(row);
      if (rows.length > 1) toast('「' + shortName(row.name) + '」に入れました');
    }, targets),
    addButton = el(
      'button',
      {
        type: 'button',
        id: 'xadd',
        onclick: () => {
          const main = !rows.some(r => r.main),
            row = addRow(nextSecretName(names()), '', main);
          target = row;
          refresh();
          /* 自動で作ることもあるので、キーボードは出さない */
          row.li.scrollIntoView({ block: 'nearest' });
          flash(row);
        },
      },
      lineIcon('plus', 20),
      'パスワードを追加',
    );
  for (const s of secretsOf(item || {})) addRow(s.n, s.v, !!s.main);
  if (!rows.length) addRow('パスワード', '', true);
  refresh();
  return {
    box: el(
      'section',
      { class: 'sbox' },
      el('p', { class: 'lbt' }, 'パスワード'),
      box,
      addButton,
      mutedText('暗証番号やカード番号も入れられます。項目名を押すと、名前を変えられます。'),
      generator,
    ),
    value: () => secretFieldsFrom(rows.map(r => ({ n: r.name, v: r.input.value, main: r.main }))),
    /* 連携先のパスワードが使われるときに、薄く出す文 */
    setLinkedHint: text => {
      linkedHint = text;
      refresh();
    },
  };
}
/**
 * つまみを持って、上下にだけ動かす。ほかの行は、通り過ぎたら場所を空ける。
 * 並びを本当に入れ替えるのは、指を離したとき
 * @param move (元の番号, 新しい番号) で並べ替える関数
 */
function enableRowDrag(grip, li, box, move) {
  let drag = null;
  const haptics = dragHaptics(grip);
  const place = () => {
      const d = drag,
        dy = d.y - d.y0 + scroller.scrollTop - d.scroll0,
        /* 上下の端では、少しだけ行き過ぎて止まる */
        top = Math.max(d.min - 10, Math.min(d.max + 10, dy));
      li.style.transform = `translateY(${top}px)`;
      const middle = d.tops[d.from] + top + d.heights[d.from] / 2;
      let to = d.from;
      d.tops.forEach((t, i) => {
        const half = t + d.heights[i] / 2;
        if (i < d.from && middle < half + 4) to = Math.min(to, i);
        if (i > d.from && middle > half - 4) to = Math.max(to, i);
      });
      if (to == d.to) return;
      d.to = to;
      haptics.tick();
      d.list.forEach((e, i) => {
        if (e == li) return;
        const up = i > d.from && i <= to,
          down = i < d.from && i >= to;
        e.style.transform = up || down ? `translateY(${(up ? -1 : 1) * d.step}px)` : '';
      });
    },
    step = now => {
      const d = drag;
      if (!d) return;
      if (!li.isConnected || !session) return finish(false);
      const dt = Math.min(32, now - d.last) / 1000,
        { speed } = edgeScrollSpeed(d.y);
      d.last = now;
      /* 端の行まで来ていたら、それ以上は流さない */
      const atEnd = speed < 0 ? d.to == 0 : d.to == d.list.length - 1;
      if (speed && d.moved && !atEnd && speed * (d.y - d.y0) > 0) {
        scroller.scrollTop += speed * dt;
        place();
      }
      d.id = requestAnimationFrame(step);
    },
    finish = ok => {
      const d = drag;
      if (!d) return;
      drag = null;
      cancelAnimationFrame(d.id);
      haptics.end();
      setTimeout(() => (dragSelect.active = false));
      box.classList.remove('sorting');
      li.classList.remove('held');
      const before = li.getBoundingClientRect().top;
      for (const e of d.list) e.style.transform = '';
      if (ok && d.to != d.from) move(d.from, d.to);
      const after = li.getBoundingClientRect().top;
      if (canAnimate() && Math.abs(before - after) > 1)
        li.animate([{ transform: `translateY(${before - after}px)` }, { transform: 'none' }], {
          duration: 200,
          easing: SLIDE_EASE,
        });
    };
  grip.onpointerdown = e => {
    if (e.button || drag || pressBlocked) return;
    e.preventDefault();
    document.activeElement?.blur?.();
    const list = [...box.children],
      rects = list.map(x => x.getBoundingClientRect()),
      from = list.indexOf(li),
      gap = rects.length > 1 ? rects[1].top - rects[0].bottom : 0;
    try {
      grip.setPointerCapture(e.pointerId);
    } catch {}
    drag = {
      list,
      from,
      to: from,
      y: e.clientY,
      y0: e.clientY,
      scroll0: scroller.scrollTop,
      tops: rects.map(r => r.top),
      heights: rects.map(r => r.height),
      step: rects[from].height + gap,
      min: rects[0].top - rects[from].top,
      max: rects.at(-1).bottom - rects[from].bottom,
      last: performance.now(),
    };
    dragSelect.active = true;
    haptics.start(e.clientX);
    box.classList.add('sorting');
    li.classList.add('held');
    drag.id = requestAnimationFrame(step);
  };
  grip.onpointermove = e => {
    if (!drag) return;
    drag.y = e.clientY;
    if (Math.abs(drag.y - drag.y0) > 3) drag.moved = true;
    haptics.move(e.clientX);
    place();
  };
  grip.onpointerup = () => finish(true);
  grip.onpointercancel = () => finish(false);
}
