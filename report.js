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

export function matchesTrip(rules, from, to, date) {
  return !!date && Array.isArray(rules) && rules.some(rule =>
    rule.from === from && rule.to === to && rule.start <= date && date <= rule.end);
}

export function render(db, now, failures = []) {
  const rows = visibleOffers(db).filter(o=>status(o.deadline,now)!=='Expired');
  const urgent = rows.filter(o => status(o.deadline, now) === 'Ending within 24 hours');
  const airports = ['Delhi (DEL)','Mumbai (BOM)','Bengaluru (BLR)','Hyderabad (HYD)','Chennai (MAA)','Kolkata (CCU)','Pune (PNQ)','Ahmedabad (AMD)','Kochi (COK)','Goa Dabolim (GOI)','Goa Mopa (GOX)'];
  const options = airports.map(city=>`<option>${city}</option>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Flight Offer Watch</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f3ee;color:#163330;font:17px/1.5 system-ui}main{max-width:850px;margin:auto;padding:6vh 5vw}h1{font:clamp(36px,7vw,66px) Georgia;margin:0}header{border-bottom:3px solid #26685c;padding-bottom:1em}article{background:white;padding:1em 1.4em;margin:1em 0;border-radius:10px}h2,p{margin:.4em 0}small{color:#425c57}a{color:#146657}code{background:#edf3ef;padding:.2em}form{margin:2rem 0;padding:1.5rem;background:#fff;border-radius:12px}fieldset{border:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:1rem;margin:1rem 0}fieldset label{display:grid;gap:.35rem;font-weight:600}select,input,button{font:inherit;padding:.5rem;border:1px solid #a4b9ae;border-radius:5px;min-width:0}button{background:#195e50;color:#fff;padding:.65rem 1.3rem;cursor:pointer}[hidden]{display:none!important}</style>
<main><header><h1>Flight Offer Watch</h1><p>India · Tracked booking offers</p>${failures.map(name => `<p>Check unavailable · ${escape(name)}</p>`).join('')}<strong>${urgent.length} confirmed ending within 24 hours</strong><p><small>Report as of ${new Date(now).toISOString()} (UTC)</small></p></header><form id="trip"><h2>Find offers for your trip</h2><fieldset><label>From<select id="origin" required><option value="">Departure airport</option>${options}</select></label><label>To<select id="destination" required><option value="">Arrival airport</option>${options}</select></label><label>Departure date<input id="departure" type="date" required></label></fieldset><button>Show offers</button></form>
<section id="results" hidden><h2 id="itinerary" tabindex="-1"></h2><p>Matches require published eligibility for this departure airport, arrival airport and travel date. Fare and payment conditions still apply.</p><p><label>Search offers <input id="query" type="search"></label> <label><input id="soon" type="checkbox"> Ending within 24 hours</label> · <a href="digest.txt">Read digest</a></p><p id="empty" hidden>No confirmed offers match your trip and filters.</p>
${rows.map(o=>`<article hidden data-fare-checked="${o.kind === 'fare' ? escape(o.checked) : ''}" data-rules="${escape(JSON.stringify(o.tripRules ?? []))}" data-deadline="${escape(o.deadline ?? '')}" data-urgent="${status(o.deadline,now) === 'Ending within 24 hours'}"><small>${escape(o.platform)} · ${o.kind === 'fare' ? 'Published fare' : status(o.deadline,now)}</small><h2>${escape(o.discount)}</h2><p>${escape(o.terms)}</p>${o.kind === 'fare' ? '' : `<p>Code <code>${escape(o.code ?? 'None listed')}</code></p><p>Booking deadline · ${escape(o.deadline ?? 'Unknown')}</p>`}<small><a href="${escape(o.source)}">Official offer</a> · Source checked ${escape(o.checked)}</small></article>`).join('')}</section></main><script>
${matchesTrip.toString()}
const query=document.querySelector('#query'), soon=document.querySelector('#soon');
const form=document.querySelector('#trip'), origin=document.querySelector('#origin'), destination=document.querySelector('#destination'), departure=document.querySelector('#departure'), results=document.querySelector('#results');
function today(){return new Date(Date.now()+330*60000).toISOString().slice(0,10)}
departure.min=today();
form.addEventListener('input',()=>{
  results.hidden=true;
  destination.setCustomValidity(origin.value && origin.value===destination.value ? 'Choose a different arrival airport.' : '');
});
form.addEventListener('submit',event=>{
  event.preventDefault();
  departure.min=today();
  if(!form.reportValidity()) return;
  const heading=document.querySelector('#itinerary');
  heading.textContent=origin.value+' → '+destination.value+' · '+new Date(departure.value+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  query.value=''; soon.checked=false; results.hidden=false;filter();heading.focus();
});
function filter(){
  let matches=0;
  for(const card of document.querySelectorAll('article')){
    const deadline=card.dataset.deadline;
    const elapsed=deadline && (deadline.length===10 ? deadline<today() : Date.parse(deadline)<=Date.now());
    const routeMatch=matchesTrip(JSON.parse(card.dataset.rules),origin.value.slice(-4,-1),destination.value.slice(-4,-1),departure.value);
    const fareCheck=card.dataset.fareChecked;
    const validBooking=fareCheck ? Date.now()-Date.parse(fareCheck)<86400000 : deadline && !elapsed;
    card.hidden=!routeMatch || !validBooking || !card.textContent.toLowerCase().includes(query.value.trim().toLowerCase()) || (soon.checked && card.dataset.urgent!=='true');
    if(!card.hidden) matches++;
  }
  document.querySelector('#empty').hidden=matches>0;
}
document.addEventListener('input',filter);filter();
</script></html>`;
}

