/* 色库页：色卡墙 + 悬停详情 + 搜索 + 随机灵感。
 * ---------------------------------------------------------------------
 * 分区：① 读取状态  ② 复制/操作提示  ③ 右详情渲染（hover 即换）
 *       ④ 左色卡墙渲染（点 = 选主色进方案页）  ⑤ 搜索过滤  ⑥ 随机灵感  ⑦ 启动直达
 * 所有状态都在 URL 里（?scene=&color=），不写 localStorage，不用 fetch。
 */
(function () {
  'use strict';

  /* ── ① 读取状态：场景与初始参数全部来自 URL ── */
  var PCJ = window.PCJ;
  var COLORS = window.COLORS || [];

  var params = new URLSearchParams(location.search);
  var sceneKey = params.get('scene') || 'web';
  var scene = PCJ.sceneOf(sceneKey) || PCJ.SCENES.web;

  var cardsBox = document.getElementById('cards');
  var peek = document.getElementById('peek');
  var q = document.getElementById('q');
  var clearQ = document.getElementById('clearQ');
  var randomBtn = document.getElementById('random');
  var countEl = document.getElementById('count');
  var toastEl = document.getElementById('toast');

  document.getElementById('sceneName').textContent = scene.name;
  document.getElementById('sceneChip').textContent = scene.threshold + ':1';

  var current = null;
  var shown = COLORS.slice();
  var recent = [];   // 最近 5 次的色值，保证「连点 5 次两两不同」

  /* ── ② 操作提示：JS 加 .is-on 显示，1.8s 后移除（瞬时显隐，无过渡） ── */
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 1800);
  }

  /* ── ③ 右区详情：空态（搜索无结果） ── */
  function renderEmpty() {
    peek.innerHTML = '';
    var empty = document.createElement('div');
    empty.className = 'empty';

    var h2 = document.createElement('h2');
    h2.textContent = '没有找到';
    var p = document.createElement('p');
    p.textContent = '色库里没有名字包含这段文字的色，换个词试试，或者清除搜索看全部六十色。';
    var btn = document.createElement('button');
    btn.className = 'btn btn--sm btn--quiet';
    btn.type = 'button';
    btn.textContent = '清除搜索';
    btn.addEventListener('click', function () { q.value = ''; apply(''); q.focus(); });

    empty.appendChild(h2);
    empty.appendChild(p);
    empty.appendChild(btn);
    peek.appendChild(empty);
  }

  function specRow(dl, k, v) {
    var d = document.createElement('div');
    var dt = document.createElement('dt');
    dt.textContent = k;
    var dd = document.createElement('dd');
    dd.textContent = v;
    d.appendChild(dt);
    d.appendChild(dd);
    dl.appendChild(d);
  }

  /** 详情主体：色块 + 名字/拼音 + HEX/RGB/CMYK 规格 + 本色自测 + CTA */
  function renderPeek(c) {
    if (!c) { renderEmpty(); return; }

    var ink = PCJ.inkOf(c.h);
    var onWhite = PCJ.contrast(c.h, '#ffffff');
    var onDark = PCJ.contrast(c.h, '#1a1611');

    peek.innerHTML = '';

    var top = document.createElement('div');
    top.className = 'peek__top';

    var block = document.createElement('div');
    block.className = 'peek__block';
    block.style.background = c.h;
    block.style.color = ink;
    var bspan = document.createElement('span');
    bspan.textContent = c.n;
    block.appendChild(bspan);

    var meta = document.createElement('div');
    meta.className = 'peek__meta';

    var h2 = document.createElement('h2');
    h2.className = 'peek__name';
    h2.textContent = c.n;

    var py = document.createElement('p');
    py.className = 'peek__py';
    py.textContent = c.p;

    var dl = document.createElement('dl');
    dl.className = 'spec';
    specRow(dl, 'HEX', c.h.toUpperCase());
    specRow(dl, 'RGB', 'R' + c.rgb[0] + ' G' + c.rgb[1] + ' B' + c.rgb[2]);
    specRow(dl, 'CMYK', 'C' + c.cmyk[0] + ' M' + c.cmyk[1] + ' Y' + c.cmyk[2] + ' K' + c.cmyk[3]);

    meta.appendChild(h2);
    meta.appendChild(py);
    meta.appendChild(dl);

    top.appendChild(block);
    top.appendChild(meta);
    peek.appendChild(top);

    var self = document.createElement('div');
    self.className = 'selfcheck';
    self.innerHTML = '这个色当文字用时：压白底 <b>' + onWhite.toFixed(2) + ':1</b>，压墨底 <b>' +
      onDark.toFixed(2) + ':1</b>。当前场景门槛 <b>' + scene.threshold + ':1</b>。';
    peek.appendChild(self);

    var go = document.createElement('a');
    go.className = 'btn btn--solid';
    go.href = 'scheme.html?scene=' + scene.key + '&color=' + encodeURIComponent(c.h);
    go.textContent = '用这个色生成方案';
    peek.appendChild(go);

    var hint = document.createElement('p');
    hint.className = 't-13 dimmer';   /* v1 笔误：t13 没有这个类（CSS 是 .t-13），字号曾一直是 16px */
    hint.style.margin = '0';
    hint.textContent = '生成后可以逐块换色、看对比度数值、一键复制 CSS 变量。';
    peek.appendChild(hint);
  }

  /* ── ④ 左区色卡墙：hover/focus 换右详情；click 选为主色并跳方案页 ── */
  function renderCards(list) {
    cardsBox.innerHTML = '';
    var frag = document.createDocumentFragment();

    list.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'card' + (current && c.h === current.h ? ' is-on' : '');
      b.type = 'button';
      b.setAttribute('aria-label', c.n + ' ' + c.h + '，选为主色');

      var sw = document.createElement('span');
      sw.className = 'card__swatch';
      sw.style.background = c.h;

      var nm = document.createElement('span');
      nm.className = 'card__name';
      nm.textContent = c.n;

      var hx = document.createElement('span');
      hx.className = 'card__hex';
      hx.textContent = c.h.toUpperCase();

      b.appendChild(sw);
      b.appendChild(nm);
      b.appendChild(hx);

      // 悬停即换右区，不必点（桌面环境，已声明）
      b.addEventListener('mouseenter', function () { renderPeek(c); });
      b.addEventListener('focus', function () { renderPeek(c); });

      // 点 = 选为主色，进方案页
      b.addEventListener('click', function () {
        current = c;
        location.href = 'scheme.html?scene=' + scene.key + '&color=' + encodeURIComponent(c.h);
      });

      frag.appendChild(b);
    });

    cardsBox.appendChild(frag);
    countEl.textContent = list.length + ' / ' + COLORS.length;
  }

  /* ── ⑤ 搜索：色名 / 拼音 / HEX 三通道包含匹配，过滤后重渲染 ── */
  function apply(text) {
    var t = String(text || '').trim();
    if (!t) {
      shown = COLORS.slice();
    } else {
      var low = t.toLowerCase();
      shown = COLORS.filter(function (c) {
        return c.n.indexOf(t) >= 0 || c.p.toLowerCase().indexOf(low) >= 0 ||
          c.h.toLowerCase().indexOf(low) >= 0;
      });
    }
    clearQ.hidden = !t;
    renderCards(shown);
    if (shown.length) {
      current = shown[0];
      renderPeek(current);
    } else {
      current = null;
      renderEmpty();
    }
  }

  q.addEventListener('input', function () { apply(q.value); });
  clearQ.addEventListener('click', function () { q.value = ''; apply(''); q.focus(); });

  /* ── ⑥ 随机灵感：避开最近 5 次，保证"连点 5 次两两不同"（任务卡判据） ── */
  randomBtn.addEventListener('click', function () {
    var pool = shown.length ? shown : COLORS;
    if (pool.length === 1) {
      current = pool[0];
      renderCards(pool);
      renderPeek(current);
      return;
    }
    // 避开最近出现过的 5 个，保证连续点 5 次两两不同
    var pool2 = pool.filter(function (c) { return recent.indexOf(c.h) < 0; });
    if (!pool2.length) pool2 = pool;
    var next = pool2[Math.floor(Math.random() * pool2.length)];

    recent.push(next.h);
    if (recent.length > 5) recent.shift();

    current = next;
    renderCards(pool);
    renderPeek(next);
    toast('随机灵感 · ' + next.n + ' ' + next.h.toUpperCase());

    // 滚动到选中卡片
    var idx = pool.indexOf(next);
    var el = cardsBox.children[idx];
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  });

  /* ── ⑦ 启动：?q= 带搜索进来直接过滤；?color= 带主色回来详情停在那一个 ── */
  apply(params.get('q') || '');

  // 从方案页「换主色」回来时带 color，详情停在那一个
  var pick = params.get('color');
  if (pick) {
    var lowPick = pick.toLowerCase();
    var hit = COLORS.filter(function (c) { return c.h.toLowerCase() === lowPick; })[0];
    if (hit) {
      current = hit;
      renderCards(shown);
      renderPeek(hit);
      var i = shown.indexOf(hit);
      var node = cardsBox.children[i];
      if (node && node.scrollIntoView) node.scrollIntoView({ block: 'center' });
    }
  }
})();
