'use strict';
/* =====================================================================
   Nexio built-in plugins.
   Each plugin injects CSS and/or a content script into matching pages.
   Scripts run in an isolated world (they can touch the page's DOM but not
   its JavaScript), so a hostile page can't tamper with them.
   ===================================================================== */

const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const on = (u, ...domains) => { const h = host(u); return domains.some(d => h === d || h.endsWith('.' + d)); };

const PLUGINS = [
  {
    id: 'yt-adskip',
    name: 'Video Ad Skipper',
    desc: 'Skips and fast-forwards YouTube video ads automatically and hides ad slots in the feed. Free, no account.',
    icon: 'play',
    defaultOn: true,
    match: u => on(u, 'youtube.com'),
    css: () => `
      ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-banner-promo-renderer, ytd-statement-banner-renderer,
      ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer, ytd-display-ad-renderer, ytd-compact-promoted-video-renderer,
      #player-ads, #masthead-ad, .ytd-merch-shelf-renderer, ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
      ytd-rich-item-renderer:has(ytd-ad-slot-renderer), ytd-rich-section-renderer:has(ytd-statement-banner-renderer),
      .ytp-ad-overlay-container, .ytp-ad-image-overlay { display: none !important; }`,
    js: () => `(() => {
      if (window.__nexioAdSkip) return; window.__nexioAdSkip = true;
      let mutedByUs = false;
      const SKIP = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .videoAdUiSkipButton, .ytp-ad-skip-button-slot button';
      setInterval(() => {
        const player = document.querySelector('#movie_player, .html5-video-player');
        if (!player) return;
        const v = player.querySelector('video');
        const ad = player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
        if (ad && v) {
          if (!v.muted) { v.muted = true; mutedByUs = true; }
          if (isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.1) v.currentTime = v.duration - 0.05;
          v.playbackRate = 16;
          const b = document.querySelector(SKIP); if (b) b.click();
        } else if (v && mutedByUs) {
          v.muted = false; mutedByUs = false;
          if (v.playbackRate === 16) v.playbackRate = 1;
        }
        const close = document.querySelector('.ytp-ad-overlay-close-button'); if (close) close.click();
      }, 250);
    })()`
  },
  {
    id: 'site-skins',
    name: 'Site Skins',
    desc: 'Gives Steam, YouTube, GitHub, Reddit, Twitch and Wikipedia a slick Nexio look in your theme colour.',
    icon: 'palette',
    defaultOn: true,
    match: u => on(u, 'steampowered.com', 'steamcommunity.com', 'youtube.com', 'github.com', 'reddit.com', 'twitch.tv', 'wikipedia.org'),
    css: (u, s) => {
      const a = (s.colors && s.colors.accent) || '#8b7bff';
      // readable text colour on top of the accent (white accent -> black text)
      const n = parseInt(a.slice(1, 7), 16) || 0;
      const fg = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#000' : '#fff';
      const common = `
        ::-webkit-scrollbar { width: 11px; height: 11px; }
        ::-webkit-scrollbar-thumb { background: ${a}66; border-radius: 10px; border: 3px solid transparent; background-clip: padding-box; }
        ::-webkit-scrollbar-thumb:hover { background-color: ${a}aa; }
        ::-webkit-scrollbar-track { background: transparent; }`;
      if (on(u, 'steampowered.com', 'steamcommunity.com')) return common + `
        body, .responsive_page_frame { background: radial-gradient(1200px 600px at 10% -10%, ${a}33, transparent 60%), radial-gradient(900px 500px at 110% 10%, #1b9cff22, transparent 60%), #0b0e14 !important; }
        #global_header, .responsive_header { background: rgba(10, 12, 18, .95) !important; border-bottom: 1px solid ${a}44 !important; }
        #global_header .menuitem:hover, #global_header .menuitem.active { color: ${a} !important; text-shadow: 0 0 14px ${a}aa; }
        .store_nav, .store_nav_bg { background: linear-gradient(90deg, ${a}33, #1b2838cc) !important; border-radius: 12px !important; }
        .store_main_capsule, .home_tab, .tab_item, .store_capsule, .carousel_items .store_capsule, .salepreviewwidgets_SaleItemBrowserRow_y9MSd, .search_result_row, .gamehover_GameHover_3hYXd, .apphub_Card, .profile_customization {
          border-radius: 12px !important; overflow: hidden; transition: transform .25s cubic-bezier(.2,.9,.25,1), box-shadow .25s !important; }
        .store_main_capsule:hover, .tab_item:hover, .store_capsule:hover, .search_result_row:hover, .apphub_Card:hover {
          transform: translateY(-3px); box-shadow: 0 14px 34px -14px ${a} !important; }
        .btn_green_steamui, .btn_green_white_innerfade, .btnv6_green_white_innerfade, .btn_addtocart .btn_green_steamui {
          background: linear-gradient(90deg, ${a}, #1b9cff) !important; color: ${fg} !important; border-radius: 10px !important; }
        .discount_pct, .bundle_base_discount { background: ${a} !important; border-radius: 6px 0 0 6px; }
        .profile_header_bg_texture { background-color: transparent !important; }`;
      if (on(u, 'youtube.com')) return common + `
        .ytp-play-progress, .ytp-swatch-background-color, .ytp-volume-slider-handle, .ytp-volume-slider-handle::before, #progress.ytd-thumbnail-overlay-resume-playback-renderer { background: ${a} !important; }
        .ytp-scrubber-button { background: ${a} !important; box-shadow: 0 0 12px ${a}; }
        ytd-thumbnail, ytd-thumbnail img, .yt-thumbnail-view-model__image, yt-thumbnail-view-model { border-radius: 14px !important; }
        #subscribe-button button.yt-spec-button-shape-next--filled, ytd-subscribe-button-renderer button.yt-spec-button-shape-next--filled { background: ${a} !important; color: ${fg} !important; }`;
      if (on(u, 'github.com')) return common + `
        .Header, .AppHeader { background: linear-gradient(90deg, #0d1117, ${a}22) !important; border-bottom: 1px solid ${a}44 !important; }
        .Box, .Box-row:first-child, .TimelineItem-badge { border-radius: 12px !important; }
        .Box-row { transition: background .2s; } .Box-row:hover { background: ${a}12 !important; }
        .avatar, .avatar-user { border-radius: 50% !important; }
        .UnderlineNav-item.selected, .UnderlineNav-item[aria-current]:not([aria-current=false]) { border-bottom-color: ${a} !important; }
        .btn-primary { background: ${a} !important; border-color: ${a} !important; color: ${fg} !important; }`;
      if (on(u, 'reddit.com')) return common + `
        shreddit-post, article { border-radius: 16px !important; transition: transform .2s, box-shadow .2s; }
        shreddit-post:hover { transform: translateY(-2px); box-shadow: 0 12px 30px -16px ${a}; }
        [upvote][aria-pressed=true], button[upvote][aria-pressed=true] { color: ${a} !important; }`;
      if (on(u, 'twitch.tv')) return common + `
        .top-nav__menu, nav[data-a-target=top-nav-container] { background: linear-gradient(90deg, #0e0e10, ${a}33) !important; }
        [data-a-target=preview-card-image-link] img, .tw-image { border-radius: 12px !important; }
        [data-a-target=follow-button], [data-a-target=subscribe-button] { background: ${a} !important; color: ${fg} !important; }`;
      if (on(u, 'wikipedia.org')) {
        // links must stay readable: a light accent (e.g. Xeno's white) can't be used on Wikipedia's white pages,
        // and a dark accent can't be used in Wikipedia's dark mode
        const bright = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
        const day = bright > 150 ? '#3366cc' : a, night = bright < 110 ? '#88a3e8' : a;
        const dark = p => `${p} body { background: #101418 !important; } ${p} .mw-body-content a:not(.new) { color: ${night} !important; text-decoration-color: ${night}55; }`;
        return common + `
        html:not(.skin-theme-clientpref-night) body { background: #f7f7fa; }
        html:not(.skin-theme-clientpref-night) .mw-body-content a:not(.new) { color: ${day} !important; text-decoration-color: ${day}55; }
        ${dark('html.skin-theme-clientpref-night')}
        @media (prefers-color-scheme: dark) { ${dark('html.skin-theme-clientpref-os')} }
        .mw-page-container, .mw-body { border-radius: 14px; }
        h1.firstHeading { font-weight: 700 !important; letter-spacing: -.01em; }
        .infobox, .thumbinner, figure[typeof~="mw:File/Thumb"] { border-radius: 12px !important; overflow: hidden; }`;
      }
      return '';
    }
  },
  {
    id: 'cookie-hider',
    name: 'Cookie Popup Hider',
    desc: 'Hides the most common cookie-consent banners so you can just read the page.',
    icon: 'shieldcheck',
    defaultOn: false,
    match: () => true,
    css: () => `
      #onetrust-banner-sdk, #onetrust-consent-sdk, #CybotCookiebotDialog, #CybotCookiebotDialogBodyUnderlay, .fc-consent-root,
      #usercentrics-root, .qc-cmp2-container, .cky-consent-container, .cky-overlay, #cookie-banner, #cookieBanner, .cookie-banner,
      .cc-window, .cc-banner, #cmpbox, #cmpbox2, .truste_box_overlay, #truste-consent-track, .osano-cm-window, #didomi-host,
      .didomi-popup-open, #sp_message_container, [id^="sp_message_container_"], .evidon-banner, #gdpr-banner, .gdpr-banner
      { display: none !important; }
      html.didomi-popup-open, body.didomi-popup-open, html.sp-message-open, body.modal-open-cookie { overflow: auto !important; }`
  },
  {
    id: 'video-speed',
    name: 'Video Speed Controller',
    desc: 'Press D to speed up, S to slow down, R to reset — on any video. A little badge shows the speed.',
    icon: 'fwd',
    defaultOn: false,
    match: () => true,
    js: () => `(() => {
      if (window.__nexioSpeed) return; window.__nexioSpeed = true;
      let badge, t;
      const show = r => {
        if (!badge) { badge = document.createElement('div'); badge.style.cssText = 'position:fixed;top:14px;left:14px;z-index:2147483647;padding:6px 12px;border-radius:10px;background:rgba(0,0,0,.75);color:#fff;font:600 14px system-ui;pointer-events:none;transition:opacity .3s'; document.documentElement.appendChild(badge); }
        badge.textContent = r.toFixed(2).replace(/0$/, '') + '×'; badge.style.opacity = '1'; clearTimeout(t); t = setTimeout(() => badge.style.opacity = '0', 900);
      };
      addEventListener('keydown', e => {
        const el = e.target; if (e.ctrlKey || e.altKey || e.metaKey || el.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
        const v = [...document.querySelectorAll('video')].find(v => !v.paused) || document.querySelector('video'); if (!v) return;
        const k = e.key.toLowerCase();
        if (k === 'd') v.playbackRate = Math.min(16, v.playbackRate + .25);
        else if (k === 's') v.playbackRate = Math.max(.25, v.playbackRate - .25);
        else if (k === 'r') v.playbackRate = 1; else return;
        show(v.playbackRate);
      }, true);
    })()`
  },
  {
    id: 'force-dark',
    name: 'Force Dark Mode',
    desc: 'Turns bright websites dark. Photos and videos keep their real colours.',
    icon: 'moon',
    defaultOn: false,
    match: () => true,
    css: () => `
      html { filter: invert(.9) hue-rotate(180deg) !important; background: #fff !important; }
      img, video, picture, canvas, iframe, embed, object, svg image, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }`
  },
  {
    id: 'scroll-top',
    name: 'Scroll-to-Top Button',
    desc: 'Adds a floating button to jump back to the top of long pages.',
    icon: 'up',
    defaultOn: false,
    match: () => true,
    js: () => `(() => {
      if (window.__nexioTop) return; window.__nexioTop = true;
      const b = document.createElement('button');
      b.textContent = '↑';
      b.style.cssText = 'position:fixed;right:22px;bottom:22px;z-index:2147483646;width:42px;height:42px;border-radius:50%;border:0;background:rgba(20,20,24,.85);color:#fff;font:700 18px system-ui;cursor:pointer;opacity:0;transform:translateY(12px);transition:opacity .25s,transform .25s;box-shadow:0 8px 24px rgba(0,0,0,.35)';
      b.onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
      document.documentElement.appendChild(b);
      addEventListener('scroll', () => { const on = scrollY > 900; b.style.opacity = on ? '1' : '0'; b.style.transform = on ? 'none' : 'translateY(12px)'; b.style.pointerEvents = on ? 'auto' : 'none'; }, { passive: true });
    })()`
  }
];

/** Extra CSS that follows global settings (font everywhere, custom cursor on sites). */
function settingsCss(s) {
  let css = '';
  if (s.fontOnSites && s.font) {
    css += `body, body :not(i):not([class*="icon" i]):not([class*="material" i]):not([class*="symbol" i]):not(code):not(pre):not(kbd):not(samp) { font-family: '${String(s.font).replace(/'/g, '')}', system-ui, sans-serif !important; }`;
  }
  if (s.cursorOnSites && s.cursor && /^data:image\//.test(s.cursor)) {
    css += `html, body, * { cursor: url("${s.cursor}") ${+s.cursorX || 0} ${+s.cursorY || 0}, auto !important; }`;
  }
  return css;
}

module.exports = { PLUGINS, settingsCss };
