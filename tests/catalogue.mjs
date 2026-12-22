import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveCode,gtin} from '../supabase/functions/drink-barcode/registry.mjs';
import {frontURL,photoURL,archiveURL,identify} from '../supabase/functions/drink-barcode/product.mjs';
import correctedPackages from '../supabase/functions/drink-barcode/corrections113.json' with {type:'json'};
import {partition,partitionIndex,seededProduct} from '../supabase/functions/drink-barcode/seed.mjs';
import {categories,ref} from '../supabase/functions/drink-duplicates/reports.mjs';
import data from '../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import {pairs,originalLabel} from '../tools/catalogue/clean1107.mjs';
import verified from '../tools/catalogue/verified1106.json' with {type:'json'};
import samples from '../tools/catalogue/reviewed.json' with {type:'json'};
import {retail,byCategory} from '../tools/catalogue/retail.mjs';
import {supplement} from '../tools/catalogue/supplement.mjs';
import {volumeMl} from '../tools/catalogue/volume.mjs';
import reference from '../tools/catalogue/preparations.json' with {type:'json'};
import {cleanLabel,buildIndex,search,exactCodes,preparationMatches,lineFor} from '../scanner/catalogue.mjs';
// Allow for base64 transport of sources plus multipart overhead. Supabase
// rejects oversized functions even when all individual files fit the limit.
const base=new URL('../supabase/functions/drink-barcode/',import.meta.url);
const assets=['index.ts','product.mjs','energy.mjs','registry.mjs','misses.mjs','seed.mjs','requests.mjs','photos.mjs','illustrations.json','corrections113.json','catalogue.json','../drink-duplicates/reports.mjs'];
const bytes=assets.reduce((n,path)=>n+readFileSync(new URL(path,base)).length,0);
assert(bytes*4/3+200_000<5_000_000,'drink-barcode exceeds deployment budget');
assert.equal(data.upperBounds.length,data.blocks.length);
assert.equal(data.revision,createHash('sha256').update(JSON.stringify([data.categories,data.files,data.blocks,data.packageMl,data.preparations])).digest('hex'));
assert.equal(new Set(data.files).size,data.files.length);
assert(data.files.length>0&&data.files.every(file=>typeof file==='string'&&file));
console.log('PASS drink-barcode source size budget',bytes);
// The diagnostic lookup sees scan-only packaging but never guesses a
// flavour from the prefix of a shorter valid code.
const checks=['4680232932629','04680232932629','14680232930035','46007742','4690363226269','468023293'];
const exact=await exactCodes(data,checks);
assert.deepEqual(exact.slice(0,4).map(row=>row.code),['4680232932629','4680232932629','14680232930035','46007742']);
assert.deepEqual(exact.slice(4),[null,null]);
const packages=[
 ['4600494519475','Энергетики','Adrenaline Rush Nature'],
 ['4600494000171','Вода','Aqua Minerale газированная'],
 ['4601751008299','Молоко','Вкуснотеево Молоко ультрапастеризованное 2,5%'],
 ['4601751003119','Кисломолочные напитки','Вкуснотеево Кефир 1%'],
 ['4602441011346','Газированные напитки','Черноголовка Крюшон']
];
const matched=await exactCodes(data,packages.map(([code])=>gtin(code)));
assert.deepEqual(matched.map(({code,cat,name})=>[code,cat,name]),packages);
const rows=await buildIndex(data);
for(const [raw,clean] of [
 ['Evian 0,5l PET','Evian 0,5 л'],['Diet Pepsi 330ml can','Diet Pepsi 330 мл'],
 ['7up 1.5L','7UP 1,5 л'],['Monster Monster Energy','Monster Energy'],
 ['Coca Cola Zero Sugar','Coca-Cola Zero Sugar'],['Pepsi MAX Lime','Pepsi MAX Lime'],
 ['ПЭТ','ПЭТ'],['Квас 0,0%','Квас 0,0%']
])assert.equal(cleanLabel(raw),clean);
for(const [a,b,cat,old,name] of pairs){
 const hits=await exactCodes(data,[a,b]);
 assert.deepEqual(hits.map(item=>item.name),[name,name]);
 for(const code of [a,b]){
  const item=await seededProduct(gtin(code));
  assert.deepEqual([item.cat,item.name,item.off],[cat,name,code])
 }
 assert.equal(new Set(hits.map(ref)).size,1);
 assert.deepEqual(search(rows,{query:old,cat}).items.filter(item=>[a,b].includes(item.code)).map(item=>item.code).sort(),[a,b].sort())
}
const ranked=['Water Pepsi','Pepsi Lime','Pepsi'].map((name,i)=>({code:''+i,name,cat:'Газированные напитки',flags:i?0:1,key:null}));
assert.deepEqual(search(ranked,{query:'pepsi'}).items.map(x=>x.code),['2','1','0']);
const pipeline=rows.filter(x=>x.code==='5060639123582');
for(const query of ['монстер пайплайн панч','монстр пайплайн puncH','монстер пайплайн pucnh','vjycnth','ьщтыеук']){
 assert.equal(search(pipeline,{query}).items[0]?.code,'5060639123582',query)
}
assert.equal(search(pipeline,{query:'монстер пайплайн 3583'}).total,0);
assert.equal(search([{...pipeline[0],code:'4600774211111'}],{query:'46007742'}).total,0);
assert.equal(search([{...pipeline[0],code:'4600774211111'}],{query:'460077'}).total,1);
assert.equal(search(rows,{query:'горила mango coconut'}).items.some(r=>r.code==='4870022003312'),true);
assert.equal(lineFor('Монстр'),lineFor('Monster Energy'));
assert.equal(lineFor('Берн'),1);
assert.equal(lineFor('4676090120254'),undefined);
assert.equal(lineFor('Monster Mango'),undefined);
const tropical=search(rows,{brand:'Monster Energy',taste:'Тропики',sugar:'zero'});
assert(tropical.items.some(row=>row.code==='4676090120254'));
assert(tropical.items.every(row=>/манго|гуав|mango|guava|tropic|tropical|kiwi|pineapple/iu.test(row.display||row.name)));
const labels=['Газировка','Напиток без сахара','Сок без добавленного сахара','Чай меньше сахара']
 .map((name,i)=>({name,code:'1000'+i,cat:'Чай',flags:0,key:null}));
for(const [i,sugar] of ['zero','added','less'].entries()){
 assert.deepEqual(search(labels,{sugar}).items.map(x=>x.code),[labels[i+1].code])
}
console.log('PASS brand aliases, combined filter, unknown and distinct sugar claims');
assert.equal(rows.length,data.stats.codes);
const searchResults=(query,filters={})=>search(rows,{query,...filters});
for(const [query,cat,code] of [
 ['джинро лимон','Соджу','8801048181421'],['сунхари яблоко','Соджу','8802340112175'],
 ['дассай 45','Саке','4936446010067'],['акаши тай','Саке','4970860778004'],
 ['чинзано россо','Вермут','8000020616009'],['сангария какао','Какао','4902179008732'],
 ['бурбон','Какао','4901360336968'],['черноголовка 1116','Газированные напитки','4602441021116']
]){
 const found=searchResults(query,{cat,ru:true}).items;
 assert(found.some(item=>item.code===code),query);
 assert.equal((await seededProduct(gtin(code)))?.cat,cat);
 assert.equal(searchResults(query+' 0000',{cat,ru:true}).total,0)
}
assert.equal(searchResults('черноголовка 1116',{ru:true}).total,1);
assert(!searchResults('1116').items.some(r=>r.code==='4602441021116'));
assert.equal(searchResults('8801048181421',{cat:'Саке'}).total,0);
for(const [q,full] of [['рб','red bull'],['CC','Coca-Cola'],['мэ','Monster Energy'],['чг','Черноголовка'],['адр','Adrenaline Rush'],['фап','Flash Up']]){
 const results=searchResults(q);
 assert(results.total>0);
 assert.deepEqual(results,searchResults(full))
}
for(const [mixed,query] of [['Моnster Еnergy','Monster Energy'],['Сосa-Сola','Coca-Cola'],['Вurn','Burn']]){
 assert.deepEqual(searchResults(mixed),searchResults(query))
}
for(const [code,display] of [
 ['4600494687587','Adrenaline Rush Гуанабана-Лайм'],['4600721000196','Volt Energy Ягодное драже'],
 ['5060608742707','Burn Тропический микс'],['5060639125395','Black Monster Energy Ultra'],
 ['5056784915660','Monster Energy Ultra Peachy Keen'],['5060639121700','Monster Energy Juice Mango']
]){
 const item=searchResults(code).items[0];
 assert.equal(item.display,display);
 assert.equal(item.name,(await exactCodes(data,[code]))[0].name);
 assert(searchResults(display).items.some(r=>r.code===code),display)
}
const separated=[{code:'4006381333931',name:'Monster Energy Ultra Paradise',cat:'Энергетики',key:null,flags:1}];
assert.equal(search(separated,{query:'paradise monstре'}).total,1);
assert.equal(search(separated,{query:'paradise mosnter'}).total,1);
assert.equal(search(separated,{query:'paradsie mosnter'}).total,0);
assert.equal(search(separated,{query:'paradise mosnter 3991'}).total,0);
const mango=[{code:'4006381333931',name:'Сок Манго',cat:'Соки',key:null,flags:1}];
for(const query of ['маног','Mnago','mango','мангго','Манко'])assert.equal(search(mango,{query}).total,1,query);
for(const query of ['4006381333932','mango 3991','арабика'])assert.equal(search(mango,{query}).total,0,query);
const vintages=[{code:'4680000002021',name:'Gran',cat:'Вино',key:null,flags:1},
 {code:'4600000000000',name:'Gran 2021',cat:'Вино',key:null,flags:1}];
assert.deepEqual(search(vintages,{query:'Gran 2021'}).items.map(x=>x.name),['Gran 2021']);
assert.equal(search(vintages.slice(0,1),{query:'Gran 2021'}).items[0].name,'Gran');
for(const [value,ml] of [['1,25 л',1250],['0.72 L',720],['330мл',330],['33 cl',330],['1.5l',1500]])assert.equal(volumeMl(value),ml);
for(const value of ['500 г','0.5 kg','4 x 250 ml','330мл × 2','0,0001 л','1000 л','1','',null])assert.equal(volumeMl(value),undefined);
assert.equal(data.packageMl['4936446010111'],300);
assert.equal(data.packageMl['4936446010067'],720);
assert.equal(data.packageMl['4602441022533'],undefined);
assert.equal(data.packageMl['4602441021116'],2000);
assert.deepEqual(preparationMatches(data,{query:'04607081900425'}),[{code:'4607081900425',name:data.preparations['4607081900425']}]);
assert.equal(preparationMatches(data,{cat:'Цикорий'}).length,reference.length);
assert.equal(preparationMatches(data,{query:'черникой',cat:'Цикорий'}).length,2);
assert.equal(preparationMatches(data,{query:'цикорий',cat:'Кофе'}).length,0);
assert.equal(preparationMatches(data,{query:'46070819'}).length,0);
assert.equal(preparationMatches(data,{query:''}).length,0);
for(const [code,name] of reference){
 assert.equal(data.preparations[code],name);
 assert.equal(await seededProduct(gtin(code)),null);
 assert.deepEqual(await exactCodes(data,[code]),[null]);
 assert.equal(searchResults(code).total,0)
}
console.log('PASS Cyrillic labels, suffixes, package sizes and separate instant chicory reference');
const scanOnly=[...retail.values()].filter(item=>item.unit);
const orange='4630372408003';
assert.equal(searchResults(orange,{ru:true}).items[0]?.name,'Reckful Energy Orange Blast Zero Sugar');
const rawOrange=(await partition(partitionIndex(gtin(orange)))).find(([code])=>code===orange);
const marketUpdates=rawOrange[4]&1?0:1;
assert.equal(searchResults('',{ru:true}).total,data.stats.russia+marketUpdates-scanOnly.filter(item=>item.market==='RU').length);
assert(scanOnly.length>0);
for(const {code,cat,name,unit,market} of scanOnly){
 assert.deepEqual(searchResults(code,{cat,ru:true}).items,market==='RU'?[{code,cat,name}]:[]);
 assert.deepEqual(searchResults(gtin(code)).items,[{code,cat,name}]);
 assert(!searchResults(name).items.some(item=>item.code===code));
 assert(!searchResults(code.slice(0,10)).items.some(item=>item.code===code));
 const pack=await seededProduct(gtin(code)),can=await seededProduct(gtin(unit));
 assert.equal(pack.udtl,gtin(code));
 assert.equal(ref(pack),ref(can))
}
console.log('PASS single-flavour packs resolve on exact scans with their own GTIN and shared rating');
assert.equal(searchResults('Милкис').total,searchResults('milkis').total);
assert(searchResults('milkis').total>0);
for(const query of ['Адреналин','Adrenaline Rush']){
 // Both photo-backed originals are now included in the Russian market.
 assert.deepEqual(searchResults(query).items.slice(0,2).map(item=>item.code),['4600494223013','4600494694202'],query)
}
for(const [query,code] of [
 ['добрый мультифрукт','4607042434891'],['dobry multifrukt','4607042434891'],
 ['04602441021116','4602441021116']]){
 assert.equal(searchResults(query).items[0].code,code,query)
}
for(const [query,code] of [['Джинро Чамисуль','8801048951406'],['Леру Чикоре латте','3067140044971']]){
 assert(searchResults(query).items.some(item=>item.code===code),query)
}
for(const [query,code] of [
 ['фанта персик','6954767440576'],['фанта виноград','6954767445175'],
 ['аква минерале актив цитрус','4600494601538'],['неко дринкс арбуз','4630037754803'],
 ['Старбакс фраппучино','5711953204074'],['тропи боба матча','8935048620403']
])assert(searchResults(query,{ru:true}).items.some(item=>item.code===code),query);
assert.equal(searchResults('фанта персик',{cat:'Чай'}).total,0);
assert(!searchResults('фанта виноград',{ru:true}).items.some(x=>x.code==='6954767440576'));
const mandarins=searchResults('черноголовка мандарин',{ru:true}).items;
for(const code of ['4602441021031','4602441021093','4602441021116','4602441022533','4602441022540']){
 assert(mandarins.some(x=>x.code===code),code)
}
assert.equal(new Set(mandarins.map(ref)).size,1);
assert.equal(searchResults('4602441021116',{cat:'Соки'}).total,0);
assert.equal(searchResults('4690363226269').total,0);
assert.equal(searchResults('4602441021117').total,0);
assert.equal(searchResults('!!!!!').total,0);
assert.equal(searchResults('',{offset:20}).items[0].name,rows[20].name);
console.log('PASS local catalogue search, transliteration, flags, paging, category and exact GTIN');
// Filter only the embedded France-only automatic inventory. Mixed markets,
// manually read labels and a Russian retailer override remain searchable.
for(const code of ['3000000011133','3000000017401']){
 assert.equal(searchResults(code).total,0);
 assert.equal(await seededProduct(gtin(code)),null)
}
for(const code of ['3011932000805','3067140044971'])assert.equal(searchResults(code).total,1);
for(const [code,cat] of [
 ['3179732394514','Газированные напитки'],['3068320103624','Вода'],['4600338002521','Соки'],
 ['4687202152643','Энергетики'],['8935048620403','Чай'],['4640205260166','Газированные напитки'],
 ['5711953204074','Кофе'],['4607038707367','Молоко'],['8606108261194','Пиво'],['4673737049701','Медовуха'],
 ['8021425757203','Вермут'],['4606779301605','Молочные коктейли']
]){
 assert.equal(searchResults(code,{cat,ru:true}).items[0]?.code,code);
 assert.equal((await seededProduct(gtin(code)))?.cat,cat,code)
}
assert.equal((await seededProduct(gtin('3068320103624'))).url,frontURL('3068320103624','front_fr.3.400'));
assert.equal((await seededProduct(gtin('4600338002521'))).name,'ФрутоНяня Яблоко и слива с мякотью');
console.log('PASS France-only filter, mixed markets, Russian retail evidence and retained photos');
// Compare the actual rating keys from the packaged data. Different pack
// sizes share a rating, while juice, nectar, colour and sweetness matter.
const sameRating=[
 ['8600169600220','8600169600251'],
 ['4607050699947','4610083740227','4610083741262'],
 ['8594730331609','8594730331616'],
 ['4670155802765','4670155802802'],
 ['4620031821595','4620031821601']
];
const separateRatings=[
 ['4670155802802','4650075420362'],
 ['4620031821595','4620031821670','4620031821236','4620031821625'],
 ['4620002056841','4620002056858','4620002056865'],
 ['4630037255775','4630037257892'],
 ['7808765735945','7808765756230']
];
for(const codes of [...sameRating,...separateRatings]){
 const labels=await exactCodes(data,codes);
 assert.deepEqual(labels.map(r=>r?.code),codes);
 assert.equal(new Set(labels.map(ref)).size,sameRating.includes(codes)?1:codes.length,codes.join(', '))
}
console.log('PASS single rating for bottle sizes and separate keys for juice, nectar, colour and sweetness');
const energy={cat:'Энергетики'};
const zero='4600494666612',silver='4600494699481',original='4600494694202';
assert(searchResults('Адреналин').items.some(r=>r.code==='4600494223013'));
for(const query of ['адреналин зеро','Адреналин без сахара','Adrenaline Rush Zero Sugar','адреналин сильвер','Adrenaline Silver Energy']){
 const found=searchResults(query,{...energy,ru:true}).items;
 // The two photo-backed entries lead the results. Other package codes
 // share the same rating and can move as new GTINs are added.
 assert.deepEqual(found.slice(0,2).map(r=>r.code),[zero,silver],query);
 for(const code of ['4600494666674','4600494666681','4600494668579']){
  assert(found.some(r=>r.code===code&&r.name==='Adrenaline Rush Zero Sugar'),query)
 }
 assert(!found.some(r=>r.code===original))
}
assert(searchResults('',energy).total>=7416);
assert(searchResults('',{...energy,ru:true}).total>=98);
const localEnergy={...energy,ru:true};
for(const [query,code] of [
 ['адреналин помело ананас','4600494681622'],['Adrenaline Rush pomelo pineapple','4600494681622'],
 ['флеш ап гейм мод XP','4600682054993'],['флэш гейм мод МР','4600682055020'],
 ['монстр нитро блю','5056784917015'],['монстр рио панч','4610316843114'],
 ['монстр ультра вайолет','6974497110167'],['монстр монарх','5056784918197'],
 ['бёрн цитрусовый заряд','5449000157959'],['торнадо макс манго','7640157157054'],
 ['вольт голубика гранат','4600721023560'],
 ['адреналин нейчер','4600494519499'],['адреналин энергия чая','4600494692567'],
 ['монстр ультра виолет','5056784908228'],['монстр rehab peach tea','5060517884833'],
 ['бёрн пунш','5060466515932'],['берн цитрусовый заряд','5449000122186'],
 ['торнадо макс манго','7640157157221'],
 ['торнадо червячки','7640157156705'],['торнадо раззберри','4660676060072'],
 ['флеш бабл гам','4600682039983'],['монстр ультра зеро','4897036692202'],
 ['адреналин стронг','4600494601491'],['адреналин юдзу','4600494681660'],
 ['монстр манго локо','5060639125425'],['блэк монстр','5060335632906'],
 ['бёрн без сахара арбуз','5060895745184'],['берн голд раш','5060895747041'],
 ['торнадо шторм','7640157151564'],['торнадо макс шторм','4660676060614'],
 ['вольт зеро','4600721026936'],['Volt манго','4600721023584'],
 ['АшкуDи пурпурный виноград','4640273940960'],['HQD Purpp Grape','4640273940960'],
 ['ашкуди вишня','4640273940052'],['HQD без сахара','4640273940335'],
 ['АшкуDи гранат','4640273940977'],['НQD лимон','4640273940373'],
 ['бай баста черешня','4630300711656'],['By Баста голубая малина','4630300710208'],
 ['флеш лимонная вафля','4600682057055'],['флэш ап экзотик','4600682035466']
]){
 const item=searchResults(query,localEnergy).items.find(row=>row.code===code);
 assert(item,query);
 assert.equal(item.name,(await seededProduct(gtin(code))).name)
}
for(const [query,codes] of [
 ['Flash Up Game Mode MP',['4600682055020']],
 ['Флеш ап гейм мод ХР',['4600682054993','4600682055006']]
]){
 assert.deepEqual(searchResults(query,localEnergy).items.map(item=>item.code).sort(),codes)
}
assert(!searchResults('Вольт малина',localEnergy).items.some(item=>item.name.includes('HQD')));
assert.deepEqual(searchResults('HQD Voltage',localEnergy).items.map(item=>item.code),['4640273940434']);
for(const c of ['4630300710833','4630300710840','4630300710871','4600721026820']){
 assert.equal(searchResults(c,localEnergy).total,0)
}
console.log('PASS Russian energy brands, aliases, flavours and non-drink exclusions');
for(const [query,code] of [
 ['лит энерджи','4680232930564'],['горилла грин буст','4650243874201'],
 ['монстр энерджи bad apple','0070847901464'],['флэш mango','4600682036425'],
 ['драйв ми max','4600494600449'],['бёрн apple','5060466510982'],['джастер','4630300710680']
])assert(searchResults(query,energy).items.some(row=>row.code===code),query);
// Russian listings that look like beverages by name include tea bags,
// vapes, confectionery, capsules and seafood.
for(const code of ['8720608011797','6975069245188','6975069245065','5000159428330','4603671002258','4640057671073',
 '4680232931257','4680232930878','4680232930816','4600135101564','4600508729630','8906133402655']){
 assert.equal(searchResults(code).total,0,code);
 assert.equal(await seededProduct(gtin(code)),null)
}
for(const code of ['0815154026093','0815154022705','4800611000293','0180854000804','5900552078241']){
 assert.equal((await seededProduct(gtin(code)))?.cat,energy.cat,code)
}
console.log('PASS energy expansion, Cyrillic search, verified exclusions and retained barcode links');
// Compare the market filter, local text search and the scan result for each
// type of label, including an entry missing a name in the upstream snapshot.
for(const [cat,query,code] of [
 ['Молоко','добрыня ультрапастеризованное 2,5','4680074536719'],
 ['Кисломолочные напитки','добрыня кефир 2,5','4630241532396'],
 ['Вода','корфовская газированная','4607021850018'],
 ['Энергетики','адреналин зеро','4600494668579'],
 ['Газированные напитки','черноголовка тархун','4602441013388'],
 ['Молоко','виола 2,5','4640001732652'],
 ['Кисломолочные напитки','вкуснотеево черника','4601751025876'],
 ['Кисломолочные напитки','станция молочная кефир','4607060503111'],
 ['Вода','архыз vita негазированная','4660114240677'],
 ['Энергетики','из лавки манго кокос','4670167512560'],
 ['Газированные напитки','добрый кола ваниль','4610011501432'],
 ['Молоко','домик топлёное пастеризованное','4690228016493'],
 ['Кисломолочные напитки','биомакс чернослив','4690228017834'],
 ['Вода','новотерская целебная','4601557000046'],
 ['Энергетики','flash ultra energy','4600682025313'],
 ['Газированные напитки','черноголовка байкал','46007742'],
 ['Кисломолочные напитки','черноморский кефир','4670016860514'],
 ['Молоко','добрыня топлёное','4680074539819'],
 ['Вода','донские родники негазированная','4627079870400'],
 ['Энергетики','lit energy blueberry','4680232930168'],
 ['Газированные напитки','черноголовка кола без сахара','4602441025695'],
 ['Молоко','добрыня ультрапастеризованное','4680074539611'],
 ['Вода','жемчужина крыма негазированная','4630171620071'],
 ['Кисломолочные напитки','агрокомплекс кефир','4607070040194'],
 ['Газированные напитки','lit energy фейхоа','4680232932100'],
 ['Газированные напитки','лит энерджи фейхоа','4680232932070'],
 ['Газированные напитки','Lit Energy Blueberry Donut','4680232931080'],
 ['Газированные напитки','лит энерджи клубника арбуз','4680232931172'],
 ['Газированные напитки','лит энерджи груша','4680232932544'],
 ['Газированные напитки','лит энерджи груша','4680232932568'],
 ['Газированные напитки','лит энерджи яблоко-карамель','4680232932599'],
 ['Газированные напитки','лит энерджи яблоко-карамель','4680232932612'],
 ['Энергетики','лит энерджи манго-кокос','4680232930038'],
 ['Энергетики','лит энерджи классик','4680232930113'],
 ['Энергетики','лит энерджи оригинал зеро','4680232930175'],
 ['Энергетики','лит энерджи ориджинал','4680232930564'],
 ['Энергетики','лит энерджи клубничная жвачка','4680232932148'],
 ['Энергетики','лит энержи турбо','4680232932506'],
 ['Энергетики','Лит Энерджи Юдзу-Сушняк','4680232932629'],
 ['Энергетики','юдзу сушняк','4680232932629'],
 ['Энергетики','Юджу Сушняк','4680232932629'],
 ['Энергетики','сушняк','4680232932629'],
 ['Энергетики','лайм-юдзу','4680232932629'],
 ['Газированные напитки','черноголовка чудо колокольчик','46020857'],
 ['Молоко','джанкойское молоко пастеризованное','4610017091371'],
 ['Вода','дончанка негазированная','4627109200474'],
 ['Кисломолочные напитки','азбука крыма кефир','4630061746218'],
 ['Кисломолочные напитки','агрокомплекс варенец','4607070047780'],
 ['Энергетики','power torr metal','4610083740371'],
 ['Газированные напитки','жемчужина крыма черника лаванда','4630171620026'],
 ['Молоко','вкуснотеево ультрапастеризованное 1,5','4601751003751'],
 ['Вода','кируль негазированная','4607081512154'],
 ['Кисломолочные напитки','гринагро биокефир 1','4607103820892'],
 ['Энергетики','the scandalist черника','4627187857331'],
 ['Газированные напитки','бочкари кола зеро','4640033505088'],
 ['Молоко','асеньевская ферма пастеризованное 3,2','4602009332111'],
 ['Вода','горные ключи детская','4607021853033'],
 ['Кисломолочные напитки','можга кефир 1,5','4607038410922'],
 ['Кисломолочные напитки','простоквашино йогурт персик','4607161625576'],
 ['Энергетики','адреналин зеро','4600494666674'],
 ['Газированные напитки','черноголовка крем сода','4602441009411'],
 ['Газированные напитки','пинк тоник','4610011501425']
]){
 const {name,cat:category}=await seededProduct(gtin(code));
 assert.equal(category,cat);
 const results=searchResults(query,{cat,ru:true});
 assert(results.items.some(entry=>entry.code===code&&entry.name===name),query);
 assert.deepEqual(searchResults(gtin(code),{ru:true}).items,[{code,cat,name}])
}
// A GS1 prefix is not a sales-market tag. Both forms of the same barcode
// must remain scannable even when the Russian browse filter excludes it.
for(const [code,market,name] of [
 ['4607042438738','RU','Добрый Апельсин'],
 ['4600494313165','RU','Pepsi'],
 ['4810285003988','BY','Лидский Хлебный'],
 ['4810065006949','BY','Рогачёв Кефир 2,5%'],
 ['4600494666544','KZ','Любимый Малиновая нежность'],
 ['4870055000166','KZ','FoodMaster Кефир 2,5%'],
 ['4870001157913','KZ','Asu негазированная']
]){
 const id=gtin(code),item=retail.get(id);
 assert.equal(item.market,market,code);
 const expected=[{code,name,cat:item.cat}];
 assert.deepEqual(searchResults(code).items,expected);
 assert.deepEqual(searchResults(id,{ru:true}).items,market==='RU'?expected:[]);
 assert.equal((await seededProduct(id)).name,name);
}
const ratingKey=async code=>ref(await seededProduct(gtin(code)));
for(const [a,b] of [
 ['4690502003409','4690502003423'],['4810285003988','4810285004015'],
 ['4870001157906','4870001157913'],['4870055000166','4870207312154'],
 ['4600682054993','4600682055006'],['4610316843114','5056784907023'],
 ['5449000157959','5449000122186'],['7640157157054','4660676060164'],
 ['5056784918197','5060896621265'],['6974497110167','5056784908228'],
 ['7640157157221','4660676060164'],
 ['4600494519499','4600494519444'],['4897036692202','5060896621968'],
 ['4600682039983','4600682039990'],['4660676060072','4660676060133'],
 ['5060466511040','5060608742110'],['5056784906767','5060751216131'],
 ['4600494681660','4600494681677'],['5060639125425','5060639128518'],
 ['5060466510869','5060608742110'],['7640157150390','7640157150550'],
 ['4600721023546','4600721023553'],['4640273940977','4640273940984'],
 ['4630300710345','4630300710215'],['4600682000280','4600682619055'],
 ['4600494519444','4600494519475'],['4602441011346','4602441011339'],
 ['4601751009265','4601751009241'],['4601751010506','4601751008299'],
 ['4600494694233','4600494694325'],['4601593000437','4601593000444'],
 ['4602441009428','4602441009411'],['4602441009411','46009692'],
 ['4600494666674','4600494668579'],['4600494601279','4600494601255'],
 ['4607038410922','4607038410939'],['4607021851633','4607021853033'],
 ['4610011501425','4610011501562'],['4610011501838','4610011501432'],
 ['4607103820892','4607103820915'],['4607081512147','4607081512161'],
 ['4640033505088','4640033506047'],['4612694550370','4612694550257'],
 ['4627187857331','4627187857119'],['4601751003768','4601751007056'],
 ['4680074539628','4680074536726'],['4607070047780','4630080473508'],
 ['4601642016600','4601642016617'],['4610083740371','4610083740364'],
 ['4627109200474','4627109200856'],['4607012070302','4607012070203'],
 ['46020857','4602441009794'],['4680074539611','4680074536719'],
 ['4607070040194','4607070048695'],['4610011501401','4610011501388'],
 ['4680232932162','4680232932148'],['14680232930035','4680232930038'],
 ['4680232930038','4680232930144'],['4680232930113','4680232930588'],
 ['4680232930175','4680232930564'],['4680232932513','4680232932506'],
 ['4680232932070','4680232932100'],['4680232932544','4680232932568'],
 ['4680232932599','4680232932612'],
 ['4670016860507','4670016860514'],['4680232930168','4680232930120'],
 ['4607050694355','4607050694379'],['4610001996491','4610001998082'],
 ['4630241532396','4630241533188'],['4600494668579','4600494666612'],
 ['4602441013388','46007759'],['4601751025876','4601751026293'],['4610011501432','4610011501388'],
 ['4601241028424','4601241028660'],['4660114240677','4660114240691'],
 ['4600286110774','4600286110477'],['4600682018971','4600682003106'],
 ['4610011501913','4650075429747'],['4690228006746','4690228004018']]){
 assert.equal(await ratingKey(a),await ratingKey(b))
}
for(const [a,b] of [
 ['4600494697883','4600494697906'],['4606791005789','5060335632906'],
 ['5060895745184','5060608742615'],['7640157150390','4660676060614'],
 ['4600721023508','4600721026936'],['4640273940021','4640273940335'],
 ['4630300710185','4630300710178'],['4600682036531','4600682030331'],
 ['4601751003119','4601751003096'],['4601751008299','4601751008312'],
 ['4600494000409','4600494000171'],['4600494519475','4600494600074'],
 ['4602441011346','4602441001163'],['4601751009241','4601751009289'],
 ['4680232931080','4680232930120'],['4680232931172','4680232932162'],
 ['4680232932506','4680232930175'],['4680232930113','4680232930175'],
 ['4602441009411','4602441019403'],['4600494666674','4600494600401'],
 ['4602009332111','4602009332128'],['4601642018369','4601642018376'],
 ['4607021853033','4607021850698'],['4607038410922','4607038410144'],
 ['4601075391893','4601075392845'],['4607161625576','4607161625583'],
 ['4610011501425','4610011501838'],['4630027301130','4630027300980'],
 ['4607103820892','4607103821035'],['4607103820892','4607103821066'],
 ['4607081512147','4607081512154'],['4640033505088','4630292460938'],
 ['4601751003751','4601751003768'],['4612694550370','4612694550387'],
 ['4680074539628','4680074539611'],['4607070047780','4607070040194'],
 ['4601642016600','4601642015924'],['4627109200474','4627109200832'],
 ['4630061746218','4630061746232'],['4610017090329','4610017091371'],
 ['4610017254875','4610017254998'],
 ['4630171620071','4630171620088'],['4680074539611','4680074539697'],
 ['4607070040194','4607070047728'],['46009692','46020857'],
 ['4670016860507','4670016860491'],['4627079870370','4627079870400'],
 ['4602441025695','4602441009909'],['4680074539819','4680074539833'],
 ['4630241532396','4630241532402'],['4680074536719','4680074536726'],
 ['4607021850018','4607021850773'],['4602441013333','4602441013388'],
 ['4640001732652','4640001732669'],['4601241028424','4601241028455'],
 ['4670167512515','4670167512560'],['4660114240677','4660114240806'],
 ['4600286110774','4600286001638'],['4610011501913','4610011501937'],
 ['4690502003409','4690502003416'],['4810285003988','4810285006736'],
 ['4810065006949','4810065008042'],['4870001157913','4870001157920'],
 ['4600682054993','4600682055020'],['4600494681622','4600494681660'],
 ['5056784917015','5056784915202'],
 ['4600494692543','4600494692567'],['4600494692567','4600494692581'],
 ['5449000122186','5060466515932'],['5061013947213','5060751216131'],
 ['4690228001116','4607025398424'],['4690228016493','4690228004636']]){
 assert.notEqual(await ratingKey(a),await ratingKey(b))
}
// Condensed milk, cheese sauce labelled as kefir and a battery brand
// containing "Источник" are not drinks.
for(const code of ['4602358256489','4780036864475','4607075949072']){
 assert.equal(searchResults(code).total,0);
 assert.equal(await seededProduct(gtin(code)),null)
}
// Two sellers assign different flavours to this Czech package. Retain
// its original OFF label without claiming Russian retail availability.
assert.equal(searchResults('8593868004126').items[0]?.name,'Staropramen Cool Grep');
assert.equal(searchResults('8593868004126',{ru:true}).total,0);
// Listings disagree on fat content, product type, flavour or carbonation.
for(const code of ['4600486000035','4600682483380','4607014241939',
 '4610011502330','4602441000067','4602441014026','4651114320223','4651114320148',
 '4605035008333','4650070760616','4610083743501','8004544011036',
 '4600338006673','4602441014293','4607017551219','4630065251916','4650075424643',
 '4650075424667','4650259903995','4670113583002','8936121111900']){
 assert.equal(searchResults(code).total,0,code);
 assert.equal(await seededProduct(gtin(code)),null,code)
}
console.log('PASS Russian-market scans, package grouping, fat content, flavour, sugar and carbonation');
const codes=new Set(),products=new Set();
const illustrated=new Map();
const beforeKeys=new Set(),priorKeys=new Set(),fixed=new Set();
const corrected=new Set();
let russia=0,inferred=0,reviewed=0,alternate=0,previous='';
assert.equal(partitionIndex('00000000000000'),0);
assert.equal(partitionIndex('99999999999999'),data.blocks.length);
for(let i=0;i<data.blocks.length;i++){
 const block=await partition(i);
 assert(block.length>0&&block.length<=2048);
 assert.equal(gtin(block.at(-1)[0]),data.upperBounds[i]);
 for(const [code,index,name,file,flags,raw,label] of block){
  const id=gtin(code),cat=data.categories[index];
  assert(id&&!codes.has(id),code);
  assert(previous<id);
  previous=id;
  assert.equal(partitionIndex(id),i);
  if(flags&1)russia++;if(flags&2)inferred++;if(flags&4)reviewed++;
  assert(categories.has(cat)&&name.trim()===name&&name.length>0&&name.length<=100);
  assert(!/[<>]|\[UDTL|&(#?\w+);/i.test(name));
  assert.equal(typeof file,'string',code);
  if(flags&16){
   assert([16,17,18,49].includes(flags));
   assert.equal(!!(flags&32),!!retail.get(id)?.unit);
   assert.equal(file,byCategory.get(cat));
   const item=retail.get(id);
   assert.equal(!!(flags&1),item?.market==='RU',code);
   if(item){
    assert.deepEqual([code,cat,name,file],[item.code,item.cat,item.name,item.art])
   }
   assert(!raw&&!label);
   illustrated.set(id,{code,name,cat,art:file})
  }else if(file==='archive')assert(raw&&flags&4);
  else assert(photoURL(frontURL(label||code,file)));
  assert.equal(!!label,!!(flags&8));
  if(raw!==undefined)assert(archiveURL(label||code,raw)&&flags&12);
  if(label){
   assert(gtin(label)!==id&&data.photos[label]&&raw);
   alternate++
  }
  const edit=verified[code];
  const original=originalLabel(code,name);
  const change=correctedPackages[code],oldCat=change?.[0]||cat;
  if(change){
   assert.deepEqual([name,cat],[change[1],'Спортивные напитки']);
   assert.equal(cat,change[2]);corrected.add(code)
  }
  priorKeys.add(ref({cat:oldCat,name:original}));
  beforeKeys.add(ref(edit?{cat:edit[0],name:edit[1]}:{cat:oldCat,name:original}));
  if(edit){
   fixed.add(code);
   assert.equal(cat,edit[2]);assert.equal(name,edit[3]||edit[1]);
   if(edit[4])assert.equal(data.packageMl[code],edit[4])
  }
  codes.add(id);products.add(ref({name,cat}))
 }
}
for(const [code,ml] of Object.entries(data.packageMl)){
 assert(codes.has(gtin(code))&&Number.isInteger(ml)&&ml>=20&&ml<=20000,code);
 assert(!retail.get(gtin(code))?.unit)
}
assert.equal(codes.size,data.stats.codes);
assert.equal(products.size,data.stats.products);
assert.equal(alternate,data.stats.alternate);
assert.equal(reviewed,data.stats.reviewed);
assert.deepEqual([russia,inferred,reviewed],[data.stats.russia,data.stats.inferred,samples.length]);
// The old global floor included France-only imports. Verify the input
// coverage AND the retained packages and unique rating keys independently.
const excluded=data.stats.excludedFrance;
assert(excluded.codes>=excluded.products&&excluded.products>0);
assert(products.size+excluded.products>=134075);
assert(codes.size+excluded.codes>=159511);
assert.equal(fixed.size,Object.keys(verified).length);
assert.equal(corrected.size,52);
assert.equal(Object.keys(correctedPackages).length,54);
for(const code of ['00000833','5025324004249']){
 const [cat,name,target]=correctedPackages[code];
 assert.equal(target,null);assert(!codes.has(gtin(code)));
 assert.equal(identify({code,product_name:name,categories_tags:['en:energy-drinks']},gtin(code),true).error,'category');
 priorKeys.add(ref({cat,name}));beforeKeys.add(ref({cat,name}))
}
// Two non-beverages and seven keys already present in sports drinks.
assert(beforeKeys.size>=105681&&priorKeys.size>=105670&&products.size+9===priorKeys.size-pairs.length&&codes.size===126725&&russia>=14524);
assert.deepEqual(new Set(data.categories),categories);
// Exercise the real snapshot with a complete provider outage. The registry
// must preserve every product identity, independent of the category.
const representatives=new Map();
for(let i=0;i<data.blocks.length&&representatives.size<categories.size;i++){
 for(const [code,category,,,flags] of await partition(i)){
  if(!(flags&24))representatives.set(data.categories[category],code)
 }
}
assert.deepEqual(new Set(byCategory.keys()),categories);
assert.deepEqual(new Set(representatives.keys()),categories);
globalThis.fetch=async()=>{throw new DOMException('unreachable','TimeoutError')};
const failedImages=new Map(),outageStore={
 read:async p=>failedImages.get(p),
 insert:async(p,v)=>{assert(!failedImages.has(p));failedImages.set(p,v);return v}
};
for(const [cat,code] of representatives){
 const expected=await seededProduct(gtin(code));
 const card=await resolveCode({op:'product',code},outageStore);
 assert.equal(card.drink.cat,cat);
 assert.equal(card.drink.name,expected.name);
 assert.equal(card.drink.off,code);
 assert.equal(Buffer.from(card.image,'base64').subarray(6,29).toString(),'UDTL-TMP:'+gtin(code))
}
console.log('PASS unavailable photo server, categories with external photos:',representatives.size);
assert.equal(illustrated.size,data.stats.illustrated);
assert(illustrated.size>0);
for(const [id,item] of retail){
 const product=await seededProduct(id);
 const edit=verified[item.code];
 if(edit)assert.deepEqual([item.cat,item.name],edit.slice(0,2));
 assert.deepEqual([product?.name,product?.cat],[edit?.[3]||item.name,edit?.[2]||item.cat],item.code)
}
for(const [code,cat] of [['3067140044971','Цикорий'],['4056489271925','Какао'],['4607160292328','Настойки'],
 ['4640238104956','Безалкогольное пиво'],['4600721018061','Безалкогольное пиво'],
 ['4610093626160','Безалкогольное пиво'],['8801048178308','Соджу'],['6523413840130','Текила'],['3257150700763','Бренди']]){
 assert.equal((await seededProduct(gtin(code)))?.cat,cat,code)
}
for(const code of ['6002058004089','4607003767822','6921168599592','4860009311509']){
 assert.equal(await seededProduct(gtin(code)),null,code)
}
const candidate=(title,quantity='330 ml',categories_tags=[])=>supplement({code:'4006381333931',title,quantity,categories_tags,brands:'Demo',photo:'front_en.5.400'});
assert.equal(candidate('Kombucha Green Tea')?.[1],'Чай');
assert.equal(candidate('Cold Brew Original')?.[1],'Кофе');
assert.equal(candidate('Jinro Plum')?.[1],'Соджу');
assert.equal(candidate('Rich Red Wine')?.[1],'Вино');
for(const title of ['Hot chocolate powder','Iced tea drink mix','Cola syrup','Kombucha starter kit','Lemonade hand wash',
 'Champagne Weinessig','Paulaner Beer Glasses','Sodasirup Eistee','Chardonnay Alcoholvrij 0%',
 'Organic Coconut Oil','Coconut Water Shampoo','Gin & Tonic Mix','Vodka Sauce','Instant cocoa drink','Apple cider vinegar',
 'Tea bags','Tuna in apple juice','Kombucha tablets','Fruit juice drink powder','Probiotic yogurt smoothie bars']){
 assert.equal(candidate(title),undefined,title)
}
assert.equal(candidate('Amstel Oro 0,0 Tostada')?.[1],'Безалкогольное пиво');
assert.equal(candidate('Carlsberg 5.0%')?.[1],'Пиво');
for(const title of ['Budweiser Zero','Stella Artois Non alcohol','Clausthaler Pale Lager','Kronenbourg 1664 Blanc Alk.Fri']){
 assert.equal(candidate(title)?.[1],'Безалкогольное пиво',title)
}
assert.equal(candidate('Surfside Iced Tea + Vodka'),undefined);
const plain={code:'4006381333931',title:'Ice Tea Mango',brands:'Demo',categories_tags:[],quantity:'330 ml',photo:null,supplementOnly:true};
assert.equal(supplement(plain)?.[1],'Чай');
const soda={...plain,title:'Diet Soda, Grapefruit',categories_tags:['en:beverages','en:sodas'],quantity:''};
assert.equal(supplement(soda)?.[1],'Газированные напитки');
assert.equal(supplement({...soda,title:'Baking Soda'}),undefined);
assert.equal(supplement({...soda,title:'Grapefruit'}),undefined);
assert.equal(supplement({...soda,title:'Milk Chocolate',categories_tags:['en:beverages','en:milks']}),undefined);
for(const change of [{brands:''},{quantity:''},{title:'Tea Powder'},{ru:true},{supplementOnly:false}]){
 assert.equal(supplement({...plain,...change}),undefined)
}
assert.equal(candidate('Matcha Latte','100 g'),undefined);
assert.equal(candidate('Coca-Cola','355 ml',['en:candies']),undefined);
console.log('PASS all categories, source records, blocked GTINs and dry or non-drink lookalikes');
console.log('PASS distinct valid GTINs, normalized names, categories and front image pointers',data.stats);
const memory=new Map();
const files={
 read:async p=>memory.get(p)??null,
 async insert(p,o){if(!memory.has(p))memory.set(p,o);return memory.get(p)},
 pending:async()=>[...memory.keys()].filter(k=>k.startsWith('pending/')).map(k=>k.slice(8)),
 remove:async p=>memory.delete(p)
};
const store={...files,files};
const call=(code,op='product')=>resolveCode({op,code},store);
let hits=0;
for(const [code,cat,name,photo,raw,orientation] of samples){
 const jpeg=readFileSync(new URL('./fixtures/catalogue/'+code+'.jpg',import.meta.url));
 globalThis.fetch=async target=>{
  assert.equal(target,archiveURL(code,raw)||frontURL(code,photo));
  hits++;return new Response(jpeg,{headers:{'content-type':'image/jpeg'}})
 };
 assert.deepEqual(await call(code,'lookup'),{drink:null});
 assert.deepEqual(await call(code,'link'),{error:'scan_required'});
 const result=await call(code);
 const edit=verified[code];
 assert.deepEqual(result.drink,{cat:edit?.[2]||cat,name:edit?.[3]||name,off:code,flavour:''});
 const actual=Buffer.from(result.image,'base64');
 if(orientation){
  assert.equal(actual.readUInt16BE(30),orientation);
  assert.equal(actual.readUInt16BE(4),34);
  assert.deepEqual(actual.subarray(38),jpeg.subarray(2))
 }else assert.deepEqual(actual,jpeg);
 globalThis.fetch=async()=>assert.fail('Cached product must be self-contained');
 assert.deepEqual(await call(gtin(code)),result);
 assert.deepEqual((await call(code,'lookup')).drink,result.drink)
}
assert.equal(hits,samples.length-Object.keys(data.photos).length);
// Each EAN authorizes its own scan, with one photo and rating key for both white cans.
const white=await call(zero),black=await call(original);
assert.equal(white.drink.name,'Adrenaline Rush Zero Sugar');
assert.notEqual(ref(white.drink),ref(black.drink));
assert.notEqual(white.image,black.image);
assert.deepEqual(await call(silver,'link'),{error:'scan_required'});
const other=await call(silver);
assert.deepEqual(other,{drink:{name:white.drink.name,...energy,udtl:gtin(silver),label:zero},image:white.image});
assert.equal(ref(other.drink),ref(white.drink));
assert.deepEqual(await call(gtin(silver)),other);
const savedWhite=memory.get('codes/'+gtin(zero)+'.json');
memory.delete('photos/'+savedWhite.sha+'.json');
assert.deepEqual(await call(silver),other);
assert.equal(archiveURL(zero,'../1'),null);
assert.equal(archiveURL(zero+'/',2),null);
const classic=await seededProduct(gtin(original));
const attempts=[];
globalThis.fetch=async target=>{
 attempts.push(target);
 if(target===archiveURL(original,classic.raw))return new Response(null,{status:503});
 return new Response(Buffer.from(black.image,'base64'),{headers:{'content-type':'image/jpeg'}})
};
assert.deepEqual(await resolveCode({op:'product',code:original},{read:async()=>null,insert:async(p,v)=>v}),black);
assert.deepEqual(attempts,[archiveURL(original,classic.raw),classic.url]);
console.log('PASS Zero and Silver share a verified white label without a network call, classic stays separate, archive fallback');
console.log('PASS',samples.length,'specific labels, zero metadata calls, offline cached rescan and leading zeros');
// Each illustrated package is resolvable without requesting a retailer
// or a remote photograph. A scan authorizes exactly one GTIN.
globalThis.fetch=async()=>assert.fail('Unnecessary external request');
const digests=new Set();
for(const [id,{name,cat,code}] of illustrated){
 assert.deepEqual(await call(code,'link'),{error:'scan_required'});
 const result=await call(code),pinned=memory.get('codes/'+id+'.json');
 assert.deepEqual(result.drink,{name,cat,udtl:id});
 const buffer=Buffer.from(result.image,'base64');
 assert.equal(buffer.subarray(6,29).toString(),'UDTL-ART:'+id);
 assert.equal(buffer.readUInt16BE(buffer.length-2),0xffd9);
 assert(!digests.has(pinned.sha));digests.add(pinned.sha)
}
const smallZero='4600494666681';
const saved=await call(smallZero);
assert.equal(ref(saved.drink),ref(white.drink));
const pinned=memory.get('codes/'+gtin(smallZero)+'.json');
memory.set('photos/'+pinned.sha+'.json',{image:black.image});
assert.deepEqual(await call(smallZero),saved);
assert.equal(ref((await call('4600494509582')).drink),ref(black.drink));
assert.notEqual(ref((await call('4600494521218')).drink),ref(black.drink));
console.log('PASS',digests.size,'illustrated packages, unique SHA-256 per scan, repair and rating identity');
const code='4690363226269',image=readFileSync(new URL('./fixtures/catalogue/4600494223013.jpg',import.meta.url)).toString('base64');
const send=(op,params={},mod=false)=>resolveCode({op,code,...params},store,{actor:'a',isModerator:async()=>mod});
assert.deepEqual(await send('status'),{status:'missing'});
assert.deepEqual(await send('status',{code:'../x'}),{error:'invalid_code'});
assert.deepEqual(await send('suggest',{image}),{error:'invalid'});
assert.deepEqual(await send('suggest',{image:'not-a-photo',consent:true}),{error:'photo'});
const submit={image,consent:true};
assert.deepEqual(await send('suggest',submit),{status:'sent'});
assert.deepEqual(await send('suggest',submit),{status:'pending'});
assert.deepEqual(await send('status'),{status:'pending'});
assert.deepEqual(await send('product'),{error:'pending'});
assert.deepEqual(await send('lookup'),{drink:null});
assert.deepEqual(await send('queue'),{error:'forbidden'});
const queue=async()=>(await send('queue',{},true)).items;
const [first]=await queue();
assert.deepEqual(Object.keys(first).sort(),['code','id','image']);
assert.equal(first.code,gtin(code));
const label={id:first.id,cat:'Энергетики',name:'Тестовый образец'};
assert.deepEqual(await send('approve',label),{error:'forbidden'});
assert.deepEqual(await send('approve',{...label,name:'[UDTL2:Квас] Подмена'},true),{error:'invalid'});
assert.deepEqual(await send('approve',{...label,cat:'Другое'},true),{error:'invalid'});
assert.deepEqual(await send('reject',label,true),{status:'rejected'});
assert.deepEqual(await send('status'),{status:'missing'});
assert.deepEqual(await queue(),[]);
assert.deepEqual(await send('suggest',submit),{status:'sent'});
assert.deepEqual(await send('approve',label,true),{error:'changed'});
label.id=(await queue())[0].id;
const results=await Promise.all([send('approve',label,true),send('reject',label,true)]);
assert.deepEqual(results,[{status:'approved'},{status:'approved'}]);
assert.deepEqual(await queue(),[]);
assert.deepEqual(await send('status'),{status:'available',name:label.name,cat:label.cat});
const result=await call(code);
assert.deepEqual(result.drink,{name:label.name,cat:label.cat,udtl:gtin(code)});
assert(result.image.startsWith('/9j/'));
assert.deepEqual(await send('suggest',submit),{status:'exists'});
const key='photos/'+memory.get('codes/'+gtin(code)+'.json').sha+'.json';
memory.set(key,{image:'not-the-right-bytes'});
assert.deepEqual(await call(code),{error:'no_photo'});
for(const other of ['2000000000015','2000000000022','2000000000039']){
 assert.deepEqual(await send('suggest',{...submit,code:other}),{status:'sent'})
}
assert.deepEqual(await send('suggest',{...submit,code:'96385074'}),{error:'limit'});
console.log('PASS untrusted proposals, duplicate protection, consent, moderator permissions, races, image integrity and quota');
const initial=samples[0][0];
const seed=await seededProduct(gtin(initial));
let refreshes=0;
globalThis.fetch=async url=>{
 if(url.startsWith('https://world.openfoodfacts.org/')){
  refreshes++;
  return Response.json({status:1,product:{code:initial,product_name:'Тест',categories_tags:['en:waters'],image_front_url:seed.url.replace('.7.', '.77.')}})
 }
 if(url.includes('.77.'))return new Response(Buffer.from(image,'base64'),{headers:{'content-type':'image/jpeg'}});
 return new Response(null,{status:404})
};
assert.equal((await resolveCode({op:'product',code:initial},{read:async()=>null,insert:async(p,v)=>v})).drink.name,'Тест');
assert.equal(refreshes,1);
console.log('PASS stale image revision falls back to live, validated catalogue data')
