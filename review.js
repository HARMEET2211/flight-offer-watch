import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { publish } from './publish.js';

export function review(db, action, id, patch = {}) {
  if (!['add','edit','hide','restore'].includes(action) || !id) throw Error('Expected add, edit, hide or restore and an offer ID');
  const allowed = ['platform','discount','terms','source','code','deadline','tripRules','kind'];
  for (const key of Object.keys(patch)) if (!allowed.includes(key)) throw Error('Unexpected field: '+key);
  for (const [key,value] of Object.entries(patch)) {
    if (key === 'kind' && value !== 'fare') throw Error('Unknown offer kind');
    if (key === 'tripRules') {
      const validDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
        Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
      if (!Array.isArray(value) || !value.every(r=>r && /^[A-Z]{3}$/.test(r.from) &&
        /^[A-Z]{3}$/.test(r.to) && r.from !== r.to && validDate(r.start) &&
        validDate(r.end) && r.start <= r.end)) throw Error('Invalid route or travel window');
      continue;
    }
    if ((key === 'deadline' || key === 'code') && value === null) continue;
    if (typeof value !== 'string' || !value.trim()) throw Error('Invalid '+key);
  }
  if (patch.source && new URL(patch.source).protocol !== 'https:') throw Error('Expected HTTPS source');
  if (patch.deadline && (!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d))?$/.test(patch.deadline) || !Number.isFinite(Date.parse(patch.deadline)))) throw Error('Invalid deadline');
  if (action === 'add' && !['platform','discount','terms','source'].every(k=>patch[k])) throw Error('Missing required offer fields');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('CREATE TABLE IF NOT EXISTS reviews(id TEXT, action TEXT, patch TEXT, actor TEXT, reviewed TEXT) STRICT');
    const exists = db.prepare("SELECT id FROM offers WHERE id=? UNION SELECT id FROM reviews WHERE action='add' AND id=?").get(id,id);
    if (Boolean(exists) === (action === 'add')) throw Error(exists ? 'Offer already exists' : 'Offer unavailable');
    db.prepare('INSERT INTO reviews VALUES(?,?,?,?,?)').run(id,action,JSON.stringify(patch),userInfo().username,new Date().toISOString());
    db.exec('COMMIT');
  } catch (err) {db.exec('ROLLBACK'); throw err;}
}

if (import.meta.main) {
  const [action,id,file] = process.argv.slice(2);
  const db = new DatabaseSync(new URL('./offers.sqlite',import.meta.url));
  try {
    review(db,action,id,file ? JSON.parse(readFileSync(file,'utf8')) : {});
    publish(db,import.meta.dirname);
  } finally {db.close();}
}
