import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {check} from './check.js';

test('source checks persist history, flag a failed check and regenerate the report',async()=>{
  const folder = mkdtempSync(join(tmpdir(),'offer-test-'));
  const emt = 'Flight New User Offer Get 12% off Use code : EMTFIRST Valid till : 31st Dec 2026';
  const paytm = 'Offer Period: Till 31st December 2026. The Offer will be applicable for both domestic and international bookings through the app. BESTPRICE: Flat 10% off flights.';
  await check(folder,async url=>url.includes('paytm') ? paytm : emt);
  assert.match(readFileSync(join(folder,'index.html'),'utf8'),/BESTPRICE/);
  await check(folder,async url=>url.includes('paytm') ? 'page layout changed' : emt);
  const db = new DatabaseSync(join(folder,'offers.sqlite'));
  assert.equal(db.prepare('select count(*) as n from checks').get().n,4);
  assert.equal(db.prepare('select count(*) as n from offers').get().n,1);
  const page = readFileSync(join(folder,'index.html'),'utf8');
  assert.match(page,/Check unavailable · Paytm/);
  assert.doesNotMatch(page,/BESTPRICE/);
  assert.match(page,/EMTFIRST/);
  db.close();
});
