'use strict';
// made by ur local weird furry tech dude — coded by kaffein
/* =====================================================================
   Slop — the cat in the corner. He wanders along the bottom of the page,
   naps when you stop touching the browser, dances when he feels like it,
   and now and then says something for a few seconds.

   Talk to him: click to pet, double-click to make him dance, right-click
   for the rest, or use "Slop: …" in the command palette.
   ===================================================================== */

// [file in assets/slop, frames, ms per frame]
const SLOP_POSES = {
  smoke: ['smoke.png', 1, 0],
  smug: ['smug.png', 1, 0],
  happy: ['happy.png', 1, 0],
  shy: ['shy.png', 1, 0],
  sleep: ['sleep.png', 1, 0],
  bop: ['bop.png', 3, 170],
  dance: ['dance.png', 4, 150],
  wiggle: ['wiggle.png', 15, 300],
  meow: ['meow.png', 10, 120],
  sad: ['sad.png', 19, 400],
  peek: ['peek.png', 7, 140]
};
// moods other code asks for, mapped onto the poses we have
const SLOP_MOOD_POSE = { happy: 'happy', smug: 'smug', guard: 'smug', focus: 'smoke', curious: 'shy', puzzled: 'shy', worried: 'sad', sleepy: 'sleep' };

const SLOP_REACTIONS = {
  cookie: { text: 'Cookie accepted', icon: 'cookie', pose: 'happy', priority: 1, notes: [240, 155] },
  fed: { text: 'Slop ate a saved cookie', icon: 'cookie', pose: 'happy', priority: 1, notes: [295, 175] },
  ads: { text: 'Ad or tracker blocked', icon: 'shield', pose: 'smug', priority: 2, notes: [185, 136] },
  vault: { text: 'Password vault encrypted', icon: 'lock', pose: 'smug', priority: 3, notes: [335, 450] }
};
const SLOP_FACTS = [
  ['a response marked no-cache can still be stored. the cache just has to check with the server before reusing it.', 'https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.4'],
  ['lost commits after a reset? git reflog remembers where HEAD was.', 'https://git-scm.com/docs/git-reflog'],
  ['Ctrl+U shows the page source as the server sent it. DevTools shows what scripts turned it into.', null],
  ['Furtrack lets people tag fursuit photos by character, maker and con.', 'https://www.furtrack.com/about'],
  ['Furality runs its con inside VRChat and spins up copies of the venue when it fills up.', 'https://furality.org/online-xperience']
];
const SLOP_CONS = [
  ['Midwest FurFest', 'Rosemont, Illinois', '2026-12-03', '2026-12-06', 'https://www.furfest.org/'],
  ['Anthro Northwest', 'Seattle, Washington', '2027-01-07', '2027-01-10', 'https://anthronw.com/anw9/about/index.html'],
  ['Further Confusion', 'San Jose, California', '2027-01-14', '2027-01-18', 'https://furtherconfusion.org/'],
  ['Furality Flower Festival', 'VRChat', '2027-01-22', '2027-01-24', 'https://furality.org/'],
  ['FurSquared', 'Milwaukee, Wisconsin', '2027-02-04', '2027-02-07', 'https://fursquared.com/'],
  ['Scotiacon', 'Glasgow, Scotland', '2027-02-05', '2027-02-08', 'https://www.scotiacon.org.uk/?page_id=286'],
  ['Anthrocon', 'Pittsburgh, Pennsylvania', '2027-07-01', '2027-07-04', 'https://www.anthrocon.org/'],
  ['Eurofurence', 'Hamburg, Germany', '2027-08-18', '2027-08-22', 'https://www.eurofurence.org/EF31/']
];
const SLOP_CHAT_HOSTS = [
  'chatgpt.com', 'chat.openai.com', 'claude.ai', 'chat.deepseek.com', 'gemini.google.com',
  'copilot.microsoft.com', 'www.perplexity.ai', 'perplexity.ai', 'grok.com', 'poe.com', 'chat.mistral.ai',
  'chat.qwen.ai'
];
const SLOP_CHAT_LINES = [
  'oh vibecoding again. :(',
  'you could just search the facts up yourself bruh',
  'googling one thing won’t hurt. probably.',
  'we have docs at home',
  'read the error before you paste it in. just once.'
];
// said once per dev server, at most every ten minutes
const SLOP_DEV_LINES = [
  'localhost again. did you save the file?',
  'it works on my machine. ship the machine.',
  'port 3000 is basically your home address at this point.',
  'check the console before you check stack overflow.',
  'hot reload is just reload with more confidence.'
];
const SLOP_WAKE_LINES = ['mrrp?', 'oh you’re back', '…five more minutes', 'i wasn’t asleep'];
const SLOP_PET_LINES = ['mrrp', 'meow', ':3', 'purr', 'hehe'];
// said once, the first time you open the browser with Slop turned on
const SLOP_INTRO = [
  ['hi — i’m slop, nexio’s mascot', 'happy'],
  ['i keep you safe while you browse', 'smug'],
  ['i help encrypt your traffic', 'smug'],
  ['i eat advertisement cookies — yum', 'happy'],
  ['…and i say mean stuff about you :3', 'smug']
];
const SLOP_MOODS = [
  ['smug', /\b(password|privacy|security|encryption|phishing)\b/i],
  ['worried', /\b(crash|crashes|failed|failure|lost|panic|overheating|sad|upset|heartbreak)\b/i],
  ['sleepy', /\b(sleep|sleepy|tired|nap|bedtime|insomnia|lofi)\b/i],
  ['happy', /\b(cat|cats|furry|furries|fursuit|art|game|games|meme|music)\b/i],
  ['puzzled', /\b(error|broken|bug|fix|confused)\b/i],
  ['focus', /\b(code|coding|debug|compiler|javascript|python|rust|linux|git|electron)\b/i]
];

const SLOP_SIZE = 112;              // px on screen (the sprites are drawn at 2x)
const SLOP_STEP_PX = 70;            // walking speed, px per second
const SLOP_NAP_AFTER = 2 * 60e3;    // no input for this long and he falls asleep
const SLOP_TIP_MIN = 60e3;          // tips: at most one a minute…
const SLOP_TIP_MAX = 4 * 60e3;      // …and at least one every four while you're around
const SLOP_BUBBLE_MS = 5000;
const SLOP_HOME = 150;             // px from the right edge: clear of the new tab's Customize button

const slopReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const slop = {
  el: null, x: 0, dir: -1, pose: 'smoke', busyUntil: 0, asleep: false, held: false,
  timers: {}, frame: 0, treats: 0, audio: null,
  tip: Math.floor(Math.random() * 1000), con: 0, chatLine: 0, devLine: 0, lastChat: 0, lastDev: 0
};
const slopStill = () => slopReducedMotion.matches || +S.settings.animSpeed === 0;
const slopPick = list => list[Math.floor(Math.random() * list.length)];
function slopLater(name, ms, fn) { clearTimeout(slop.timers[name]); slop.timers[name] = setTimeout(fn, ms); }
function slopClearTimers() { Object.values(slop.timers).forEach(clearTimeout); slop.timers = {}; cancelAnimationFrame(slop.frame); }

/* ------------------------------------------------------------ sound */
function nxUnlockSlopSound() {
  if (!S.settings?.slop || !S.settings.slopSound) return;
  slop.audio ||= new AudioContext();
  if (slop.audio.state === 'suspended') slop.audio.resume().catch(() => {});
}
function nxSlopWoof(notes) {
  if (!S.settings.slopSound || slop.audio?.state !== 'running') return;
  notes.forEach((pitch, i) => {
    const at = slop.audio.currentTime + i * 0.083;
    const voice = slop.audio.createOscillator();
    const gain = slop.audio.createGain();
    voice.type = 'triangle';
    voice.frequency.setValueAtTime(pitch, at);
    voice.frequency.exponentialRampToValueAtTime(pitch * .57, at + .095);
    gain.gain.setValueAtTime(.001, at);
    gain.gain.exponentialRampToValueAtTime(.08, at + .012);
    gain.gain.exponentialRampToValueAtTime(.001, at + .1);
    voice.connect(gain).connect(slop.audio.destination);
    voice.start(at);
    voice.stop(at + .11);
  });
}

/* ------------------------------------------------------------ drawing */
function slopRange() {
  const box = $('#content');
  return Math.max(0, (box ? box.clientWidth : 800) - SLOP_SIZE - 36);
}
// x is measured from the right edge, so growing x means walking left
function slopPlace() {
  if (!slop.el) return;
  slop.x = Math.max(0, Math.min(slop.x, slopRange()));
  slop.el.style.setProperty('--x', -slop.x + 'px');
  slop.el.dataset.dir = slop.dir > 0 ? 'left' : 'right';
  slop.el.dataset.side = slop.x > slopRange() / 2 ? 'left' : 'right'; // which way the speech bubble opens
}
// show a pose; `ms` = how long before he goes back to doing his own thing (0 = stay)
function slopPose(pose, ms = 0, loops = true) {
  const p = SLOP_POSES[pose];
  if (!p || !slop.el) return;
  const [file, frames, frameMs] = p;
  slop.pose = pose;
  const sprite = $('.slop-sprite', slop.el);
  sprite.classList.remove('anim');
  sprite.style.backgroundImage = `url('assets/slop/${file}')`;
  sprite.style.backgroundSize = `${frames * 100}% 100%`;
  sprite.style.backgroundPosition = '0 0';
  sprite.style.setProperty('--steps', frames);
  sprite.style.setProperty('--loop', `${frames * frameMs}ms`);
  sprite.style.setProperty('--count', loops ? 'infinite' : '1');
  if (frames > 1 && !slopStill()) { void sprite.offsetWidth; sprite.classList.add('anim'); }
  slop.el.dataset.pose = pose;
  slop.busyUntil = ms ? Date.now() + ms : 0;
  clearTimeout(slop.timers.pose);
  if (ms) slopLater('pose', ms, () => { if (!slop.asleep) slopRest(); });
}
function slopRest() { slopPose(Math.random() < .75 ? 'smoke' : 'smug'); }

/* ------------------------------------------------------------ talking */
function nxSlopSay(text, source, ms = SLOP_BUBBLE_MS) {
  if (!slop.el) return;
  const b = $('.slop-bubble', slop.el);
  $('span', b).textContent = text;
  const link = $('a', b);
  link.hidden = !source;
  link.onclick = source ? e => { e.preventDefault(); createTab(source, { afterActive: true }); } : null;
  b.hidden = false;
  b.classList.remove('out');
  $('.slop-status', slop.el).textContent = text;
  const hide = () => {
    if (b.matches(':hover')) return slopLater('bubble', 1500, hide); // let people finish reading
    b.classList.add('out');
    slopLater('bubble', dur(220) + 20, () => { b.hidden = true; });
  };
  slopLater('bubble', ms, hide);
}
function nxSlopUpcomingCons(now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return SLOP_CONS.filter(([, , , end]) => Date.parse(end) >= today);
}
function slopNextTip() {
  const n = slop.tip++;
  const cons = nxSlopUpcomingCons();
  if (n % 5 === 4 && cons.length) {
    const [name, place, start, end, source] = cons[slop.con++ % cons.length];
    const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
    return [`${name}: ${dates.formatRange(new Date(start), new Date(end))}, ${place}`, source];
  }
  const dev = typeof NX_DEV_TIPS !== 'undefined' ? NX_DEV_TIPS.map(t => [t, null]) : [];
  const pool = [...SLOP_FACTS, ...dev];
  return pool[n % pool.length];
}
function slopScheduleTip() {
  if (!S.settings.slopFacts) return clearTimeout(slop.timers.tip);
  slopLater('tip', SLOP_TIP_MIN + Math.random() * (SLOP_TIP_MAX - SLOP_TIP_MIN), () => {
    const quiet = !slop.el || document.hidden || slop.asleep || active?.incognito || active?.google || $('.dev-egg[open]') || !$('.slop-bubble', slop.el).hidden;
    if (!quiet) {
      nxSlopSay(...slopNextTip());
      if (Date.now() > slop.busyUntil) { cancelAnimationFrame(slop.frame); slopPose('smug', SLOP_BUBBLE_MS); }
    }
    if (slop.el) slopScheduleTip();
  });
}

/* ------------------------------------------------------------ moving around */
function slopWalkTo(target, then) {
  cancelAnimationFrame(slop.frame);
  target = Math.max(0, Math.min(target, slopRange()));
  const done = () => { slop.busyUntil = 0; then ? then() : slopRest(); };
  if (Math.abs(target - slop.x) < 8) return done();
  slop.dir = target > slop.x ? 1 : -1;
  if (slopStill()) { slop.x = target; slopPlace(); return done(); }
  slopPose('bop');
  slop.busyUntil = Infinity;
  const from = slop.x;
  const span = target - from;
  const ms = Math.max(440, Math.min(1300, Math.abs(span) * 3.6));
  // easeOutBack: he springs a touch past the spot, then settles back — bouncy, not linear
  const back = p => { const c1 = 1.70158, c3 = c1 + 1, q = p - 1; return 1 + c3 * q * q * q + c1 * q * q; };
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / ms);
    slop.x = from + span * back(p);
    slopPlace();
    if (p < 1 && slop.el) slop.frame = requestAnimationFrame(step);
    else { slop.x = target; slopPlace(); done(); }
  };
  slop.frame = requestAnimationFrame(step);
}
function slopWander() {
  slopLater('wander', 7000 + Math.random() * 11000, () => {
    if (slop.el && !slop.asleep && !document.hidden && Date.now() > slop.busyUntil) {
      const roll = Math.random();
      if (roll < .42) slopWalkTo(slop.x + (Math.random() < .5 ? -1 : 1) * (80 + Math.random() * 260));
      else if (roll < .52) slopPose('bop', 2400);
      else if (roll < .57) slopPose('dance', 4000);
      else if (roll < .62) slopPose('wiggle', 4500);
      else if (roll < .69) slopPose('shy', 3000);
      else if (roll < .73) slopPose('peek', 2900);
      else if (roll < .80) slopPose('happy', 2500);
      else slopRest();
    }
    if (slop.el) slopWander();
  });
}

/* ------------------------------------------------------------ naps */
function slopNap() {
  if (!slop.el || slop.asleep) return;
  cancelAnimationFrame(slop.frame);
  slop.asleep = true;
  slop.el.dataset.asleep = '';
  slopPose('sleep');
  $('.slop-bubble', slop.el).hidden = true;
}
function slopWake(quietly) {
  if (!slop.asleep) return;
  slop.asleep = false;
  slop.held = false;
  delete slop.el.dataset.asleep;
  slopPose('meow', 1200, false);
  if (!quietly && Math.random() < .5) nxSlopSay(slopPick(SLOP_WAKE_LINES), null, 2500);
}
function slopNoticeInput() {
  if (!slop.el) return;
  if (slop.asleep && !slop.held) slopWake();
  slopLater('nap', SLOP_NAP_AFTER, slopNap);
}
['pointerdown', 'keydown', 'wheel'].forEach(ev => document.addEventListener(ev, slopNoticeInput, { passive: true, capture: true }));
let slopMoveSeen = 0;
document.addEventListener('pointermove', () => { const n = Date.now(); if (n - slopMoveSeen > 1000) { slopMoveSeen = n; slopNoticeInput(); } }, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (!slop.el) return;
  if (document.hidden) cancelAnimationFrame(slop.frame);
  else { if (!slop.asleep) slopPose('peek', 2900, false); nxSlopMaybeIntro(); }
});
document.addEventListener('pointerdown', nxUnlockSlopSound, { passive: true });

/* ------------------------------------------------------------ things you can ask him to do */
function nxSlopDance() {
  if (!slop.el) return;
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  slopPose(Math.random() < .5 ? 'dance' : 'wiggle', 4500);
  nxSlopWoof([330, 392, 494]);
}
function nxSlopPet() {
  if (!slop.el) return;
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  if (slop.treats) { slop.treats--; return nxReactSlop('fed'); }
  slopPose('meow', 1200, false);
  nxSlopSay(slopPick(SLOP_PET_LINES), null, 1800);
  const heart = document.createElement('i');
  heart.className = 'slop-heart';
  slop.el.append(heart);
  setTimeout(() => heart.remove(), 1200);
}
function nxSlopCommand(what) {
  if (!slop.el) return toast('Turn on Slop in Settings → Appearance first');
  const run = {
    dance: nxSlopDance,
    pet: nxSlopPet,
    treat: () => {
      slopWake(true);
      cancelAnimationFrame(slop.frame);
      nxReactSlop('treat');
      slopPose('happy', 1800);
      nxSlopSay(slop.treats > 1 ? `treats! ${slop.treats} saved` : 'a treat! :3', null, 1800);
      nxSlopWoof([392, 523]);
    },
    nap: () => { slopNap(); slop.held = true; },
    wake: () => slopWake(),
    sit: () => { slopWake(true); cancelAnimationFrame(slop.frame); slopPose('smoke', 20000); },
    come: () => { slopWake(true); slopWalkTo(SLOP_HOME, () => slopPose('happy', 2500)); }
  }[what];
  if (run) run();
}
function slopMenu(e) {
  e.preventDefault();
  showMenu(null, [
    { icon: 'music', label: 'Dance', run: () => nxSlopCommand('dance') },
    { icon: 'smile', label: 'Pet', run: () => nxSlopCommand('pet') },
    { icon: 'cookie', label: slop.treats ? `Give a treat (${slop.treats} saved)` : 'Give a treat', run: () => nxSlopCommand('treat') },
    { icon: 'pin', label: 'Come here', run: () => nxSlopCommand('come') },
    slop.asleep ? { icon: 'sun', label: 'Wake up', run: () => nxSlopCommand('wake') } : { icon: 'moon', label: 'Take a nap', run: () => nxSlopCommand('nap') },
    { icon: 'pin', label: 'Sit still', run: () => nxSlopCommand('sit') },
    '-',
    { icon: 'settings', label: 'Slop settings', run: () => openPage('settings', 'appearance') }
  ], { at: { x: e.clientX, y: e.clientY } });
}

/* ------------------------------------------------------------ first-run intro */
// A short one-time tutorial the first time the browser opens with Slop turned on.
function nxSlopIntro() {
  if (!slop.el) return;
  slopClearTimers();
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  const run = i => {
    if (!slop.el) return;
    if (i >= SLOP_INTRO.length) {           // done — hand back to his usual behaviour
      slop.busyUntil = 0; slopRest(); slopWander(); slopScheduleTip(); slopNoticeInput();
      return;
    }
    const [line, pose] = SLOP_INTRO[i];
    slop.busyUntil = Date.now() + 3200;     // keep wander/tips from barging in
    slopPose(pose, 0);
    nxSlopSay(line, null, 2800);
    nxSlopWoof(i % 2 ? [392, 523] : [330, 440]);
    slopLater('intro', 3000, () => run(i + 1));
  };
  slop.busyUntil = Infinity;
  slopWalkTo(SLOP_HOME, () => run(0));       // springs into the middle, then talks
}
function nxSlopMaybeIntro() {
  if (!slop.el || !S.settings?.slop || S.settings.slopIntroSeen) return;
  if ($('#onb') || document.hidden) return;  // not during setup / when hidden — retried later
  S.settings.slopIntroSeen = true;
  saveSettings();
  slopLater('introStart', 800, () => { if (slop.el && !$('#onb')) nxSlopIntro(); });
}

/* ------------------------------------------------------------ the pet itself */
function nxSyncSlop() {
  if (!S.settings?.slop) {
    slopClearTimers();
    slop.el?.remove();
    slop.el = null;
    slop.treats = 0;
    slop.asleep = false;
    return;
  }
  if (!slop.el) {
    const el = document.createElement('div');
    el.id = 'slop';
    el.style.setProperty('--size', SLOP_SIZE + 'px');
    el.innerHTML = `<div class="slop-bubble" hidden><span></span> <a href="#" hidden>source</a></div>
      <span class="slop-action" aria-hidden="true"></span><span class="slop-zzz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>
      <button type="button" class="slop-pet" title="Slop: click to pet, double-click to dance, right-click for more" aria-label="Slop. Press Enter to pet him. Open the context menu for more.">
        <span class="slop-sprite"></span>
      </button>
      <span class="slop-status" role="status"></span>`;
    const pet = $('.slop-pet', el);
    let clickTimer;
    pet.onclick = e => {
      nxUnlockSlopSound();
      clearTimeout(clickTimer);
      if (e.detail > 1) return; // second click of a double-click
      clickTimer = setTimeout(nxSlopPet, e.detail ? 260 : 0);
    };
    pet.ondblclick = () => { clearTimeout(clickTimer); nxSlopDance(); };
    pet.oncontextmenu = slopMenu;
    $('#content').append(el);
    slop.el = el;
    el.classList.add('slop-enter');
    setTimeout(() => el.classList.remove('slop-enter'), 650);
    slop.x = SLOP_HOME;
    slopPlace();
    slopRest();
    slopWander();
    slopNoticeInput();
  }
  slopScheduleTip();
  nxSlopMaybeIntro();
}
addEventListener('resize', slopPlace);

/* ------------------------------------------------------------ reacting to the browser */
function nxReactSlop(kind) {
  if (!slop.el) return;
  if (kind === 'treat') { slop.treats = Math.min(12, slop.treats + 1); return; }
  const reaction = Object.hasOwn(SLOP_REACTIONS, kind) && SLOP_REACTIONS[kind];
  if (!reaction || document.hidden) return;
  if (slop.asleep && kind !== 'fed') return; // ads get blocked all day; don't wake him up for it
  const current = slop.el.dataset.reaction;
  if (kind !== 'fed' && current && SLOP_REACTIONS[current].priority >= reaction.priority) return;
  $('.slop-action', slop.el).innerHTML = icon(reaction.icon);
  $('.slop-status', slop.el).textContent = reaction.text;
  slop.el.dataset.reaction = kind;
  if (Date.now() > slop.busyUntil || kind === 'fed') { cancelAnimationFrame(slop.frame); slopPose(reaction.pose, 1600); }
  nxSlopWoof(reaction.notes);
  slopLater('reaction', 1550, () => { if (slop.el) delete slop.el.dataset.reaction; });
}
// other modules use this to show a mood for a while
function nxSlopMood(_pet, mood, ms = 5000) {
  if (!slop.el || slop.asleep) return;
  cancelAnimationFrame(slop.frame);
  slopPose(SLOP_MOOD_POSE[mood] || 'shy', ms);
}
function nxSlopSearch(query, resolved) {
  if (!slop.el || !query.trim() || active?.incognito || active?.google) return;
  const searchPrefix = (ENGINES[S.settings.searchEngine] || ENGINES.google).url.split('%s')[0];
  if (resolved && (!resolved.startsWith(searchPrefix) || /^\w+:\/\//.test(query))) return;
  nxSlopMood(null, SLOP_MOODS.find(([, pattern]) => pattern.test(query))?.[0] || 'curious', 5000);
}
function nxSlopNoticeAi(tab) {
  if (!slop.el || !tab || tab.internal || tab.incognito || tab.google || document.hidden) return;
  const url = URL.parse(tab.url);
  if (url && nxSlopNoticeDev(tab, url)) return;
  if (url?.protocol !== 'https:' || !SLOP_CHAT_HOSTS.includes(url.hostname)) return;
  if (tab.slopChatHost === url.hostname || Date.now() - slop.lastChat < 30_000) return;
  tab.slopChatHost = url.hostname;
  slop.lastChat = Date.now();
  nxSlopSay(SLOP_CHAT_LINES[slop.chatLine++ % SLOP_CHAT_LINES.length]);
  nxSlopMood(null, 'smug', 5000);
}
function nxSlopNoticeDev(tab, url) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) && !url.hostname.endsWith('.localhost')) return false;
  if (tab.slopDevHost === url.host || Date.now() - slop.lastDev < 10 * 60_000) return true;
  tab.slopDevHost = url.host;
  slop.lastDev = Date.now();
  nxSlopSay(SLOP_DEV_LINES[slop.devLine++ % SLOP_DEV_LINES.length]);
  nxSlopMood(null, 'focus', 6000);
  return true;
}

api.on('slop:reaction', nxReactSlop);
slopReducedMotion.addEventListener('change', () => { if (slop.el) slopPose(slop.pose); });

/* ------------------------------------------------------------ command palette */
const nxPaletteSlop = paletteCommands;
paletteCommands = function () {
  const list = nxPaletteSlop();
  if (!slop.el) return list;
  const c = (label, ic, what) => ({ label, ico: icon(ic), k: '', run: () => nxSlopCommand(what) });
  return [...list, c('Slop: dance', 'music', 'dance'), c('Slop: pet', 'smile', 'pet'),
    c('Slop: give a treat', 'cookie', 'treat'),
    slop.asleep ? c('Slop: wake up', 'sun', 'wake') : c('Slop: take a nap', 'moon', 'nap'),
    c('Slop: come here', 'pin', 'come'), c('Slop: sit still', 'pin', 'sit')];
};
