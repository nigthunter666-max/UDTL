# Распознавание штрихкодов UDTL

В `v1/reader.mjs` находится сборка [ZXing JS](https://github.com/zxing-js/library) 0.23.0 с декодерами EAN-8, EAN-13, UPC-A. Copyright ZXing authors, [Apache License 2.0](LICENSE-ZXing). Изменения для UDTL включают выбор форматов, обёртку `decoder.js`, сборку и минификацию. Модуль загружается с сайта UDTL по требованию. В демо он встроен в HTML.

Чтобы воспроизвести сборку из корня проекта в Bash, установите зависимости во временный каталог.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund @zxing/library@0.23.0 esbuild@0.25.12
NODE_PATH="$deps/node_modules" "$deps/node_modules/.bin/esbuild" scanner/decoder.js \
  --bundle --minify --target=es2020 --format=esm --outfile=scanner/v1/reader.mjs \
  --banner:js='/*! ZXing JS 0.23.0, Copyright ZXing authors. Apache-2.0, see ../LICENSE-ZXing. Bundled and minified for UDTL. */'
```

Тестовые этикетки в `tests/fixtures` созданы через bwip-js 4.7.0. Для проверки обработчика с настоящим SDK и локальной имитацией сети нужен Node.js 24.

```sh
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund @supabase/supabase-js@2.120.0
NODE_PATH="$deps/node_modules" node tests/barcode-edge.mjs
```

## Сервер

Workflow Deploy UDTL barcode registry развёртывает только функцию `drink-barcode`. Она проверяет токен в Supabase Auth. Для привязки она запрашивает `udtl_tiers21` от имени пользователя и берёт название и категорию из его собственной оценки. Первая привязка создаёт закрытый контейнер Storage `udtl-drink-codes-v1`. Ключ серверной роли используется внутри функции только для доступа к этому контейнеру.

В `codes/<GTIN-14>.json` сохраняются категория и название. Запись создаётся без перезаписи. Два одновременных запроса получат привязку, которая сохранилась первой. Для ограничения числа привязок есть шесть мест на один идентификатор фото оценки в `limits/<идентификатор>/<номер>.json`. Поиск и повтор того же запроса дополнительных мест не занимают. Редактирование рейтинга и привязка кода выполняются двумя запросами. При сбое второго запроса оценка остаётся опубликованной, привязку можно повторить через карточку. Если привязка ошибочна, её может исправить владелец проекта в закрытом контейнере.
