/* 逐屏截图工具：node tools/_shots.js → 产出到 _shots/（答辩截图也走这里） */
const path = require('node:path');
const { chromium } = require(path.join(
  'C:', 'Users', 'ASUS', '.dsh', 'skills', 'huashu-design', 'node_modules', 'playwright'
));
const ROOT = path.join(__dirname, '..');
const url = (f) => 'file:///' + path.join(ROOT, f).replace(/\\/g, '/');

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  // 逐屏截图，供用户亲眼核对（本模型无法读图，图片只作为交付物）
  const shots = [
    ['index.html?scene=web', '首页-色库', null],
    ['index.html?scene=ppt', '首页-PPT场景', null],
    ['about.html', '关于页', null],
    ['scheme.html?scene=web&color=%23eef7f2', '方案页', null],
    ['scheme.html?scene=ppt&color=%23f03752', '方案页-投影7比1', null],
  ];

  const fs = require('node:fs');
  const outDir = path.join(ROOT, '_shots');
  fs.mkdirSync(outDir, { recursive: true });

  for (const [f, name] of shots) {
    await page.goto(url(f));
    await page.waitForTimeout(450);
    const file = path.join(outDir, name + '.png');
    await page.screenshot({ path: file, fullPage: false });
    console.log('首屏截图:', file);
  }

  // 首页（色库）整页 + 关于页整屏
  await page.goto(url('index.html?scene=web'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, '首页-色库-整页.png'), fullPage: true });

  await page.goto(url('about.html'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, '关于页-整屏.png'), fullPage: false });

  await browser.close();
  console.log('\n截图完成');
})();
