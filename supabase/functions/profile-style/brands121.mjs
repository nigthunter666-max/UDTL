// Indexes are used when restoring a collection after a drink detail page.
// Keep the original groups in order, and separate energy-only prefixes from
// general ones (e.g. Крым, Конг and Prime also sell other kinds of drinks).
const brands=[
 ['Red Bull','RedBull','Ред Булл','Ред Бул','Редбулл','Редбул','Рэд Булл'],['Burn','Бёрн','Бэрн'],['Monster Energy','Monster','Монстр Энерджи','Монстр','MonsterEnergy'],
 ['Adrenaline Rush','Adrenalin Rush','AdrenalineRush','AdrenalinRush','Адреналин Раш','Адреналинраш','Адреналин Rush','Adrenaline Раш','Адреналин','Adrenaline','Adrenalin'],
 ['Coca-Cola','Кока-Кола'],['Pepsi','Пепси'],['Fanta','Фанта'],['Sprite','Спрайт'],['7UP'],
 ['Flash Up','Flash','FlashUp','Флеш','Флэш','Флэш Ап','Флеш Ап','Флешап','Флэшап'],['Tornado','Торнадо'],['Volt','Вольт'],['Schweppes','Швепс'],
 ['Добрый'],['Rich','Рич'],['Lipton','Липтон'],['Fuse Tea','Фьюз Ти'],['Nestea','Нести'],
 ['Evervess','Эвервесс'],['Cool Cola'],['Gorilla','Горилла','Горила'],['Drive Me','DriveMe','Драйв Ми','Драйвми'],['Black Monster','BlackMonster','Блэк Монстр','Блек Монстр','The Doctor VR 46 Black Monster'],
 ['J7'],['Любимый'],['Чудо'],['Агуша'],['Боржоми','Borjomi'],['Святой Источник'],['Байкал','Baikal']
];
const energy=[
 ['LIT Energy','Lit','Лит','Лит Энерджи','LitEnergy'],['HQD Energy','HQD','Ашкуди','Аш Ку Ди','ХКД'],
 ['E-ON','Eon','Еон','Е-он','Еон Энерджи'],['Genesis','Генезис','Дженезис'],['Power Torr','PowerTorr','Пауэр Торр','Пауэр Тор'],
 ['Jaguar','Ягуар','Ягуар Культ'],['Rockstar','Rock Star','Рокстар'],['HELL Energy','Hell','Хелл'],['PulseUp','Pulse Up','Пульс Ап','Пульсап'],
 ['Solar Power','Солар Пауэр'],['Iguana','Игуана'],['The Scandalist','Scandalist','Скандалист'],['Reckful','Рекфул'],
 ['Нефть','Neft'],['Озверин','Ozverin'],['Сова','С.О.В.А.','Sova'],['By Баста','By Basta','Баста'],
 ['King Kong','Кинг Конг'],['Mr Be','Мистер Би'],['WK UP','WKUP'],['Bombbar','Бомббар'],['King Energy','Кинг Энерджи'],
 ['Байкал Natural Energy','Baikal Natural Energy','Байкал Энерджи','Байкал','Baikal'],['Borjomi Energia','Боржоми Энергия','Боржоми Энерджи','Borjomi','Боржоми'],
 ['Ninja Star','Ниндзя Стар'],['Powercell','Power Cell'],['Battery','Бэттери'],['Target','Таргет'],['Крым Energy','Крым Энерджи'],
 ['Krating Daeng','Кратинг Даенг','Kratingdaeng'],['Black Flame'],['Black Wolf'],['Rocket Ride'],['Динамит','Dynamit','Dynamite'],
 ['Milano'],['Dizzy'],['Powran'],['Tusa'],['Doma'],['Bizon','Бизон'],['Fitness Shock'],['Buzz'],['X-Turbo'],['Actibo'],
 ['Денеб Турбо'],['Реактив'],['Spring Energy'],['Шокер'],['Madforce'],['Дерни'],['My Element'],['Alligator','Аллигатор'],
 ['Rave Energy','Rave'],['EZO'],['Sweet Life'],['T.G.R. Force','TGR Force'],['Slam'],['Storm Ville'],['Бенерджи'],['Hi Energy'],
 ['Non Stop','Nonstop','Нон Стоп'],['ENR Trigger'],['Vast'],['Конг'],['Бодряк'],['Well'],['Мустанг'],['MTV'],['Армия России'],
 ['Nitro Energy'],['Rusking'],['Ritmfruit'],['NRGet'],['Effect','Эффект'],['Derzi'],['Berdinberg Energy'],['Из Лавки'],
 ['Инвок'],['WOW Energy'],['Haunt'],['Dragon'],["Let's Go",'Lets Go'],['The King'],['Terminator','Терминатор'],['Solar','Солар Энерджи'],
 ['Celsius','Цельсиус'],['C4 Energy','C4'],['Ghost Energy','Ghost'],['Reign'],['Prime Energy','Прайм Энерджи'],
 ['Bang Energy','Bang'],['NOCCO'],['Kong Strong'],['Predator Energy','Predator'],['Alani Nu'],['Rubicon Raw'],['Lucozade Energy'],
 ['Black Energy'],['Tiger Energy','Tiger'],['Hype Energy','Hype'],['NOS Energy'],['Shark Energy','Shark']
];
export const fold=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/gu,' ').trim();
const lines=[...brands,...energy];
export const names=lines.map(aliases=>aliases.map(fold));
const prefixes=names.flatMap((aliases,idx)=>aliases.map(alias=>({idx,prefix:alias+' '})))
 .sort((a,b)=>b.prefix.length-a.prefix.length||b.idx-a.idx);
const general=prefixes.filter(b=>b.idx<brands.length);

export const brandNames=new Set(lines.map(row=>row[0]));
export const energyBrand=i=>i>=brands.length||[0,1,2,3,9,10,11,20,21,22].includes(i);
export function brandIndex({cat,name}){
 const isEnergy=cat==='Энергетики';
 let label=fold(name)+' ';
 if(isEnergy)label=label.replace(/^(?:энергетический (?:безалкогольный )?напиток|энергетик|energy drink) /,'');
 return (isEnergy?prefixes:general).find(b=>label.startsWith(b.prefix))?.idx
}
export const flavourKey=s=>fold(s).replaceAll(' ','');
