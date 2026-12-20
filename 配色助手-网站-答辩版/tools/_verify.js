/* 60 色 × 3 场景 × 4 seed × 3 变体 = 2160 组全量验算
 * 判据：正文对背景、标题对背景两行都必须 ≥ 场景门槛。
 */
const path = require('node:path');
const fs = require('node:fs');

// 载入浏览器风格的 colors-data.js（文件名曾有 colors.js → colors-data.js 的变更）
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'colors-data.js'), 'utf8');
const sandbox = { window: {} };
new Function('window', src)(sandbox.window);
const COLORS = sandbox.window.COLORS;

const PCJ = require(path.join(__dirname, '..', 'js', 'core.js'));

let fails = [];
let total = 0;
let pairDup = 0;

for (const scene of PCJ.SCENE_ORDER) {
  const th = PCJ.SCENES[scene].threshold;
  for (const c of COLORS) {
    for (let seed = 0; seed < 4; seed++) {
      const vs = PCJ.variants(c.h, th, seed);
      for (const v of vs) {
        total++;
        const body = PCJ.contrast(v.roles.text, v.roles.bg);
        const head = PCJ.contrast(v.roles.heading, v.roles.bg);
        const rl = PCJ.contrast(v.roles.text, v.roles.bg);
        if (body < th - 1e-9) fails.push({ scene, color: c.n, seed, style: v.style, check: '正文', v: body, th });
        if (head < th - 1e-9) fails.push({ scene, color: c.n, seed, style: v.style, check: '标题', v: head, th });
        // 强调色至少要在背景上可辨识（≥4.5，便于当链接/按钮底）
        if (PCJ.contrast(v.roles.accent, v.roles.bg) < Math.min(th, 4.5) - 1e-9) {
          fails.push({ scene, color: c.n, seed, style: v.style, check: '强调', v: PCJ.contrast(v.roles.accent, v.roles.bg), th: Math.min(th, 4.5) });
        }
      }
      // 「换风格」判据：不同 seed 的三变体中至少一个背景色与上一轮不同
      if (seed > 0) {
        const a = PCJ.variants(c.h, th, seed - 1).map(v => v.roles.bg);
        const b = PCJ.variants(c.h, th, seed).map(v => v.roles.bg);
        if (a.join() === b.join()) pairDup++;
      }
    }
  }
}

console.log('配色变体总数：', total);
console.log('不达标条目：', fails.length);
console.log('换风格背景完全相同的相邻 seed 对数：', pairDup);
if (fails.length) {
  console.log('\n前 25 条不达标：');
  for (const f of fails.slice(0, 25)) {
    console.log(`  [${f.scene} ${f.th}:1] ${f.color} seed=${f.seed} ${f.style} ${f.check}=${f.v.toFixed(3)}`);
  }
  // 统计哪个色最容易失败
  const byColor = {};
  for (const f of fails) byColor[f.color] = (byColor[f.color] || 0) + 1;
  console.log('\n失败次数最多的色：', Object.entries(byColor).sort((a, b) => b[1] - a[1]).slice(0, 10));
}

// 卡2 判据：#999999 配白底必须是 2.85:1
const c999 = PCJ.contrast('#999999', '#ffffff');
console.log('\n#999999 对白底 =', c999.toFixed(2) + ':1', '（要求 2.85）', Math.abs(c999 - 2.85) < 0.005 ? 'OK' : '偏差');

// 网页门槛下 7:1 场景切换检查
console.log('场景门槛：', PCJ.SCENE_ORDER.map(k => `${PCJ.SCENES[k].name}=${PCJ.SCENES[k].threshold}:1`).join('  '));
console.log('月白在色库中：', COLORS.some(c => c.n === '月白'));
console.log('色库色数：', COLORS.length);
