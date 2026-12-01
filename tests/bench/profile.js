// Memory profile of Nexio, per process. Works on Windows and Linux (run under xvfb-run on a headless box).
//   node tests/bench/profile.js [idle|sites|all] [--json out.json] [-- extra electron args]
// Prints a table per scenario: each process, its type, what it hosts and its private memory.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
const extra = dash >= 0 ? argv.slice(dash + 1) : [];
const args = dash >= 0 ? argv.slice(0, dash) : argv;
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const which = args.find(a => ['idle', 'sites', 'all'].includes(a)) || 'all';
const SITES = require('./sites.json');
const SETTLE = +process.env.SETTLE_MS || 30000;

const skip = `await new Promise(r => { const n = Date.now(); const t = setInterval(() => { if (document.querySelector('#onb [data-skip]') || Date.now() - n > 30000) { clearInterval(t); r(); } }, 100); }); document.querySelector('#onb [data-skip]')?.click(); ${process.env.SETUP_JS || ''}; await new Promise(r => setTimeout(r, 500));`;
const HOLD = ['hold', '1', 15000];
const SCENARIOS = {
  // a fresh start with only the new tab page open
  idle: [['idle', `(async () => { ${skip} await new Promise(r => setTimeout(r, ${SETTLE})); })()`, 500]],
  // five real sites, each in its own tab
  sites: [['sites', `(async () => { ${skip}
    navigate(active, ${JSON.stringify(SITES[0])});
    for (const u of ${JSON.stringify(SITES.slice(1))}) { await new Promise(r => setTimeout(r, 1500)); createTab(u); }
    await new Promise(r => setTimeout(r, ${SETTLE})); })()`, 500]]
};

function run(name) {
  return new Promise((resolve, reject) => {
    const electron = require(path.join(ROOT, 'node_modules', 'electron'));
    const tmp = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
    const env = { ...process.env, EMI_PROFILE: tmp('nexio-prof-'), EMI_DEBUG: '1', EMI_METRICS: '1', EMI_SHOTS: tmp('nexio-prof-shots-'), EMI_SIZE: '1440x900', EMI_SHOT_DELAY: '3000', EMI_STEPS: JSON.stringify([...SCENARIOS[name], HOLD]) };
    const child = spawn(electron, ['.', ...extra], { cwd: ROOT, env });
    let buf = '', result = null;
    child.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        const m = line.match(/^METRICS (\S+) (.*)$/);
        if (m && !result) result = withPrivateWorkingSet(JSON.parse(m[2]));
      }
    });
    child.stderr.resume();
    child.on('exit', code => result ? resolve(result) : reject(new Error(`${name}: no metrics (exit ${code})`)));
    setTimeout(() => child.kill(), 5 * 60e3).unref();
  });
}

// Windows: Task Manager's "Memory" column (private working set). privateBytes counts committed
// memory instead, which for the GPU process includes driver allocations that aren't in RAM.
function withPrivateWorkingSet(procs) {
  if (process.platform !== 'win32') return procs;
  const ids = procs.map(p => p.pid).join(',');
  const out = require('child_process').execFileSync('powershell', ['-NoProfile', '-Command',
    `Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | ? { @(${ids}) -contains [int]$_.IDProcess } | % { "$($_.IDProcess) $($_.WorkingSetPrivate)" }`], { encoding: 'utf8' });
  const ws = new Map(out.trim().split(/\r?\n/).map(l => l.split(' ').map(Number)));
  return procs.map(p => ({ ...p, commitKB: p.privateKB, privateKB: Math.round((ws.get(p.pid) || 0) / 1024) }));
}

const mb = kb => (kb / 1024).toFixed(1).padStart(7);
function report(name, procs) {
  procs.sort((a, b) => b.privateKB - a.privateKB);
  const total = procs.reduce((a, p) => a + p.privateKB, 0);
  console.log(`\n== ${name}: ${procs.length} processes, ${(total / 1024).toFixed(0)} MB private (${process.platform})`);
  for (const p of procs) console.log(`${mb(p.privateKB)} MB${p.commitKB != null ? ` (commit ${mb(p.commitKB).trim()})` : ''}  ${p.type.padEnd(8)} ${(p.name || '').padEnd(22).slice(0, 22)} ${p.hosts.join(', ').slice(0, 90)}`);
  return { name, platform: process.platform, totalMB: +(total / 1024).toFixed(1), processes: procs.length, procs };
}

(async () => {
  const out = [];
  for (const name of which === 'all' ? Object.keys(SCENARIOS) : [which]) out.push(report(name, await run(name)));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
