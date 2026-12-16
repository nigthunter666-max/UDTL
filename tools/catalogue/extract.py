"""Export candidate labels from the official OFF food.parquet (pyarrow).
Exclude contributors and any unneeded image metadata. No network access.
"""
import json
import re
import sys
import pyarrow.parquet as pq

columns = ['code', 'brands', 'product_name', 'generic_name', 'lang', 'categories_tags',
           'countries_tags', 'quantity', 'images.list.element.key',
           'images.list.element.rev', 'images.list.element.sizes.400.h', 'images.list.element.sizes.200.h']
drink = re.compile(r'beverages|drinks|waters|sodas|colas|nectars|juices|coffees|teas|beer|wine|spirits|sake|cider|milks|kefir|smoothies|kvass|vodka|whisk|lemonade|liqueur|квас|напит|соки|вода|морс|компот|пиво|энергет|молоко|лимонад|соджу|кефир')
front = re.compile(r'front(?:_[a-z]{2,3})?$')
code_pattern = re.compile(r'(?:[0-9]{8}|[0-9]{12,14})$')
# Broad prefilter only. The same product rules as the live scanner decide
# whether an otherwise unclassified item is a ready-to-drink energy drink.
energy = re.compile(
    r'en[eé]rg|[éè]nerg|[эе]нерг|[эе]нердж|red[ -]?bull|ред ?бул|monster|монстр|'
    r'adrenalin|адреналин|gorilla|горилл|tornado|торнадо|flash[ -]?up|фл[еэ]ш ?ап|'
    r'rockstar|рокстар|drive[ -]?me|драйв ?ми|kong strong|e-on|power torr|'
    r'cel[sc]ius|тонизирующ|エナジー|能量饮料|能量飲料', re.I)


# Search titles as well as tags, including missing/mis-localized categories.
# This intentionally over-selects. Only validated candidates can be appended.
extra = re.compile(
    r'\d\s*(?:[mcм]?[lл]|fl\.?\s*oz|litres?|литр)|beverage|drink|drank|boisson|bebida|getränk|'
    r'cola|pepsi|fanta|sprite|schweppes|mirinda|7[ -]?up|orangina|dr pepper|limon|lemonade|soda|'
    r'ice[ -]?tea|tea|thé|thee|tee|kombuch|kambuch|t[eèé] (?:fre|hel)|bubble[ -]?tea|coffee|café|'
    r'caffe|kaffee|latte|cold brew|chicor|cicor|cocoa|cacao|kakao|kefir|ayran|milk|yogurt|lait|leche|'
    r'milch|latte|melk|juice|jus |zumo|jugo|suco|mosto|smoothie|nectar|néctar|saft|sok |water|eau |'
    r'agua|aqua|wasser|acqua|isoton|isotó|gatorade|powerade|drink|limonade|tonic|cocktail|mocktail|'
    r'beer|bier|bière|lager|pilsner|pivo|cerveza|cerveja|\bipa\b|cider|cidre|sidra|kvass|'
    r'vodka|tequila|cognac|wine|whisk|brandy|champagne|gin |gin$|liqueur|liquor|rum |rhum|vermouth|'
    r'jinro|soju|sake|sodju|chamisul|suntory|mead|alcohol|spirit|vin |vino|wein|prosecco|'
    r'газиров|кола|чай|квас|кефир|айран|ряженк|молоко|молочн|вода|водка|сок|смузи|морс|компот|пиво|сидр|'
    r'коньяк|вино|лик[её]р|цикор|какао|настойк|бренди|вермут|соджу|саке|медовух|текила|джин|коктейл|'
    r'напит|лимонад|кофе|茶|飲料|饮料|咖啡|소주|맥주|日本酒', re.I)


def extract(file, groups, output):
    for batch in file.iter_batches(batch_size=4096, row_groups=groups, columns=columns):
        # Decode the nested photo metadata only for potential drinks.
        data = batch.select([c for c in batch.schema.names if c != 'images']).to_pydict()
        images = batch.column('images')
        for i, code in enumerate(data['code']):
            if not code or not code_pattern.fullmatch(code):
                continue
            tags = data['categories_tags'][i] or []
            lang = data['lang'][i]
            markets = data['countries_tags'][i] or []
            ru = 'en:russia' in markets
            ordinary = ru or lang == 'ru' or code.startswith('46') or drink.search(' '.join(tags))
            names = {p['lang']: p['text'].strip() for p in (data['product_name'][i] or []) if p['text'] and p['text'].strip()}
            # Keep unnamed Russian labels for exact manual matches. The
            # builder never classifies an entry without a title automatically.
            if not names and not ru:
                continue
            generic = {p['lang']: p['text'] for p in (data['generic_name'][i] or []) if p['text']}
            description = generic.get('main') or generic.get(lang) or generic.get('en') or ''
            supplement = False
            if not ordinary:
                label = ' '.join([data['brands'][i] or '', *names.values(), description, *tags])
                if not energy.search(label):
                    if not extra.search((data['quantity'][i] or '') + ' ' + label):
                        continue
                    supplement = True
            photos = {p['key']: p for p in (images[i].as_py() or []) if p['rev'] and front.fullmatch(p['key'] or '')}
            order = ['front_ru', 'front_' + (lang or ''), 'front', 'front_en', *sorted(photos)]
            photo = None
            for key in order:
                if key not in photos:
                    continue
                image = photos[key]
                sizes = image.get('sizes') or {}
                size = next((s for s in ('400', '200') if (sizes.get(s) or {}).get('h')), None)
                if size:
                    photo = f"{key}.{image['rev']}.{size}"
                    break
            # A second pass in build.mjs admits only branded, specific
            # drink records. Russian text-only additions are reviewed separately.
            if not photo:
                if ru or not data['brands'][i] or not (tags or data['quantity'][i]):
                    continue
                supplement = True
            record = dict(code=code, brands=data['brands'][i], categories_tags=tags,
                          title=names.get('ru') or names.get('main') or names.get('en') or names.get(lang),
                          quantity=data['quantity'][i], ru=ru,
                          photo=photo)
            if set(markets) == {'en:france'}:
                record['franceOnly'] = True
            if supplement:
                record['supplementOnly'] = True
            elif not ordinary:
                record['energyOnly'] = True
            if description:
                record['generic_name'] = description
            # Node readline treats Unicode line/paragraph separators as new records.
            line = json.dumps(record, ensure_ascii=False, separators=(',', ':'))
            print(line.replace('\u2028', r'\u2028').replace('\u2029', r'\u2029'), file=output)


if __name__ == '__main__':
    extract(pq.ParquetFile(sys.argv[1]), None, sys.stdout)
