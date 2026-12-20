/* 用 Playwright 打开 file:// 页面，验证功能判据（不截图，改取计算样式与几何）。
 * 判据来源：任务卡2 的 6 条必做功能。
 * 2026-12-07 结构变更：色库页 = 首页（index.html）；三场景移入导航栏；about.html 为立意页。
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
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));

  let allOk = true;

  /* ============ 首页 = 色库页 ============ */
  await page.goto(url('index.html?scene=web'));
  await page.waitForTimeout(350);

  // 首页现在有开屏：用真实滚轮滚过它，顶栏才会解除 inert
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(1100);

  const cards = await page.locator('.card').count();
  allOk &= pass(cards === 60, '首页即色库：60 张色卡', cards);

  const sceneName = await page.locator('#sceneName').textContent();
  const sceneChip = await page.locator('#sceneChip').textContent();
  allOk &= pass(sceneName === '网页' && sceneChip === '4.5:1', '顶部横幅显示场景与门槛',
    sceneName + ' ' + sceneChip);

  /* ---- 三场景在导航栏 ---- */
  const navScenes = page.locator('#sceneNav .topnav__scene');
  const navCount = await navScenes.count();
  allOk &= pass(navCount === 3, '导航栏有三个场景入口', navCount);

  const navTexts = await page.locator('#sceneNav .topnav__name').allTextContents();
  allOk &= pass(navTexts.join(',') === '网页,PPT,海报', '导航栏三个场景名称正确', navTexts.join(' / '));

  const navThs = await page.locator('#sceneNav .topnav__th').allTextContents();
  allOk &= pass(
    navThs[0] === '4.5:1' && navThs.slice(1).every((t) => t === '7:1'),
    '导航栏门槛：网页 4.5:1，其余 7:1', navThs.join(' / ')
  );

  // 当前场景在导航栏高亮
  const current = await page.locator('#sceneNav .topnav__scene[aria-current="page"] .topnav__name').textContent();
  allOk &= pass(current === '网页', '当前场景在导航栏高亮', current);

  /* ---- 导航字号放大 ---- */
  const navFonts = await page.evaluate(() => {
    const a = document.querySelector('#sceneNav .topnav__scene');
    const brand = document.querySelector('.brand');
    return {
      nav: getComputedStyle(a).fontSize,
      brand: getComputedStyle(brand).fontSize,
    };
  });
  allOk &= pass(parseFloat(navFonts.nav) >= 16, '导航栏场景字号 ≥ 16px', navFonts.nav);
  allOk &= pass(parseFloat(navFonts.brand) >= 20, '站名字号 ≥ 20px', navFonts.brand);

  /* ---- 点导航栏场景，门槛跟着变 ---- */
  await page.locator('#sceneNav .topnav__scene').nth(1).click();
  await page.waitForTimeout(350);
  const afterNav = {
    url: page.url(),
    name: await page.locator('#sceneName').textContent(),
    chip: await page.locator('#sceneChip').textContent(),
  };
  allOk &= pass(
    afterNav.chip === '7:1' && afterNav.name === 'PPT' && afterNav.url.includes('scene=ppt'),
    '点导航栏「PPT」后场景与门槛同步切换',
    afterNav.url.split('/').pop() + ' → ' + afterNav.name + ' ' + afterNav.chip
  );

  /* ---- 搜索 ---- */
  await page.goto(url('index.html?scene=web'));
  await page.waitForTimeout(300);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(1100);
  await page.fill('#q', '月白');
  await page.waitForTimeout(200);
  const filtered = await page.locator('.card').count();
  allOk &= pass(filtered >= 1 && filtered < 60, '搜索「月白」列表收缩', filtered);

  await page.fill('#q', 'zzzz不存在');
  await page.waitForTimeout(200);
  allOk &= pass(await page.locator('.empty').count() === 1, '搜索无结果显示空态', '1');

  await page.fill('#q', '');
  await page.waitForTimeout(250);

  /* ---- 悬停详情 ---- */
  await page.locator('.card').nth(5).hover();
  await page.waitForTimeout(150);
  const peekName = await page.locator('.peek__name').textContent();
  allOk &= pass(!!peekName, '悬停即刷新右区详情', peekName);

  /* ---- 随机灵感 5 次 ---- */
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await page.click('#random');
    await page.waitForTimeout(120);
    seen.push(await page.locator('.peek__name').textContent());
  }
  allOk &= pass(new Set(seen).size === 5, '连点随机灵感 5 次两两不同', seen.join(' / '));

  /* ---- 关于页 ---- */
  await page.goto(url('about.html'));
  await page.waitForTimeout(350);
  const strips = await page.locator('.strip').count();
  allOk &= pass(strips === 60, '关于页保留 60 条色墙', strips);
  const aboutActive = await page.locator('.topnav__link[aria-current="page"]').count();
  allOk &= pass(aboutActive === 1, '关于页导航高亮「关于」', aboutActive);
  const navScenesOnAbout = await page.locator('#sceneNav .topnav__scene').count();
  allOk &= pass(navScenesOnAbout === 3, '关于页导航仍有三个场景', navScenesOnAbout);

  /* ============ 方案页 ============ */
  await page.goto(url('scheme.html?scene=web&color=%23eef7f2'));
  await page.waitForTimeout(350);

  const items = await page.locator('.item').count();
  allOk &= pass(items === 3, '生成 3 个变体', items);

  const roleLabels = await page.locator('.role__label').allTextContents();
  allOk &= pass(roleLabels.join(',') === '背景,正文,标题,强调,分隔线',
    '五个色块分别标注角色', roleLabels.join(' / '));

  const rows = await page.locator('.row2').count();
  allOk &= pass(rows === 2, '两行对比度', rows);

  const vals = await page.locator('.row2__value').allTextContents();
  allOk &= pass(vals.every((v) => /^\d+\.\d{2}:1$/.test(v)), '对比度保留两位小数', vals.join(' '));

  // 方案页也用同一个导航（三场景 + 门槛）
  const schemeNav = await page.locator('#sceneNav .topnav__scene').count();
  allOk &= pass(schemeNav === 3, '方案页导航栏也有三个场景', schemeNav);
  const schemeNavActive = await page.locator('#sceneNav .topnav__scene[aria-current="page"] .topnav__name').textContent();
  allOk &= pass(schemeNavActive === '网页', '方案页导航高亮当前场景', schemeNavActive);

  // 换风格
  const bgBefore = await page.evaluate(() =>
    [...document.querySelectorAll('.role')].slice(0, 5).map((e) => getComputedStyle(e).backgroundColor).join());
  await page.click('#shuffle');
  await page.waitForTimeout(250);
  const bgAfter = await page.evaluate(() =>
    [...document.querySelectorAll('.role')].slice(0, 5).map((e) => getComputedStyle(e).backgroundColor).join());
  allOk &= pass(bgBefore !== bgAfter, '换风格后背景色至少一处变化', bgAfter.slice(0, 40));

  // 复制 CSS
  await page.locator('#detail .actions .btn--solid').click();
  await page.waitForTimeout(400);
  const toastText = await page.locator('#toast').textContent();
  allOk &= pass(/已复制/.test(toastText), '点复制后出现已复制提示', toastText);

  // 换主色回色库
  const changeHref = await page.locator('#changeColor').getAttribute('href');
  allOk &= pass(changeHref.startsWith('index.html?scene='), '换主色指向色库首页', changeHref);

  /* ---- #999999 ---- */
  const c999 = await page.evaluate(() => window.PCJ.contrast('#999999', '#ffffff'));
  allOk &= pass(Math.abs(c999 - 2.85) < 0.005, '#999999 配白底显示 2.85:1', c999.toFixed(2) + ':1');

  /* ---- 7:1 ---- */
  await page.goto(url('scheme.html?scene=ppt&color=%23eef7f2'));
  await page.waitForTimeout(300);
  allOk &= pass((await page.locator('#sceneChip').textContent()) === '7:1', 'PPT 场景门槛 7:1', '7:1');

  /* ---- 防御态 ---- */
  await page.goto(url('scheme.html?scene=web'));
  await page.waitForTimeout(250);
  allOk &= pass(await page.locator('#guard').isVisible(), '无 color 参数显示防御态', 'true');

  /* ---- 刷新不丢 ---- */
  await page.goto(url('index.html?scene=poster&color=%23f03752'));
  await page.reload();
  await page.waitForTimeout(350);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(1100);
  allOk &= pass((await page.locator('#sceneName').textContent()) === '海报', '刷新后场景仍是海报', '海报');

  /* ---- 零网络 ---- */
  const external = requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:'));
  allOk &= pass(external.length === 0, '除本站文件外无外部请求', external.join(' ') || '0 个');

  /* ---- 控制台 ---- */
  allOk &= pass(errors.length === 0, '控制台无报错', errors.slice(0, 4).join(' | ') || '干净');

  await browser.close();
  console.log('\n==== ' + (allOk ? '全部通过' : '存在未通过项') + ' ====');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error('RUN ERROR', e); process.exit(2); });
