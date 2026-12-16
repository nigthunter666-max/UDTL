import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyCatalogue} from '../tools/catalogue/sync.mjs';
import data from '../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};

const root=new URL('../',import.meta.url);
const site='https://nigthunter666-max.github.io';
const version=JSON.parse(readFileSync(new URL('manifest.webmanifest',root))).start_url.split('?v=')[1];
const calls=[];
function fixture({revision=data.revision,stale='',status=204}={}){
 return async (url,options)=>{
  const {origin,pathname,search}=new URL(url);
  calls.push(pathname);
  assert.equal(options.redirect,'error');
  assert.equal(options.body,undefined);
  assert.equal(new Headers(options.headers).has('authorization'),false);
  if(origin===site){
   assert.equal(options.method??'GET','GET');
   assert.equal(search,'?v='+version);
   const asset=pathname.slice('/UDTL/'.length);
   return new Response(asset===stale?'old':readFileSync(new URL(asset,root)))
  }
  assert.equal(String(url),'https://vrfhuwssmcwadduwbxpf.supabase.co/functions/v1/drink-barcode');
  assert.equal(options.method,'OPTIONS');
  assert.equal(options.headers.Origin,site);
  return new Response(null,{status,headers:revision?{'X-UDTL-Catalogue':revision}:{}})
 }
}
await verifyCatalogue(fixture());
assert.equal(calls.length,4);
for(const stale of ['index.html','scanner/catalogue.mjs','supabase/functions/drink-barcode/catalogue.json'])
 await assert.rejects(verifyCatalogue(fixture({stale})),/Pages/);
await assert.rejects(verifyCatalogue(fixture({revision:null})),/drink-barcode.*no catalogue revision/);
await assert.rejects(verifyCatalogue(fixture({revision:'0'.repeat(64)})),/drink-barcode.*different catalogue/);
await assert.rejects(verifyCatalogue(fixture({status:403})),/drink-barcode.*403/);
await assert.rejects(verifyCatalogue(async()=>{throw Error('offline')}),/Pages.*offline.*drink-barcode.*offline/);

const workflow=readFileSync(new URL('.github/workflows/catalogue-sync.yml',root),'utf8');
assert.match(workflow,/branches: \[main\]/);
assert.match(workflow,/run: node tools\/catalogue\/sync.mjs --wait/);
assert.doesNotMatch(workflow,/secrets\.|: write|supabase functions deploy/);
console.log('PASS read-only Pages and scanner drift detection')
