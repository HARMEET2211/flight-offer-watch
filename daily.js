import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {check} from './check.js';

const root = import.meta.dirname;
const checkout = join(root,'.pages-checkout');
const remote = 'https://github.com/HARMEET2211/flight-offer-watch-demo.git';
const site = 'https://harmeet2211.github.io/flight-offer-watch-demo/';
const files = ['index.html','digest.txt'];
function git(args, cwd = checkout) {
  return execFileSync('git',['-c','credential.helper=','-c','credential.helper=!gh auth git-credential',...args],
    {cwd, env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
}

const summary = await check(root);
console.table(summary);
if (!existsSync(checkout)) git(['clone','--branch','main','--single-branch',remote,checkout],root);
if (git(['remote','get-url','origin']).toString().trim() !== remote) throw Error('Unexpected demo repository');
git(['pull','--ff-only','origin','main']);
for (const name of files) copyFileSync(join(root,name),join(checkout,name));
git(['add','--',...files]);
if (git(['diff','--cached','--name-only','--',...files]).length)
  git(['commit','--only','-m','Refresh checked flight offers','--',...files]);
git(['push','origin','HEAD:main']);
const commit = git(['rev-parse','HEAD']).toString().trim();
const expected = files.map(file=>git(['show',commit+':'+file]));
const end = Date.now()+300000;
while (true) {
  const matches = await Promise.all(files.map(async (file,i)=>{
    try {
      const url = site+(file === 'index.html' ? '' : file)+'?release='+commit+'&t='+Date.now();
      const response = await fetch(url,{signal:AbortSignal.timeout(12000)});
      return response.ok && expected[i].equals(Buffer.from(await response.arrayBuffer()));
    } catch { return false; }
  }));
  if (matches.every(Boolean)) break;
  if (Date.now()>end) throw Error('Timed out verifying the deployed dashboard and digest for '+commit);
  await delay(5000);
}
console.log('Verified public dashboard and digest for '+commit);
if (summary.some(row=>row.result !== 'ok')) process.exitCode=1;
