/* 导航栏跨页场景切换 验收
 *
 * 曾出现的 bug：nav.js 把 href 写死为 index.html，
 * 导致在方案页点 PPT/海报会弹回首页，而不是就地换场景。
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

  let allOk = true;

  /* ========== 1. 各页导航 href 的去向 ========== */
  const cases = [
    ['index.html?scene=web', 'colors', 'index.html'],
    ['scheme.html?scene=web&color=%23eef7f2', 'scheme', 'scheme.html'],
    ['about.html', 'about', 'index.html'],
  ];

  for (const [file, pageType, expectBase] of cases) {
    await page.goto(url(file));
    await page.waitForTimeout(500);
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll('#sceneNav .topnav__scene')].map((a) => a.getAttribute('href')));

    const allCorrectBase = hrefs.every((h) => h.startsWith(expectBase + '?'));
    allOk &= pass(allCorrectBase, '  ' + pageType + ' 页导航指向 ' + expectBase,
      hrefs[0]);

    // 方案页必须保留 color
    if (pageType === 'scheme') {
      const keepColor = hrefs.every((h) => h.includes('color='));
      allOk &= pass(keepColor, '  方案页切场景保留主色', hrefs[0]);
    }
  }

  /* ========== 2. 方案页点场景：就地切换，不弹回首页 ========== */
  await page.goto(url('scheme.html?scene=web&color=%23eef7f2'));
  await page.waitForTimeout(600);

  const before = await page.evaluate(() => ({
    path: location.pathname.split('/').pop(),
    scene: document.getElementById('sceneName').textContent,
    chip: document.getElementById('sceneChip').textContent,
    color: new URLSearchParams(location.search).get('color'),
  }));
  allOk &= pass(before.path === 'scheme.html' && before.scene === '网页',
    '起点：方案页 网页 4.5:1', before.path + ' ' + before.scene + ' ' + before.chip);

  // 点 PPT
  await page.locator('#sceneNav .topnav__scene').nth(1).click();
  await page.waitForTimeout(800);
  const afterPPT = await page.evaluate(() => ({
    path: location.pathname.split('/').pop(),
    scene: document.getElementById('sceneName').textContent,
    chip: document.getElementById('sceneChip').textContent,
    color: new URLSearchParams(location.search).get('color'),
    hasBoard: !!document.querySelector('.board'),
    hasBoardVisible: (() => {
      const b = document.getElementById('board');
      return b && !b.hasAttribute('hidden');
    })(),
    items: document.querySelectorAll('.item').length,
    tpl: document.querySelectorAll('.tpl').length,
    rows: [...document.querySelectorAll('.row2__value')].map((e) => e.textContent),
    activeNav: document.querySelector('#sceneNav .topnav__scene[aria-current] .topnav__name').textContent,
  }));

  allOk &= pass(afterPPT.path === 'scheme.html', '点 PPT 后仍在方案页（不弹回首页）',
    afterPPT.path);
  allOk &= pass(afterPPT.scene === 'PPT' && afterPPT.chip === '7:1',
    '场景已切换为 PPT 7:1', afterPPT.scene + ' ' + afterPPT.chip);
  allOk &= pass(afterPPT.color === before.color, '主色被保留', afterPPT.color);
  allOk &= pass(afterPPT.hasBoardVisible, '方案面板仍显示（未跳到色库）', afterPPT.hasBoardVisible);
  allOk &= pass(afterPPT.items === 3, '重新生成了三套方案', afterPPT.items);
  allOk &= pass(afterPPT.tpl === 1, '填色模板仍在', afterPPT.tpl);
  allOk &= pass(afterPPT.rows.length === 2 && afterPPT.rows.every((v) => /^\d+\.\d{2}:1$/.test(v)),
    '对比度数值仍是两位小数', afterPPT.rows.join(' '));
  allOk &= pass(afterPPT.activeNav === 'PPT', '导航高亮 PPT', afterPPT.activeNav);

  // 门槛确实变了：7:1 下同一组色的数值应不低于 7
  const nums = afterPPT.rows.map((v) => parseFloat(v));
  allOk &= pass(nums.every((n) => n >= 7), '7:1 下两行数值都达标', nums.join(' / '));

  // 点海报
  await page.locator('#sceneNav .topnav__scene').nth(2).click();
  await page.waitForTimeout(800);
  const afterPoster = await page.evaluate(() => ({
    path: location.pathname.split('/').pop(),
    scene: document.getElementById('sceneName').textContent,
    chip: document.getElementById('sceneChip').textContent,
    color: new URLSearchParams(location.search).get('color'),
    items: document.querySelectorAll('.item').length,
    tplClass: document.querySelector('.tpl') ? document.querySelector('.tpl').className : null,
  }));
  allOk &= pass(afterPoster.path === 'scheme.html', '点海报后仍在方案页', afterPoster.path);
  allOk &= pass(afterPoster.scene === '海报' && afterPoster.chip === '7:1',
    '场景切换为海报 7:1', afterPoster.scene + ' ' + afterPoster.chip);
  allOk &= pass(afterPoster.color === before.color, '主色仍保留', afterPoster.color);
  allOk &= pass(!!afterPoster.tplClass && afterPoster.tplClass.includes('tpl--poster'),
    '模板换成海报形状', afterPoster.tplClass);

  // 点回网页
  await page.locator('#sceneNav .topnav__scene').nth(0).click();
  await page.waitForTimeout(800);
  const backWeb = await page.evaluate(() => ({
    path: location.pathname.split('/').pop(),
    chip: document.getElementById('sceneChip').textContent,
    color: new URLSearchParams(location.search).get('color'),
  }));
  allOk &= pass(backWeb.path === 'scheme.html' && backWeb.chip === '4.5:1',
    '点回网页 → 4.5:1，仍在方案页', backWeb.chip);
  allOk &= pass(backWeb.color === before.color, '主色全程保留', backWeb.color);

  /* ========== 3. 色库页点场景：留在色库页 ========== */
  await page.goto(url('index.html?scene=web'));
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const e = document.getElementById('colorsEntry');
    window.scrollTo(0, e.offsetTop);
  });
  await page.waitForTimeout(600);

  await page.locator('#sceneNav .topnav__scene').nth(1).click();
  await page.waitForTimeout(800);
  const colorsPPT = await page.evaluate(() => ({
    path: location.pathname.split('/').pop(),
    scene: document.getElementById('sceneName').textContent,
    chip: document.getElementById('sceneChip').textContent,
    cards: document.querySelectorAll('.card').length,
  }));
  allOk &= pass(colorsPPT.path === 'index.html', '色库页点 PPT 留在色库页', colorsPPT.path);
  allOk &= pass(colorsPPT.scene === 'PPT' && colorsPPT.chip === '7:1',
    '色库页场景切换为 PPT 7:1', colorsPPT.scene + ' ' + colorsPPT.chip);
  allOk &= pass(colorsPPT.cards === 60, '色卡仍是 60 张', colorsPPT.cards);

  /* ========== 4. 关于页点场景：去色库页 ========== */
  await page.goto(url('about.html'));
  await page.waitForTimeout(600);
  await page.locator('#sceneNav .topnav__scene').nth(2).click();
  await page.waitForTimeout(800);
  const fromAbout = await page.evaluate(() => ({
    path: location.pathname.split('/').pop(),
    scene: document.getElementById('sceneName').textContent,
    cards: document.querySelectorAll('.card').length,
  }));
  allOk &= pass(fromAbout.path === 'index.html', '关于页点场景 → 去色库页', fromAbout.path);
  allOk &= pass(fromAbout.scene === '海报', '带着所选场景进入', fromAbout.scene);
  allOk &= pass(fromAbout.cards === 60, '色库正常渲染', fromAbout.cards);

  /* ========== 5. 「换主色」仍指向色库（这个指向是对的） ========== */
  await page.goto(url('scheme.html?scene=ppt&color=%23eef7f2'));
  await page.waitForTimeout(600);
  const changeHref = await page.locator('#changeColor').getAttribute('href');
  allOk &= pass(/^index\.html\?scene=ppt/.test(changeHref),
    '「换主色」指向色库页并带回场景', changeHref);

  /* ========== 6. 控制台 ========== */
  allOk &= pass(errors.length === 0, '控制台无报错', errors.slice(0, 3).join(' | ') || '干净');

  await browser.close();
  console.log('\n==== ' + (allOk ? '全部通过' : '存在未通过项') + ' ====');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error('RUN ERROR', e); process.exit(2); });
