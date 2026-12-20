/* 方案页：三套变体 + 五角色色块 + 对比度两行 + 复制 CSS 变量。
 * ---------------------------------------------------------------------
 * 分区：① 读取状态  ② 操作提示  ③ 剪贴板复制  ④ 状态通栏
 *       ⑤ 防御态（无主色）  ⑥ 变体与选中态  ⑦ 对比度行
 *       ⑧ 五角色色块  ⑨ 详情主体  ⑩ 换风格  ⑪ 启动
 * 状态全在 URL（?scene=&color=），零存储、零请求。
 */
(function () {
  'use strict';

  /* ── ① 读取状态：场景 + 主色；主色可以是色库 60 色之一，也可以是任意自定义 hex ── */
  var PCJ = window.PCJ;
  var COLORS = window.COLORS || [];

  var params = new URLSearchParams(location.search);
  var scene = PCJ.sceneOf(params.get('scene')) || PCJ.SCENES.web;
  var colorHex = params.get('color');

  // 找到这个色在色库里的记录（找不到就当自定义色，仍可生成）
  function findColor(hex) {
    if (!hex) return null;
    var low = hex.toLowerCase();
    return COLORS.filter(function (c) { return c.h.toLowerCase() === low; })[0] || null;
  }

  var main = findColor(colorHex);

  var toastEl = document.getElementById('toast');
  var board = document.getElementById('board');
  var guard = document.getElementById('guard');
  var itemsBox = document.getElementById('items');
  var detail = document.getElementById('detail');

  document.getElementById('sceneName').textContent = scene.name;
  document.getElementById('sceneChip').textContent = scene.threshold + ':1';
  document.getElementById('changeColor').href = 'index.html?scene=' + scene.key +
    (main ? '&color=' + encodeURIComponent(main.h) : '');
  document.getElementById('guardColors').href = 'index.html?scene=' + scene.key;

  /* ── ② 操作提示（瞬时显隐，无过渡） ── */
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 1900);
  }

  /* ── ③ 剪贴板：先同步 execCommand 后 clipboard API ──────────────────
     file:// 双击打开时 clipboard API 常被浏览器直接拒绝，execCommand 反而稳定。
     这个顺序是踩过的坑，别"现代化"成只用 clipboard API。 */
  function copy(text, okMsg) {
    function legacy() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
    // 先试同步的 execCommand：file:// 下它比 clipboard API 可靠
    var ok = legacy();
    if (ok) { toast(okMsg); return true; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); })
        .catch(function () { toast('复制被浏览器拦住了，请手动选中代码框复制'); });
      return false;
    }
    toast('复制被浏览器拦住了，请手动选中代码框复制');
    return false;
  }

  /* ── ④ 状态通栏：把当前主色显示在吸顶条上 ── */
  function paintStatus(c) {
    var wrap = document.getElementById('statusMain');
    if (!c) { wrap.hidden = true; return; }
    wrap.hidden = false;
    document.getElementById('statusSwatch').style.background = c.h;
    document.getElementById('statusName').textContent = c.n;
    document.getElementById('statusHex').textContent = c.h.toUpperCase();
  }

  /* ── ⑤ 防御态：没带 ?color= 直接进来 → 只显示引导，不渲染方案 ── */
  if (!colorHex) {
    board.hidden = true;
    guard.hidden = false;
    document.getElementById('guardRandom').addEventListener('click', function () {
      var c = COLORS[Math.floor(Math.random() * COLORS.length)];
      location.href = 'scheme.html?scene=' + scene.key + '&color=' + encodeURIComponent(c.h);
    });
    return;
  }

  board.hidden = false;
  guard.hidden = true;

  // 自定义色（不在色库里）也支持
  var mainHex = main ? main.h : (colorHex.charAt(0) === '#' ? colorHex : '#' + colorHex);
  if (!/^#[0-9a-fA-F]{6}$/.test(mainHex)) mainHex = COLORS[0].h;
  var mainName = main ? main.n : '自定义色';

  paintStatus(main ? main : { n: mainName, h: mainHex });

  /* ── ⑥ 变体与选中态：seed 决定"这一轮"三套怎么排 ── */
  var seed = 0;
  var picked = 0;
  var variants = [];

  function rebuild() {
    variants = PCJ.variants(mainHex, scene.threshold, seed);
    if (picked >= variants.length) picked = 0;
  }

  function renderList() {
    itemsBox.innerHTML = '';
    variants.forEach(function (v, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'item' + (i === picked ? ' is-on' : '');
      b.setAttribute('aria-pressed', i === picked ? 'true' : 'false');

      var mini = document.createElement('span');
      mini.className = 'item__mini';
      // 迷你预览条 = 五角色按上屏顺序叠成五行（顺序同样来自 ROLE_LABELS）
      PCJ.ROLE_LABELS.forEach(function (r) {
        var s = document.createElement('span');
        s.style.background = v.roles[r.key];
        mini.appendChild(s);
      });

      var txt = document.createElement('span');
      txt.className = 'item__txt';

      var t = document.createElement('span');
      t.className = 'item__title';
      t.textContent = v.title;

      var sub = document.createElement('span');
      sub.className = 'item__sub';
      var cb = PCJ.contrast(v.roles.text, v.roles.bg);
      sub.textContent = cb.toFixed(2) + ':1' + (PCJ.verdict(cb, scene.threshold) ? ' 合格' : ' 不合格');

      var dot = document.createElement('span');
      dot.className = 'item__dot';
      t.appendChild(dot);

      txt.appendChild(t);
      txt.appendChild(sub);
      b.appendChild(mini);
      b.appendChild(txt);

      b.addEventListener('click', function () {
        picked = i;
        renderList();
        renderDetail();
      });

      itemsBox.appendChild(b);
    });
  }

  /* ── ⑦ 对比度行：一行 = 一次「前景对背景」的完整体检 ────────────────
     标签 + 真实着色样例 + 数值 + 合格判定；未达标整行标红（.is-bad）。
     样例文字用的就是这一对 fg/bg，所见即所得。 */
  function checkRow(label, fg, bg, sample) {
    var val = PCJ.contrast(fg, bg);
    var ok = PCJ.verdict(val, scene.threshold);

    var row = document.createElement('div');
    row.className = 'row2' + (ok ? '' : ' is-bad');

    var l = document.createElement('span');
    l.className = 'row2__label';
    l.textContent = label;

    var sp = document.createElement('span');
    sp.className = 'row2__sample';
    sp.style.background = bg;
    sp.style.color = fg;
    sp.textContent = sample;

    var v = document.createElement('span');
    v.className = 'row2__value';
    v.textContent = val.toFixed(2) + ':1';

    var s = document.createElement('span');
    s.className = 'row2__state state ' + (ok ? 'state--ok' : 'state--bad');
    s.textContent = ok ? '合格' : '不合格';

    row.appendChild(l);
    row.appendChild(sp);
    row.appendChild(v);
    row.appendChild(s);
    return row;
  }

  /* ── ⑧ 五角色色块：点任意块复制该色值（工具的可信性展示层） ──
     角色名与 CSS 变量名不在这里重复定义——统一读 core.js 的 ROLE_LABELS（单一来源）。 */
  function renderRoles(roles) {
    var wrap = document.createElement('div');
    wrap.className = 'roles';

    PCJ.ROLE_LABELS.forEach(function (r) {
      var cell = document.createElement('div');
      cell.className = 'role';
      cell.style.background = roles[r.key];
      cell.style.color = PCJ.inkOf(roles[r.key]);
      cell.title = '点击复制 ' + roles[r.key].toUpperCase();

      var lab = document.createElement('span');
      lab.className = 'role__label';
      lab.textContent = r.label;

      var hex = document.createElement('span');
      hex.className = 'role__hex';
      hex.textContent = roles[r.key].toUpperCase();

      var css = document.createElement('span');
      css.className = 'role__css';
      css.textContent = r.css;

      cell.appendChild(lab);
      cell.appendChild(hex);
      cell.appendChild(css);

      cell.addEventListener('click', function () { copy(roles[r.key], '已复制 ' + r.label + ' ' + roles[r.key].toUpperCase()); });

      wrap.appendChild(cell);
    });

    return wrap;
  }

  /* ── ⑨ 详情主体：标题 → 填色模板 → 五色块 → 对比度两行 → 操作 → 代码块 ── */
  function renderDetail() {
    var v = variants[picked];
    var roles = v.roles;

    detail.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'detail__head';
    var hLeft = document.createElement('div');
    var h = document.createElement('h2');
    h.className = 'detail__title';
    h.textContent = v.title;
    var note = document.createElement('p');
    note.className = 'detail__note';
    note.textContent = v.note;
    hLeft.appendChild(h);
    hLeft.appendChild(note);
    head.appendChild(hLeft);
    detail.appendChild(head);

    // 场景专属填色模板：网页/PPT/海报各有一套，五色按角色上色
    detail.appendChild(window.TemplateMount.mount(scene.key, roles, copy));

    // 五角色色块行
    detail.appendChild(renderRoles(roles));

    // 对比度两行
    var check = document.createElement('div');
    check.className = 'check';
    check.appendChild(checkRow('正文对背景', roles.text, roles.bg, '正文'));
    check.appendChild(checkRow('标题对背景', roles.heading, roles.bg, '标题'));
    detail.appendChild(check);

    // 操作行
    var acts = document.createElement('div');
    acts.className = 'actions';

    var copyCss = document.createElement('button');
    copyCss.className = 'btn btn--solid';
    copyCss.type = 'button';
    copyCss.textContent = '复制 CSS 变量';
    copyCss.addEventListener('click', function () {
      copy(PCJ.cssBlock(roles), '已复制五个 CSS 变量');
    });

    var copyLink = document.createElement('button');
    copyLink.className = 'btn btn--quiet';
    copyLink.type = 'button';
    copyLink.textContent = '复制链接';
    copyLink.addEventListener('click', function () {
      copy(location.href, '已复制本方案链接');
    });

    acts.appendChild(copyCss);
    acts.appendChild(copyLink);
    detail.appendChild(acts);

    // 代码块
    var code = document.createElement('pre');
    code.className = 'code';
    PCJ.ROLE_LABELS.forEach(function (r) {
      var line = document.createElement('div');
      line.innerHTML = '<b>' + r.css + '</b>: ' + roles[r.key] + ';';
      code.appendChild(line);
    });
    detail.appendChild(code);
  }

  /* ── ⑩ 换风格：seed++ 重算；循环直到三套背景至少换一个（最多 12 次）────
     判据对应任务卡："换风格必须可见变化"（_check.js 里测）。 */
  document.getElementById('shuffle').addEventListener('click', function () {
    var before = variants.map(function (v) { return v.roles.bg; }).join();
    seed++;
    var tries = 0;
    do {
      rebuild();
      tries++;
    } while (variants.map(function (v) { return v.roles.bg; }).join() === before && tries < 12);
    picked = 0;
    renderList();
    renderDetail();
    toast('已换一组风格');
  });

  /* ── ⑪ 启动：生成 → 渲染目录 → 渲染详情 ── */
  rebuild();
  renderList();
  renderDetail();
})();
