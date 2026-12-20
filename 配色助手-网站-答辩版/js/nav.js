/* 导航栏：场景入口由 core.js 的场景表生成，门槛数值只有一处来源。
 * ---------------------------------------------------------------------
 * 分区：① 读取当前状态（全从 URL 读） ② 生成三个场景链接 ③ 关于页高亮
 * 链接去向按当前页面决定：
 *   · 色库页（index.html）→ 留在色库页，只换 ?scene=
 *   · 方案页（scheme.html）→ 留在方案页，换 ?scene= 并带上当前 ?color=
 *   · 关于页（about.html）→ 去色库页
 *
 * 早先版本把 href 写死成 index.html，导致在方案页点场景会被弹回首页——这是 bug。
 */
(function () {
  'use strict';

  var PCJ = window.PCJ;
  if (!PCJ) return;

  var box = document.getElementById('sceneNav');
  var params = new URLSearchParams(location.search);
  var current = params.get('scene') || 'web';
  var color = params.get('color');

  var page = document.body.getAttribute('data-page') || 'colors';
  var onScenePage = page === 'colors' || page === 'scheme';

  /** 当前页面承载场景参数的地址 */
  function baseUrl() {
    if (page === 'scheme') return 'scheme.html';
    if (page === 'colors') return 'index.html';
    return 'index.html';
  }

  function hrefFor(key) {
    var q = new URLSearchParams();
    q.set('scene', key);
    // 方案页切场景时保留主色，否则会丢掉正在看的那套配色
    if (page === 'scheme' && color) q.set('color', color);
    return baseUrl() + '?' + q.toString();
  }

  if (box) {
    PCJ.SCENE_ORDER.forEach(function (key) {
      var s = PCJ.SCENES[key];

      var a = document.createElement('a');
      a.className = 'topnav__scene';
      a.href = hrefFor(key);
      a.setAttribute('aria-label', s.name + ' 场景，对比度门槛 ' + s.threshold + ' 比 1');
      if (onScenePage && key === current) a.setAttribute('aria-current', 'page');

      var n = document.createElement('span');
      n.className = 'topnav__name';
      n.textContent = s.name;

      var th = document.createElement('span');
      th.className = 'topnav__th';
      th.textContent = s.threshold + ':1';

      a.appendChild(n);
      a.appendChild(th);
      box.appendChild(a);
    });
  }

  var aboutLink = document.querySelector('.topnav a[data-page="about"]');
  if (aboutLink && !onScenePage) aboutLink.setAttribute('aria-current', 'page');
})();
