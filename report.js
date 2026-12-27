const day = 86400000;
const dateOnly = /^\d{4}-\d\d-\d\d$/;
const exact = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/;

export function status(deadline, now) {
  if (!deadline) return 'Exact time unconfirmed';
  if (dateOnly.test(deadline)) {
    const indiaDate = new Date(now + 330 * 60000).toISOString().slice(0,10);
    return deadline < indiaDate ? 'Expired' : 'Exact time unconfirmed';
  }
  const left = Date.parse(deadline) - now;
  if (left <= 0) return 'Expired';
  return left < day ? 'Ending within 24 hours' : 'Later';
}

export function refresh(db, offers) {
  db.exec(`CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY, platform TEXT NOT NULL, discount TEXT NOT NULL,
    code TEXT, terms TEXT NOT NULL, source TEXT NOT NULL, deadline TEXT, checked TEXT NOT NULL
  ) STRICT`);
  db.exec('SAVEPOINT snapshot');
  try {
    // The input is the complete reviewed snapshot for this report.
    db.exec('DELETE FROM offers');
    const insert = db.prepare('INSERT INTO offers VALUES (?,?,?,?,?,?,?,?)');
    for (const o of offers) {
      if (new URL(o.source).protocol !== 'https:') throw Error('Expected HTTPS source');
      if (!exact.test(o.checked) || !Number.isFinite(Date.parse(o.checked))) throw Error('Invalid check time');
      if (o.deadline != null && (!(dateOnly.test(o.deadline) || exact.test(o.deadline)) || !Number.isFinite(Date.parse(o.deadline)))) throw Error('Invalid deadline');
      insert.run(o.id,o.platform,o.discount,o.code ?? null,o.terms,o.source,o.deadline ?? null,o.checked);
    }
    db.exec('RELEASE snapshot');
  } catch (error) {
    db.exec('ROLLBACK TO snapshot; RELEASE snapshot');
    throw error;
  }
}

const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export function visibleOffers(db) {
  const rows = new Map(db.prepare('SELECT * FROM offers ORDER BY platform,id').all().map(o=>[o.id,o]));
  if (db.prepare("SELECT name FROM sqlite_master WHERE name='reviews'").get()) {
    for (const r of db.prepare('SELECT * FROM reviews ORDER BY rowid').all()) {
      if (r.action === 'add') rows.set(r.id,{id:r.id,checked:r.reviewed});
      const row = rows.get(r.id);
      if (!row) continue;
      if (r.action === 'hide' || r.action === 'restore') row.hidden = r.action === 'hide';
      else Object.assign(row,JSON.parse(r.patch));
    }
  }
  return Array.from(rows.values()).filter(o=>!o.hidden);
}

export function render(db, now, failures = []) {
  const rows = visibleOffers(db).filter(o=>status(o.deadline,now)!=='Expired');
  const urgent = rows.filter(o => status(o.deadline, now) === 'Ending within 24 hours');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Flight Offer Watch</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f3ee;color:#163330;font:17px/1.5 system-ui}main{max-width:850px;margin:auto;padding:6vh 5vw}h1{font:clamp(36px,7vw,66px) Georgia;margin:0}header{border-bottom:3px solid #26685c;padding-bottom:1em}article{background:white;padding:1em 1.4em;margin:1em 0;border-radius:10px}h2,p{margin:.4em 0}small{color:#425c57}a{color:#146657}code{background:#edf3ef;padding:.2em}</style>
<main><header><h1>Flight Offer Watch</h1><p>India · Tracked booking offers</p>${failures.map(name => `<p>Check unavailable · ${escape(name)}</p>`).join('')}<strong>${urgent.length} confirmed ending within 24 hours</strong><p><small>Report as of ${new Date(now).toISOString()} (UTC)</small></p></header><p><label>Search offers <input id="query" type="search"></label> <label><input id="soon" type="checkbox"> Ending within 24 hours</label> · <a href="digest.txt">Read digest</a></p><p id="empty" hidden>No matching offers</p>
${rows.map(o=>`<article data-urgent="${status(o.deadline,now) === 'Ending within 24 hours'}"><small>${escape(o.platform)} · ${status(o.deadline,now)}</small><h2>${escape(o.discount)}</h2><p>${escape(o.terms)}</p><p>Code <code>${escape(o.code ?? 'None listed')}</code></p><p>Booking deadline · ${escape(o.deadline ?? 'Unknown')}</p><small><a href="${escape(o.source)}">Official offer</a> · Source checked ${escape(o.checked)}</small></article>`).join('')}</main><script>
const query=document.querySelector('#query'), soon=document.querySelector('#soon');
function filter(){
  let matches=0;
  for(const card of document.querySelectorAll('article')){
    card.hidden=!card.textContent.toLowerCase().includes(query.value.trim().toLowerCase()) || (soon.checked && card.dataset.urgent!=='true');
    if(!card.hidden) matches++;
  }
  document.querySelector('#empty').hidden=matches>0;
}
document.addEventListener('input',filter);filter();
</script></html>`;
}

