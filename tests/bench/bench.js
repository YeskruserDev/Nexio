// Benchmarks Nexio (this checkout, via Electron) against the installed Firefox.
//   node tests/bench/bench.js <nexio|firefox> <speedometer|memory> [runs]
// Results are appended to tests/out/bench/results.jsonl.
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const [browser, test, runsArg] = process.argv.slice(2);
const RUNS = +runsArg || 1;
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tests', 'out', 'bench');
const SITES = require('./sites.json');
const SPEEDOMETER = 'https://browserbench.org/Speedometer3.1/?startAutomatically=true';
const FIREFOX = process.env.FIREFOX || 'C:\\Program Files\\Mozilla Firefox\\firefox.exe';
const SETTLE_MS = 30000;
fs.mkdirSync(OUT, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const tmp = name => fs.mkdtempSync(path.join(os.tmpdir(), name));
const memory = args => JSON.parse(execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'mem.ps1'), ...args], { encoding: 'utf8' }).trim());
const record = row => {
  const line = JSON.stringify({ browser, test, at: new Date().toISOString(), ...row });
  fs.appendFileSync(path.join(OUT, 'results.jsonl'), line + '\n');
  console.log(line);
};

// the page-side check, shared by both browsers
const SCORE_JS = `(() => { const s = document.getElementById('summary'); if (!s || location.hash !== '#summary' || !/valid/.test(s.className)) return ''; return document.getElementById('result-number').textContent + '|' + document.getElementById('confidence-number').textContent; })()`;

/* ------------------------------------------------------------ Nexio */
function nexioSteps() {
  const skip = `await new Promise(r => { const n = Date.now(); const t = setInterval(() => { if (document.querySelector('#onb [data-skip]') || Date.now() - n > 20000) { clearInterval(t); r(); } }, 100); }); document.querySelector('#onb [data-skip]')?.click(); await new Promise(r => setTimeout(r, 1500));`;
  if (test === 'speedometer') return [['run', `(async () => { ${skip}
    navigate(active, ${JSON.stringify(SPEEDOMETER)}); await new Promise(r => setTimeout(r, 4000));
    for (const t0 = Date.now(); Date.now() - t0 < 15 * 60e3;) {
      const r = await active.view.executeJavaScript(${JSON.stringify(SCORE_JS)}).catch(() => '');
      if (r) { console.log('BENCH score ' + r); return; }
      await new Promise(r => setTimeout(r, 2000));
    }
    console.log('BENCH timeout'); })()`, 500]];
  return [
    ['open', `(async () => { ${skip}
      navigate(active, ${JSON.stringify(SITES[0])});
      for (const u of ${JSON.stringify(SITES.slice(1))}) { await new Promise(r => setTimeout(r, 1500)); createTab(u); }
      await new Promise(r => setTimeout(r, ${SETTLE_MS})); console.log('BENCH mem-ready tabs=' + tabs.length); })()`, 20000]
  ];
}

function runNexio() {
  return new Promise((resolve, reject) => {
    const electron = require(path.join(ROOT, 'node_modules', 'electron'));
    const env = { ...process.env, EMI_PROFILE: tmp('nexio-bench-'), EMI_DEBUG: '1', EMI_SHOTS: tmp('nexio-bench-shots-'), EMI_SIZE: '1440x900', EMI_SHOT_DELAY: '3000', EMI_STEPS: JSON.stringify(nexioSteps()) };
    const child = spawn(electron, ['.'], { cwd: ROOT, env });
    let result = null, buf = '';
    child.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        const m = line.match(/BENCH (.*?)(?: \d+)?\s*$/);
        if (!m) continue;
        if (m[1].startsWith('score ')) { const [score, ci] = m[1].slice(6).split('|'); result = { score: +score, ci: ci.trim() }; }
        else if (m[1] === 'timeout') result = { error: 'timeout' };
        else if (m[1].startsWith('mem-ready')) { result = memory(['-RootPid', String(child.pid)]); }
      }
    });
    child.on('exit', () => result ? resolve(result) : reject(new Error('no result')));
    setTimeout(() => child.kill(), 20 * 60e3).unref();
  });
}

/* ------------------------------------------------------------ Firefox over WebDriver BiDi */
async function bidi(port) {
  let ws;
  for (let k = 0; k < 120 && !ws; k++) {
    try {
      ws = await new Promise((res, rej) => { const s = new WebSocket(`ws://127.0.0.1:${port}/session`); s.onopen = () => res(s); s.onerror = rej; });
    } catch { await sleep(500); }
  }
  if (!ws) throw new Error('Firefox BiDi did not come up');
  let id = 0;
  const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.type === 'error' ? p.rej(new Error(m.error + ': ' + m.message)) : p.res(m.result); } };
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('session.new', { capabilities: {} });
  return { send, close: () => ws.close() };
}

async function runFirefox() {
  const profile = tmp('firefox-bench-');
  fs.writeFileSync(path.join(profile, 'user.js'), [
    'browser.shell.checkDefaultBrowser', false, 'browser.aboutwelcome.enabled', false, 'datareporting.policy.dataSubmissionEnabled', false,
    'toolkit.telemetry.reportingpolicy.firstRun', false, 'browser.startup.homepage_override.mstone', '"ignore"', 'startup.homepage_welcome_url', '""',
    'browser.tabs.warnOnClose', false, 'app.update.auto', false
  ].reduce((a, v, i, l) => i % 2 ? a : a + `user_pref("${v}", ${l[i + 1]});\n`, ''));
  const port = 9333;
  const child = spawn(FIREFOX, ['-no-remote', '-profile', profile, '--remote-debugging-port', String(port), 'about:blank'], { detached: false });
  const b = await bidi(port);
  try {
    const ctx = (await b.send('browsingContext.getTree', {})).contexts[0].context;
    const evaluate = async expression => (await b.send('script.evaluate', { expression, target: { context: ctx }, awaitPromise: false })).result.value;
    if (test === 'speedometer') {
      await b.send('browsingContext.navigate', { context: ctx, url: SPEEDOMETER, wait: 'complete' });
      for (const t0 = Date.now(); Date.now() - t0 < 15 * 60e3;) {
        const r = await evaluate(SCORE_JS).catch(() => '');
        if (r) { const [score, ci] = r.split('|'); return { score: +score, ci: ci.trim() }; }
        await sleep(2000);
      }
      return { error: 'timeout' };
    }
    await b.send('browsingContext.navigate', { context: ctx, url: SITES[0], wait: 'none' });
    for (const u of SITES.slice(1)) {
      await sleep(1500);
      const { context } = await b.send('browsingContext.create', { type: 'tab' });
      await b.send('browsingContext.navigate', { context, url: u, wait: 'none' });
    }
    await sleep(SETTLE_MS);
    return memory(['-Match', profile, '-Name', 'firefox.exe']);
  } finally {
    await b.send('browser.close', {}).catch(() => { });
    b.close();
    await sleep(3000);
    try { child.kill(); } catch { }
  }
}

(async () => {
  for (let r = 0; r < RUNS; r++) {
    try { record({ run: r + 1, ...(browser === 'nexio' ? await runNexio() : await runFirefox()) }); }
    catch (e) { record({ run: r + 1, error: String(e.message || e) }); }
    await sleep(5000);
  }
})();
