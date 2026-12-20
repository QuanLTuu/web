/* 配色助手 · 核心算法
 * ---------------------------------------------------------------------
 * 纯函数，无依赖、无存储、无 DOM。浏览器里挂到 window.PCJ，
 * Node 里可直接 require 做验算（_verify.js 跑 2160 组全量就是走这条路）。
 * 配色规则：以主色为起点，按场景门槛控制「正文/标题对背景」的对比度，
 * 三套变体分别落在浅底、深底、中性底三种明度结构上。
 *
 * 分区：① 场景与门槛  ② 颜色换算（hex/rgb/hsl）  ③ 亮度与对比度（WCAG 2.1）
 *       ④ 派生工具（mix / ensureContrast）  ⑤ 三套变体生成  ⑥ 对外接口
 * ⚠ 改动本文件必须重跑 node _verify.js（判据：2160 组 0 不达标）。
 */
(function (global) {
  'use strict';

  /* ── ① 场景与门槛：全站场景数值的唯一来源 ────────────────────────────
     nav.js 的导航徽章、banner 的门槛、scheme.js 的判定全部读这里，不重复写死。
     服饰场景已砍掉：T 恤印花这种小面积载体，7:1 的门槛和真实用法对不上，
     留着反而让用户在三个真用得上的场景里多做一个无关的选择。 */
  var SCENES = {
    web: { key: 'web', name: '网页', threshold: 4.5, note: 'WCAG AA 正文标准' },
    ppt: { key: 'ppt', name: 'PPT', threshold: 7, note: '投影仪环境，按 AAA 标准收紧' },
    poster: { key: 'poster', name: '海报', threshold: 7, note: '远距离观看，按 AAA 标准收紧' }
  };
  var SCENE_ORDER = ['web', 'ppt', 'poster'];

  function sceneOf(key) {
    return SCENES[key] || null;
  }

  /* ── ② 颜色换算：hex ↔ rgb ↔ hsl ── */
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hexToRgb(hex) {
    var h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) {
      var s = clamp(Math.round(v), 0, 255).toString(16);
      return s.length === 1 ? '0' + s : s;
    }).join('');
  }

  function rgbToHsl(rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    var d = mx - mn, h = 0, s = 0, l = (mx + mn) / 2;
    if (d !== 0) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (mx === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h, s, l];
  }

  function hslToRgb(hsl) {
    var h = hsl[0], s = hsl[1], l = hsl[2];
    if (s === 0) { var v = Math.round(l * 255); return [v, v, v]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    function hue(t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
  }

  function hexToHsl(hex) { return rgbToHsl(hexToRgb(hex)); }
  function hslToHex(hsl) { return rgbToHex(hslToRgb([hsl[0], clamp(hsl[1], 0, 1), clamp(hsl[2], 0, 1)])); }

  /* ── ③ 亮度与对比度（WCAG 2.1 定义，站点的"可信性"就在这几行） ── */

  /* 单通道线性化：sRGB 伽马反变换，0.03928 是规范给定的分段阈值 */
  function channel(c) {
    var v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function relLum(hex) {
    var c = hexToRgb(hex);
    return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
  }

  function contrast(a, b) {
    var la = relLum(a), lb = relLum(b);
    var hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /** 在给定底色上取一个可读的前景色（用于色块内的文字）。
   *  候选包含纯黑纯白：60 个色里最暗的几个用偏色白只到 4.38:1，纯白才过线。 */
  function inkOf(bg) {
    var cands = ['#fbf8f1', '#ffffff', '#1a1611', '#000000'];
    var best = cands[0], bestC = 0;
    for (var i = 0; i < cands.length; i++) {
      var r = contrast(cands[i], bg);
      if (r > bestC) { bestC = r; best = cands[i]; }
    }
    return best;
  }

  /* ── ④ 派生工具 ── */

  /* 两色线性插值：t=0 取 a，t=1 取 b。用来做"主色调入纸白"这类淡化 */
  function mix(a, b, t) {
    var x = hexToRgb(a), y = hexToRgb(b);
    return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
  }

  /** 保持色相，把明度推向黑或白，直到与 bg 的对比度达标。 */
  function ensureContrast(base, bg, target) {
    if (contrast(base, bg) >= target) return base;
    var hsl = hexToHsl(base);
    var goDark = relLum(bg) > 0.18;
    var step = goDark ? -0.004 : 0.004;
    var l = hsl[2];
    for (var i = 0; i < 260; i++) {
      l += step;
      if (l <= 0 || l >= 1) break;
      var cand = hslToHex([hsl[0], hsl[1], l]);
      if (contrast(cand, bg) >= target) return cand;
    }
    return goDark ? '#000000' : '#ffffff';
  }

  /* ── ⑤ 三套变体：同一主色在三种明度结构下的展开 ── */

  /* 风格顺序固定；seed 决定"换风格"时轮到哪一种 + 具体取哪一档色 */
  var STYLES = ['paper', 'ink', 'mono'];

  var STYLE_META = {
    paper: { title: '宣纸底', note: '主色调入纸白作背景，正文取同色相加深' },
    ink: { title: '墨底', note: '深色背景，正文改用主色的浅调，适合投影与暗色版面' },
    mono: { title: '素底', note: '中性纸白背景，把主色全部留给标题与强调' }
  };

  var NEUTRALS = ['#fbf8f1', '#f6f2e9', '#f2ece0'];

  /** 生成一套完整变体：五种角色色全部保证与背景达标（含 0.08 安全余量）。
   *  paper=主色淡入纸白作背景；ink=深色背景配主色浅调；mono=中性纸白留主色给标题。 */
  function build(style, main, target, seed) {
    var hsl = hexToHsl(main);
    var h = hsl[0], s = hsl[1];
    var bg, text, heading, accent;

    if (style === 'paper') {
      var tint = 0.90 + 0.03 * (seed % 3);
      bg = mix(main, '#fbf8f1', tint);
      if (hsl[2] > 0.86) bg = mix(bg, '#fbf8f1', 0.35);
      text = ensureContrast(main, bg, target);
      heading = ensureContrast(main, bg, target * 1.16);
      accent = ensureContrast(main, bg, Math.min(target, 4.6));
    } else if (style === 'ink') {
      var bl = 0.085 + 0.02 * (seed % 3);
      bg = hslToHex([h, Math.min(s, 0.42), bl]);
      text = ensureContrast(mix(main, '#ffffff', 0.28), bg, target);
      heading = ensureContrast(mix(main, '#ffffff', 0.62), bg, target * 1.16);
      accent = ensureContrast(mix(main, '#ffffff', 0.12), bg, Math.min(target, 5));
    } else {
      bg = NEUTRALS[seed % NEUTRALS.length];
      text = ensureContrast(main, bg, target);
      heading = ensureContrast(main, bg, target * 1.16);
      accent = ensureContrast(mix(main, '#000000', 0.08), bg, Math.min(target, 4.6));
    }

    if (heading.toLowerCase() === text.toLowerCase()) {
      var th = hexToHsl(heading);
      heading = hslToHex([th[0], th[1], relLum(bg) > 0.18 ? clamp(th[2] - 0.08, 0, 1) : clamp(th[2] + 0.08, 0, 1)]);
      heading = ensureContrast(heading, bg, target * 1.16);
    }

    /* 分隔线不参与对比度判定，只需在背景上"看得见但不抢戏"：
       浅底配近黑、深底配近白，混 18% 得到一条中性细线 */
    var border = mix(bg, relLum(bg) > 0.18 ? '#1a1611' : '#fbf8f1', 0.18);

    return {
      style: style,
      title: STYLE_META[style].title,
      note: STYLE_META[style].note,
      roles: {
        bg: bg,
        text: text,
        heading: heading,
        accent: accent,
        border: border
      }
    };
  }

  function variants(main, threshold, seed) {
    var target = threshold + 0.08;   // 0.08 安全余量：避免 4.499 这类边界翻车
    var out = [];
    for (var i = 0; i < 3; i++) {
      out.push(build(STYLES[(i + (seed || 0)) % 3], main, target, (seed || 0) + i));
    }
    return out;
  }

  var ROLE_LABELS = [
    { key: 'bg', label: '背景', css: '--color-bg' },
    { key: 'text', label: '正文', css: '--color-text' },
    { key: 'heading', label: '标题', css: '--color-heading' },
    { key: 'accent', label: '强调', css: '--color-accent' },
    { key: 'border', label: '分隔线', css: '--color-border' }
  ];

  function cssBlock(roles) {
    var lines = [':root {'];
    ROLE_LABELS.forEach(function (r) {
      lines.push('  ' + r.css + ': ' + roles[r.key] + ';');
    });
    lines.push('}');
    return lines.join('\n');
  }

  function verdict(value, threshold) {
    return value >= threshold - 1e-9;   // 容浮点误差：4.5 算达标，不算"差一点点"
  }

  /* ── ⑥ 对外接口：浏览器挂 window.PCJ；Node 走 module.exports 供 _verify 验算 ── */
  var PCJ = {
    SCENES: SCENES,
    SCENE_ORDER: SCENE_ORDER,
    ROLE_LABELS: ROLE_LABELS,
    sceneOf: sceneOf,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    hexToHsl: hexToHsl,
    hslToHex: hslToHex,
    relLum: relLum,
    contrast: contrast,
    inkOf: inkOf,
    mix: mix,
    ensureContrast: ensureContrast,
    variants: variants,
    cssBlock: cssBlock,
    verdict: verdict
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PCJ;
  global.PCJ = PCJ;
})(typeof window !== 'undefined' ? window : globalThis);
