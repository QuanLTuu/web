/* 首页 · 开屏（答辩版：零动画）
 *
 * 原 v1 版本这里要配合 CSS 滚动动画做 past-hero 状态标记和 inert 同步。
 * 动画整体删除后，本文件只剩两件事：
 *   ① 「下滑」提示可点击 —— 瞬时跳到色库（不 smooth，零动画原则）
 *   ② 带 ?color= / ?q= / #锚点 进来时直接落在色库 —— 这是"回档直达"约定，
 *      scheme 页「换主色」、_check_nav 判据都依赖它
 *
 * 顶栏/横幅不再有隐藏态：开屏时它们就正常吸顶（见 hero.css / base.css）。
 */
(function () {
  'use strict';

  var entry = document.getElementById('colorsEntry');
  var hero = document.getElementById('hero');
  if (!entry) return;

  /* ---------- ① 「下滑」提示：点击/回车跳到色库 ---------- */

  var hint = hero && hero.querySelector('.hero__scroll');
  if (hint) {
    hint.style.cursor = 'pointer';
    hint.setAttribute('role', 'button');
    hint.setAttribute('tabindex', '0');
    hint.setAttribute('aria-label', '跳到配色色库');
    hint.removeAttribute('aria-hidden');

    function goDown() { window.scrollTo(0, entry.offsetTop); }

    hint.addEventListener('click', goDown);
    hint.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goDown(); }
    });
  }

  /* ---------- ② 直达色库：URL 带 color / q / #锚点 ---------- */

  var params = new URLSearchParams(location.search);

  function jumpToColors() {
    // 等两帧：色卡由 JS 渲染，要等布局稳定后 offsetTop 才是对的
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { window.scrollTo(0, entry.offsetTop); });
    });
  }

  if (params.get('color') || params.get('q')) jumpToColors();
  if (location.hash && location.hash !== '#hero') jumpToColors();
})();
