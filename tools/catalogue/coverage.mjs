// Measure one fixed, deduplicated moderation export against two snapshots.
// Counts describe that selection only. Never print codes or fetch source cards.
import {readFileSync} from 'node:fs';
import {exactCodes} from '../../scanner/catalogue.mjs';
import {readSelection} from './match.mjs';

export async function coverage(tsv,before,after){
 const input=readSelection(tsv);
 if(input.some(row=>row.hits===undefined))throw Error('Expected GTIN and Запросы columns');
 const codes=input.map(row=>row.code);
 const [old,next]=await Promise.all([before,after].map(data=>exactCodes(data,codes)));
 const tally=()=>({codes:0,requests:0});
 const result={total:tally(),added:tally(),absent:tally(),unchanged:tally(),changed:tally(),lost:tally()};
 for(const [i,{hits}] of input.entries()){
  const a=old[i],b=next[i];
  const bucket=!a?(b?'added':'absent'):!b?'lost':a.name===b.name&&a.cat===b.cat?'unchanged':'changed';
  for(const counts of [result.total,result[bucket]]){
   counts.codes++;
   counts.requests+=hits;
   if(!Number.isSafeInteger(counts.requests))throw Error('Invalid request total')
  }
 }
 return result
}

if(import.meta.main){
 const [list,base]=process.argv.slice(2);
 if(!list||!base)throw Error('Usage: node tools/catalogue/coverage.mjs selection.tsv previous.json');
 const previous=JSON.parse(readFileSync(base));
 const current=JSON.parse(readFileSync(new URL('../../supabase/functions/drink-barcode/catalogue.json',import.meta.url)));
 const result=await coverage(readFileSync(list,'utf8'),previous,current);
 console.log(JSON.stringify(result,null,2));
 if(result.lost.codes||result.changed.codes)process.exitCode=1
}
