/* 关于页：渲染左色墙（60 条竖签）。
 * ---------------------------------------------------------------------
 * 每条 = 一个直达链接：点击按「网页」场景用该色生成方案（href 里写死 scene=web）。
 * 文字颜色用 core.js 的 inkOf() 实时计算，保证签在色上永远可读。
 * 场景入口在导航栏，由 nav.js 生成，本页不重复做。
 */
(function () {
  'use strict';

  var PCJ = window.PCJ;
  var COLORS = window.COLORS || [];

  var wall = document.getElementById('wall');
  var frag = document.createDocumentFragment();

  COLORS.forEach(function (c) {
    /* 一条色签：整条可点，title/aria 都带上色名色值 */
    var a = document.createElement('a');
    a.className = 'strip';
    a.href = 'scheme.html?scene=web&color=' + encodeURIComponent(c.h);
    a.style.background = c.h;
    a.title = c.n + ' ' + c.h;
    a.setAttribute('aria-label', c.n + ' ' + c.h + '，按网页场景生成配色');

    var name = document.createElement('span');
    name.className = 'strip__name';
    name.textContent = c.n;
    name.style.color = PCJ.inkOf(c.h);

    var dot = document.createElement('span');
    dot.className = 'strip__more';
    dot.style.background = PCJ.inkOf(c.h);

    a.appendChild(name);
    a.appendChild(dot);
    frag.appendChild(a);
  });
  wall.appendChild(frag);
})();
