/* 答辩版 · 全页像素级对比度审计（从 v2 移植，ROOT 指向站点根）
 *
 * 为什么不用 getComputedStyle 的背景色：
 *   本站背景是「固定图 + 多层半透明玻璃」，计算样式拿不到合成后的真实颜色
 *   （_check_visual.js 自己也注明了这一点）。_check_pixels.js 只验了首屏。
 *
 * 这里做法：
 *   1. 给整个页面加 -webkit-text-fill-color:transparent（文字变透明，背景不变）
 *   2. 截图 → 得到每个文字元素包围盒内的「真实背景」像素
 *   3. 取背景亮度第 90 分位当最坏情况，和该元素计算出的前景色算 WCAG 对比度
 *   4. 前景带 opacity（例如 .role__css）时按 alpha 与背景色合成
 *
 * 首屏副行 / 参数行是用户已确认的 KNOWN 取舍（见 HANDOFF §7），这里明确跳过。
 */
const path = require('node:path');
const { chromium } = require(path.join(
  'C:', 'Users', 'ASUS', '.dsh', 'skills', 'huashu-design', 'node_modules', 'playwright'
));

const ROOT = path.join(__dirname, '..');
const url = (f) => 'file:///' + path.join(ROOT, f).replace(/\\/g, '/');

const PAGES = [
  { name: '首页 · 首屏', file: 'index.html', scroll: 0 },
  { name: '首页 · 色库（上）', file: 'index.html?scene=web', scroll: 900 },
  { name: '首页 · 色库（中）', file: 'index.html?scene=web', scroll: 1500 },
  { name: '首页 · 色库（下）', file: 'index.html?scene=web', scroll: 2400 },
  { name: '方案页 · 顶部', file: 'scheme.html?scene=web&color=%23eef7f2', scroll: 0 },
  { name: '方案页 · 中段', file: 'scheme.html?scene=web&color=%23eef7f2', scroll: 620 },
  { name: '方案页 · 下段', file: 'scheme.html?scene=web&color=%23eef7f2', scroll: 1250 },
  { name: '关于页', file: 'about.html', scroll: 0 },
  { name: '方案页 · 深色变体', file: 'scheme.html?scene=ppt&color=%23f03752', scroll: 620 }
];

// 用户已拍板的 KNOWN 取舍（HANDOFF §7）——本轮不把它们算失败
const KNOWN_TEXTS = ['从中国传统色里选一个主色，获得一套配色思路', '60 色 · 3 个场景'];

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  let failCount = 0;
  let checked = 0;

  for (const p of PAGES) {
    await page.goto(url(p.file));
    await page.waitForTimeout(500);
    if (p.scroll) { await page.evaluate((y) => window.scrollTo(0, y), p.scroll); await page.waitForTimeout(400); }
    await page.waitForTimeout(300);

    /* 文字变透明 → 截背景 */
    await page.evaluate(() => {
      const s = document.createElement('style');
      s.id = '__hide_text_for_contrast';
      s.textContent = '*,*::before,*::after{-webkit-text-fill-color:transparent !important;text-shadow:none !important;}';
      document.head.appendChild(s);
    });
    await page.waitForTimeout(80);
    const buf = await page.screenshot({ type: 'png' });
    await page.evaluate(() => { const s = document.getElementById('__hide_text_for_contrast'); if (s) s.remove(); });

    const res = await page.evaluate(async (data) => {
      const img = new Image();
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = 'data:image/png;base64,' + data; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0);
      const W = img.width, H = img.height;
      const d = g.getImageData(0, 0, W, H).data;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const lumAt = (x, y) => {
        const i = (y * W + x) * 4;
        return 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
      };

      const out = [];
      document.querySelectorAll('body *').forEach((el) => {
        if (el.children.length) return;               // 只看叶子文字节点
        const txt = (el.textContent || '').trim();
        if (!txt) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        if (cs.clip && cs.clip !== 'auto') return;     // sr-only
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return;
        if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
        // 被 overflow 容器裁掉（只在 DOM 里、屏幕上不可见）的也算不查：
        // 元素中心点必须真的能命中它自己（或它的祖先/后代），否则说明被别的元素/裁剪挡住。
        const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) return;

        let op = 1, n = el;
        while (n && n !== document.documentElement) { op *= parseFloat(getComputedStyle(n).opacity); n = n.parentElement; }
        if (op < 0.05) return;

        const m = cs.color.match(/[\d.]+/g);
        if (!m) return;
        const fg = [+m[0], +m[1], +m[2]];
        const alpha = (m.length > 3 ? +m[3] : 1) * op;
        const fs = parseFloat(cs.fontSize);
        const fw = parseInt(cs.fontWeight, 10) || 400;
        const need = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3 : 4.5;

        // 内缩 2px 采样：不吃到元素自己的 1px 边框/内描边（那不是文字的背景）
        const inset = 2;
        const x0 = Math.max(0, Math.floor(r.left + inset)), x1 = Math.min(W, Math.ceil(r.right - inset));
        const y0 = Math.max(0, Math.floor(r.top + inset)), y1 = Math.min(H, Math.ceil(r.bottom - inset));
        const vals = [];
        for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) vals.push(lumAt(x, y));
        if (vals.length < 12) return;
        vals.sort((a, b) => a - b);
        const p90 = vals[Math.floor(vals.length * 0.9)];
        const p50 = vals[Math.floor(vals.length * 0.5)];

        // 前景 alpha<1 时：按 p90 处的最坏背景色合成（近似用绿通道反推亮度过度复杂，直接用 p90 亮度当背景亮度）
        const bgL = p90;
        const fgL = 0.2126 * lin(fg[0]) + 0.7152 * lin(fg[1]) + 0.0722 * lin(fg[2]);
        let ratio;
        if (alpha < 0.995) {
          // 近似合成：按 sRGB 通道与「亮度等价的灰」混合，再算相对亮度
          const fgEff = alpha * fgL + (1 - alpha) * bgL;
          ratio = (Math.max(fgEff, bgL) + 0.05) / (Math.min(fgEff, bgL) + 0.05);
        } else {
          ratio = (Math.max(fgL, bgL) + 0.05) / (Math.min(fgL, bgL) + 0.05);
        }
        out.push({ text: txt.slice(0, 24), fontSize: fs, need, ratio: +ratio.toFixed(2), cls: String(el.className || el.tagName).slice(0, 40), p90: +p90.toFixed(3), p50: +p50.toFixed(3), alpha: +alpha.toFixed(2) });
      });
      return out;
    }, buf.toString('base64'));

    const known = res.filter((x) => x.need === 4.5 && KNOWN_TEXTS.some((t) => x.text.includes(t)));
    const considered = res.filter((x) => !known.includes(x));
    const bad = considered.filter((x) => x.ratio < x.need);
    checked += considered.length;
    failCount += bad.length;

    console.log('\n===== ' + p.name + ' =====  文字元素 ' + considered.length + ' 个（KNOWN 首屏项 ' + known.length + ' 个已跳过）');
    if (bad.length) {
      bad.sort((a, b) => a.ratio / a.need - b.ratio / b.need).slice(0, 14).forEach((b) => {
        console.log('  FAIL  "' + b.text + '"  ' + b.ratio + ':1 < ' + b.need + '  (' + b.fontSize + 'px, ' + b.cls + ')');
      });
      if (bad.length > 14) console.log('  ... 还有 ' + (bad.length - 14) + ' 条');
    } else {
      console.log('  PASS  全部文字元素通过');
    }
  }

  console.log('\n==== 合计：检查 ' + checked + ' 个文字元素，失败 ' + failCount + ' 个 · 控制台错误 ' + errors.length + ' ====');
  if (errors.length) console.log('  ' + errors.slice(0, 3).join(' | '));

  await browser.close();
  process.exit(failCount === 0 && errors.length === 0 ? 0 : 1);
})().catch((e) => { console.error('RUN ERROR', e); process.exit(2); });
