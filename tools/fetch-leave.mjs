// Reads paid administrative leave by type from OPM's Federal Workforce Data site (updated monthly) into a small JSON file.
//   node tools/fetch-leave.mjs                                  → site/data/leave.json (then commit it)
//   node tools/fetch-leave.mjs --out=.leave-cache/leave.json    → what GitHub's build does once a day
//   node tools/fetch-leave.mjs --csv=file.csv                   → from a file exported by hand
//   --max-age=80                                                → also fail if the newest pay period is older than that (days)
// OPM's download feed (data.opm.gov/api/v1/files) covers employment only, not leave, so this opens OPM's own page in Chrome
// (already on GitHub's machines), picks every leave type and presses its Export button, like a person would. New figures are
// merged into the saved ones (a period OPM revises is replaced). Anything unexpected = nothing is written and exit code 1:
// the site keeps showing the last good figures with their own date.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMNS, leaveYear } from './lib/leave.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').slice(n.length + 3);
const COMMITTED = path.join(ROOT, 'site', 'data', 'leave.json'), OUT = path.resolve(ROOT, arg('out') || COMMITTED);
const PAGE = 'https://data.opm.gov/explore-data/analytics/compensation-performance-leave';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const saved = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')).periods || []; } catch { return []; } };

function parse(csv) {
  const [head, ...rows] = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(l => l.split(',').map(c => c.trim().replace(/^"|"$/g, '')));
  const at = COLUMNS.map(c => head.indexOf(c));
  if (head[0] !== 'Pay period' || at.includes(-1)) throw new Error('OPM changed its columns: ' + head.join(' | '));
  return rows.map(r => {
    const m = r[0].match(/^(\d+)\/(\d+)\/(\d{4})$/), v = at.map(i => Number(r[i]));
    if (!m || v.some(n => !Number.isFinite(n) || n < 0)) throw new Error('a row does not read right: ' + r.join(','));
    return [`${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`, ...v];
  });
}

async function download() {
  const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
  if (!exe) throw new Error('Chrome not found');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opm-leave-')), dl = path.join(tmp, 'dl'); fs.mkdirSync(dl);
  const chrome = spawn(exe, ['--headless=new', '--no-sandbox', '--window-size=1400,1100', '--remote-debugging-port=0', '--user-data-dir=' + path.join(tmp, 'profile'), 'about:blank'], { stdio: 'ignore' });
  try {
    const portFile = path.join(tmp, 'profile', 'DevToolsActivePort');
    for (let i = 0; i < 75 && !fs.existsSync(portFile); i++) await sleep(200);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let id = 0; const wait = {};
    ws.onmessage = e => { const m = JSON.parse(e.data); if (wait[m.id]) { wait[m.id](m.result || {}); delete wait[m.id]; } };
    const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const js = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true })).result?.value;
    const until = async (x, what, secs = 25) => { for (let i = 0; i < secs * 4; i++) { if (await js(x)) return; await sleep(250); } throw new Error('OPM page: ' + what); };
    const click = async el => {
      await js(`${el}.scrollIntoView({block:'center'})`); await sleep(350);
      const p = await js(`(()=>{const r=${el}.getBoundingClientRect();return [r.x+Math.min(r.width/2,60),r.y+r.height/2]})()`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
    };
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    await send('Page.navigate', { url: PAGE });
    const label = `[...document.querySelectorAll('p')].find(e=>/^Admin leave type/.test(e.textContent.trim()))`;
    const exportBtn = `[...document.querySelectorAll('button')].filter(b=>/Export/.test(b.textContent)).pop()`;
    const chosen = `${label}.textContent.includes('(${COLUMNS.length})')`;
    await until(`!!(${label}) && !!(${exportBtn})`, 'the leave chart did not load');
    const item = c => `[...document.querySelectorAll('.mud-popover-open .mud-list-item')].find(x=>x.innerText.trim()===${JSON.stringify(c)})`;
    // the page shows its controls a few seconds before they work: press until the list opens
    for (let i = 0; i < 8 && !(await js(`!!(${item(COLUMNS[0])})`)); i++) { await sleep(1500); await click(`${label}.parentElement.querySelector('.mud-input-control')`); await sleep(1500); }
    await until(`!!(${item(COLUMNS[0])})`, 'the list of leave types did not open', 2);
    for (const c of COLUMNS.slice(3)) { await until(`!!(${item(c)})`, `no "${c}" in the list`, 5); await click(item(c)); await sleep(600); }
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(chosen, 'not every leave type could be chosen', 6);
    await sleep(2500);
    await click(exportBtn);
    for (let i = 0; i < 60; i++) { const f = fs.readdirSync(dl).find(n => n.endsWith('.csv')); if (f) { await sleep(300); return fs.readFileSync(path.join(dl, f), 'utf8'); } await sleep(250); }
    throw new Error('OPM page: the export never arrived');
  } finally { chrome.kill(); await sleep(400); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Chrome still closing */ } }
}

try {
  const fresh = parse(arg('csv') ? fs.readFileSync(arg('csv'), 'utf8') : await download());
  const old = [...saved(COMMITTED), ...saved(OUT)], byDate = new Map([...old, ...fresh].map(p => [p[0], p]));
  const periods = [...byDate.values()].filter(p => p[0] >= '2023-01-01').sort((a, b) => a[0].localeCompare(b[0]));
  const lastOld = old.map(p => p[0]).sort().at(-1) || '', last = fresh.map(p => p[0]).sort().at(-1);
  if (last < lastOld) throw new Error(`OPM's newest pay period (${last}) is older than ours (${lastOld})`);
  if (!leaveYear(periods)) throw new Error('the last 12 months are not complete');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `{"source":"${PAGE}","fetched":"${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })}","columns":${JSON.stringify(['Pay period start', ...COLUMNS])},"periods":[\n${periods.map(p => JSON.stringify(p)).join(',\n')}\n]}\n`);
  console.log(`leave: ${periods.length} pay periods, newest starts ${last}${last > lastOld ? ' (new)' : ''} → ${path.relative(ROOT, OUT)}`);
  const age = (Date.now() - new Date(last)) / 864e5, max = Number(arg('max-age'));
  if (max && age > max) throw new Error(`the newest pay period is ${Math.round(age)} days old`);
  process.exit(0);
} catch (e) { console.error('leave: ' + e.message + '. The last good figures stay.'); process.exit(1); }
