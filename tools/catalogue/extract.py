"""Export candidate labels from the official OFF food.parquet (pyarrow).
Exclude contributors and any unneeded image metadata. No network access.
"""
import json
import re
import sys
import pyarrow.parquet as pq

columns = ['code', 'brands', 'product_name', 'lang', 'categories_tags',
           'countries_tags', 'quantity', 'images.list.element.key',
           'images.list.element.rev', 'images.list.element.sizes.400.h', 'images.list.element.sizes.200.h']
drink = re.compile(r'beverages|drinks|waters|sodas|colas|nectars|juices|coffees|teas|beer|wine|spirits|sake|cider|milks|kefir|smoothies|kvass|vodka|whisk|lemonade|liqueur|квас|напит|соки|вода|морс|компот|пиво|энергет|молоко|лимонад|соджу|кефир')
front = re.compile(r'front(?:_[a-z]{2,3})?$')
code_pattern = re.compile(r'(?:[0-9]{8}|[0-9]{12,14})$')


def extract(file, groups, output):
    for batch in file.iter_batches(batch_size=4096, row_groups=groups, columns=columns):
        data = batch.to_pydict()
        for i, code in enumerate(data['code']):
            if not code or not code_pattern.fullmatch(code):
                continue
            tags = data['categories_tags'][i] or []
            lang = data['lang'][i]
            ru = 'en:russia' in (data['countries_tags'][i] or [])
            if not (ru or lang == 'ru' or code.startswith('46') or drink.search(' '.join(tags))):
                continue
            names = {p['lang']: p['text'].strip() for p in (data['product_name'][i] or []) if p['text'] and p['text'].strip()}
            photos = {p['key']: p for p in (data['images'][i] or []) if p['rev'] and front.fullmatch(p['key'] or '')}
            if not names or not photos:
                continue
            order = ['front_ru', 'front_' + (lang or ''), 'front', 'front_en', *sorted(photos)]
            for key in order:
                if key not in photos:
                    continue
                image = photos[key]
                sizes = image.get('sizes') or {}
                size = next((s for s in ('400', '200') if (sizes.get(s) or {}).get('h')), None)
                if size:
                    break
            else:
                continue
            record = dict(code=code, brands=data['brands'][i], categories_tags=tags,
                          title=names.get('ru') or names.get('main') or names.get('en') or names.get(lang),
                          quantity=data['quantity'][i], ru=ru,
                          photo=f"{key}.{image['rev']}.{size}")
            print(json.dumps(record, ensure_ascii=False, separators=(',', ':')), file=output)


if __name__ == '__main__':
    extract(pq.ParquetFile(sys.argv[1]), None, sys.stdout)
