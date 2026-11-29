'use strict';
// made by ur local weird furry tech dude — coded by kaffein

const SLOP_REACTIONS = {
  cookie: { text: 'Cookie accepted', icon: 'cookie', mood: 'happy', priority: 1, notes: [240, 155] },
  fed: { text: 'Slop ate a saved cookie', icon: 'cookie', mood: 'happy', priority: 1, notes: [295, 175] },
  ads: { text: 'Ad or tracker blocked', icon: 'shield', mood: 'guard', priority: 2, notes: [185, 136] },
  vault: { text: 'Password vault encrypted', icon: 'lock', mood: 'guard', priority: 3, notes: [335, 450] }
};
const SLOP_FACTS = [
  ['A response marked no-cache can still be stored. The cache has to check with the origin before reusing it.', 'https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.4'],
  ['Furtrack lets the furry community tag fursuit photos by character, maker, and event, making it easier to find photos after a convention.', 'https://www.furtrack.com/about'],
  ['Git tip: check git reflog after a reset. It records which commits your local branches and HEAD pointed to recently.', 'https://git-scm.com/docs/git-reflog'],
  ['Furality’s convention portal spins up VRChat world instances as needed, so attendees can join copies of the same event space.', 'https://furality.org/online-xperience'],
  ['In Nexio, Ctrl+U opens the original page source. Open DevTools to inspect the DOM after scripts have changed it.', null]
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
const SLOP_MOODS = [
  ['guard', /\b(password|privacy|security|encryption|phishing)\b/i],
  ['worried', /\b(crash|crashes|failed|failure|lost|panic|overheating|sad|upset|heartbreak)\b/i],
  ['sleepy', /\b(sleep|sleepy|tired|nap|bedtime|insomnia|lofi)\b/i],
  ['happy', /\b(cat|cats|furry|furries|fursuit|art|game|games|meme|music)\b/i],
  ['puzzled', /\b(error|broken|bug|fix|confused)\b/i],
  ['focus', /\b(code|coding|debug|compiler|javascript|python|rust|linux|git|electron)\b/i]
];
// Cell order follows the atlas, left to right and top to bottom.
const SLOP_FACES = {
  happy: [0, 'sparkle', 'Happy'],
  focus: [1, 'code', 'Focused'],
  guard: [1, 'shield', 'Protective'],
  puzzled: [2, 'alert', 'Puzzled'],
  curious: [2, 'search', 'Curious'],
  worried: [3, 'alert', 'Worried'],
  smug: [4, 'sparkle', 'Smug'],
  sleepy: [5, 'moon', 'Sleepy']
};
const SLOP_CLIPS = {
  dance: ['slop-dance.gif', 4500], // Tenor 15992681657292179450
  meow: ['slop-meow.gif', 1200], // Tenor 6310690632168156700
  sad: ['slop-sad.gif', 3900] // Tenor 17755790516298839875
};
const slopReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let slopRest, slopMoodTimer, slopClipTimer, slopFactTimer, slopAudio;
let slopMoodPriority = 0;
let slopTreats = 0;
let slopFact = Math.floor(Math.random() * SLOP_FACTS.length);
let slopCon = 0;
let slopChatLine = 0;
let slopLastChat = 0;
let slopDevLine = 0;
let slopLastDev = 0;

function nxStopSlopClip(pet) {
  clearTimeout(slopClipTimer);
  delete pet.dataset.clip;
  $('.slop-clip', pet).replaceChildren();
}

function nxPlaySlopClip(pet, clip) {
  if (slopReducedMotion.matches || +S.settings.animSpeed === 0) return;
  const [file, duration] = SLOP_CLIPS[clip];
  nxStopSlopClip(pet);
  const image = new Image();
  image.alt = '';
  image.addEventListener('load', () => {
    if (!image.isConnected) return;
    pet.dataset.clip = clip;
    slopClipTimer = setTimeout(() => nxStopSlopClip(pet), duration);
  }, { once: true });
  $('.slop-clip', pet).append(image);
  image.src = 'assets/dev/' + file;
}

slopReducedMotion.addEventListener('change', () => {
  const pet = $('#slop');
  if (pet && slopReducedMotion.matches) nxStopSlopClip(pet);
});

function nxUnlockSlopSound() {
  if (!S.settings?.slop || !S.settings.slopSound) return;
  slopAudio ||= new AudioContext();
  if (slopAudio.state === 'suspended') slopAudio.resume().catch(() => {});
}
document.addEventListener('pointerdown', nxUnlockSlopSound, { passive: true });

function nxSlopWoof(notes) {
  if (!S.settings.slopSound || slopAudio?.state !== 'running') return;
  notes.forEach((pitch, i) => {
    const at = slopAudio.currentTime + i * 0.083;
    const voice = slopAudio.createOscillator();
    const gain = slopAudio.createGain();
    voice.type = 'triangle';
    voice.frequency.setValueAtTime(pitch, at);
    voice.frequency.exponentialRampToValueAtTime(pitch * .57, at + .095);
    gain.gain.setValueAtTime(.001, at);
    gain.gain.exponentialRampToValueAtTime(.08, at + .012);
    gain.gain.exponentialRampToValueAtTime(.001, at + .1);
    voice.connect(gain).connect(slopAudio.destination);
    voice.start(at);
    voice.stop(at + .11);
  });
}

function nxSlopFeedButton() {
  const feed = $('#slop-feed');
  if (!feed) return;
  feed.disabled = !slopTreats;
  feed.textContent = slopTreats ? `Feed Slop (${slopTreats})` : 'No cookies saved';
}

function nxSlopOpenCard(pet) {
  const card = $('.slop-card', pet);
  card.hidden = !card.hidden;
  $('.slop-pet', pet).setAttribute('aria-expanded', String(!card.hidden));
  if (!card.hidden) nxSlopFeedButton();
}

function nxSlopSay(text, source) {
  const pet = $('#slop');
  if (!pet) return;
  if ($('.slop-card', pet).hidden) nxSlopOpenCard(pet);
  $('.slop-fact', pet).textContent = text;
  const link = $('.slop-fact-link', pet);
  link.hidden = !source;
  link.onclick = source ? () => createTab(source, { afterActive: true }) : null;
}

function nxSlopTellFact() {
  nxSlopSay(...SLOP_FACTS[slopFact++ % SLOP_FACTS.length]);
}

function nxSlopUpcomingCons(now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return SLOP_CONS.filter(([, , , end]) => Date.parse(end) >= today);
}

function nxSlopTellCon() {
  const upcoming = nxSlopUpcomingCons();
  if (!upcoming.length) return nxSlopSay('that’s it for the conventions on my list.');
  const [name, place, start, end, source] = upcoming[slopCon++ % upcoming.length];
  const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
  nxSlopSay(`${name} · ${dates.formatRange(new Date(start), new Date(end))} · ${place}`, source);
  const pet = $('#slop');
  if (pet) nxSlopMood(pet, 'happy');
}

function nxSlopNoticeAi(tab) {
  const pet = $('#slop');
  if (!pet || !tab || tab.internal || tab.incognito || tab.google || document.hidden) return;
  const url = URL.parse(tab.url);
  if (url && nxSlopNoticeDev(pet, tab, url)) return;
  if (url?.protocol !== 'https:' || !SLOP_CHAT_HOSTS.includes(url.hostname)) return;
  if (tab.slopChatHost === url.hostname || Date.now() - slopLastChat < 30_000) return;
  tab.slopChatHost = url.hostname;
  slopLastChat = Date.now();
  nxSlopSay(SLOP_CHAT_LINES[slopChatLine++ % SLOP_CHAT_LINES.length]);
  nxSlopMood(pet, 'smug', 5000, 3);
}

function nxSlopNoticeDev(pet, tab, url) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) && !url.hostname.endsWith('.localhost')) return false;
  if (tab.slopDevHost === url.host || Date.now() - slopLastDev < 10 * 60_000) return true;
  tab.slopDevHost = url.host;
  slopLastDev = Date.now();
  nxSlopSay(SLOP_DEV_LINES[slopDevLine++ % SLOP_DEV_LINES.length]);
  nxSlopMood(pet, 'focus', 6000, 2);
  return true;
}

function nxSyncSlop() {
  const pet = $('#slop');
  if (!S.settings?.slop) {
    clearTimeout(slopRest);
    clearTimeout(slopMoodTimer);
    clearTimeout(slopClipTimer);
    clearInterval(slopFactTimer);
    slopFactTimer = null;
    slopMoodPriority = 0;
    slopTreats = 0;
    pet?.remove();
    return;
  }
  if (pet && +S.settings.animSpeed === 0) nxStopSlopClip(pet);
  if (!pet) {
    const el = document.createElement('div');
    el.id = 'slop';
    el.innerHTML = `<div class="slop-card" hidden>
      <div class="slop-card-head"><button type="button" class="dev-egg-icon dev-egg-trigger" aria-label="Slop portrait">Slop</button><button type="button" class="icon-btn slop-close" aria-label="Close">${icon('x')}</button></div>
      <p class="slop-fact" aria-live="polite">Clear site cookies or block a cross-site cookie request to save a treat.</p>
      <div class="slop-buttons"><button type="button" id="slop-feed" class="btn sm"></button><button type="button" class="btn sm slop-dance">Dance</button><button type="button" class="btn sm slop-next">Next fact</button><button type="button" class="btn sm slop-con">Cons</button><button type="button" class="btn sm slop-fact-link" hidden>Source</button></div>
    </div><span class="slop-mood" aria-hidden="true"></span><span class="slop-action" aria-hidden="true"></span>
    <button type="button" class="slop-pet" title="Slop" aria-label="Slop" aria-expanded="false">
      <span class="slop-sprite"><img class="slop-idle" src="assets/dev/slop.png" alt=""><span class="slop-face" aria-hidden="true"></span><span class="slop-clip" aria-hidden="true"></span></span>
    </button>
    <span class="slop-status" role="status"></span>`;
    nxBindDevEgg($('.dev-egg-icon', el), 'tasks-cutout.png', 'Cat illustration');
    $('.slop-pet', el).onclick = () => {
      nxUnlockSlopSound();
      nxSlopOpenCard(el);
      nxPlaySlopClip(el, 'meow');
    };
    $('.slop-close', el).onclick = () => nxSlopOpenCard(el);
    $('.slop-dance', el).onclick = () => { nxSlopMood(el, 'happy', 4500, 3); nxPlaySlopClip(el, 'dance'); };
    $('.slop-next', el).onclick = nxSlopTellFact;
    $('.slop-con', el).onclick = nxSlopTellCon;
    $('#slop-feed', el).onclick = () => {
      if (!slopTreats) return;
      slopTreats--;
      nxSlopFeedButton();
      nxReactSlop('fed');
    };
    $('#content').append(el);
  }
  if (S.settings.slopFacts && !slopFactTimer) {
    slopFactTimer = setInterval(() => {
      if (document.hidden || active?.incognito || active?.google || $('.dev-egg[open]')) return;
      if (slopFact % 3 === 2 && nxSlopUpcomingCons().length) {
        slopFact++;
        nxSlopTellCon();
      } else nxSlopTellFact();
    }, 8 * 60 * 1000);
  } else if (!S.settings.slopFacts && slopFactTimer) {
    clearInterval(slopFactTimer);
    slopFactTimer = null;
  }
}

function nxReactSlop(kind) {
  const pet = $('#slop');
  if (kind === 'treat' && pet) {
    slopTreats = Math.min(12, slopTreats + 1);
    nxSlopFeedButton();
    return;
  }
  const reaction = Object.hasOwn(SLOP_REACTIONS, kind) && SLOP_REACTIONS[kind];
  if (!pet || !reaction || document.hidden) return;
  const current = pet.dataset.reaction;
  if (kind !== 'fed' && current && SLOP_REACTIONS[current].priority >= reaction.priority) return;
  clearTimeout(slopRest);
  $('.slop-action', pet).innerHTML = icon(reaction.icon);
  $('.slop-status', pet).textContent = reaction.text;
  pet.dataset.reaction = kind;
  nxSlopMood(pet, reaction.mood, 1550, kind === 'fed' ? 3 : 1);
  if (kind === 'fed') nxPlaySlopClip(pet, 'dance');
  nxSlopWoof(reaction.notes);
  slopRest = setTimeout(() => {
    delete pet.dataset.reaction;
    $('.slop-status', pet).textContent = '';
  }, 1550);
}

function nxSlopMood(pet, mood, duration = 5000, priority = 1) {
  if (priority < slopMoodPriority) return;
  const [cell, glyph, label] = SLOP_FACES[mood];
  const button = $('.slop-pet', pet);
  slopMoodPriority = priority;
  clearTimeout(slopMoodTimer);
  $('.slop-mood', pet).innerHTML = icon(glyph);
  $('.slop-face', pet).style.backgroundPosition = `${cell % 3 * 50}% ${Math.floor(cell / 3) * 100}%`;
  pet.dataset.mood = mood;
  button.title = `Slop · ${label}`;
  button.setAttribute('aria-label', button.title);
  slopMoodTimer = setTimeout(() => {
    slopMoodPriority = 0;
    delete pet.dataset.mood;
    button.title = 'Slop';
    button.setAttribute('aria-label', 'Slop');
  }, duration);
}

function nxSlopSearch(query, resolved) {
  const pet = $('#slop');
  if (!pet || !query.trim() || active?.incognito || active?.google) return;
  const searchPrefix = (ENGINES[S.settings.searchEngine] || ENGINES.google).url.split('%s')[0];
  if (resolved && (!resolved.startsWith(searchPrefix) || /^\w+:\/\//.test(query))) return;
  const mood = SLOP_MOODS.find(([, pattern]) => pattern.test(query))?.[0] || 'curious';
  nxSlopMood(pet, mood, 5000, 3);
  if (mood === 'worried') nxPlaySlopClip(pet, 'sad');
  else nxStopSlopClip(pet);
}

api.on('slop:reaction', nxReactSlop);
