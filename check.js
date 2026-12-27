import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { publish } from "./publish.js";
import { refresh } from './report.js';

const sources = JSON.parse(readFileSync(new URL('./offers.json', import.meta.url)));
const datePattern = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})/i;
function parseDate(text) {
  const match = text.match(datePattern);
  if (!match) throw Error('Booking deadline missing');
  const [, day, month, year] = match;
  const stamp = Date.parse(day + ' ' + month + ' ' + year + ' 00:00:00 GMT');
  if (!Number.isFinite(stamp) || new Date(stamp).getUTCDate() !== Number(day)) throw Error('Invalid booking date');
  const date = new Date(stamp).toISOString().slice(0,10);
  const time = text.slice(match.index + match[0].length).match(/^\s*(?:,|at)?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*(IST|UTC)\b/i);
  if (!time) return date;
  let hour = Number(time[1]);
  const minute = Number(time[2]);
  if (minute > 59 || hour > 23 || (time[3] && (hour < 1 || hour > 12))) throw Error('Invalid booking time');
  if (time[3]) hour = hour % 12 + (time[3].toUpperCase()==='PM' ? 12 : 0);
  return date+'T'+String(hour).padStart(2,'0')+':'+time[2]+':00'+(time[4].toUpperCase()==='IST' ? '+05:30' : 'Z');
}

export function extract(source, html, checked) {
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ');
  let detail, period, terms;
  if (source.code === 'BESTPRICE') {
    detail = text.match(/BESTPRICE:\s*([^.!]{1,250}\bflights)/i)?.[1];
    period = text.match(/Offer Period:\s*Till\s+([^.;]{1,80})/i)?.[1];
    terms = text.match(/The Offer will be applicable for both domestic and international bookings[^.]{0,140}/i)?.[0];
  } else {
    const card = text.match(/Flight New User Offer\s+(.{1,180}?)\s+Use code\s*:\s*EMTFIRST\s+Valid till\s*:\s*(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}(?:\s*(?:,|at)?\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*(?:IST|UTC)\b)?)/i);
    detail = card?.[1];
    period = card?.[2];
    terms = 'New user offer. See the source for full conditions.';
  }
  if (!detail || !period || !terms) throw Error('Expected offer terms unavailable');
  return {...source, discount:detail, terms, deadline:parseDate(period), checked,
    evidence: [detail, period, terms].join(' | ')};
}

export async function check(folder, load = async url => {
  const response = await fetch(url,{signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.text();
}) {
  const run = randomUUID();
  const results = await Promise.all(sources.map(async source => {
    const checked = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    try {
      const offer = extract(source,await load(source.source),checked);
      return {source,checked,offer};
    } catch (error) { return {source,checked,error:error.message}; }
  }));
  const db = new DatabaseSync(join(folder,'offers.sqlite'));
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS checks (
      run TEXT, platform TEXT, source TEXT, checked TEXT, outcome TEXT, details TEXT,
      PRIMARY KEY(run,platform)) STRICT; SAVEPOINT capture`);
    const insert = db.prepare('INSERT INTO checks VALUES (?,?,?,?,?,?)');
    for (const r of results) insert.run(run,r.source.platform,r.source.source,r.checked,
      r.offer ? 'ok' : 'error', r.offer ? JSON.stringify(r.offer) : r.error);
    refresh(db,results.filter(r=>r.offer).map(r=>r.offer));
    db.exec('RELEASE capture');
    publish(db,folder);
    return results.map(r=>({platform:r.source.platform,result:r.error ?? 'ok'}));
  } finally { db.close(); }
}

if (import.meta.main) {
  const summary = await check(import.meta.dirname);
  console.table(summary);
  if (summary.some(r=>r.result !== 'ok')) process.exitCode = 1;
}
