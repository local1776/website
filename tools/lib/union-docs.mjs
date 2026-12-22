// The union's own governing documents as web pages (Ben, Dec 15 2026: "the same thing ... that you did to each collective
// bargaining agreement"): the three LIUNA constitutions and the Local 1776 Operating Manual. Same look, search and script as the
// contract pages (styles .ct-*, js/contract.js). Text: site/data/union-docs/<slug>.json, from the PDFs, word for word
// (python tools/import-union-docs.py). When the 2026 constitutions come out: put the new PDFs in site/files, change pdf / amended /
// convention here and the file names in the importer, run it, build. The page addresses stay the same.
import fs from 'node:fs';
import path from 'node:path';

const LIUNA = 'Laborers&rsquo; International Union of North America';
const CONVENTION = { amended: 'Sept. 2021', convention: '26th' };
export const UNION_DOCS = [
  { slug: 'liuna-international-constitution', short: 'International Constitution', h1: ['International Union', 'Constitution'], roman: true, what: 'Constitution',
    pdf: '/files/liuna-international-constitution-september-2021.pdf', ...CONVENTION, corrected: 'Text as corrected February 2022.' },
  { slug: 'liuna-district-council-constitution', short: 'District Council Constitution', h1: ['Uniform District Council', 'Constitution'], roman: true, what: 'Constitution',
    pdf: '/files/liuna-district-council-constitution-september-2021.pdf', ...CONVENTION },
  { slug: 'liuna-local-union-constitution', short: 'Local Union Constitution', h1: ['Uniform Local Union', 'Constitution'], roman: true, what: 'Constitution',
    pdf: '/files/liuna-local-union-constitution-september-2021.pdf', ...CONVENTION },
  { slug: 'operating-manual', short: 'Operating Manual', h1: ['Local 1776', 'Operating Manual'], what: 'Manual',
    pdf: '/files/liuna-local-1776-operating-manual-november-2026.pdf', effective: 'Nov. 14, 2026', replaces: 'Jan. 1, 2023' },
];
const [INTL, COUNCIL, LOCAL, MANUAL] = UNION_DOCS.map(d => d.slug);

const roman = s => [...s].reduce((a, c, i) => { const v = { I: 1, V: 5, X: 10, L: 50 }; return a + (v[s[i + 1]] > v[c] ? -v[c] : v[c]); }, 0);
const SMALL = /^(a|an|the|and|or|of|on|in|to|for|by|at|from|with)$/;
// "VICE PRESIDENT" → "Vice President", "SERGEANT-AT-ARMS" → "Sergeant-at-Arms"; a title already in small letters is left alone
const ACRONYM = /^(LU|LIUNA|TCP)$/;
const calm = t => /[a-z]{2}/.test(t) ? t : t.replace(/[A-Z][A-Z’']*/g, (w, i) => ACRONYM.test(w) ? w : i && SMALL.test(w.toLowerCase()) ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase());

export function unionDocs(src, { esc, button, ICON, lawLinks, phrases }) {
  const docs = UNION_DOCS.map(d => ({ ...d, data: JSON.parse(fs.readFileSync(path.join(src, 'data', 'union-docs', d.slug + '.json'), 'utf8')) }));
  const ids = Object.fromEntries(docs.map(d => [d.slug, new Set(d.data.articles.flatMap(a => [a.id, ...a.sections.map(s => s.id)]))]));
  const missing = [];
  const links = { own: 0, across: 0 };

  function page(d) {
    const own = d.slug, A = d.data.articles;
    const to = (doc, id, text) => {
      if (id && !ids[doc].has(id)) { missing.push(`${own}: "${text}" → ${doc}#${id}`); return text; }
      links[doc === own ? 'own' : 'across']++;
      return `<a href="${doc === own ? '' : '/' + doc}${id ? '#' + id : ''}">${text}</a>`;
    };
    const named = t => /District Council/.test(t) ? COUNCIL : /Local/.test(t) ? LOCAL : /International Union/.test(t) ? INTL : null;
    const NAME = '(?:(?:LIUNA )?Uniform (?:Local Union|Local|District Council)|International Union) Constitution';
    // "Article IX, Section 3(a), of the Uniform Local Union Constitution" opens that section of that document. Which document: the
    // name right before the citation, else the one named right after it, else this one.
    const cites = t => {
      const CITE = /\bArticles? ([IVXL]+)\b((?:(?:,| and) [IVXL]+\b)*)((?:, Sections? \d+(?:\([a-z0-9-]+\))*(?:,? (?:and|or|through) \d+(?:\([a-z0-9-]+\))*|, \d+(?:\([a-z0-9-]+\))*)*)?)/g;
      return t.replace(CITE, (m, art, more, secs, at) => {
        const before = t.slice(0, at), after = t.slice(at + m.length);
        if (/^ of the Constitution of the Mail Handlers/.test(after)) return m;                // another union's constitution
        const pre = before.match(new RegExp(`(${NAME}),? $`)), post = after.match(new RegExp(`^(?:,? and Article [IVXL]+(?:, Sections? \\d+(?:\\([a-z0-9]+\\))*)?|, Article [IVXL]+, Section \\d+)*,? of the (${NAME}|ULC\\b)`));
        const doc = pre ? named(pre[1]) : post ? (post[1] === 'ULC' ? LOCAL : named(post[1])) : own;
        if (doc === MANUAL) return m;
        const n = roman(art);
        if (!secs) return m.replace(/\b[IVXL]+\b/g, r => to(doc, 'a' + roman(r), r)).replace(/^(Articles? )(<a [^>]*>)/, '$2$1');
        let first = true;
        return (`Article ${art}` + more + secs).replace(/^(.*?Sections? \d+(?:\([a-z0-9-]+\))*)|(\d+)((?:\([a-z0-9-]+\))*)/g, (x, head, num, sub) => {
          if (head && first) { first = false; return to(doc, `s${n}-${head.match(/Sections? (\d+)/)[1]}`, head); }
          return to(doc, `s${n}-${num}`, num + (sub || ''));
        });
      });
    };
    // "Section 3(i) of this Article", "Section 1 hereof / herein"
    const within = (t, art) => t.replace(/\bSection (\d+)((?:\([a-z0-9]+\))*)(?=(?:, subsection \([a-z]\))? (?:of this Article|hereof|herein)\b)/g, (m, n) => to(own, `s${roman(art)}-${n}`, m));
    const manualRefs = t => t
      .replace(/\b(USC )?(Chapter (\d+))\b/g, (m, usc, c, n) => usc ? m : to(MANUAL, 'a' + n, m))
      .replace(/\b((?:Sub-?)?[Pp]aragraphs? )(\d+-\d+)((?:\([a-z0-9]+\))*)/g, (m, w, n) => to(MANUAL, 's' + n, m))
      .replace(/\bAppendix ([AB])\b/g, (m, x) => to(MANUAL, 'a' + x, m))
      .replace(/(explained in the )(Glossary)\b/g, (m, w, g) => w + to(MANUAL, 'aG', g))
      .replace(new RegExp(`(Article [^<]{0,40}<\\/a>,? of the )?(?:LIUNA )?(?:Uniform (?:Local Union|Local|District Council)|International Union) Constitution\\b`, 'g'), (m, cite) => cite ? m : to(named(m), '', m))
      .replace(/\b(ULUC|UDCC|IUC)\b/g, m => to({ ULUC: LOCAL, UDCC: COUNCIL, IUC: INTL }[m], '', m))
      ;   // app.local1776.org stays plain words: no link to the Union App on the site (Ben, Dec 22 2026)
    const say = (t, art) => {
      let h = cites(esc(t));
      if (d.roman) h = within(h, art.n); else h = manualRefs(h);
      return lawLinks(h)
        .replace(/\((\d)Q (\d{4})\)/g, '<span class="ct-chg">$&</span>')                        // the manual's marks: the quarter a section last changed
        .replace(/_{4,}/g, '<span class="ct-blank"></span>');
    };
    const MARK = d.roman ? /^(\([a-zA-Z0-9-]{1,7}\)|\d{1,2}\.)\s+([\s\S]*)$/ : /^(\d{1,2}\.|[a-zA-Z]\.|[ivx]{1,5}\.)\s+([\s\S]*)$/;
    const para = (p, art) => {
      const t = say(p.t, art);
      switch (p.k) {
        case 'h': return `<h4 class="ct-h4">${p.n ? `<span>${esc(calm(p.n))}</span> ` : ''}${say(calm(p.t), art)}</h4>`;
        case 'q': return `<p class="ct-q">${t}</p>`;
        case 'row': return `<p class="ct-row"><span>${t}</span> <b>${esc(p.v)}</b></p>`;
        case 'term': return `<p class="ct-term"><b>${esc(p.t)}</b> <span>${say(p.v, art)}</span></p>`;
        case 'img': return `<p class="ct-img"><img src="${p.src}" alt="${esc(p.alt)}" width="140" height="140"></p>`;
        case 'fill': return `<p class="ct-fi${p.in ? ` in${p.in}` : ''}"><span class="ct-fill"></span></p>`;
        case 'line': return `<p class="ct-line">${t}</p>`;
        case 'one': return `<p class="ct-one"><span class="ct-fill"></span>${esc(p.t.replace(/^_+\s*/, ''))}</p>`;
        case 'sig': return `<div class="ct-sig">${p.cols.map(c => `<div><b>${esc(c)}</b>${p.rows.map(r => `<p class="ct-one"><span class="ct-fill"></span>${esc(r)}</p>`).join('')}</div>`).join('')}</div>`;
        case 'table': return `<h4 class="ct-h4">${esc(p.t)}</h4><div class="ct-cols">${p.cols.map(c => `<p>${esc(c)}</p>`).join('')}</div>`;
      }
      const m = p.lv && p.t.match(MARK);
      if (m) return `<p class="l${p.lv}${m[1].length > 5 ? ' wide' : ''}"><span class="mk">${esc(m[1])}</span>${say(m[2], art)}</p>`;
      return `<p${p.in ? ` class="in${p.in}"` : ''}>${t}</p>`;
    };
    const label = a => d.roman ? (a.n ? `Article ${a.n}` : '') : a.label || '';
    const bare = t => t.replace(/ ?\(\dQ \d{4}\)/g, '');
    const nSec = A.reduce((n, a) => n + a.sections.length, 0), nArt = A.filter(a => d.roman ? a.n : /^Chapter/.test(a.label)).length;
    const tiles = d.roman ? [['As Amended', d.amended], ['Convention', d.convention], ['Articles', nArt], ['Sections', nSec]]
      : [['Effective', d.effective], ['Replaces', d.replaces], ['Chapters', nArt], ['Sections', nSec]];
    const what = d.what.toLowerCase();
    const html = `<header class="top ct-top">
  <div class="wrap">
    <div class="kicker">LIUNA Union Documents</div>
    <h1 class="ct-h1"><span>${d.h1[0]}</span> <span>${d.h1[1]}</span></h1>
    <div class="ct-dr"><p class="deck ct-deck">${d.roman ? `<span class="long">${LIUNA}</span><span class="short"><span>Laborers&rsquo; International Union</span> <span>of North America</span></span>`
      : '<span class="long">Policies and Procedures of LIUNA Local 1776</span><span class="short"><span>Policies and Procedures</span> <span>of LIUNA Local 1776</span></span>'}</p>${button(d.pdf, 'pdf', 'PDF', 'alt icon').replace('title="PDF"', `title="${d.short} (PDF)" aria-label="${d.short} (PDF)"`)}</div>
    <div class="t-tiles four ct-tiles">${tiles.map(([k, v]) => `
      <div class="tile"><span>${k}</span><b>${v}</b></div>`).join('')}
    </div>
  </div>
</header>
<div class="wrap split ct-split"${d.roman ? ' data-roman' : ''}>
  <aside class="ct-side" aria-label="Contents and search">
    <div class="ct-find"><label for="cq">Search This ${d.what}</label><input id="cq" type="search" placeholder="Word, &ldquo;Phrase&rdquo; or Section" autocomplete="off" enterkeyhint="search"><button type="button" class="btn" data-find><span class="ico">${ICON.search}</span><span class="lbl">Search</span></button>{{CT_RES}}</div>
    <details class="ct-toc${d.roman ? ' rom' : ''}" open><summary>Contents</summary>
      <ol>${A.map(a => `<li><a href="#${a.id}" title="${esc(bare(a.title))}"><span>${a.n ? esc(a.n) : '&ndash;'}</span><em>${phrases(bare(a.title))}</em></a></li>`).join('')}</ol>
    </details>
  </aside>
  <div class="ct-main">
    {{CT_STRIP}}
    <p class="ct-none" hidden>Nothing in this ${what} matches. Try a shorter word, or take off the quotation marks.</p>${(d.data.front || []).length ? `
    <div class="ct-front">${d.data.front.map(p => `<p>${esc(p.t)}</p>`).join('')}</div>` : ''}${A.map(a => `
    <section class="ct-art" id="${a.id}">
      <div class="ct-ah">${label(a) ? `<div class="kicker">${esc(label(a))}</div>` : ''}<h2>${say(a.title, a)}${a.mark ? ` <span class="ct-chg">${esc(a.mark)}</span>` : ''}</h2></div>${a.intro.length ? `<div class="ct-sec ct-intro">${a.intro.map(p => para(p, a)).join('')}</div>` : ''}${a.sections.map(s => `${s.head ? `
      <h4 class="ct-h4 ct-over">${esc(s.head)}</h4>` : ''}
      <div class="ct-sec" id="${s.id}">
        <h3><a href="#${s.id}">${d.roman ? 'Section ' : ''}${s.n}</a>${s.title ? `<span>${say(calm(s.title), a)}</span>` : ''}</h3>
        ${s.paras.map(p => para(p, a)).join('')}
      </div>`).join('')}
    </section>`).join('')}
    <p class="g-note ct-source">${d.corrected ? d.corrected + ' ' : ''}Text taken from the printed ${what}. If anything here differs from the <a href="${d.pdf}">PDF</a>, the PDF controls.</p>
    <p class="g-help">A question about this ${what}? <a href="/contact-us">Contact Local 1776</a>.</p>
  </div>
</div>`;
    // what the site search keeps: the document, every article or chapter, and every section with the start of its text
    const plain = p => [p.t, p.v].filter(Boolean).join(' ').replace(/_{4,}/g, ' ').replace(/\s+/g, ' ');
    const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') : s);
    const u = '/' + d.slug;
    const find = [{ k: 'u', t: d.h1.join(' '), u, c: d.roman ? 'LIUNA' : 'LIUNA Local 1776', d: d.roman ? 'Full text, as amended September 2021' : `Full text, effective ${d.effective}`, h: '', x: '' }];
    for (const a of A) {
      find.push({ k: 'u', t: (label(a) ? label(a) + ': ' : '') + bare(a.title), u: `${u}#${a.id}`, c: d.short, d: '', h: '', x: cut(a.intro.map(plain).join(' '), 260) });
      for (const s of a.sections) find.push({ k: 'u', t: `${d.roman ? `${label(a)}, Section ${s.n}` : s.n}${s.title ? (d.roman ? ': ' : ' ') + bare(calm(s.title)) : ''}`, u: `${u}#${s.id}`, c: d.short, d: '', h: '', x: cut(s.paras.map(plain).join(' '), 260) });
    }
    return { slug: d.slug, html, find, sections: nSec, meta: { title: d.h1.join(' '), nav: 'resources', path: u,
      description: d.roman ? `The full text of the LIUNA ${d.h1.join(' ')}, as amended September 2021, with search and the PDF.` : 'The full text of the LIUNA Local 1776 Operating Manual, effective November 14, 2026, with search and the PDF.' } };
  }
  const pages = docs.map(page);
  if (missing.length) throw new Error('union documents: references to parts that do not exist:\n  ' + missing.join('\n  '));
  console.log(`union documents: ${pages.length} pages, ${links.own} links inside a document, ${links.across} links between them`);
  return pages;
}
