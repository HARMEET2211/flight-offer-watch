import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {refresh} from './report.js';
import {publish} from './publish.js';
import {review} from './review.js';

test('operator adds, edits, hides and restores a persistent offer in dashboard and digest',()=>{
  const folder=mkdtempSync(join(tmpdir(),'flight-review-'));
  const db=new DatabaseSync(':memory:');
  refresh(db,[]);
  db.exec('CREATE TABLE checks(platform,run,outcome)');
  review(db,'add','demo',{platform:'Demo',discount:'First deal',terms:'Demo fare',source:'https://example.org',deadline:new Date(Date.now()+3600000).toISOString().replace(/\.\d{3}Z$/,'Z')});
  review(db,'edit','demo',{discount:'Reviewed deal'});
  refresh(db,[]);
  for(const [action,visible] of [['hide',false],['restore',true]]){
    review(db,action,'demo');
    publish(db,folder);
    for(const name of ['index.html','digest.txt']) assert.equal(readFileSync(join(folder,name),'utf8').includes('Reviewed deal'),visible);
  }
  assert.equal(db.prepare('select count(*) as n from reviews').get().n,4);
  assert.throws(()=>review(db,'edit','demo',{source:'file:///private'}));
  db.close();
});
