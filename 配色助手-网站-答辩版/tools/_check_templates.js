/* 验证四个场景的填色模板：
 * 1) 五色是否真的落到对应 data-role 元素上
 * 2) 模板本身的文字是否可读（对比度）
 * 3) hover 联动是否生效
 * 4) 四个场景切过去，模板确实换了一种形状
 */
const path = require('node:path');
const { chromium } = require(path.join(
  'C:', 'Users', 'ASUS', '.dsh', 'skills', 'huashu-design', 'node_modules', 'playwright'
));
const ROOT = path.resolve(__dirname, '..');
const url = (f) => 'file:///' + path.join(ROOT, f).replace(/\\/g, '/');

function pass(ok, label, extra) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (extra === undefined ? '' : '  → ' + extra));
  return ok;
}

const norm = (s) => {
  if (!s) return null;
  const v = String(s).trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return '#' + v.slice(1).split('').map((c) => c + c).join('').toLowerCase();
  }
  // rgb(39, 83, 59) 或 rgba(39, 83, 59, 1) —— rgb 不带 a 很常见，必须两种都接
  const m = v.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    return '#' + m.slice(1, 4).map((x) => Number(x).toString(16).padStart(2, '0')).join('');
  }
  return null;
};

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  let allOk = true;

  /* ---------- 四个场景各验一遍 ---------- */
  for (const scene of ['web', 'ppt', 'poster']) {
    await page.goto(url('scheme.html?scene=' + scene + '&color=%23eef7f2'));
    await page.waitForTimeout(450);

    console.log('\n===== 场景：' + scene + ' =====');

    // 拿当前变体的五色，与模板上实际渲染色逐一比对
    const check = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.fill')];
      const want = {};
      rows.forEach((r) => {
        want[r.getAttribute('data-fill')] = r.querySelector('.fill__chip').style.background;
      });

      // SVG 元素用 fill / stroke 属性，HTML 元素用 backgroundColor / color / borderColor
      function colorOf(n) {
        const k = n.getAttribute('data-role');
        const cs = getComputedStyle(n);
        const isSvg = n.namespaceURI === 'http://www.w3.org/2000/svg';
        if (isSvg) {
          // getComputedStyle 对 SVG 会把 fill/stroke 解析成 rgb()；
          // 极端情况下返回属性简写，需退回读属性值
          if (k === 'border') return cs.stroke || n.getAttribute('stroke');
          const computed = cs.fill;
          if (computed && computed !== 'none' && /^rgb/.test(computed)) return computed;
          return n.getAttribute('fill') || computed;
        }
        if (k === 'border') {
          if (cs.borderColor && cs.borderColor !== cs.color) return cs.borderColor;
        }
        if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') return cs.backgroundColor;
        return cs.color;
      }

      const got = {};
      document.querySelectorAll('.tpl [data-role]').forEach((n) => {
        const k = n.getAttribute('data-role');
        got[k] = got[k] || [];
        got[k].push(colorOf(n));
      });
      return { want, got };
    });

    // 逐角色核对：模板里至少有一个该 role 的元素用的是这个色
    Object.keys(check.want).forEach((k) => {
      const wantHex = norm(check.want[k]);
      const gotList = (check.got[k] || []).map(norm);
      // wantHex 解析不出来 = 检查器坏了，直接判失败，不许 null===null 蒙混过关
      if (!wantHex) {
        allOk &= pass(false, '  ' + k + ' 检查器无法解析期望色值', check.want[k]);
        return;
      }
      if (!gotList.length) {
        allOk &= pass(false, '  ' + k + ' 模板里没有该角色的元素', '无元素');
        return;
      }
      const hit = gotList.some((g) => g === wantHex);
      allOk &= pass(hit, '  ' + k + ' 已落到模板上', wantHex + ' ← ' + gotList.join(' / '));
    });

    // 模板内文字对比度
    const low = await page.evaluate(() => {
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
        return [243, 238, 226];
      }
      const bad = [];
      document.querySelectorAll('.tpl *').forEach((el) => {
        if (!el.textContent.trim() || el.children.length) return;
        const s = getComputedStyle(el);
        const fg = parse(s.color);
        if (!fg || fg.length < 3) return;
        const bg = bgOf(el);
        const l1 = lum(fg), l2 = lum(bg);
        const r = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        if (r < 4.5) bad.push(el.textContent.trim().slice(0, 8) + ' ' + r.toFixed(2));
      });
      return bad;
    });
    allOk &= pass(low.length === 0, '  模板内文字对比度 ≥ 4.5:1', low.join(' | ') || '全部达标');

    // 填色说明五条，文字非空
    const fillTexts = await page.locator('.fill__where').allTextContents();
    allOk &= pass(fillTexts.length === 5 && fillTexts.every((t) => t.trim().length > 6),
      '  五条填色说明都有内容', fillTexts.map((t) => t.length + '字').join('/'));

    // 形状确认为该场景专属
    const cls = await page.locator('.tpl').getAttribute('class');
    allOk &= pass(cls.includes('tpl--' + scene), '  模板是「' + scene + '」专属形状', cls);
  }

  /* ---------- hover 联动 ---------- */
  await page.goto(url('scheme.html?scene=web&color=%23eef7f2'));
  await page.waitForTimeout(400);
  await page.locator('.fill[data-fill="accent"]').hover();
  await page.waitForTimeout(150);
  const hotCount = await page.locator('.tpl [data-role="accent"].is-hot').count();
  allOk &= pass(hotCount >= 1, 'hover 说明行 → 模板对应区域高亮', hotCount + ' 处');

  await page.locator('.fill[data-fill="bg"]').hover();
  await page.waitForTimeout(150);
  const hotBg = await page.locator('.tpl [data-role="accent"].is-hot').count();
  allOk &= pass(hotBg === 0, '移开后高亮撤销', hotBg);

  /* ---------- 点说明行 = 复制 ---------- */
  await page.locator('.fill[data-fill="text"]').click();
  await page.waitForTimeout(300);
  const toast = await page.locator('#toast').textContent();
  allOk &= pass(/已复制/.test(toast), '点说明行复制该色值', toast);

  /* ---------- 换风格后模板跟着换色 ---------- */
  const before = await page.evaluate(() =>
    [...document.querySelectorAll('.tpl [data-role="bg"]')].map((n) => getComputedStyle(n).backgroundColor).join());
  await page.click('#shuffle');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() =>
    [...document.querySelectorAll('.tpl [data-role="bg"]')].map((n) => getComputedStyle(n).backgroundColor).join());
  allOk &= pass(before !== after, '换风格后模板背景同步更新', after);

  /* ---------- 切场景后模板换形 ---------- */
  const shapes = [];
  for (const s of ['web', 'ppt', 'poster']) {
    await page.goto(url('scheme.html?scene=' + s + '&color=%23eef7f2'));
    await page.waitForTimeout(350);
    const box = await page.evaluate(() => {
      const t = document.querySelector('.tpl');
      const r = t.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), ratio: +(r.width / r.height).toFixed(2) };
    });
    shapes.push(s + ' ' + box.w + 'x' + box.h + ' (' + box.ratio + ')');
  }
  console.log('\n四个模板尺寸:', shapes.join(' ｜ '));
  allOk &= pass(new Set(shapes.map((s) => s.split(' ')[1])).size === 3, '三个场景的模板尺寸各不相同', '3 种');

  /* ---------- 控制台 ---------- */
  allOk &= pass(errors.length === 0, '控制台无报错', errors.slice(0, 3).join(' | ') || '干净');

  await browser.close();
  console.log('\n==== ' + (allOk ? '全部通过' : '存在未通过项') + ' ====');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error('RUN ERROR', e); process.exit(2); });
