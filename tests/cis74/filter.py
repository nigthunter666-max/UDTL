"""Verify the pinned local CSV. Only draft rows leave this process."""
import csv, hashlib, io, json, pathlib, sys

raw = pathlib.Path(sys.argv[1]).read_bytes()
if hashlib.sha256(raw).hexdigest() != '81fa63b9dec44245fe791e6901324c5134d0cfb434667dc51e90a0ba70efde29':
    raise ValueError('source digest')
rows = list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig')), delimiter=';'))
holds = {'4810014020750':'hold_single_exact_seller','4780051070400':'hold_conflicting_variant',
         '4810093012271':'hold_historical','4660128251140':'hold_historical'}
assert len(rows) == len({r['gtin14'] for r in rows}) == 13
out = []
for r in rows:
    code = r['gtin14']
    assert len(code) == 14 and code == '0'+r['gtin']
    check = sum(int(c)*(3 if i%2 == 0 else 1) for i,c in enumerate(code))
    assert check == int(r['gs1_weighted_sum']) and not check%10
    assert r['public_catalogue']=='absent' and not r['photo_url'] and r['photo_rights']=='none_verified'
    assert r['status'] == holds.get(r['gtin'],'draft_metadata_only')
    if r['gtin'] in holds:
        continue
    assert r['unit']=='л' and all(r[k].startswith('https://') for k in ('source_exact','source_corroboration'))
    out.append(dict(code=code, name=r['name_ru'], cat=r['category_ru'], size=r['quantity']+' л',
                    status=r['status'], evidence=[r['source_exact'],r['source_corroboration']],
                    market=r['market_evidence'], caveat=r['note']))
assert len(out)==9
print(json.dumps(out, ensure_ascii=False, indent=2))
