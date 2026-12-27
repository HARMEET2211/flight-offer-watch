import {writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {render,visibleOffers,status} from './report.js';

export function publish(db,folder) {
  const now = Date.now();
  const failures = db.prepare("SELECT platform FROM checks WHERE run=(SELECT run FROM checks ORDER BY rowid DESC LIMIT 1) AND outcome='error'").all().map(r=>r.platform);
  const urgent = visibleOffers(db).filter(o=>status(o.deadline,now)==='Ending within 24 hours');
  const lines = ['Flight Offer Watch',new Date(now).toISOString(),urgent.length+' confirmed ending within 24 hours'];
  for (const o of urgent) lines.push(o.platform+' · '+o.discount, 'Code: '+(o.code ?? 'None'),o.terms,'Ends: '+o.deadline,'Checked: '+o.checked,o.source,'');
  for (const platform of failures) lines.push('Check unavailable: '+platform);
  for (const [name,body] of [['digest.txt',lines.join('\n')+'\n'],['index.html',render(db,now,failures)]]) {
    const tmp = join(folder,randomUUID()+'.tmp');
    writeFileSync(tmp,body);
    renameSync(tmp,join(folder,name));
  }
}
