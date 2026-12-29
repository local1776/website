// The New Video notice in the menu bar / gray strip (Dec 28 2026): fits, never overlaps, pulses, opens the video's page, and the
// search tab still opens beside Contact. Build first. Run: node tools/tests/new-video.mjs [folder for pictures]
// When no video is newer than a week the notice is not in the pages, and the test only says so.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { start } from '../serve.mjs';
// --all=1/3 = the first third of every built page, at three widths (run the three thirds side by side)
const ALL = (process.argv.find(a => a.startsWith('--all=')) || '').slice(6).split('/').map(Number), SH = ALL[1] ? ALL[0] : 0;
const OUT = process.argv.slice(2).find(a => !a.startsWith('--')), PORT = 8783 + SH, DBG = 9341 + SH, W = SH ? [1280, 820, 390] : [1920, 1440, 1280, 1263, 1230, 1229, 1024, 820, 768, 721, 720, 641, 640, 430, 390, 360, 320];
const every = (d, u) => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? every(path.join(d, f.name), u + f.name + '/') : f.name.endsWith('.html') ? [u + f.name.replace(/(^index)?\.html$/, '')] : []);
const PAGES = SH ? every('dist', '/').filter(p => fs.readFileSync(path.join('dist', p === '/' ? 'index.html' : p + '.html'), 'utf8').includes('class="nv ')).filter((_, i) => i % ALL[1] === SH - 1) : ['/', '/reform', '/agr-calculator', '/join-now', '/blog', '/legislation'];
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if (!fs.readFileSync('dist/index.html', 'utf8').includes('class="nv ')) { console.log('No video newer than a week: no notice in this build.'); process.exit(0); }
const server = await start(PORT), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'l1776-nv-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, '--hide-scrollbars', '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let url; for (let i = 0; i < 50 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find(x => x.type === 'page')?.webSocketDebuggerUrl; } catch {} if (!url) await new Promise(r => setTimeout(r, 200)); }
const ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; });
let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
const nap = ms => new Promise(r => setTimeout(r, ms));
const size = w => send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 });
const go = async p => { await send('Page.navigate', { url: `http://127.0.0.1:${PORT}${p}` }); for (let i = 0; i < 60; i++) { await nap(100); if (await ev(`location.pathname===${JSON.stringify(p)}&&document.readyState==='complete'`)) break; } await ev('document.fonts.ready.then(()=>1)'); };
const MEASURE = `(()=>{const R=e=>e.getBoundingClientRect(),all=[...document.querySelectorAll('a.nv')],v=all.filter(e=>R(e).width>0),out=[];
  if(v.length!==1)return {bad:['shown '+v.length+' times']};const n=v[0],r=R(n),bar=n.classList.contains('nv-bar'),box=R(n.closest(bar?'.nav':'.strip'));
  if(n.scrollWidth>n.clientWidth+1)out.push('cut off '+n.scrollWidth+'>'+n.clientWidth);
  if(r.left<0||r.right>innerWidth)out.push('past the edge');if(r.top<box.top-1||r.bottom>box.bottom+1)out.push('outside its bar');
  const hit=[...document.querySelectorAll('.nav .wrap>a:not(.nv),.nav-find,.strip .reach a')].filter(e=>R(e).width>0&&R(e).left<r.right-0.5&&R(e).right>r.left+0.5&&R(e).top<r.bottom-0.5&&R(e).bottom>r.top+0.5);if(hit.length)out.push('on top of '+hit[0].textContent.trim());
  if(getComputedStyle(n).animationName!=='nv')out.push('not pulsing');if(document.documentElement.scrollWidth>innerWidth)out.push('page scrolls sideways');
  return {bad:out,where:bar?'menu bar':'gray strip',w:Math.round(r.width),left:Math.round(r.left),navH:R(document.querySelector('nav.nav')).height,stripH:R(document.querySelector('body>.strip')).height,href:n.getAttribute('href')}})()`;
let bad = 0, href = '';
await send('Page.enable'); await send('Runtime.enable');
for (const p of PAGES) {
  await size(1280); await go(p);
  for (const w of W) {
    await size(w); await nap(120); const m = await ev(MEASURE); href = m.href || href;
    if (m.bad.length) { bad++; console.log('PROBLEM', p, w, m.bad.join('; ')); } else if (p === '/' || p === '/reform') console.log(p, w, m.where, `notice ${m.w}px at ${m.left}, bar ${m.navH}, strip ${m.stripH}`);
    if (OUT && (p === '/' || p === '/reform') && [1280, 1024, 820, 390].includes(w)) { const s = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: 330, scale: 1 } }); fs.writeFileSync(path.join(OUT, `${p === '/' ? 'home' : p.slice(1)}-${w}.png`), Buffer.from(s.data, 'base64')); }
  }
}
// the search tab still starts just past Contact
await size(1280); await go('/join-now');
const s = await ev(`(()=>{const c=document.querySelector('.nav a[href="/contact-us"]').getBoundingClientRect().right;document.querySelector('.nav-find').click();const f=document.getElementById('find').getBoundingClientRect();return {c,l:f.left,w:f.width}})()`);
if (Math.abs(s.l - s.c) > 40 || s.w < 200) { bad++; console.log('PROBLEM search tab', s); } else console.log('search tab ok', s);
if (OUT) { await nap(300); const q = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1280, height: 330, scale: 1 } }); fs.writeFileSync(path.join(OUT, 'search-1280.png'), Buffer.from(q.data, 'base64')); }
// less motion = it holds still; a click opens the video, whose own page has no notice
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await go('/');
if (await ev(`getComputedStyle(document.querySelector('.nv-bar')).animationName`) !== 'none') { bad++; console.log('PROBLEM still pulsing with less motion'); }
await send('Emulation.setEmulatedMedia', { features: [] });
await ev(`document.querySelector('.nv-bar').click()`); await nap(1500);
const at = await ev(`location.pathname+' '+document.querySelectorAll('.nv').length+' '+document.querySelector('h1').textContent.trim()`);
if (!at.startsWith(href + ' 0 ')) { bad++; console.log('PROBLEM click went to', at); } else console.log('click ok:', at);
console.log(bad ? `${bad} problems` : `all good: ${PAGES.length} pages at ${W.length} widths`);
ws.close(); chrome.kill(); server?.close?.(); process.exit(bad ? 1 : 0);
