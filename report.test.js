import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {refresh,render,status} from './report.js';

const now = Date.parse('2026-12-27T12:00:00Z');
for (const [deadline,expected] of [
  ['2026-12-28T17:29:59+05:30','Ending within 24 hours'],
  ['2026-12-28T12:00:00Z','Later'],['2026-12-27T12:00:00Z','Expired'],
  ['2026-12-27','Exact time unconfirmed'],['2026-12-26','Expired'],[null,'Exact time unconfirmed']
]) test(String(deadline),()=>assert.equal(status(deadline,now),expected));

test('snapshot imports twice, rejects a broken import and renders stored records',()=>{
  const db = new DatabaseSync(':memory:');
  const rows = JSON.parse(readFileSync(new URL('./offers.json',import.meta.url)));
  refresh(db,rows);
  refresh(db,rows);
  assert.throws(()=>refresh(db,[rows[0],{...rows[1],deadline:'invalid'}]));
  assert.equal(db.prepare('select count(*) as n from offers').get().n,rows.length);
  const page = render(db,now);
  for (const row of rows) assert.ok(page.includes(row.source));
  assert.match(page,/0 confirmed ending/);
  db.close();
});
