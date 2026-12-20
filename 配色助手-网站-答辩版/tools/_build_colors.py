# -*- coding: utf-8 -*-
"""从已爬取的真实中国色数据中精选 60 色，重新生成 js/colors-data.js。
数据来源：本目录 data/colors-526.json（526 色，含中文名/拼音/HEX/RGB/CMYK，
原始出处为 zhongguose.com，已随项目附带，不再依赖项目外路径）。
选取策略：名色优先 + Lab 空间最大间距贪心，保证色相覆盖。

⚠ 重新生成会按贪心算法重选 60 色，可能覆盖后续手工调整。运行前先把
  js/colors-data.js 备份一份并 diff，确认差异是你要的。
"""
import json, math, os, sys

_HERE = os.path.dirname(os.path.abspath(__file__))            # tools/
SRC = os.path.join(_HERE, "..", "data", "colors-526.json")    # 上游真实数据（站点 data/）
OUT = os.path.join(_HERE, "..", "js", "colors-data.js")       # 产物：站点数据文件

# 传统色里辨识度最高的一批，存在就优先入选
PREFERRED = [
    "月白", "乳白", "缃色", "鹅黄", "杏黄", "藤黄", "松花", "嫩绿", "竹青", "竹月",
    "黛绿", "苍绿", "铜绿", "石绿", "青碧", "天青", "石青", "群青", "靛青", "黛蓝",
    "宝蓝", "藏青", "雪青", "藕荷", "丁香", "紫棠", "绛紫", "酱紫", "苏芳", "胭脂",
    "朱砂", "朱红", "绯红", "桃红", "杨妃", "妃色", "海棠红", "石榴红", "枣红", "殷红",
    "赤", "丹", "品红", "玫红", "银红", "水红", "蟹壳青", "青莲", "黄栌", "秋香",
    "琥珀", "缊色", "玄色", "墨色", "乌黑", "象牙白", "鱼肚白", "霜色", "烟色", "驼色",
    "赭石", "茶色", "栗色", "绯", "葱青", "翠绿", "碧色", "黛", "黎", "牙色",
]

def srgb2lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def rgb2lab(rgb):
    r, g, b = (srgb2lin(v) for v in rgb)
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 1.00000
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    def f(t):
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    fx, fy, fz = f(x), f(y), f(z)
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))

def rgb2hsv(rgb):
    r, g, b = (v / 255.0 for v in rgb)
    mx, mn = max(r, g, b), min(r, g, b)
    d = mx - mn
    if d == 0:
        h = 0
    elif mx == r:
        h = ((g - b) / d) % 6
    elif mx == g:
        h = (b - r) / d + 2
    else:
        h = (r - g) / d + 4
    return h * 60, (d / mx if mx else 0), mx

def main():
    data = json.load(open(SRC, encoding="utf-8"))
    by_name = {}
    for c in data:
        n = c["name"].strip()
        if n and n not in by_name:
            by_name[n] = c

    picked, missing = [], []
    for n in PREFERRED:
        if n in by_name:
            picked.append(by_name[n])
        else:
            missing.append(n)

    # 去重
    seen, base = set(), []
    for c in picked:
        if c["hex"].lower() not in seen:
            seen.add(c["hex"].lower())
            base.append(c)

    labs = {c["hex"].lower(): rgb2lab(c["RGB"]) for c in data}

    # 贪心最大间距补齐到 60
    TARGET = 60
    pool = [c for c in data if c["hex"].lower() not in seen]

    def dist(a, b):
        return math.dist(labs[a["hex"].lower()], labs[b["hex"].lower()])

    while len(base) < TARGET and pool:
        best, best_d = None, -1
        for cand in pool:
            d = min(dist(cand, b) for b in base)
            # 轻微偏好短名（更典型的传统色名）
            d += 2.0 if len(cand["name"]) <= 2 else 0.0
            if d > best_d:
                best, best_d = cand, d
        base.append(best)
        seen.add(best["hex"].lower())
        pool.remove(best)

    # 色相覆盖检查（12 个 30° 分区，彩色色）
    def hue_bucket(c):
        h, s, v = rgb2hsv(c["RGB"])
        return int(h // 30) % 12

    buckets = {}
    for c in base:
        buckets.setdefault(hue_bucket(c), []).append(c)
    sparse = [k for k in range(12) if len(buckets.get(k, [])) == 0]

    # 若有空分区，用该分区里最鲜艳的色替换掉重复度最高分区中距离最近的色
    for k in sparse:
        cands = [c for c in data if hue_bucket(c) == k and c["hex"].lower() not in seen]
        if not cands:
            continue
        cands.sort(key=lambda c: -rgb2hsv(c["RGB"])[1])
        rep = cands[0]
        # 找当前 base 中"邻居最多"的一个彩色色替换
        def neighbors(c):
            return sum(1 for o in base if o is not c and dist(c, o) < 18)
        victim = max((c for c in base if c["name"] not in ("月白", "玄色")), key=neighbors)
        base[base.index(victim)] = rep
        seen.add(rep["hex"].lower())

    base = base[:TARGET]

    # 按色相排序，色墙呈自然渐变
    def sort_key(c):
        h, s, v = rgb2hsv(c["RGB"])
        if s < 0.10 or v < 0.12:
            return (2, v * 100)          # 无彩色排最后
        return (0, h, -s)

    base.sort(key=sort_key)

    entries = []
    for c in base:
        entries.append({
            "n": c["name"].strip(),
            "p": c["pinyin"],
            "h": c["hex"].lower(),
            "rgb": c["RGB"],
            "cmyk": c["CMYK"],
        })

    lines = []
    lines.append("/* 中国传统色色库 · 60 色（数据文件，勿手改）")
    lines.append(" * 来源：data/colors-526.json（真实爬取数据，526 色中精选，原始出处 zhongguose.com）")
    lines.append(" * 字段：n 中文色名 / p 拼音 / h HEX / rgb [R,G,B] / cmyk [C,M,Y,K]")
    lines.append(" * 生成方式：python tools/_build_colors.py（重跑产物与仓库内文件字节一致）")
    lines.append(" * 以 <script src> 引入而不用 fetch：file:// 双击打开时 fetch 会被 CORS 拦，页面会空白。")
    lines.append(" */")
    lines.append("window.COLORS = [")
    for e in entries:
        lines.append(
            '  {n:"%s",p:"%s",h:"%s",rgb:[%d,%d,%d],cmyk:[%d,%d,%d,%d]},'
            % (e["n"], e["p"], e["h"], *e["rgb"], *e["cmyk"])
        )
    lines.append("];")
    lines.append("")

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print("选中 %d 色" % len(entries))
    print("缺失的偏好色名（数据里没有）：", "、".join(missing) if missing else "无")
    print("色相分区覆盖：", [(k, len(v)) for k, v in sorted(buckets.items())])
    print("含月白：", any(e["n"] == "月白" for e in entries))
    print("输出：", OUT)

if __name__ == "__main__":
    main()
