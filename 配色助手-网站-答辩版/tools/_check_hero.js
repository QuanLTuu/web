/* 首页（开屏 + 色库）专项验收 · 答辩版（零动画）
 * ---------------------------------------------------------------------
 * 覆盖：① 开屏静态呈现 ② 顶栏常驻与 sticky 层序（v2 修过的叠住问题）
 *       ③ 「下滑」瞬时直达 ④ 砍去服饰场景 ⑤ 三场景模板 ⑥ 带参直达
 *       ⑦ 零动画声明（答辩承诺：全站无 animation/transition）
 *       ⑧ 零网络请求 / 零控制台报错
 * 依赖：Edge + huashu-design 技能自带的 Playwright（两个绝对路径见下）
 */
const path = require('node:path');
const { chromium } = require(path.join(
  'C:', 'Users', 'ASUS', '.dsh', 'skills', 'huashu-design', 'node_modules', 'playwright'
));

const ROOT = path.join(__dirname, '..');
const url = (f) => 'file:///' + path.join(ROOT, f).replace(/\\/g, '/');

function pass(ok, label, extra) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (extra === undefined ? '' : '  → ' + extra));
  return ok;
}

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));

  let allOk = true;

  /* ========== 1. 开屏 ========== */
  await page.goto(url('index.html'));
  await page.waitForTimeout(500);

  const hero = await page.evaluate(() => {
    const h = document.getElementById('hero');
    const r = h.getBoundingClientRect();
    const name = document.querySelector('.hero__name');
    const cs = getComputedStyle(name);
    return {
      exists: !!h,
      height: Math.round(r.height),
      winH: innerHeight,
      nameText: name.textContent.trim(),
      nameSize: parseFloat(cs.fontSize),
      nameFont: cs.fontFamily,
      subText: document.querySelector('.hero__sub').textContent.trim(),
      hasLogo: !!document.querySelector('.hero img, .hero svg'),
      scrollHint: !!document.querySelector('.hero__scroll'),
      scrollY: window.scrollY,
      atTop: Math.abs(window.scrollY) < 2,
      topbarVisible: getComputedStyle(document.querySelector('.topbar')).visibility !== 'hidden',
      topbarPos: getComputedStyle(document.querySelector('.topbar')).position,
      bodyAni: getComputedStyle(document.body).animationName,
      bodyTra: getComputedStyle(document.body).transitionProperty,
    };
  });

  allOk &= pass(hero.exists, '开屏页存在', '有 #hero');
  allOk &= pass(Math.abs(hero.height - hero.winH) <= 2, '开屏正好一屏高',
    hero.height + ' / ' + hero.winH);
  allOk &= pass(hero.atTop, '进入网站时停在最顶部（先看到开屏）', 'scrollY=' + hero.scrollY);
  allOk &= pass(hero.nameText === '配色助手', '显示网站大名', hero.nameText);
  allOk &= pass(hero.nameSize >= 64, '站名字号足够大（≥64px）', hero.nameSize + 'px');
  allOk &= pass(/Serif|Song|SimSun/i.test(hero.nameFont), '站名用衬线体', hero.nameFont.split(',')[0]);
  allOk &= pass(!hero.hasLogo, '没有放 logo（按你的要求先不用）', hero.hasLogo);
  allOk &= pass(hero.scrollHint, '有下滑提示', hero.scrollHint);
  allOk &= pass(hero.topbarVisible && hero.topbarPos === 'sticky',
    '顶栏常驻可见且 sticky 吸顶（答辩版不做开屏隐藏）', hero.topbarPos);
  allOk &= pass(hero.bodyAni === 'none' && (hero.bodyTra === 'all' || hero.bodyTra === 'none' || !hero.bodyTra.includes('0.')),
    'body 无进/离场动画（零动画答辩承诺）', hero.bodyAni + ' / ' + hero.bodyTra);

  /* ========== 2. 滚到色库：sticky 层序（v2 实测修过的叠住问题） ========== */
  await page.evaluate(() => window.scrollTo(0, 1200));
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => {
    const tb = document.querySelector('.topbar').getBoundingClientRect();
    const bn = document.querySelector('.banner').getBoundingClientRect();
    const q = document.getElementById('q').getBoundingClientRect();
    const cards = document.querySelectorAll('.card');
    return {
      tbBottom: Math.round(tb.bottom), bnTop: Math.round(bn.top),
      qVisible: q.top >= tb.bottom - 1 && q.bottom <= innerHeight,
      topbarSticky: getComputedStyle(document.querySelector('.topbar')).position === 'sticky',
      bannerSticky: getComputedStyle(document.querySelector('.banner')).position === 'sticky',
      cards: cards.length,
      firstCardVisible: cards[0].getBoundingClientRect().top < innerHeight,
    };
  });
  allOk &= pass(after.bannerSticky, '场景横幅 sticky 吸顶', after.bannerSticky);
  allOk &= pass(Math.abs(after.bnTop - after.tbBottom) <= 2,
    'banner 吸顶位置正好让开顶栏（不叠住）',
    'topbar.bottom=' + after.tbBottom + ' banner.top=' + after.bnTop);
  allOk &= pass(after.qVisible, '滚动后搜索框仍完整可见（曾被顶栏盖住的回归位）', after.qVisible);
  allOk &= pass(after.topbarSticky, '顶栏保持 sticky 吸顶', after.topbarSticky);
  allOk &= pass(after.cards === 60, '配色主页 60 张色卡', after.cards);
  allOk &= pass(after.firstCardVisible, '第一张色卡在视口内', after.firstCardVisible);

  /* 下滑不锁滚动 */
  const canScroll = await page.evaluate(() => {
    const before = window.scrollY;
    window.scrollTo(0, before + 200);
    return window.scrollY > before;
  });
  allOk &= pass(canScroll, '滚动未被拦截', canScroll);

  /* ========== 3. 「下滑」可点，瞬时跳到色库（零动画：无 smooth） ========== */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  // 提示已无动画，正常点击即可；jump 是瞬时 scrollTo，一帧后就能读到新位置
  await page.locator('.hero__scroll').click();
  await page.waitForTimeout(150);
  const jumped = await page.evaluate(() => ({
    scrollY: Math.round(window.scrollY),
    atEntry: Math.abs(window.scrollY - document.getElementById('colorsEntry').offsetTop) <= 2
  }));
  allOk &= pass(jumped.atEntry && jumped.scrollY > 400, '点「下滑」直达色库顶部', 'scrollY=' + jumped.scrollY);

  /* ========== 3b. 全站零动画声明（答辩承诺的机检版） ========== */
  await page.goto(url('index.html?scene=web'));
  await page.waitForTimeout(400);
  const zero = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('body *').forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.animationName !== 'none') bad.push(el.className + ' anim:' + cs.animationName);
      if (cs.transitionProperty !== 'none' && !/^(0s|all 0s)/.test(cs.transitionDuration)) bad.push(el.className + ' trans:' + cs.transitionDuration);
    });
    return bad.slice(0, 5);
  });
  allOk &= pass(zero.length === 0, '首页全站无 animation/transition（零动画答辩承诺）',
    zero.join(' | ') || '干净');
  for (const f of ['scheme.html?scene=web&color=%23eef7f2', 'about.html']) {
    await page.goto(url(f));
    await page.waitForTimeout(400);
    const z2 = await page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('body *').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.animationName !== 'none') bad.push(el.className + ' anim:' + cs.animationName);
        if (cs.transitionProperty !== 'none' && !/^(0s|all 0s)/.test(cs.transitionDuration)) bad.push(el.className + ' trans:' + cs.transitionDuration);
      });
      return bad.slice(0, 5);
    });
    allOk &= pass(z2.length === 0, f.split('?')[0] + ' 零动画', z2.join(' | ') || '干净');
  }

  /* ========== 4. 砍去服饰 ========== */
  const scenes = await page.evaluate(() => ({
    navNames: [...document.querySelectorAll('#sceneNav .topnav__name')].map((e) => e.textContent),
    navCount: document.querySelectorAll('#sceneNav .topnav__scene').length,
    hasApparel: !!(window.PCJ && window.PCJ.SCENES.apparel),
    order: window.PCJ && window.PCJ.SCENE_ORDER,
  }));
  allOk &= pass(scenes.navCount === 3, '导航只剩三个场景', scenes.navCount);
  allOk &= pass(scenes.navNames.join(',') === '网页,PPT,海报', '三个场景是网页/PPT/海报',
    scenes.navNames.join(' / '));
  allOk &= pass(!scenes.hasApparel, '数据层已删除 apparel 场景', scenes.hasApparel);
  allOk &= pass(scenes.order.join(',') === 'web,ppt,poster', '场景顺序正确', scenes.order.join(','));

  /* ========== 5. 三场景模板各在（无服饰模板） ========== */
  for (const s of ['web', 'ppt', 'poster']) {
    await page.goto(url('scheme.html?scene=' + s + '&color=%23eef7f2'));
    await page.waitForTimeout(450);
    const t = await page.evaluate(() => {
      const tpl = document.querySelector('.tpl');
      return {
        cls: tpl ? tpl.className : null,
        fills: document.querySelectorAll('.fill').length,
        hasShirt: !!document.querySelector('.tpl__shirt'),
      };
    });
    allOk &= pass(!!t.cls && t.cls.includes('tpl--' + s), '  ' + s + ' 模板正常',
      t.cls);
    allOk &= pass(!t.hasShirt, '  ' + s + ' 无 T 恤残留', t.hasShirt);
  }

  /* 服饰 URL 应回退到网页场景而非崩溃 */
  await page.goto(url('scheme.html?scene=apparel&color=%23eef7f2'));
  await page.waitForTimeout(450);
  const fallback = await page.evaluate(() => ({
    scene: document.getElementById('sceneName').textContent,
    chip: document.getElementById('sceneChip').textContent,
    tpl: document.querySelector('.tpl') ? document.querySelector('.tpl').className : null,
    hasShirt: !!document.querySelector('.tpl__shirt'),
    items: document.querySelectorAll('.item').length,
  }));
  allOk &= pass(fallback.scene === '网页' && fallback.chip === '4.5:1',
    '旧链接 ?scene=apparel 自动回退到网页', fallback.scene + ' ' + fallback.chip);
  allOk &= pass(!fallback.hasShirt, '回退后不出现 T 恤模板', fallback.hasShirt);

  /* ========== 6. 直达时跳过开屏 ========== */
  await page.goto(url('index.html?color=%23eef7f2'));
  await page.waitForTimeout(500);
  const direct = await page.evaluate(() => ({
    scrollY: Math.round(window.scrollY),
    atEntry: Math.abs(window.scrollY - document.getElementById('colorsEntry').offsetTop) <= 2
  }));
  allOk &= pass(direct.scrollY > 400 && direct.atEntry, '带 color 参数直达时跳过开屏',
    'scrollY=' + direct.scrollY);

  /* ========== 7. 减少动效偏好：本来就零动画，同样不受影响 ========== */
  await ctx.close();
  const ctx2 = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const p2 = await ctx2.newPage();
  await p2.goto(url('index.html'));
  await p2.waitForTimeout(400);
  const reduced = await p2.evaluate(() => ({
    heroAnim: getComputedStyle(document.getElementById('hero')).animationName,
    nameVisible: document.querySelector('.hero__name').getBoundingClientRect().height > 0,
  }));
  allOk &= pass(reduced.heroAnim === 'none', 'prefers-reduced-motion 下同样无动画',
    reduced.heroAnim);
  allOk &= pass(reduced.nameVisible, '减少动效时站名仍可见', reduced.nameVisible);

  /* ========== 8. 零网络 / 零报错 ========== */
  const ext = requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:'));
  allOk &= pass(ext.length === 0, '无外部请求', ext.join(' ') || '0 个');
  allOk &= pass(errors.length === 0, '控制台无报错', errors.slice(0, 3).join(' | ') || '干净');

  await browser.close();
  console.log('\n==== ' + (allOk ? '全部通过' : '存在未通过项') + ' ====');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error('RUN ERROR', e); process.exit(2); });
