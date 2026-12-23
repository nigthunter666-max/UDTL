// Local source-only assertions. No JWT, SQL, external transport or simulated Auth.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const path=resolve(process.argv[2],'supabase/functions');
const {sealBoundary,sealV1Handler}=await import(pathToFileURL(path+'/authority74/bridge74.mjs'));
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const core=readFileSync(path+'/publish-rating/core.ts','utf8')
 .replace("npm:@supabase/supabase-js@2.120.0",sdk)
 .replace("'../drink-barcode/product.mjs'","'"+pathToFileURL(path+'/drink-barcode/product.mjs').href+"'")
 .replace("'../drink-duplicates/reports.mjs'","'"+pathToFileURL(path+'/drink-duplicates/reports.mjs').href+"'");
globalThis.Deno={env:{get:()=>undefined}};
let called=0;
globalThis.fetch=()=>{called++;throw Error('unexpected fetch')};
const {publisher74}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(core)).toString('base64'));
const source=readFileSync(path+'/authority74/index.ts','utf8');
const cases=source.slice(source.indexOf('const headers='),source.indexOf('const ready='));
const origin='https://nigthunter666-max.github.io';
assert.equal(sealV1Handler(publisher74),undefined);
const check=new Function('publisher74','sealBoundary','origin','requireOk',stripTypeScriptTypes(cases)+';return cors()');
await check(publisher74,sealBoundary,origin,assert.ok);
const config={enabled:true,legacySealV1:true,resolve(){called++},checkout(){called++}};
await check(publisher74,()=>sealV1Handler(publisher74,config),origin,assert.ok);
assert.equal(called,0);
console.log('PASS exact publisher OPTIONS 204 & foreign 403, early 400/413/426; both connector factories; no Auth, SQL or fetch');
