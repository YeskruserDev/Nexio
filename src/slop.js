'use strict';
// made by ur local weird furry tech dude — coded by kaffein

const SLOP_REACTIONS = {
  cookie: { text: 'Cookie accepted', icon: 'cookie', priority: 1, notes: [240, 155] },
  fed: { text: 'Slop ate a saved cookie', icon: 'cookie', priority: 1, notes: [295, 175] },
  ads: { text: 'Ad or tracker blocked', icon: 'shield', priority: 2, notes: [185, 136] },
  vault: { text: 'Password vault encrypted', icon: 'lock', priority: 3, notes: [335, 450] }
};
const SLOP_FACTS = [
  ['A response marked no-cache can still be stored. The cache has to check with the origin before reusing it.', 'https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.4'],
  ['Furtrack lets the furry community tag fursuit photos by character, maker, and event, making it easier to find photos after a convention.', 'https://www.furtrack.com/about'],
  ['Git tip: check git reflog after a reset. It records which commits your local branches and HEAD pointed to recently.', 'https://git-scm.com/docs/git-reflog'],
  ['Furality’s convention portal spins up VRChat world instances as needed, so attendees can join copies of the same event space.', 'https://furality.org/online-xperience'],
  ['In Nexio, Ctrl+U opens the original page source. Open DevTools to inspect the DOM after scripts have changed it.', null]
];
const SLOP_MOODS = [
  ['guard', /\b(password|privacy|security|encryption|phishing)\b/i, 'shield', 'Protective'],
  ['happy', /\b(cat|cats|furry|furries|fursuit|art|game|games|meme|music)\b/i, 'sparkle', 'Happy'],
  ['puzzled', /\b(error|crash|broken|bug|failed|fix)\b/i, 'alert', 'Puzzled'],
  ['focus', /\b(code|coding|debug|compiler|javascript|python|rust|linux|git|electron)\b/i, 'code', 'Focused']
];
let slopRest, slopMoodTimer, slopFactTimer, slopAudio;
let slopTreats = 0;
let slopFact = Math.floor(Math.random() * SLOP_FACTS.length);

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

function nxSlopTellFact() {
  const pet = $('#slop');
  if (!pet) return;
  if ($('.slop-card', pet).hidden) nxSlopOpenCard(pet);
  const [text, source] = SLOP_FACTS[slopFact++ % SLOP_FACTS.length];
  $('.slop-fact', pet).textContent = text;
  const link = $('.slop-fact-link', pet);
  link.hidden = !source;
  link.onclick = source ? () => createTab(source, { afterActive: true }) : null;
}

function nxSyncSlop() {
  const pet = $('#slop');
  if (!S.settings?.slop) {
    clearTimeout(slopRest);
    clearTimeout(slopMoodTimer);
    clearInterval(slopFactTimer);
    slopFactTimer = null;
    slopTreats = 0;
    pet?.remove();
    return;
  }
  if (!pet) {
    const el = document.createElement('div');
    el.id = 'slop';
    el.innerHTML = `<div class="slop-card" hidden>
      <div class="slop-card-head"><button type="button" class="dev-egg-icon dev-egg-trigger" aria-label="Slop portrait">Slop</button><button type="button" class="icon-btn slop-close" aria-label="Close">${icon('x')}</button></div>
      <p class="slop-fact" aria-live="polite">Clear site cookies or block a cross-site cookie request to save a treat.</p>
      <div class="slop-buttons"><button type="button" id="slop-feed" class="btn sm"></button><button type="button" class="btn sm slop-next">Next fact</button><button type="button" class="btn sm slop-fact-link" hidden>Source</button></div>
    </div><span class="slop-mood" aria-hidden="true"></span><span class="slop-action" aria-hidden="true"></span>
    <button type="button" class="slop-pet" title="Slop" aria-label="Slop" aria-expanded="false"><img src="assets/dev/source.gif" alt=""></button>
    <span class="slop-status" role="status"></span>`;
    nxBindDevEgg($('.dev-egg-icon', el), 'tasks.webp', 'Cat illustration');
    $('.slop-pet', el).onclick = () => { nxUnlockSlopSound(); nxSlopOpenCard(el); };
    $('.slop-close', el).onclick = () => nxSlopOpenCard(el);
    $('.slop-next', el).onclick = nxSlopTellFact;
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
      if (!document.hidden && !active?.incognito && !active?.google && !$('.dev-egg[open]')) nxSlopTellFact();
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
  nxSlopWoof(reaction.notes);
  slopRest = setTimeout(() => {
    delete pet.dataset.reaction;
    $('.slop-status', pet).textContent = '';
  }, 1550);
}

function nxSlopSearch(query, resolved) {
  const pet = $('#slop');
  if (!pet || !query.trim() || active?.incognito || active?.google) return;
  const searchPrefix = (ENGINES[S.settings.searchEngine] || ENGINES.google).url.split('%s')[0];
  if (resolved && (!resolved.startsWith(searchPrefix) || /^\w+:\/\//.test(query))) return;
  const [mood, , glyph, label] = SLOP_MOODS.find(([, pattern]) => pattern.test(query)) ||
    ['curious', null, 'search', 'Curious'];
  clearTimeout(slopMoodTimer);
  $('.slop-mood', pet).innerHTML = icon(glyph);
  pet.dataset.mood = mood;
  $('.slop-pet', pet).title = `Slop · ${label}`;
  slopMoodTimer = setTimeout(() => {
    delete pet.dataset.mood;
    $('.slop-pet', pet).title = 'Slop';
  }, 5000);
}

api.on('slop:reaction', nxReactSlop);
