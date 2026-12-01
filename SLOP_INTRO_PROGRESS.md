# slop intro + springy animations — progress (resume here)

Worktree: C:/Users/jazep/Projects/nexio-sidebar  (branch hermes/sidebar-slop-devtools, based on origin/codex/nexio-security)

## TASK (user request)
1. Interactive first-open intro/tutorial for slop (only if slop chosen at setup). Lines like
   "this is slop, nexio's mascot" / "he keeps you safe" / "encrypts traffic" /
   "eats advertisement cookies" / "says mean stuff about you".
2. ROADMAP.md: add a small goal — during setup, if "I build websites"/developer is chosen,
   ask beginner/intermediate/advanced so slop tips match expertise level.
3. slop text: NO black (panel) background — instead white text with a BLACK OUTLINE.
4. All slop animations (movement, text spawning, etc.) = elastic/springy/bouncy, NOT linear/smooth.

## DONE so far (in src/slop.js)
- Added SLOP_INTRO constant (5 lines + poses) after SLOP_PET_LINES (~line 74).
- Rewrote slopWalkTo() to elastic easeOutBack tween (springy movement, ms = clamp(|span|*3.6,440,1300)).
  (Replaced the old constant-speed linear rAF walk.)

## REMAINING — slop.js
- Add functions nxSlopIntro() + nxSlopMaybeIntro() (put before `/* --- the pet itself */`, ~line 340).
  Planned bodies:
    nxSlopIntro(): slopClearTimers(); slopWake(true); cancelAnimationFrame; busyUntil=Infinity;
      slopWalkTo(SLOP_HOME, ()=>run(0)); run(i): if i>=SLOP_INTRO.length -> busyUntil=0; slopRest();
      slopWander(); slopScheduleTip(); slopNoticeInput(); return. else: busyUntil=Date.now()+3200;
      slopPose(pose,0); nxSlopSay(line,null,2800); nxSlopWoof(i%2?[392,523]:[330,440]);
      slopLater('intro',3000,()=>run(i+1)).
    nxSlopMaybeIntro(): if(!slop.el||!S.settings?.slop||S.settings.slopIntroSeen) return;
      if($('#onb')||document.hidden) return;  // retried later, flag NOT set yet
      S.settings.slopIntroSeen=true; saveSettings();
      slopLater('introStart',800,()=>{ if(slop.el&&!$('#onb')) nxSlopIntro(); });
- In nxSyncSlop(): on pet creation add `el.classList.add('slop-enter'); setTimeout(()=>el?.classList.remove('slop-enter'),650);`
  and at END of function (after slopScheduleTip();) add `nxSlopMaybeIntro();`.
- In the visibilitychange handler (~line 271-275): on becoming visible also call nxSlopMaybeIntro();
  i.e. `else { if(!slop.asleep) slopPose('peek',2900,false); nxSlopMaybeIntro(); }`

## REMAINING — src/nexio6.js
- In nxOnboarding finish() (~line 407): after w.remove()/renderInternal, call the intro once overlay gone:
  `if (typeof nxSlopMaybeIntro==='function') setTimeout(nxSlopMaybeIntro, 400);`
  (Pet already exists if slop toggled on during setup; nxSlopMaybeIntro self-guards.)

## REMAINING — src/styles.css (slop block ~lines 418-423 + heart + entrance)
- .slop-bubble: remove `background: var(--panel)`, border, box-shadow, border-radius.
  White text + black outline via text-shadow (4-dir + soft) and `-webkit-text-stroke:.6px #000; paint-order:stroke fill;`
  font 13px/700, transform-origin bottom right, `animation: slop-say 440ms var(--spring) both;`
- .slop-bubble.out: `animation: slop-unsay 220ms var(--ease) forwards;`
- .slop-bubble a: add same text-shadow/stroke so the source link stays readable.
- #slop[data-side="left"] .slop-bubble: `right:auto; left:2px; transform-origin: bottom left;` (drop radius).
- @keyframes slop-say: from { opacity:0; transform: translateY(10px) scale(.4) } to { ... scale(1) }  (springy pop)
- @keyframes slop-unsay: to { opacity:0; transform: translateY(6px) scale(.55) }
- .slop-heart: change `ease-out` -> `var(--spring)`.
- Add entrance: `#slop.slop-enter .slop-pet { animation: slop-pop-in 560ms var(--spring) both; }`
  `@keyframes slop-pop-in { from{opacity:0;transform:translateY(24px) scale(.2)} to{opacity:1;transform:none} }`
  (place near @keyframes slop-hop)
- Easing vars already exist: --spring: cubic-bezier(.34,1.56,.64,1); --ease: cubic-bezier(.2,.9,.25,1).

## REMAINING — ROADMAP.md
- Add a short item (Low or under "Simplify the first ten minutes" Medium) with a "Done when":
  dev-level self-rating (beginner/intermediate/advanced) at setup -> slop tailors dev tips.

## VERIFY after edits
- node --check src/slop.js src/nexio6.js
- Optionally re-render via the Electron harness (C:/Users/jazep/AppData/Local/hermes/cache/scratch/slop-electron-main.js
  + slop-repro.html) — user already OK'd launching Electron. Local browser backend refuses (clones locked Edge profile).
- NOT committed/pushed. Earlier settings/slop/devkit work already pushed as 4fb738f on codex/nexio-security.

## OTHER OPEN THREADS (unrelated, still pending)
- Asset consolidation + dance-frame off-by-one fix: DONE, uncommitted (R src/assets/dev/slop*.png -> src/assets/slop/, M slop.js/nexio6/nexio10/styles.css).
- Pending image-removal list from user.
- Red CI: pre-existing vault credential-tour "exclusions" null .focus() regression (from the origin/main merge, NOT our changes). Diagnosed, not fixed.
