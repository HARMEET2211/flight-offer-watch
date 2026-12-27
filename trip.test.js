import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesTrip} from './report.js';

test('verified directional route and inclusive travel dates; unknown eligibility stays hidden',()=>{
  const rules=[{from:'DEL',to:'BOM',start:'2027-01-10',end:'2027-01-15'}];
  for(const date of ['2027-01-10','2027-01-15']) assert.ok(matchesTrip(rules,'DEL','BOM',date));
  assert.equal(matchesTrip(rules,'BLR','HYD','2027-01-10'),false);
  assert.equal(matchesTrip(rules,'BOM','DEL','2027-01-10'),false);
  assert.equal(matchesTrip(rules,'DEL','BOM','2027-01-16'),false);
  assert.equal(matchesTrip(null,'DEL','BOM','2027-01-10'),false);
});
