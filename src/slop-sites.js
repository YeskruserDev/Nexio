'use strict';
// made by ur local weird furry tech dude — coded by kaffein
/* =====================================================================
   Sites slop has opinions about. Loaded as a plain script before slop.js;
   tests load it with require().

   First match wins, so narrower hosts (music.youtube.com) come before
   broader ones (youtube.com).

   hosts: the site and its subdomains. patterns: tested against the hostname.
   pose: what he does while he says it. Each kind speaks at most once per
   tab and once every `every` minutes, so a long YouTube night doesn't turn
   into a lecture.
   ===================================================================== */
const SLOP_SITES = [
  {
    id: 'ai', pose: 'deadpan', every: 0.5, https: true,
    hosts: ['chatgpt.com', 'chat.openai.com', 'claude.ai', 'chat.deepseek.com', 'gemini.google.com', 'copilot.microsoft.com',
      'perplexity.ai', 'grok.com', 'poe.com', 'chat.mistral.ai', 'chat.qwen.ai'],
    lines: ['oh vibecoding again. :(', 'you could just search the facts up yourself bruh', 'googling one thing won’t hurt. probably.',
      'we have docs at home', 'read the error before you paste it in. just once.']
  },
  {
    id: 'music', pose: 'wiggle', every: 25,
    hosts: ['open.spotify.com', 'music.youtube.com', 'soundcloud.com', 'bandcamp.com', 'music.apple.com', 'tidal.com', 'deezer.com'],
    lines: ['ooh, music', 'turn it up', 'i have opinions about your playlist. good ones. mostly.']
  },
  {
    id: 'video', pose: 'stare', every: 20,
    hosts: ['youtube.com', 'twitch.tv', 'netflix.com', 'disneyplus.com', 'primevideo.com', 'crunchyroll.com', 'max.com', 'hulu.com', 'kick.com'],
    lines: ['one video. then back to work. right?', 'add it to watch later. you won’t.', 'can i watch too', 'it’s 3am somewhere. keep going.']
  },
  {
    id: 'social', pose: 'unsure', every: 20,
    hosts: ['x.com', 'twitter.com', 'reddit.com', 'instagram.com', 'tiktok.com', 'facebook.com', 'threads.net', 'bsky.app', 'tumblr.com'],
    lines: ['doomscroll speedrun any%', 'touch grass. i’ll wait here.', 'the algorithm misses you too', 'five more minutes, huh']
  },
  {
    id: 'furry', pose: 'hellyeah', every: 30,
    hosts: ['furaffinity.net', 'furtrack.com', 'barq.app', 'furality.org', 'wikifur.com', 'furrynetwork.com', 'furry.engineer', 'weasyl.com', 'inkbunny.net'],
    lines: ['oh hey, my people :3', 'show me the art', 'i would look great in a fursuit. just saying.']
  },
  {
    id: 'code', pose: 'laptop', every: 30,
    hosts: ['github.com', 'gitlab.com', 'codeberg.org', 'stackoverflow.com', 'developer.mozilla.org', 'npmjs.com', 'docs.python.org', 'crates.io', 'learn.microsoft.com'],
    lines: ['reading the docs? proud of you.', 'stack overflow: where questions go to be closed as duplicate.', 'star the repo. it costs nothing.',
      'i read the readme so you don’t have to. it says “todo”.']
  },
  {
    id: 'games', pose: 'goggles', every: 30,
    hosts: ['store.steampowered.com', 'steamcommunity.com', 'roblox.com', 'itch.io', 'epicgames.com', 'gog.com', 'minecraft.net'],
    lines: ['games? count me in', 'one more round. then sleep.', 'the backlog is not a to-do list, it’s a lifestyle']
  },
  {
    id: 'shopping', pose: 'concerned', every: 30,
    hosts: ['amazon.com', 'amazon.de', 'amazon.co.uk', 'amazon.fr', 'amazon.nl', 'ebay.com', 'aliexpress.com', 'temu.com', 'shein.com', 'etsy.com', 'bol.com'],
    patterns: [/(^|\.)amazon\.[a-z.]+$/, /(^|\.)ebay\.[a-z.]+$/],
    lines: ['do you NEED it though', 'add to cart, close tab, feel rich', 'buy me cookies instead']
  },
  {
    id: 'mail', pose: 'nervous', every: 45,
    hosts: ['mail.google.com', 'outlook.live.com', 'outlook.office.com', 'mail.proton.me', 'mail.yahoo.com', 'tuta.com'],
    lines: ['inbox zero is a myth', 'just mark it all as read. i won’t tell.', 'don’t click links in weird emails. i mean it.']
  },
  {
    id: 'money', pose: 'shy', every: 45,
    hosts: ['paypal.com', 'wise.com', 'revolut.com', 'bunq.com', 'ing.nl', 'ing.com', 'chase.com', 'bankofamerica.com', 'monzo.com'],
    patterns: [/(^|\.)[a-z0-9-]*bank[a-z0-9-]*\.[a-z.]+$/],
    lines: ['money stuff. i’ll look away.', 'check the address bar before you log in. you’re fine, it’s https.']
  },
  {
    id: 'wiki', pose: 'huh', every: 30,
    hosts: ['wikipedia.org', 'wiktionary.org', 'fandom.com'],
    lines: ['wikipedia rabbit hole? see you in three hours.', 'click the first link. then the next one. you know the game.']
  },
  {
    id: 'news', pose: 'sorry', every: 45,
    hosts: ['bbc.com', 'bbc.co.uk', 'cnn.com', 'nytimes.com', 'theguardian.com', 'reuters.com', 'apnews.com', 'nos.nl', 'news.ycombinator.com'],
    lines: ['the news again. deep breaths.', 'read past the headline, okay?']
  },
  {
    id: 'cookies', pose: 'blep', every: 60,
    hosts: ['cookieclicker.com', 'orteil.dashnet.org', 'allrecipes.com', 'bbcgoodfood.com'],
    patterns: [/cookie/],
    lines: ['COOKIES', 'is this a cookie website. please say yes.', 'i can smell them through the screen']
  }
];

/** The SLOP_SITES entry for a hostname, or null. */
function slopSiteFor(hostname, protocol = 'https:') {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  if (!host) return null;
  return SLOP_SITES.find(site => (!site.https || protocol === 'https:') &&
    (site.hosts.some(h => host === h || host.endsWith('.' + h)) || (site.patterns || []).some(re => re.test(host)))) || null;
}

if (typeof module !== 'undefined') module.exports = { SLOP_SITES, slopSiteFor };
