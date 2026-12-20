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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  let allOk = true;

  const pages = [
    ['index.html?scene=web', '首页(色库)'],
    ['about.html', '关于页'],
    ['scheme.html?scene=web&color=%23eef7f2', '方案页'],
  ];

  for (const [f, name] of pages) {
    await page.goto(url(f));
    await page.waitForTimeout(400);
    console.log('\n===== ' + name + ' =====');

    // 导航栏是否换行（顶栏高度是否超过 72px 太多）
    const bar = await page.evaluate(() => {
      const b = document.querySelector('.topbar__in');
      const r = b.getBoundingClientRect();
      const nav = document.querySelector('.topnav').getBoundingClientRect();
      return { height: Math.round(r.height), navHeight: Math.round(nav.height), navRight: Math.round(nav.right), win: window.innerWidth };
    });
    console.log('  顶栏高=' + bar.height + ' 导航高=' + bar.navHeight + ' 导航右缘=' + bar.navRight + '/' + bar.win);
    allOk &= bar.height <= 80;
    console.log('  顶栏未折行: ' + (bar.height <= 80 ? '是' : '否（' + bar.height + 'px）'));

    // 横向溢出
    const ox = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    allOk &= ox <= 0;
    console.log('  横向溢出: ' + ox);

    // 文字裁切
    const clipped = await page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('main *, footer *, .topbar *').forEach((el) => {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden') return;
        if (!el.textContent.trim() || el.children.length) return;
        if (s.textOverflow === 'ellipsis') return;
        if (s.writingMode && s.writingMode !== 'horizontal-tb') {
          if (el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0) {
            bad.push((el.className || el.tagName) + ' 竖排 ' + el.scrollHeight + '>' + el.clientHeight);
          }
          return;
        }
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
          bad.push((el.className || el.tagName) + ' "' + el.textContent.trim().slice(0, 12) + '"');
        }
      });
      return bad.slice(0, 6);
    });
    allOk &= clipped.length === 0;
    console.log('  文字裁切: ' + (clipped.length ? clipped.join(' | ') : '无'));

    // 对比度（含导航，排除已隐藏的 guard/board）
    const lowC = await page.evaluate(() => {
      function lum(rgb) {
        const c = rgb.map((v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      }
      const parse = (s) => { const m = (s || '').match(/[\d.]+/g); return m ? m.map(Number) : null; };
      function bgOf(el) {
        let n = el;
        while (n && n !== document.documentElement) {
          const s = getComputedStyle(n);
          const p = parse(s.backgroundColor);
          if (p && (p.length === 3 || (p.length === 4 && p[3] > 0))) return p.slice(0, 3);
          n = n.parentElement;
        }
        return [253, 248, 241];
      }
      const bad = [];
      document.querySelectorAll('*').forEach((el) => {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden') return;
        if (!el.textContent.trim() || el.children.length) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const fg = parse(s.color);
        if (!fg || fg.length < 3) return;
        const bg = bgOf(el);
        const l1 = lum(fg), l2 = lum(bg);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const fs = parseFloat(s.fontSize);
        const large = fs >= 24 || (fs >= 18.66 && parseInt(s.fontWeight, 10) >= 700);
        const need = large ? 3 : 4.5;
        if (ratio < need) bad.push('"' + el.textContent.trim().slice(0, 12) + '" ' + ratio.toFixed(2) + '<' + need);
      });
      return bad.slice(0, 8);
    });
    allOk &= lowC.length === 0;
    console.log('  对比度(注意：此项在暗色主题下不可靠，以 _check_pixels.js 为准): ' + (lowC.length ? lowC.join(' | ') : '无'));

    // 可点元素尺寸
    const tiny = await page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('a, button, input').forEach((el) => {
        const s = getComputedStyle(el);
        if (s.display === 'none') return;
        const r = el.getBoundingClientRect();
        if (r.width < 2) return;
        if (r.height < 36) bad.push((el.className || el.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      return bad.slice(0, 6);
    });
    allOk &= tiny.length === 0;
    console.log('  可点元素 < 36px 高: ' + (tiny.length ? tiny.join(' | ') : '无'));
  }

  // 1024 宽：导航会不会挤爆
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const p2 = await ctx2.newPage();
  await p2.goto(url('index.html?scene=web'));
  await p2.waitForTimeout(400);
  const narrow = await p2.evaluate(() => ({
    ox: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    barH: Math.round(document.querySelector('.topbar__in').getBoundingClientRect().height),
  }));
  console.log('\n1024 宽：横向溢出=' + narrow.ox + ' 顶栏高=' + narrow.barH);
  allOk &= narrow.ox <= 0;

  await browser.close();
  console.log('\n==== ' + (allOk ? '版面无缺陷' : '存在缺陷') + ' ====');
})();
