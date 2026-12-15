import {catalogueEntry} from '../drink-duplicates/reports.mjs';

// Canonical GTIN, keeping EAN-8, UPC-A and their zero-padded representations identical.
export function gtin(value) {
  if (typeof value !== 'string' || !/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return null;
  const code = value.padStart(14, '0');
  let sum = 0;
  for (let i=0; i<14; ++i) sum += Number(code[i]) * (i%2 ? 1 : 3);
  return sum%10 === 0 ? code : null;
}

// A link is immutable. The winning insert is returned to both clients if they race.
// Never store a user's token, profile, review or image in the code index.
export async function resolveCode(input, store, ratings) {
  const code = gtin(input?.code);
  if (!code || !['lookup','link'].includes(input.op)) return {error:'invalid_code'};
  const path = 'codes/'+code+'.json';
  const found = await store.read(path);
  if (found || input.op==='lookup') return {drink:found};

  if (typeof input.photo !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.photo)) return {error:'invalid_rating'};
  const entry = catalogueEntry((await ratings()).find(r=>r?.author==='self' && r.image===input.photo));
  if (!entry || typeof entry.name!=='string' || !entry.name.trim() || entry.name.length>100 ||
      typeof entry.cat!=='string' || !entry.cat.trim() || entry.cat.length>100) return {error:'invalid_rating'};

  // Bound registrations per rating while allowing several package sizes.
  const drink = {cat:entry.cat, name:entry.name};
  for (let i=0; i<6; i++) {
    const slot = 'limits/'+input.photo+'/'+i+'.json';
    if ((await store.insert(slot,{code})).code !== code) continue;
    return {drink:await store.insert(path,drink)};
  }
  return {error:'limit'};
}
