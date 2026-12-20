/* 填色模板全屏版专项验收
 * 1) 方案页里模板区可点开
 * 2) 全屏里模板等比放大、铺满舞台、比例与场景一致
 * 3) Esc / 关闭按钮 / 点空白都能退出
 * 4) 全屏里五色仍精确落位、说明行可联动
 */
const path = require('node:path');
const { chromium } = require(path.join(
  'C:', 'Users', 'ASUS', '.dsh', 'skills', 'huashu-design', 'node_modules', 'playwright'
));

const ROOT = 'file:///' + path.join(__dirname, '..', 'scheme.html').replace(/\\/g, '/');

// 期望宽高比。
// web 是「浏览器标题栏 + 16:11 页面区」，整块比例必然大于 16:11（约 1.33~1.38）；
// 其余三个模板的外壳本身就是标准比例。
const EXPECT = { web: 1.36, ppt: 1.78, poster: 0.71 };
const EXPECT_TOL = { web: 0.05, ppt: 0.05, poster: 0.05 };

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

  for (const s of ['web', 'ppt', 'poster']) {
    await page.goto(ROOT + '?scene=' + s + '&color=%23eef7f2');
    await page.waitForTimeout(450);
    console.log('\n===== ' + s + ' =====');

    /* ---- 方案页内：模板区存在且可点 ---- */
    const trig = await page.evaluate(() => {
      const st = document.querySelector('.tplwrap__stage');
      return {
        exists: !!st,
        clickable: st.getAttribute('role') === 'button' && st.getAttribute('tabindex') === '0',
        hasTpl: !!st.querySelector('.tpl'),
      };
    });
    allOk &= pass(trig.exists && trig.clickable && trig.hasTpl, '模板区可点开',
      'role=button tabindex=0 tpl=' + trig.hasTpl);

    /* ---- 点开全屏 ---- */
    await page.locator('.tplwrap__stage').click();
    await page.waitForTimeout(420);

    const zoom = await page.evaluate(() => {
      const el = document.querySelector('.tplzoom');
      if (!el || el.hasAttribute('hidden')) return { open: false };
      const tpl = el.querySelector('.tpl');
      const r = tpl.getBoundingClientRect();
      const st = el.querySelector('.tplzoom__stage').getBoundingClientRect();
      const side = el.querySelector('.tplzoom__side').getBoundingClientRect();
      return {
        open: true,
        locked: document.body.classList.contains('is-zoomed'),
        w: Math.round(r.width), h: Math.round(r.height),
        ratio: +(r.width / r.height).toFixed(2),
        stage: Math.round(st.width) + 'x' + Math.round(st.height),
        fillH: +(r.height / st.height).toFixed(2),
        fillW: +(r.width / st.width).toFixed(2),
        fits: r.width <= st.width + 2 && r.height <= st.height + 2,
        inStage: r.left >= st.left - 2 && r.right <= st.right + 2 &&
                 r.top >= st.top - 2 && r.bottom <= st.bottom + 2,
        sideVisible: side.width > 100 && side.right <= innerWidth + 1,
        sideWidth: Math.round(side.width),
        fills: el.querySelectorAll('.zfill').length,
        closeBtn: !!el.querySelector('.tplzoom__close'),
        sceneTitle: el.querySelector('.tplzoom__scene').textContent.trim(),
        // 全屏浮层本身铺满视口
        coversViewport: el.getBoundingClientRect().width === innerWidth &&
                        el.getBoundingClientRect().height === innerHeight,
      };
    });

    allOk &= pass(zoom.open, '全屏打开', zoom.side);
    allOk &= pass(zoom.locked, '打开后锁住背景滚动', zoom.locked);
    allOk &= pass(zoom.coversViewport, '浮层铺满整个视口', zoom.stage);
    allOk &= pass(zoom.fits && zoom.inStage, '模板完整显示在舞台内',
      zoom.w + 'x' + zoom.h + ' in ' + zoom.stage);
    allOk &= pass(Math.abs(zoom.ratio - EXPECT[s]) < EXPECT_TOL[s], '模板比例正确',
      zoom.ratio + ' (期望 ' + EXPECT[s] + ' ± ' + EXPECT_TOL[s] + ')');
    allOk &= pass(zoom.fillH >= 0.6 || zoom.fillW >= 0.9, '模板撑满舞台的主要方向',
      '高占 ' + zoom.fillH + ' / 宽占 ' + zoom.fillW);
    allOk &= pass(zoom.sideVisible, '右侧信息栏可见', '宽 ' + Math.round(zoom.sideWidth || 0) || '');
    allOk &= pass(zoom.fills === 5, '全屏里五色清单齐全', zoom.fills);
    allOk &= pass(zoom.closeBtn, '有关闭按钮', zoom.closeBtn);
    allOk &= pass(zoom.sceneTitle.length > 0, '显示场景名', zoom.sceneTitle);

    /* ---- 五色精确落位（全屏里） ---- */
    const colors = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.zfill')];
      const want = {};
      rows.forEach((r) => {
        // zfill 没有 chip class，取第一个 span
        const chip = r.querySelector('.zfill__chip');
        want[r.getAttribute('data-fill')] = chip ? chip.style.background : null;
      });
      function colorOf(n) {
        const k = n.getAttribute('data-role');
        const cs = getComputedStyle(n);
        if (n.namespaceURI === 'http://www.w3.org/2000/svg') {
          if (k === 'border') return cs.stroke;
          const f = cs.fill;
          if (f && f !== 'none' && /^rgb/.test(f)) return f;
          return n.getAttribute('fill') || f;
        }
        if (k === 'border' && cs.borderColor && cs.borderColor !== cs.color) return cs.borderColor;
        if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') return cs.backgroundColor;
        return cs.color;
      }
      const norm = (v) => {
        if (!v) return null;
        const x = String(v).trim();
        if (/^#[0-9a-f]{6}$/i.test(x)) return x.toLowerCase();
        const m = x.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        return m ? '#' + m.slice(1, 4).map((y) => Number(y).toString(16).padStart(2, '0')).join('') : null;
      };
      const got = {};
      document.querySelectorAll('.tplzoom .tpl [data-role]').forEach((n) => {
        const k = n.getAttribute('data-role');
        (got[k] = got[k] || []).push(norm(colorOf(n)));
      });
      const miss = Object.keys(want).filter((k) => {
        const w = norm(want[k]);
        return !w || !(got[k] || []).includes(w);
      });
      // 文字是否溢出容器（全屏放大后容易溢出）
      const overflow = [];
      document.querySelectorAll('.tplzoom .tpl *').forEach((el) => {
        if (!el.textContent.trim() || el.children.length) return;
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
          overflow.push(el.textContent.trim().slice(0, 10));
        }
      });
      return { miss, overflow: overflow.slice(0, 4) };
    });
    allOk &= pass(colors.miss.length === 0, '全屏里五色精确落位',
      colors.miss.length ? '缺 ' + colors.miss.join(',') : '匹配');
    allOk &= pass(colors.overflow.length === 0, '全屏放大后文字未溢出',
      colors.overflow.join(' | ') || '无');

    /* ---- 说明行 hover → 模板高亮 ---- */
    await page.locator('.zfill[data-fill="accent"]').hover();
    await page.waitForTimeout(150);
    const hotN = await page.locator('.tplzoom .tpl [data-role="accent"].is-hot').count();
    allOk &= pass(hotN >= 1, 'hover 说明行 → 全屏模板对应区域高亮', hotN + ' 处');

    /* ---- Esc 退出 ---- */
    await page.keyboard.press('Escape');
    await page.waitForTimeout(280);
    const closed = await page.evaluate(() => ({
      hidden: document.querySelector('.tplzoom').hasAttribute('hidden'),
      unlocked: !document.body.classList.contains('is-zoomed'),
    }));
    allOk &= pass(closed.hidden && closed.unlocked, 'Esc 退出并解锁滚动', JSON.stringify(closed));
  }

  /* ---- 关闭按钮 ---- */
  await page.goto(ROOT + '?scene=web&color=%23eef7f2');
  await page.waitForTimeout(450);
  await page.locator('.tplwrap__stage').click();
  await page.waitForTimeout(350);
  await page.locator('.tplzoom__close').click();
  await page.waitForTimeout(280);
  allOk &= pass(await page.evaluate(() => document.querySelector('.tplzoom').hasAttribute('hidden')),
    '点关闭按钮退出', 'hidden');

  /* ---- 键盘 Enter 打开 ---- */
  await page.locator('.tplwrap__stage').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  allOk &= pass(await page.evaluate(() => !document.querySelector('.tplzoom').hasAttribute('hidden')),
    '键盘 Enter 可打开', 'open');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  /* ---- 不同分辨率 ---- */
  for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(vp);
    await page.goto(ROOT + '?scene=poster&color=%23eef7f2');
    await page.waitForTimeout(450);
    await page.locator('.tplwrap__stage').click();
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const el = document.querySelector('.tplzoom');
      const tpl = el.querySelector('.tpl');
      const rr = tpl.getBoundingClientRect();
      const st = el.querySelector('.tplzoom__stage').getBoundingClientRect();
      return {
        fits: rr.width <= st.width + 2 && rr.height <= st.height + 2,
        ratio: +(rr.width / rr.height).toFixed(2),
        covers: el.getBoundingClientRect().width === innerWidth,
      };
    });
    allOk &= pass(r.fits && r.covers && Math.abs(r.ratio - 0.71) < 0.06,
      '  ' + vp.width + '×' + vp.height + ' 全屏正常', JSON.stringify(r));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  /* ---- 控制台 ---- */
  allOk &= pass(errors.length === 0, '控制台无报错', errors.slice(0, 3).join(' | ') || '干净');

  await browser.close();
  console.log('\n==== ' + (allOk ? '全部通过' : '存在未通过项') + ' ====');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error('RUN ERROR', e); process.exit(2); });
