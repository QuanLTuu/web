/* 把当前变体的五色套进「场景专属模板」，并提供全屏放大。
 * 模板结构在 templates.js；这里负责装配、hover 联动、全屏浮层。
 * ---------------------------------------------------------------------
 * 分区：① 全屏浮层（单例：懒建 / 关闭 / 打开）  ② 方案页内常规挂载
 *       ③ hover 双向联动小工具
 * 浮层是瞬时显隐（答辩版零动画）：openZoom 去 hidden，closeZoom 加回。
 * 可访问性：role=dialog + aria-modal、Esc 关闭、打开锁背景滚动、关闭还焦点。
 */
(function (global) {
  'use strict';

  var TPL = global.TPL;
  var NAMES = { bg: '背景', text: '正文', heading: '标题', accent: '强调', border: '分隔线' };
  var SCENE_TITLE = { web: '网页', ppt: 'PPT', poster: '海报' };

  function roleName(k) { return NAMES[k] || k; }

  /* ── ① 全屏浮层（单例，第一次打开时才建 DOM） ── */

  var zoomEl = null;
  var zoomState = { onKey: null };

  /** 懒建浮层骨架：左舞台 + 右侧栏 */
  function ensureZoom() {
    if (zoomEl) return zoomEl;

    zoomEl = document.createElement('div');
    zoomEl.className = 'tplzoom';
    zoomEl.setAttribute('hidden', '');
    zoomEl.setAttribute('role', 'dialog');
    zoomEl.setAttribute('aria-modal', 'true');
    zoomEl.setAttribute('aria-label', '填色模板全屏预览');

    var stage = document.createElement('div');
    stage.className = 'tplzoom__stage';

    var side = document.createElement('aside');
    side.className = 'tplzoom__side';

    zoomEl.appendChild(stage);
    zoomEl.appendChild(side);

    document.body.appendChild(zoomEl);
    return zoomEl;
  }

  function closeZoom() {
    if (!zoomEl) return;
    /* 瞬时隐藏：加回 hidden → 清空内容 → 解锁滚动 → 解绑 Esc → 还焦点 */
    zoomEl.setAttribute('hidden', '');
    zoomEl.querySelector('.tplzoom__stage').innerHTML = '';
    zoomEl.querySelector('.tplzoom__side').innerHTML = '';
    document.body.classList.remove('is-zoomed');
    if (zoomState.onKey) {
      document.removeEventListener('keydown', zoomState.onKey);
      zoomState.onKey = null;
    }
    if (zoomState.returnFocus && zoomState.returnFocus.focus) {
      zoomState.returnFocus.focus();
      zoomState.returnFocus = null;
    }
  }

  function openZoom(sceneKey, roles, onCopy, trigger) {
    var box = ensureZoom();
    var stage = box.querySelector('.tplzoom__stage');
    var side = box.querySelector('.tplzoom__side');

    stage.innerHTML = '';
    side.innerHTML = '';

    zoomState.returnFocus = trigger || null;

    /* ---- 左：放大后的模板 ---- */
    var tpl = TPL.render(sceneKey, roles);
    stage.appendChild(tpl);

    /* ---- 右：说明与五色 ---- */
    var top = document.createElement('div');
    top.className = 'tplzoom__top';

    var scene = document.createElement('div');
    scene.className = 'tplzoom__scene';
    var st = document.createElement('span');
    st.textContent = SCENE_TITLE[sceneKey] || sceneKey;
    scene.appendChild(st);

    var closeBtn = document.createElement('button');
    closeBtn.className = 'tplzoom__close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '关闭全屏');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', closeZoom);

    top.appendChild(scene);
    top.appendChild(closeBtn);
    side.appendChild(top);

    var desc = document.createElement('p');
    desc.className = 'tplzoom__desc';
    desc.textContent = TPL.desc(sceneKey);
    side.appendChild(desc);

    var fills = document.createElement('div');
    fills.className = 'tplzoom__fills';

    TPL.fills(sceneKey).forEach(function (f) {
      var row = document.createElement('div');
      row.className = 'zfill';
      row.setAttribute('data-fill', f.key);

      var chip = document.createElement('span');
      chip.className = 'zfill__chip';
      chip.style.background = roles[f.key];
      chip.style.gridRow = '1';

      var label = document.createElement('span');
      label.className = 'zfill__label';
      label.textContent = roleName(f.key);

      var hex = document.createElement('span');
      hex.className = 'zfill__hex';
      hex.textContent = roles[f.key].toUpperCase();

      var where = document.createElement('span');
      where.className = 'zfill__where';
      where.textContent = f.where;

      row.appendChild(chip);
      row.appendChild(label);
      row.appendChild(hex);
      row.appendChild(where);

      // 划过说明 → 全屏模板里对应区域描边
      row.addEventListener('mouseenter', function () {
        tpl.querySelectorAll('[data-role="' + f.key + '"]').forEach(function (n) {
          n.classList.add('is-hot');
        });
      });
      row.addEventListener('mouseleave', function () {
        tpl.querySelectorAll('[data-role="' + f.key + '"]').forEach(function (n) {
          n.classList.remove('is-hot');
        });
      });

      if (onCopy) {
        row.addEventListener('click', function () {
          onCopy(roles[f.key], '已复制 ' + roleName(f.key) + ' ' + roles[f.key].toUpperCase());
        });
      }

      fills.appendChild(row);
    });

    side.appendChild(fills);

    var hint = document.createElement('p');
    hint.className = 'tplzoom__hint';
    hint.textContent = '按 Esc 或点右上角关闭。模板按视口等比放大，五个角色的位置与真实成品一致。';
    side.appendChild(hint);

    /* ---- 打开 ---- */
    box.removeAttribute('hidden');
    document.body.classList.add('is-zoomed');

    zoomState.onKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeZoom(); }
    };
    document.addEventListener('keydown', zoomState.onKey);

    // 点舞台空白处（不是模板本身）也关闭
    stage.addEventListener('click', function (e) {
      if (e.target === stage) closeZoom();
    });

    closeBtn.focus();
  }

  /* ── ② 常规挂载：方案页详情里的「填色模板」整块 ── */

  /**
   * @param {string} sceneKey  场景 key：web / ppt / poster
   * @param {object} roles     五个角色 → 色值
   * @param {function} onCopy  复制回调 (text, msg) => void
   * @returns {HTMLElement}
   */
  function mount(sceneKey, roles, onCopy) {
    var wrap = document.createElement('section');
    wrap.className = 'tplwrap';
    wrap.setAttribute('aria-label', '填色模板');

    /* ---- 标题行 ---- */
    var head = document.createElement('div');
    head.className = 'tplwrap__head';

    var t = document.createElement('h3');
    t.className = 'tplwrap__title';
    t.textContent = '填色模板';

    var d = document.createElement('p');
    d.className = 'tplwrap__desc';
    d.textContent = TPL.desc(sceneKey);

    head.appendChild(t);
    head.appendChild(d);
    wrap.appendChild(head);

    /* ---- 模板舞台：role=button 可点可回车，点开全屏 ---- */
    var stage = document.createElement('div');
    stage.className = 'tplwrap__stage';
    stage.setAttribute('role', 'button');
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('title', '点开全屏看效果');
    stage.setAttribute('aria-label', '点开全屏看填色模板');

    var tpl = TPL.render(sceneKey, roles);
    stage.appendChild(tpl);

    var expand = document.createElement('span');
    expand.className = 'tplwrap__expand';
    expand.textContent = '全屏 ⤢';
    stage.appendChild(expand);

    function doOpen() { openZoom(sceneKey, roles, onCopy, stage); }
    stage.addEventListener('click', doOpen);
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doOpen(); }
    });

    wrap.appendChild(stage);

    /* ---- 填色说明表：五行说明每个角色色"用在哪"，点击复制 ---- */
    var list = document.createElement('div');
    list.className = 'fills';

    TPL.fills(sceneKey).forEach(function (f) {
      var row = document.createElement('div');
      row.className = 'fill';
      row.setAttribute('data-fill', f.key);
      row.title = '点击复制 ' + roles[f.key].toUpperCase();

      var chip = document.createElement('span');
      chip.className = 'fill__chip';
      chip.style.background = roles[f.key];

      var label = document.createElement('span');
      label.className = 'fill__label';
      label.textContent = roleName(f.key);

      var where = document.createElement('span');
      where.className = 'fill__where';
      where.textContent = f.where;

      var hex = document.createElement('span');
      hex.className = 'fill__hex';
      hex.textContent = roles[f.key].toUpperCase();

      row.appendChild(chip);
      row.appendChild(label);
      row.appendChild(where);
      row.appendChild(hex);

      row.addEventListener('mouseenter', function () { hot(tpl, f.key, true); });
      row.addEventListener('mouseleave', function () { hot(tpl, f.key, false); });
      row.addEventListener('focusin', function () { hot(tpl, f.key, true); });
      row.addEventListener('focusout', function () { hot(tpl, f.key, false); });

      if (onCopy) {
        row.addEventListener('click', function () {
          onCopy(roles[f.key], '已复制 ' + roleName(f.key) + ' ' + roles[f.key].toUpperCase());
        });
      }

      list.appendChild(row);
    });

    // 反向：划过模板区域 → 高亮对应说明行
    Object.keys(roles).forEach(function (key) {
      tpl.querySelectorAll('[data-role="' + key + '"]').forEach(function (node) {
        node.addEventListener('mouseenter', function () { hotRow(list, key, true); });
        node.addEventListener('mouseleave', function () { hotRow(list, key, false); });
      });
    });

    wrap.appendChild(list);
    return wrap;
  }

  /* ── ③ hover 双向联动：说明行 ↔ 模板内同角色区域互相点亮 ── */

  function hot(tpl, key, on) {
    tpl.querySelectorAll('[data-role="' + key + '"]').forEach(function (n) {
      n.classList.toggle('is-hot', on);
    });
  }

  function hotRow(list, key, on) {
    var row = list.querySelector('[data-fill="' + key + '"]');
    if (row) row.style.background = on ? 'rgba(26, 22, 17, 0.035)' : '';
  }

  global.TemplateMount = { mount: mount, openZoom: openZoom, closeZoom: closeZoom };
})(window);
