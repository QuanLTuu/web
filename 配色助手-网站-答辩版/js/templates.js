/* 三个场景的专属填色模板
 * ---------------------------------------------------------------------
 * 每个场景给出：① 一块按该场景真实比例渲染的模板，五色各就各位；② 五条填色说明，
 * 讲清这个色在这个场景里到底覆盖哪一部分。
 * 模板里所有上色元素都带 data-role，鼠标划过说明行时高亮对应区域。
 *
 * 分区：① 填色说明文案（FILLS/DESC） ② DOM 小工具（el/role）
 *       ③ 三个构建器（buildWeb/buildPpt/buildPoster） ④ 对外接口 window.TPL
 * 尺寸/比例在 templates.css（.tpl__page 16:11、.tpl__slide 16:9、.tpl__paper 1:1.414）。
 */
(function (global) {
  'use strict';

  var PCJ = global.PCJ;

  /* ── ① 填色说明：每个场景五条，key 对应五色角色 ── */
  var FILLS = {
    web: [
      { key: 'bg', where: '背景色铺满整个页面，导航条、正文区、页脚都压在这一层上面。' },
      { key: 'text', where: '正文段落、导航链接、页脚说明——页面上所有要读的小字都用它。' },
      { key: 'heading', where: '站名、页面主标题、分区标题，比正文更重的那一层字。' },
      { key: 'accent', where: '主按钮的底色。整页只留一处，多了就分不出主次。' },
      { key: 'border', where: '导航条下沿那条细线与页脚上沿，只用来分界，不填整块。' }
    ],
    ppt: [
      { key: 'bg', where: '整张幻灯片的底色，铺满 16:9 画面；投影仪会把它再冲淡一档，所以要留余量。' },
      { key: 'text', where: '要点、说明文字、右下角的页码，投到教室最后一排还得看得清。' },
      { key: 'heading', where: '封面大字和每页的页标题，一页里字号最大的那一行。' },
      { key: 'accent', where: '标题旁那条粗竖条，用来指认重点。一页里不超过三处。' },
      { key: 'border', where: '标题下方的横线，把标题区和正文区分开。' }
    ],
    poster: [
      { key: 'bg', where: '整张纸的底色。从一米外看过去，最先撞进眼睛的就是这一大块。' },
      { key: 'text', where: '时间、地点、说明这类小字，字号最小，所以对比度要求最高。' },
      { key: 'heading', where: '海报主视觉那几个大字，占版面的主要面积，可以换行。' },
      { key: 'accent', where: '底部的行动按钮与色块，把视线拽到你希望它停的位置。' },
      { key: 'border', where: '内缩一圈的细边框，把整个版面收住，不填色。' }
    ]
  };

  var DESC = {
    web: '按浏览器窗口的比例画：导航条、主标题、正文、按钮、页脚都在各自的位置上。',
    ppt: '按 16:9 幻灯片比例画：投到教室投影仪上就是这个样子。',
    poster: '按竖版海报比例画（约 1:1.414，接近 A 系列纸张）。'
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* 给元素打上角色标记：说明行 hover 联动、_check_templates 判据都靠它 */
  function role(n, key) {
    n.setAttribute('data-role', key);
    return n;
  }

  /* ── ③ 构建器 · 网页（16:11 窗口，导航/主标题/正文/按钮/页脚） ── */
  function buildWeb(roles) {
    var root = el('div', 'tpl tpl--web');

    var chrome = el('div', 'tpl__chrome');
    for (var i = 0; i < 3; i++) chrome.appendChild(el('span', 'tpl__dot'));
    chrome.appendChild(el('span', 'tpl__url', '配色助手 / 色库'));
    root.appendChild(chrome);

    var page = el('div', 'tpl__page');
    // 背景色直接上在容器上，而不是盖一个绝对定位的子层：
    // 这样文字永远压在自己那层底色上，不会被衬底色顶替。
    role(page, 'bg');
    page.style.background = roles.bg;

    var body = el('div', 'tpl__body');

    var nav = el('div', 'tpl__nav');
    var logo = role(el('span', 'tpl__logo', '配色助手'), 'heading');
    logo.style.color = roles.heading;
    var links = role(el('span', 'tpl__links', '色库 ｜ 方案 ｜ 关于'), 'text');
    links.style.color = roles.text;
    nav.appendChild(logo);
    nav.appendChild(links);
    body.appendChild(nav);

    var navLine = role(el('div', 'tpl__line'), 'border');
    navLine.style.background = roles.border;
    body.appendChild(navLine);

    var hero = el('div', 'tpl__hero');
    var kick = role(el('span', 'tpl__kicker', '中国传统色 · 配色助手'), 'text');
    kick.style.color = roles.text;
    var h = role(el('h4', 'tpl__h', '查得到颜色，配不出方案'), 'heading');
    h.style.color = roles.heading;
    var p = role(el('p', 'tpl__p', '选一个场景，点一个色，拿到五个标好角色的颜色。'), 'text');
    p.style.color = roles.text;
    var btn = role(el('span', 'tpl__btn', '进色库挑色'), 'accent');
    btn.style.background = roles.accent;
    btn.style.color = PCJ.inkOf(roles.accent);

    hero.appendChild(kick);
    hero.appendChild(h);
    hero.appendChild(p);
    hero.appendChild(btn);
    body.appendChild(hero);

    var footLine = role(el('div', 'tpl__line'), 'border');
    footLine.style.background = roles.border;
    body.appendChild(footLine);

    var foot = role(el('div', 'tpl__foot', '© 配色助手 · 色值取自中国色公开色卡'), 'text');
    foot.style.color = roles.text;
    body.appendChild(foot);

    page.appendChild(body);
    root.appendChild(page);
    return root;
  }

  /* ── 构建器 · PPT（16:9 幻灯片：粗竖条=强调，横线=分隔线） ── */
  function buildPpt(roles) {
    var root = el('div', 'tpl tpl--ppt');

    var slide = el('div', 'tpl__slide');
    // 同网页：底色上在容器本身
    role(slide, 'bg');
    slide.style.background = roles.bg;

    var body = el('div', 'tpl__body');

    var head = el('div', 'tpl__phead');
    var bar = role(el('span', 'tpl__pbar'), 'accent');
    bar.style.background = roles.accent;

    var kick = role(el('span', 'tpl__pkick', '第一章 · 盛唐'), 'text');
    kick.style.color = roles.text;

    head.appendChild(bar);
    head.appendChild(kick);
    body.appendChild(head);

    var h = role(el('h4', 'tpl__ph', '长河落日，斯人已远'), 'heading');
    h.style.color = roles.heading;
    body.appendChild(h);

    var rule = role(el('div', 'tpl__prule'), 'border');
    rule.style.background = roles.border;
    body.appendChild(rule);

    var p = role(el('p', 'tpl__pp', '从诗句里窥见诗人们的叹息、惆怅与向往。'), 'text');
    p.style.color = roles.text;
    body.appendChild(p);

    var num = role(el('span', 'tpl__pnum', '03 / 12'), 'text');
    num.style.color = roles.text;
    body.appendChild(num);

    slide.appendChild(body);
    root.appendChild(slide);
    return root;
  }

  /* ── 构建器 · 海报（1:1.414 竖版：内缩细框=分隔线，底部按钮=强调） ── */
  function buildPoster(roles) {
    var root = el('div', 'tpl tpl--poster');

    var paper = el('div', 'tpl__paper');
    // 同网页：底色上在容器本身
    role(paper, 'bg');
    paper.style.background = roles.bg;

    var frame = role(el('div', 'tpl__frame'), 'border');
    frame.style.borderColor = roles.border;
    paper.appendChild(frame);

    var body = el('div', 'tpl__pbody');

    var kick = role(el('span', 'tpl__pkick2', '中国传统色 · 配色展'), 'text');
    kick.style.color = roles.text;
    body.appendChild(kick);

    var h = role(el('h4', 'tpl__ph2', '长河落日'), 'heading');
    h.style.color = roles.heading;
    body.appendChild(h);

    var rule = role(el('div', 'tpl__prule2'), 'border');
    rule.style.background = roles.border;
    body.appendChild(rule);

    var p = role(el('p', 'tpl__pp2', '斯人已远，我们只能从诗句中窥见诗人们的叹息与向往。'), 'text');
    p.style.color = roles.text;
    body.appendChild(p);

    var btn = role(el('span', 'tpl__pbtn', '扫码取色'), 'accent');
    btn.style.background = roles.accent;
    btn.style.color = PCJ.inkOf(roles.accent);
    body.appendChild(btn);

    paper.appendChild(body);
    root.appendChild(paper);
    return root;
  }

  /* ── ④ 对外接口：scheme.js / template-mount.js 只通过这三个方法用模板 ── */
  var BUILDERS = {
    web: buildWeb,
    ppt: buildPpt,
    poster: buildPoster
  };

  var TPL = {
    fills: function (sceneKey) { return FILLS[sceneKey] || FILLS.web; },
    desc: function (sceneKey) { return DESC[sceneKey] || DESC.web; },
    /** 渲染指定场景的模板 DOM（未挂载，调用方负责插入） */
    render: function (sceneKey, roles) {
      return (BUILDERS[sceneKey] || buildWeb)(roles);
    }
  };

  global.TPL = TPL;
})(window);
