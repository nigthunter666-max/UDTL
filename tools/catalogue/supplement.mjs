// Additional OFF labels for the offline build only. A volume or a brand
// alone is insufficient. Prefer an explicit drink type over a flavour name.
import {energyHint} from '../../supabase/functions/drink-barcode/energy.mjs';
import {catalogueText,catalogueEntry,ref} from '../../supabase/functions/drink-duplicates/reports.mjs';

// Exact exceptions from the label audit. Packaging, food, cosmetics,
// ambiguous mixed drinks and conflicting supplier identifications.
const excludedCodes=new Set([
 '59401681','00000604','3077314120264','4056489542872','4066600510666','4860009311509','3163932455007',
 '3233990000515','5410218005431','3261570006206','8410083009302','4603784366131',
 '13147563','5400141041767','4047247157575','0850014275099','0765066764043',
 '7791728241136','6002058004089','8801048921836','8801048181308','8801048921805',
 '4021375100245','6937264467574','8801048951802','6921168593576','4600338006673',
 '4680036917266','6921168599592','4607003767822','8936121111900','4600338009889','4630065251916'
].map(code=>code.padStart(14,'0')));
const liquid=/\d\s*(?:[cmdм]?[lл]|fl\.?\s*oz|lit(?:er|re)s?|литр[ао]?в?)(?:$|[ .×x,()/%])/iu;
const weight=/\d\s*(?:kg|mg|g|гр?|кг)(?:$|[ .×x,()])/iu;
const nonDrink=/powder|concentrat|supplement|syrup|teabag|tea-bag|capsule|dessert|pudding|groceries|condiment|sauce|snack|coffee-bean|ground-coffee|dry-mix|dried-|mixes|seasoning|protein-bar|dairy-cream|chocolates|cakes|biscuits|ice-cream|canned-|food-additive|baby-food|sweets|candies|candied|paste[s]?$|vegetables-based-food|meat|cheeses|jams|breads|cereals|soups|pur[eé]es|tablets|oils|vinegar|ready-meals|quarks|flour|spreads|noodles|beauty|instant-|coffee-pods|beverage-preparations|dehydrated|condensed|sweeteners|chocolate-bars|baking|nut-butters|fish-products|dough/;
const exclude=/\b(?:beverage mix|drink mix|smoothie mix|cocktail mix|pancakes?|soup mix|drink sticks|shake mix|vinegar|vinagre|aceto|acide|bars?|smoothie bars|packets?|congel[eé]|lipton yellow label|sweet tea mix|mix for|tea mix|beverage base|water enhancer|teafilters?|syrups?|hair|suntan|handwash|bubble bath|facial|softener|coconut oil|pickles|chewing gum|teabag|cake mix|coffee mix|liquid concentrate|brewing kit|starter kit|candles?|tea powder|tea dust|tea sampler|hairspray|body wash|cream liqueur mix|mead johnson|sodastream|dilution|fl[uû]te|glass|brandy glasses|frozen|freeze|ice pop|bougie|mixers?|cocktail mix|mary mix|margarita mix|daiquiri mix|mojito mix|tea fusions|infuso|bags?|loose|solubile|teabags?|herbal infusion|kola champagne|cola de caballo|lagerf[øo]rt|johnson nutrition|flavored gel|gel|gels|lollies|pet food|dog food|formula|kuchen|soaps?|hand wash|shower gel|hard soda|brewing|popcorn|infusion|tisana|sirops?|sirup|sirope|sucre poudre|syrups?|sodastream|monin|teisseire|cordial|gomme|poudre|pulver|polvo|powder\w*|instant\w*|soluble|grains?|moulu|beans?|tea bags?|capsules?|tablets?|pods?|mixers? concentrate|sticks?|sachets?|drops?|concentr(?:ate[ds]?|é[es]?|ado[s]?)|essence|liqueur flavour|candy|chocolate bars?|protein bars?|cookie\w*|biscuits?|chocolats|gumm\w+|ice ?cream|gelato|pudding|dessert|sorbet|sauces?|marinade|jam|chips|vinegar|vinaigre|balsamic|shampoo|shower|soap|lotion|perfume|toilette|parfum|toner|face|micellar|eau de (?:toilette|parfum|cologne)|cr[eè]me|condensed|evaporated|cooking|kitchen|culinaire|cuisine|for cats?|for dogs?|salad|dressing|olive|huile|oil|broth|soup|honeycomb|tuna|puree|purée|flavouring|flavoring|ketchup|dilute|popsicles?|infusettes|teebeutel|kapseln|beutel|premix|glasses|glassware|corkscrew|coasters?|pitcher|decanter|cannon|plastic cups?|corks?|containers?|fragrance|bubblebath|starter culture|lollipops?|refill|vape|e-liquid|eiscreme|bonbons?|sweets|squash|plasma|kefir grains)\b|weinessig|weinessenz|sodasirup|essig|cocktailsirup|concentrato|filtre à|à diluer|konzentrat|zum verdünnen|en polvo|para preparar|condensad|sauce|порош|концентрат|сироп|сухо[йе]|соус|шампун|гель |шоколадк|пастил|батончик|карамел|конфет|мармелад|жидкость|уксус|масло|сгущ|сметан|морожен|чипс|крем|сливки|в пакетиках|растворим|таблетк|леденц|пюре|настойка смотка|смотка упаковк| в сок[еу]|собственн.*сок|пакетирован|蒸し|粉末/iu;
const drinks=/^(?:beverages|drinks|kombuchas?|alcoholic-beverages|hard-liquors|distilled-beverages|brandys|soju|iced-teas|juices-and-nectars|dairy-drinks|fruit-and-milk-beverages|soft-drinks|waters|fruit-juices|teas|beers|cocktails|kefirs?|sodas|ayran|ciders|dietary-drink-for-sport|wines|sparkling-wines|boissons|напитки|пиво|сидр)$/;
const generic=/^(?:(?:organic|bio|classic|premium|nature|natural|pure|original|fresh|still|sparkling|red|white|black|green|iced?|fruit|orange|apple|whole|semi[- ]skimmed|skimmed|brown|light|dark|cold|soda|grape|energy|korean|craft|dry|soft|chocolate|alkoholfrei|lemon|peach|mango|pink|lait|mineral|spring|drink|beer|natural|kefir|vanilla|zero|juice|sugar|free|100%|de|sin|con|milk|aged|lager|sweet|hot|water) )*(?:ginger beer|bier|beer|cerveza|birra|bi[eè]re|milk|kefir|ayran|cocktail|smoothie|cider|brandy|champagne|gin|rum|rhum|vodka|tequila|vin|vin rouge|vin blanc|vino|wein|vino tinto|whisk[e]?y|wine|liqueur|eau|eau min[eé]rale|agua|agua mineral|wasser|mineralwasser|juice|tea|eistee|thé|thé glacé|coffee|kombucha|drink|water|beverage|cola|soju|sake|cocoa|lemonade|orange|apple|limonade|напиток|нектар|сок|пиво|сидр|водка|коньяк|вода|чай|кофе|какао|молоко|кефир|квас|тест|test)$/iu;

const types=[
 ['Соджу',/\b(?:soju|chamisul|sodju|chum churum|chumchurum)\b|соджу|소주|\bjinro\b(?!.*(?:beer|lager|makgeolli|plum wine))/],
 ['Саке',/\b(?:junmai|daiginjo|ginjo|nihonshu|sake|saké)\b|日本酒|(?:^| )саке(?: |$)/],
 ['Медовуха',/\b(?:mead|hydromel|metheglin|hidromiel|miód pitny)\b|медовух/],
 ['Настойки',/^(?:настойка|настоянка) (?:горькая|полусладкая|сладкая|на )/],
 ['Квас',/\b(?:kvass?|kwas chlebowy|gira duonos)\b|(?:^| )квас(?: |$)/],
 ['Морсы',/(?:^| )морс(?: |$)/],['Компоты',/(?:^| )компот(?: |$)/],
 ['Безалкогольные коктейли',/\bmocktails?\b|virgin (?:mojito|piña colada|cocktail)|безалкогольный коктейль/],
 ['Спортивные напитки',/\b(?:prime hydration|electrolyte sports? beverage|isotonic beverage|hydration sports? drink|sports? hydration|electrolyte (?:sports )?drinks?|gatorade|powerade|isostar|aquarius isotonic|lucozade sport|pocari sweat|sports? drink|isotonic|isot[oó]nic[ao]|isotonisch\w*|isotonique)\b|изотоник|изотонический напиток/],
 ['Чай',/\b(?:peach iced tea|white iced tea|té helado|arizona (?:blueberry white|green|sweet|peach|lemon|raspberry) tea|taiwanese milk tea|kombuch[ae]|k[oau]mbuch[aá]|kumbuch[aá]|iced?[- ]?tea|eis[- ]?tee|th[eé] glac[eé]|th[eé] froid|t[eèé] (?:freddo|helado)|cha gelado|ch[aá] gelado|t[eèé] frio|fuzetea|fuze tea|nestea|peace tea|mil[kc]h? tea|bubble tea|green tea|black tea|oolong tea|tea drink|thai tea|matcha latte|lipton ice)\b|холодный чай|чайный гриб|комбуча|айс ти|зеленый чай|зелёный чай|черный чай|чёрный чай/],
 ['Кофе',/\b(?:coffee latte|café bio latte|café con leche|iced macchiato|cold drip coffee|doubleshot espresso|espresso macchiato|caff[eè] macchiato|café au lait|espresso latte|cold coffee|ijskoffie|eiscaf[eé]|iced?[- ]?(?:coffee|latte|caff[eè]|mocha|cappuccino|espresso)|cold[- ]?brew|caff[eè] latte|caf[eé] latte|cappuccino|frappuccino|kaufland eiskaffee|eiskaffee|latte macchiato|caff[eè] freddo|kaffeegetr[aä]nk|coffee drink|coffee with milk|milk coffee|starbucks doubleshot|nescafe xpress|caf[eé] glac[eé])\b|холодный кофе|напиток кофейный|колд[ -]брю/],
 ['Цикорий',/\b(?:iced chicory|chicory latte|chicor[eé]e glac[eé]e|chicor[eé]e latte)\b|цикорий латте|латте из цикория/],
 ['Какао',/\b(?:kakao|kakaogetränk|kakao(?:getr[aä]nk|trunk|drink|milch)|kakao drink|cocoa drink|cacao drink|iced cocoa|hot cocoa|hot chocolate|chocolat chaud|boisson (?:lact[eé]e )?au cacao|chocolate a la taza)\b|напиток какао|какао с молоком/],
 ['Смузи',/\bsmoothies?\b|смузи/],
 ['Молочные коктейли',/\b(?:milk[ -]?shake|milkshakes|chocolate milk|strawberry milk|flavou?red milk|milchshake|frapp[eé] lact[eé]|batido de (?:fresa|chocolate|vainilla)|lait chocolat[eé]|lait aromatis[eé]|schokomilch|protein shake)\b|молочный коктейль|коктейль молочный/],
 ['Растительные напитки',/\b(?:(?:almond|soya?|oat|cashew|rice|hazelnut|spelt|plant|pea)[ -]?(?:milk|mylk|drink|beverage)|(?:mandel|hafer|soja|reis|dinkel)(?:milch|drink)|bebida (?:de |vegetal de )?(?:almendra|arroz|avena|soja)|boisson (?:[aà] l.?)?(?:avoine|amande|soja|riz)|lait d.(?:amande|avoine)|oatly barista)\b|(?:молоко|напиток) (?:соев|миндальн|овсян|растительн)|(?:соевое|овсяное|миндальное|растительное) молоко/],
 ['Кисломолочные напитки',/\b(?:ayran|airan|lassi|doogh|leben lait ferment[eé]|lait ferment[eé]|buttermilk|babeurre|kefir|k[eé]fir de lait|drinkable yog\w+|yog\w+ drink|drinking yog\w+|yogur bebible|yaourt [aà] boire|trinkjoghurt|drinkyoghurt|yakult|actimel)\b|ряженка|айран |питьевой йогурт|йогурт питьевой|кефир |кисломолочный напиток/],
 ['Молоко',/\b(?:fat[- ]free milk|reduced fat milk|lowfat milk|nonfat milk|full cream milk|full fat milk|organic milk|melk halfvol|halfvolle melk|volle melk|magere melk|frische milch|leche sin lactosa|fresh cow.s milk|whole milk|skimmed milk|skim milk|fresh milk|low fat milk|lactose free milk|semi[- ]skimmed milk|uht milk|cow.s milk|milk (?:2%|1%|uht)|vollmilch|fettarme milch|lait (?:entier|[eé]cr[eé]m[eé]|demi[- ]+[eé]cr[eé]m[eé]|uht)|leche (?:entera|desnatada|semidesnatada)|latte (?:intero|parzialmente scremato))\b|(?:молоко (?:цельное|питьевое|пастеризованное|ультрапастеризованное))/],
 ['Безалкогольное пиво',/(?:beer|bier|pivo|cerveza|bi[eè]re|lager|pils|heineken|пиво).*(?:non.alcoholic|alcohol.free|alkoholfrei|sans alcool|sin alcohol|0[.,]0|безалкогол)|(?:non.alcoholic|alcohol.free|alkoholfrei|безалкогольное).*(?:beer|bier|lager|пиво)/],
 ['Газированные напитки',/\b(?:(?:soft|fizzy) carbonated drink|sparkling lemonade|lemon soda|(?:grape|pineapple|ginger|fruit|black cherry|melon|cherry|watermelon|orange|lime|lemon|strawberry|lychee|cream|mandarin|raspberry|vanilla|italian|grapefruit|peach|blueberry) soda|fizzy drink|soda limonade|club soda|apfelschorle|gazoz|schweppes tonic|faygo soda|ginger (?:beer|ale)|root beer|cream soda|cola|coca[ -]?cola|coke zero|diet coke|pepsi(?:cola)?|mirinda|sprite|fanta|schweppes|7[ -]?up|dr\.? ?pepper|sanpellegrino aranciata|mountain dew|orangina|irn[ -]?bru|sunkist soda|fritz[ -]?kola|thums up|guaran[aá] antar[c]?tica|carbonated (?:drink|soft drink|beverage)|tonic water|bitter lemon|limonade|limo[n]?ata|refresco de cola|soda pop|ramune)\b|лимонад |кола |газированный напиток/],
 ['Вода',/\b(?:agua natural|agua de manantial|acqua naturale|acqua frizzante|bronwater|source water|drinking spring water|agua purificada|eau naturelle|sparkling natural water|(?:spring|mineral|purified|sparkling|drinking|natural|distilled|still|table|coconut|alkaline|artesian|flavou?red|carbonated|bottled) water|eau (?:min[eé]rale|de source|plate|gazeuse)|mineralwasser|quellwasser|agua (?:de coco|mineral|con gas|sin gas)|[aá]gua mineral|acqua minerale|woda (?:mineralna|źródlana)|seltzer water|evian|vittel|volvic|perrier|aqua minerale|borjomi)\b|питьевая вода|минеральная вода|вода (?:питьевая|минеральная)|боржоми/],
 ['Соки',/\b(?:100 ?% (?:pure )?juice|pressed juice|fruitsap|sinaasappelsap|appelsap|sok pomarańczowy|ananassaft|mangosaft|karottensaft|jablkový džús|(?:aloe vera|banana|acerola|limeade|tangerine|passion fruit|papaya|apricot|lychee|blueberry|plum|prune|tart cherry|blackcurrant|apple|orange|mango|grape|pineapple|carrot|tomato|peach|multifruit|pear|fruit|cranberry|grapefruit|pomegranate|berry|beetroot|guava|cherry|watermelon) (?:juice|nectar)|fruit juice drink|juice drink|jus d[eu'’]|pur jus|zumo de|suco de|jugo de|succo di|apfelsaft|orangensaft|multivitaminsaft|tomatensaft|traubensaft|fruchtsaft|néctar de|sok jabłkowy)\b|(?:^| )(?:сок|нектар) (?:яблоч|апельсин|томат|виноград|мульти|морков|манго|персик|гранат)/],
 ['Сидр',/\b(?:ciders?|sidra|cidre|apfelwein|strongbow|somersby)\b|сидр /],
 ['Пиво',/\b(?:india pale ale|double ipa|hazy ipa|session ipa|west coast ipa|ipa beer|ipa craft|craft ipa|irish stout|dry stout|brown ale|white ale|belgian ale|blonde ale|amber ale|red ale|golden ale|cream ale|hefe[- ]wei[ßs]s?bier|witbier|weizen bier|cerveja pilsen|helles bier|kellerbier|beer|lager|pilsner|pilsener|pils|bi[eè]re|bier|cerveza|cerveja|birra|pivo|pale ale|imperial stout|hefeweizen|weissbier|weizenbier|weißbier|doppelbock|guinness draught|heineken|budweiser|stella artois|corona extra|amstel|kronenbourg|carlsberg|tuborg|peroni|hoegaarden|desperados|leffe blonde|bud light)\b|пиво |пивной напиток/],
 ['Игристое вино',/\b(?:champagne|prosecco|cr[eé]mant|sekt|sparkling wine|spumante|cava brut|franciacorta|espumante|asti docg)\b|игристое вино|шампанское/],
 ['Вермут',/\b(?:vermut|vermouth|martini (?:rosso|bianco|extra dry|fiero|rosato))\b|вермут/],
 ['Ликёры',/\b(?:liqueur|liquore|lik[oö]r|licor|limoncello|amaretto|irish cream|baileys|jägermeister|jagermeister|triple sec|sambuca|kahlua|cointreau|disaronno)\b|лик[её]р /],
 ['Текила',/\b(?:tequila|olmeca blanco|olmeca gold|jose cuervo especial)\b|текила/],
 ['Коньяк',/\bcognac\b|коньяк (?:российский|армянский|грузинский)/],
 ['Бренди',/\b(?:brandy|armagnac|calvados|weinbrand)\b|бренди /],
 ['Водка',/\b(?:vodka|w[oó]dka|vodca|absolut (?:citron|peppar|vanilia|raspberri))\b|водка /],
 ['Виски',/\b(?:whisk(?:e)?y|bourbon whiskey|scotch whisky|jack daniel.s old no|jim beam kentucky)\b|виски /],
 ['Джин',/\b(?:dry gin|gin|bombay sapphire|gordon.s london dry)\b|джин /],
 ['Ром',/\b(?:rum|rhum|ron (?:blanco|anejo|añejo|bacardi|havana club)|bacardi carta blanca)\b|(?:^| )ром /],
 ['Вино',/\b(?:red wine|white wine|ros[eé] wine|vin (?:rouge|blanc|ros[eé])|vino (?:rosso|blanco|bianco|tinto)|rotwein|weisswein|weißwein|ros[eé]wein|cabernet sauvignon|pinot noir|pinot grigio|sauvignon blanc|chardonnay|riesling|merlot|shiraz|syrah|moscato|zinfandel|malbec|rioja reserva|bordeaux sup[eé]rieur)\b|(?:вино (?:красное|белое|розовое|сухое))/]
];

const alcoholic=new Set(['Алкогольные коктейли','Соджу','Саке','Медовуха','Настойки','Сидр','Пиво','Игристое вино','Вермут','Ликёры','Текила','Коньяк','Бренди','Водка','Виски','Джин','Ром','Вино']);
const soft=/zero (?:alc|[áa]lcool)|alcoholvrij|alkohlfrei|alkoholfri|alkoholarm|alk[. -]?(?:fri|frei)|bezalko|analcolic|alkoholiton|(?<![\d.,])0(?:[.,][0-5])?\s*%(?!\d)|(?<![\d.,])0[.,]0\b|alcohol[- ]?free|non[- ]?alcohol(?:ic)?\b|zero alcohol|sans alcool|sin alcohol|ohne alkohol|alkoholfrei|безалкогол/;
const mixes=/\b(?:cocktail|long drink|premix|spritz|mojito|margarita|pina colada|piña colada|daiquiri|bloody mary|caipirinha|sangria|sangría|hard seltzer|(?:gin|rum|whiske?y|vodka|bacardi|jack daniel.s) (?:and |with |& )?(?:tonic|lemon|soda|cola|coke|ginger|energy))\b|коктейль/;
const tagged=[
 ['Безалкогольные коктейли',/^(?:alcohol-free|non-alcoholic)-cocktails$/],
 ['Алкогольные коктейли',/^(?:alcoholic-cocktails|premixed-alcoholic-beverages|sangria|hard-seltzers|vodka-based-alcoholic-beverages|rum-based-alcoholic-beverages|gin-based-alcoholic-beverages|whisky-based-alcoholic-beverages)$/],
 ['Спортивные напитки',/^(?:dietary-drink-for-sport|isotonic-beverages|sports-beverages|electrolyte-drinks|isotonic-drinks)$/],
 ['Чай',/^(?:kombuchas?|tea-based-beverages|still-soft-drink-with-tea-extract|ice-teas)$/],
 ['Соки',/^(?:juices-and-nectars|still-fruit-soft-drinks?|still-fruit-soft-drink-with-sugar|jugos|nectars|fruit-nectars|fruchtsäfte|pure-fruit-juices)$/],
 ['Растительные напитки',/^(?:soy|almond|oat|rice|hazelnut|spelt|plant|cashew)-based-drinks$/],
 ['Кисломолочные напитки',/^(?:lassi|ayran|fermented-milk-drinks|doogh|buttermilks|drinking-yoghurts)$/],
 ['Молочные коктейли',/^(?:fruit-and-milk-beverages|milk-shakes)$/],
 ['Вода',/^(?:drinking-water|spring-water|mineral-water|bottled-water|sparkling-water)$/],
 ['Пиво',/^(?:shandy|lagers|pilsners|beer-based-alcoholic-beverages|pale-ales|stouts|ales)$/],
 ['Бренди',/^(?:brandys|armagnacs?|calvados)$/],['Виски',/^(?:bourbons|scotch-whiskies)$/],
 ['Саке',/^sakes?$/],['Соджу',/^sojus?$/],['Медовуха',/^(?:hydromels?|meads?)$/],
 ['Какао',/^(?:chocolate-drinks|cocoa-beverages|hot-chocolates)$/]
];
// The selected category is not enough by itself. Require a second,
// independent indication of the drink type on these text-only records.
const namedDrinks=[
 ['Газированные напитки', /^(?:sodas|colas)$/, /\b(?:soda|ginger ale|cream soda|cola|carbonated (?:drink|beverage)|fizzy drink|sparkling (?:lemonade|fruit|grape|orange)|root beer|soft drink|sarsaparilla)\b/],
 ['Вода', /^waters$/, /\b(?:waters?|seltzer)\b/],
 ['Молоко', /^milks$/, /\b(?:milk|milch|leche|lait|melk)\b/],
 ['Молочные коктейли', /^chocolate-milks$/, /\bchocolate milk\b/],
 ['Кофе', /^iced-coffees$/, /\b(?:ice[ds]? coffee|iced latte|cold brew|frappuccino)\b/],
 ['Текила', /^tequilas$/, /\btequila\b/],
 ['Безалкогольное пиво', /^(?:alcohol-free|non-alcoholic)-beers$/, /\b(?:non alcoholic|alcohol free|alkoholfrei|non-alcoholic|alcohol-free|sin alcohol)\b/],
 ['Пиво', /^beers$/, /\b(?:ales?|beer|bi[eè]re|pils|lager|stout|ipa|weizen|pale ale|witbier|blond|blonde|bier|pilsner|helles|radler)\b/]
];
const trademark=/\b(?:coca[ -]?cola|pepsi(?:cola)?|fanta|sprite|orangina|schweppes|mirinda|gatorade|powerade|7[ -]?up|dr\.? ?pepper|evian|suntory|heineken|guinness|stella artois|absolut|smirnoff|jack daniel.s|jinro|chamisul|borjomi|san pellegrino|lipton|volvic|perrier|nestea|pocari sweat|yakult|actimel|fuzetea|fuze tea|mountain dew|tropicana|oatly)\b/;
const rejectBrand=/^(?:ооо|зао|ао|ип|пао|оао|unbranded|no brand|sans marque|inconnu|unknown|n\/a|нет|noname|generic|test)(?:\s|$)/i;
const foreign=/[^\p{L}\p{M}\p{N}\p{P}\p{Z}&+°%]/gu;
function key(s){return s.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,'')}
export function supplement(p){
 const title=catalogueText(p.title);
 // Review Russian additions separately, including short names on local labels.
 if(p.ru||excludedCodes.has(p.code.padStart(14,'0'))||!/[а-яёa-z]{2}/iu.test(title)||/\b(?:sample|example|test|dummy|unknown)\b|тестовый|смотк|тапка|кофтин|бачок|овощная смесь|пакетик|ёлочн|молочная смесь/iu.test(title))return;
 if(!title||title.length>108||/^(?:009999\d+|00000000\d+|2\d{7}|2\d{11,12}|0{6,}\d{6,})$/.test(p.code)||/^0+$/.test(p.code))return;
 const qty=p.quantity||'';
 const tags=p.categories_tags.map(t=>t.toLowerCase().replace(/^[a-z]{2}:/,''));
 const taggedBeverage=tags.some(t=>drinks.test(t));
 const volume=liquid.test(qty)||liquid.test(title);
 if(/^(?:[0-9]|[1-4]\d)\s*(?:мл|ml)$/iu.test(qty))return;
 const labelType=!p.photo&&namedDrinks.find(([,type,words])=>type.test(tags.at(-1))&&words.test(title.toLowerCase()))?.[0];
 const explicit=labelType||tagged.find(([,re])=>tags.some(t=>re.test(t)))?.[0];
 if(!taggedBeverage&&!volume&&!explicit)return;
 if(weight.test(qty)||weight.test(title)||tags.some(t=>nonDrink.test(t)&&t!=='beverages-and-beverages-preparations'))return;
 const raw=catalogueText(p.brands).split(',')[0].trim();
 const brand=raw.length<=32&&!rejectBrand.test(raw)?raw.replace(/(?:,?\s+(?:Inc|Ltd|LLC|GmbH|Corporation)\.?)$/i,''):'';
 // No licensed cover: require a named brand plus a beverage designation
 // and a liquid quantity or a specific category supplied by the source.
 if(!p.photo&&(!p.supplementOnly||key(brand).length<2||!/[a-zа-яё]{2}/iu.test(brand)||
    /^(?:no name|other|none|drink|beverages|soft drinks|brand|unspecified|unknown brand)$/i.test(brand)||
    !volume&&!labelType&&!tags.some(t=>/^(?:energy-drinks|sports-drinks|iced-teas|sodas|colas|waters|kombuchas?|(?:[a-z-]+-)?juices|beers|non-alcoholic-beers)$/.test(t))))return;
 const label=(title+' '+brand).toLowerCase().replace(/[–‑—]/g,'-').replace(/\s+/gu,' ').trim();
 if(exclude.test(label+' '+(p.generic_name||''))||/\b(?:zero proof|hard kombucha|sparkling tea wine|sake kasu|rice vinegar|rice seasoning|vinegar|coffeemate|creamers?|dilutable|punch mix|coconut (?:cream|milk)|infant|essig|squash|supa|deodorant|antiseptic|lactofermented vegetables|lemon juice|lime juice|pear puree|apple sauce)\b|детская смесь|горячий шоколад растворимый|приправа|кисель|мыло|для волос|для тела|сок лимона|сок лайма|глазурь|для детей с|сухая смесь/.test(label))return;
 if(labelType&&/\b(?:mix|baking|powdered|prep|packets?|concentrates?|flavou?r drops|chocolate bar|milk chocolate|organic coconut milk|plant milk|protein shake|rice milk|whipped|supplements?|formula|infants?|moisturiz\w*|tonic concentrate|sweetened condensed|vapor|soya?|egg nog|yog\w+|pepper sauce|mixes|spray|almond|buttermilk|fermented|creamers?|oat|non dairy|coconut milk|cashew milk|nut milk)\b/.test(label))return;
 if(labelType==='Вода'&&/floral|toilette|beauty|liquid|soda|sweetener|water drink|tonic water|water enhancer|cactus water|vitamin powder|water mix|alcohol|juice|milk|hydrating|flavour drops|rose water/.test(label))return;
 if(labelType==='Молоко'&&/\b(?:chocolat[e]?|strawberry|vanilla|flavou?red|banana|choco|crema|custard|shake|hemp|kefir|bio drink|breast|powder|peanut|cacao|syrup|mix|caramel)\b/.test(label))return;
 const hasBrand=trademark.test(label);
 if(!brand&&!hasBrand&&generic.test(title))return;
 if(!volume&&!explicit&&!hasBrand&&!brand)return;
 const booze=tags.includes('alcoholic-beverages')||tags.includes('hard-liquors')||/\d[.,]?\d*\s*%\s*(?:alc|vol|abv)/i.test(title+' '+qty);
 const free=soft.test(label)||tags.some(t=>/^(?:non-alcoholic|alcohol-free)-/.test(t));
 const energy=!p.photo&&energyHint(title,brand,tags,qty,p.generic_name||'');
 let cat=explicit||(energy?'Энергетики':undefined);
 if((mixes.test(label)||/\b(?:vodka|gin|rum|whisk[e]?y)\b.*\b(?:seltzer|lemonade|tonic|soda|cola|sprite|ice tea)\b/.test(label))&&booze&&!free)cat='Алкогольные коктейли';
 if(!cat)cat=types.find(([,re])=>re.test(label))?.[0];
 if(cat==='Пиво'&&(free||/\b(?:munkholm|fripa|clausthaler)\b/.test(label)||/\bzero\b(?![- ](?:carb|sugar|gluten))/.test(label)))cat='Безалкогольное пиво';
 if(['Вино','Игристое вино','Сидр'].includes(cat)&&/\bzero\b/.test(label))return;
 if(!alcoholic.has(cat)&&cat!=='Безалкогольные коктейли'&&/\b(?:jack daniel.s|jack daniels|bacardi|vodka|tequila|gin|rum|whisk[e]?y|spirits?|liqueur|hard seltzer|alcoholic cocktail|hard lemonade)\b/.test(label))return;
 if(cat==='Газированные напитки'&&/\b(?:bier|mixery|lager|rum|whisk[e]?y|vodka|jack daniel.s|bacardi|cider|beer cocktail|radler)\b/.test(label))return;
 if(cat==='Безалкогольное пиво'&&/\b(?:ginger|root) beer\b/.test(label))return;
 if(!cat||alcoholic.has(cat)&&free||!alcoholic.has(cat)&&booze&&!free)return;
 if(cat==='Какао'&&/\bkakao\b/.test(label)&&!tags.includes('dairy-drinks')&&!/kakaogetränk|kakao drink/.test(label))return;
 if(['Кофе','Какао','Молоко','Чай'].includes(cat)&&/ice[- ]?cream|sorbet|sahne|creamer|granos|eiscreme|speiseeis|crème|arôme|iced dessert|almond or|infant|granule|kapsel|cereal|cleanser|biscuit|beutel|coffee liqueur|extrait|concentr|bodymilk|body milk|breast milk|soap|coffee filter|brûlée|instant/.test(label))return;
 if((cat==='Кофе'||cat==='Какао'||cat==='Цикорий'||cat==='Молоко'||cat==='Растительные напитки'||cat==='Молочные коктейли')&&!volume&&!labelType)return;
 if(cat==='Вино'&&/grappa|distill|brandy|vinegar|vinagre|balsam|aceto|non.alcoholic|vinegar|aroma|bi[eè]re|vermouth|eau.de.vie|liqueur|lique[u]?r|mustard|grape juice|flavo[u]?r|whisky|beer/.test(label))return;
 if(['Водка','Ром','Виски','Джин','Текила','Бренди','Коньяк'].includes(cat)&&/\b(?:lager|beer|soda|cream|radler|mixer|seltzer|lemonade|tonic|cola|punch|liqueur|stout)\b/.test(label))return;
 if(cat==='Алкогольные коктейли'&&(!booze||/\bmix\b/.test(label)))return;
 if(cat==='Чай'&&(!volume&&!explicit&&!/iced?[- ]?tea|eistee|kombuch|fuzetea|nestea|thé glacé/.test(label)||/tea bags|tea leaves|capsule|loose tea|shade grown/.test(label)))return;
 if(cat==='Соки'&&/\b(?:soda|cola|ice tea|lemonade|fanta|schweppes|sparkling water|kombucha|sports drink|tonic water)\b/.test(label))return;
 if(cat==='Кисломолочные напитки'&&/water kefir|k[eé]fir (?:de fruit|d.eau)|fruit kefir|coconut kefir|kéfir de agua|wasserkefir|kefir water/.test(label))return;
 if(cat==='Газированные напитки'&&/still |non[- ]carbonated|негазирован|hard soda|stilles|sparkling wine/.test(label))return;
 if(cat==='Вода'&&/soda|alcohol|limonade|lemonade|mist|brume|hydrating|cosmet|cream|tonic|cola|beer|body |rose water|floral|essenti|spray/.test(label))return;
 if(alcoholic.has(cat)&&cat!=='Алкогольные коктейли'&&mixes.test(label))return;
 if(alcoholic.has(cat)&&!booze&&!volume&&!explicit)return;
 if(alcoholic.has(cat)&&!booze&&/\b(?:juice|candy|chocolate|apple cider|flavo[u]?r|barrel aged|soft drink|soda|sparkling water|cherry cola|coffee|ice tea|cheese|apple juice|cola|balsamico|brandy sauce)\b/.test(label))return;
 if(cat==='Пиво'&&/lagerf|beer yeast|yeast extract|bierhefe|beer batter|beer bread|batter mix/.test(label))return;
 if(cat==='Кисломолочные напитки'&&/kefir|k[eé]fir/.test(label)&&/aqua|agua|kombu|limon|ginger|fruits?|lemonade|limo |alkoholfrei|lemon|soda|fizzy/.test(label))return;
 if(cat==='Газированные напитки'&&/^(?:fanta|sprite)sy|cola de |hard seltzer|water kefir|cider|lemonade concentrate/.test(label))return;
 if(!taggedBeverage&&!explicit&&!energy&&tags.length&&!tags.every(t=>/^(?:plant-based-foods-and-beverages|dairies|milk|dairy-products|fermented-foods|fermented-milk-products|dairy-drinks|coffees|non-alcoholic-beverages|waters|alcohols|alcohol|alcoholic-beverages|soft-drinks|alcoholic-drinks|tea-based-beverages)$/.test(t)))return;
 if(!taggedBeverage&&!explicit&&!brand&&!hasBrand&&key(title).length<8)return;
 let name=brand&&key(brand)&&!key(title).includes(key(brand))&&!key(brand).includes(key(title))?brand+' '+title:title;
 name=catalogueEntry({cat,name:name.replace(foreign,' ').replace(/(?:\s+\d+\s*x)?\s*[,|–-]+$/,'').replace(/\s+\d+\s*x$/i,'')}).name;
 const short=name.replace(/\s+\d+(?:[.,]\d+)?\s*(?:л|мл|cl|ml|l|литр(?:а|ов)?)\.?$/iu,'').trim();
 if(!brand&&!hasBrand&&generic.test(short))return;
 if(short.length>=4&&!generic.test(short))name=short;
 if(!/[a-zа-яё]{2}/iu.test(name)||name.length<3||name.length>90||generic.test(name)||/[<>]|&(?:#?\w+);|https?:|\[UDTL|�/i.test(name)||ref({cat,name}).endsWith(':'))return;
 return [p.code,cat,name,p.photo,p.ru,!explicit&&energy!=='tag',!!brand||hasBrand]
}
