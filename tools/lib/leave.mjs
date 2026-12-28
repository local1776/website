// Paid administrative leave by type, for the chart in Fact 03 of the Reform page (Ben, Dec 27 2026: "a bar graph that compares
// the different types of admin leave", kept current "however often it's updated by the government").
// Source: OPM's Federal Workforce Data site (data.opm.gov, updated monthly): hours for every two-week pay period, by type.
// tools/fetch-leave.mjs reads it into site/data/leave.json (committed copy) or .leave-cache/leave.json (GitHub's daily copy);
// the build uses whichever is newer. periods = [start, previous, general, admin-investigative, investigative, notice, weather, other].
//
// THE HOLIDAY PROBLEM: agencies that still use the old single code ("previous") record public holidays as administrative
// leave (GAO-26-108477 warns of it), so that column jumps about tenfold whenever a pay period holds a holiday. In those
// periods it is counted at no more than its ordinary level: the median of the periods without a holiday in the same 12 months.
// Check: calendar 2024 comes to 3.8 million workdays this way; GAO's own count is 4.4 million.
// "Other paid time in non-duty status" is left out: it is not administrative leave under 5 U.S.C. 6329a-6329c.
import fs from 'node:fs';
import path from 'node:path';

const DAY = 864e5;
export const COLUMNS = ['Administrative leave (previous)', 'Administrative leave (general)', 'Administrative leave (investigative)', 'Investigative leave', 'Notice leave', 'Weather and safety leave', 'Other paid time in non-duty status'];
const utc = iso => new Date(iso + 'T00:00:00Z');

export function holidays(y) {
  const nth = (m, wd, n) => { const d = new Date(Date.UTC(y, m, 1)); return new Date(Date.UTC(y, m, 1 + ((wd - d.getUTCDay() + 7) % 7) + 7 * (n - 1))); };
  const last = (m, wd) => { const d = new Date(Date.UTC(y, m + 1, 0)); return new Date(+d - ((d.getUTCDay() - wd + 7) % 7) * DAY); };
  const fixed = (m, dd) => { const d = new Date(Date.UTC(y, m, dd)), w = d.getUTCDay(); return w === 6 ? new Date(+d - DAY) : w === 0 ? new Date(+d + DAY) : d; };
  return [fixed(0, 1), nth(0, 1, 3), nth(1, 1, 3), last(4, 1), fixed(5, 19), fixed(6, 4), nth(8, 1, 1), nth(9, 1, 2), fixed(10, 11), nth(10, 4, 4), fixed(11, 25)];
}
const hasHoliday = iso => { const d = +utc(iso), y = utc(iso).getUTCFullYear(); return [...holidays(y), ...holidays(y + 1)].some(h => +h >= d && +h < d + 14 * DAY); };
const median = a => { a = [...a].sort((x, y) => x - y); const n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };

/** The newest 26 pay periods (12 months) in workdays, or null if the data cannot be trusted. */
export function leaveYear(periods) {
  const w = periods.slice(-26);
  if (w.length < 26 || (utc(w[25][0]) - utc(w[0][0])) / DAY !== 350) return null;   // 26 periods in a row, none missing
  const normal = median(w.filter(p => !hasHoliday(p[0])).map(p => p[1]));
  const sum = f => w.reduce((s, p) => s + f(p), 0) / 8;
  return {
    from: utc(w[0][0]), to: new Date(+utc(w[25][0]) + 13 * DAY),
    general: sum(p => (hasHoliday(p[0]) ? Math.min(p[1], normal) : p[1]) + p[2]),
    investigations: sum(p => p[3] + p[4]), notice: sum(p => p[5]), weather: sum(p => p[6]),
  };
}

const read = f => { try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(d.periods) && d.periods.length ? d : null; } catch { return null; } };
export function leaveData(root) {
  const all = [read(path.join(root, 'site', 'data', 'leave.json')), read(path.join(root, '.leave-cache', 'leave.json'))].filter(Boolean);
  return all.sort((a, b) => (a.periods.at(-1)[0] + a.fetched).localeCompare(b.periods.at(-1)[0] + b.fetched)).at(-1) || null;
}

// OPM's fiscal 2024 official time report (the newest one): 3,240,143 hours. Change both when OPM publishes the next year.
const OFFICIAL = { hours: 3240143, year: 'fiscal 2024' };
const show = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : (Math.round(n / 1000) * 1000).toLocaleString('en-US');
const fn = (...k) => k.map(x => `<sup class="fn" data-k="${x}"></sup>`).join('');

export function leaveChart(root) {
  const d = leaveData(root), y = d && leaveYear(d.periods);
  if (!y) { console.warn('leave chart: no usable data, left out'); return ''; }
  const date = x => x.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
  const rows = [
    ['General reasons', 'Blood donation, voting, exercise, volunteering, early dismissal, deferred resignation', y.general],
    ['Weather and safety', 'Storms and other conditions that keep employees from working safely', y.weather],
    ['Investigations', 'Employees kept off the job while under investigation', y.investigations],
    ['Notice periods', 'Employees waiting on a proposed removal or suspension', y.notice],
  ].sort((a, b) => b[2] - a[2]);
  // The total goes first, so the largest reason is not read as a second total beside the 2024 chart (Ben, Dec 27 2026).
  rows.unshift(['All administrative leave', 'The four kinds of leave below, added together', y.general + y.weather + y.investigations + y.notice, 2]);
  // Nobody has reported official time for these months, so it gets an empty dashed bar, never a solid one (Ben, Dec 27 2026).
  // The outline marks the last reported level. Reword the line under it when OFFICIAL moves to a year after the 2025 orders.
  const last = show(OFFICIAL.hours / 8);
  const unknown = `
          <div class="lv-r unk"><div class="lv-t"><b>Official time</b><span>Not reported for these 12 months. It was ${last} in ${OFFICIAL.year}, before about a million federal workers lost bargaining rights</span></div><div class="lv-b"><i style="width:${(OFFICIAL.hours / 8 / rows[0][2] * 100).toFixed(1)}%">?</i><em>Likely well under ${last}</em></div></div>`;
  const max = rows[0][2];
  return `<figure class="fig fact-wide">
        <h3><span style="display:inline-block">Administrative leave by reason,</span> <span style="display:inline-block">12 months ending ${y.to.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</span></h3>
        <p class="sub">Paid workdays across the government through ${date(y.to)}</p>
        <div class="lv">${rows.map(([t, s, n, o]) => `
          <div class="lv-r${o === 2 ? ' all' : ''}"><div class="lv-t"><b>${t}</b><span>${s}</span></div><div class="lv-b"><i style="width:${(n / max * 100).toFixed(1)}%"></i><em>${show(n)}</em></div></div>`).join('')}${unknown}
        </div>
        <figcaption>This chart covers a newer period than the 2024 chart above and comes from a different source, so the two totals should not be compared. The dashed bar marks the ${OFFICIAL.year} level of official time, the last one reported. Source: OPM payroll data, updated monthly. OPM does not split the general reasons any further. Some agencies still record public holidays as administrative leave, so pay periods with a holiday are counted here at the level of an ordinary one. OPM says the data should be used with caution.${fn('opmleave', 'gao26', 'opm24')}</figcaption>
      </figure>`;
}
