# Распознавание штрихкодов UDTL

В `v2/reader.mjs` находится сборка [ZXing JS](https://github.com/zxing-js/library) 0.23.0 с декодерами EAN-8, EAN-13, UPC-A, QR и Data Matrix. Copyright ZXing authors, [Apache License 2.0](LICENSE-ZXing). Изменения для UDTL включают выбор форматов, обёртку `decoder.js`, сборку и минификацию. Модуль загружается с сайта UDTL по требованию. В демо он встроен в HTML.

Чтобы воспроизвести сборку из корня проекта в Bash, установите зависимости во временный каталог.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund @zxing/library@0.23.0 esbuild@0.25.12
NODE_PATH="$deps/node_modules" "$deps/node_modules/.bin/esbuild" scanner/decoder.js \
  --bundle --minify --target=es2020 --format=esm --outfile=scanner/v2/reader.mjs \
  --banner:js='/*! ZXing JS 0.23.0, Copyright ZXing authors. Apache-2.0, see ../LICENSE-ZXing. Bundled and minified for UDTL. */'
```

Тестовые этикетки в `tests/fixtures` созданы через bwip-js 4.7.0. Для проверки обработчика с настоящим SDK и локальной имитацией сети нужен Node.js 24.

```sh
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund @supabase/supabase-js@2.120.0
export NODE_PATH="$deps/node_modules"
node tests/barcode-registry.mjs
node tests/barcode-edge.mjs
node tests/publish-edge.mjs
```

## Сервер

Публикация выполняется из main через Deploy UDTL barcode registry и Deploy UDTL photo publishing. Обе функции проверяют сеанс через Supabase Auth. Служебный ключ используется только для закрытого хранилища.

Браузер декодирует этикетку локально. Он проверяет контрольную цифру GTIN, извлекает идентификатор товара из GS1 AI 01 или GS1 Digital Link и отбрасывает серийные номера и параметры ссылок. Ссылки из QR не открываются. Для видеопотока требуются два одинаковых последовательных результата.

`drink-barcode` сначала проверяет `codes/<GTIN-14>.json` в `udtl-drink-codes-v1`. Поиск `lookup` возвращает общие данные карточки. Для нового кода запрос `product` получает данные из [Open Food Facts](https://world.openfoodfacts.org/data) и проверяет номер, теги напитка, название и адрес изображения. Категории определяются таблицей в `registry.mjs`. Фотографии принимаются только с images.openfoodfacts.org, до 115 000 байт в формате JPEG. Используются данные ODbL и фотографии CC BY-SA 3.0. Первая запись фиксирует метаданные, URL и SHA-256. Перезапись привязок со стороны клиента отключена. Старые привязки UDTL сохраняются.

Для новых карточек `publish-rating` проверяет номер, поля и контрольную сумму изображения. При наличии `udtl_xp57` фотографии отмечаются как каталожные. При повторной отправке тот же ключ сохраняет защиту от дублей. Старые фотографии по-прежнему доступны участникам с правом просмотра.

Клиент UDTL проверяет код также при записи отзыва на существующую карточку. Старый RPC `udtl_tiers21` остаётся отдельной точкой входа. Прямые обращения к нему не проходят через Edge Functions. Доступ к сканеру не доказывает физическое владение упаковкой.
