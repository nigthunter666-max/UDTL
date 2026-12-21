// node tools/build-demo.cjs [output.html] — offline sample, isolated demo data, no credentials.
const fs = require('node:fs');
const path = require('node:path');
function installDemo(reports,xpExample,postExample,community,sandbox) {
  const actor=sandbox?(sandbox.role==='participant'?'staging-participant':'staging-user'):'offline-demo';
  const state = {xpHistory:[],tasteVersion:1,tasteOptional:true,canDeleteReview:true,identity: {nick: 'Саша'}, entries20: [], archive: [{name:'Яблочный сок',grade:'A',body:'В меру сладкий.'},{name:'Имбирный лимонад',grade:'B',body:'С лёгкой остротой.'}]};
  const media = new Map(), threads = new Map();
  let serial=0;
  const id = () => '00000000-0000-4000-8000-' + String(++serial).padStart(12, '0');
  function label(color, accent, name) {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 440;
    const c = canvas.getContext('2d');
    const fill = (paint, x, y, w, h) => {c.fillStyle = paint; c.fillRect(x,y,w,h)};
    fill('#fff',0,0,400,440);
    fill(color+'35',0,0,400,440);
    c.fillStyle = color+'50';
    c.beginPath(); c.ellipse(204,389,114,17,0,0,Math.PI*2); c.fill();
    c.translate(200,218); c.rotate(.1);
    const metal = c.createLinearGradient(-94,0,94,0);
    ['#77858f','#fff','#acbac1','#fff','#7a8990'].forEach((value,i)=>metal.addColorStop(i/4,value));
    c.beginPath(); c.roundRect(-81,-175,162,352,12); c.fillStyle=metal; c.fill();
    c.beginPath(); c.roundRect(-94,-166,188,334,28); c.clip();
    fill(color,-94,-166,188,334);
    c.fillStyle=accent;
    for(let i=0;i<4;i++){
      c.beginPath(); c.arc(62-i*35,170-i*9,85-i*8,0,Math.PI*2); c.fill();
    }
    c.beginPath(); c.arc(0,-84,44,0,Math.PI*2); c.fill();
    c.fillStyle=color;
    c.beginPath(); c.arc(14,-95,30,0,Math.PI*2); c.fill();
    c.fillStyle='white'; c.textAlign='center'; c.font='900 48px sans-serif'; c.fillText(name,0,14,160);
    c.font='bold 14px sans-serif'; c.fillText('U D T L    /    0 1',0,48);
    const light=c.createLinearGradient(-94,0,94,0);
    ['#0005','#fff4','#fff0','#0001','#0004'].forEach((v,i)=>light.addColorStop(i/4,v));
    fill(light,-94,-166,188,334);
    return canvas.toDataURL('image/jpeg',.9).split(',')[1];
  }
  function seed(cat,name,grade,color,accent,brand,body='',author='other') {
    const image=id();
    media.set(image,sandbox?{label:[color,accent,brand]}:label(color,accent,brand));
    const age=Math.max(0,Math.floor((8-state.entries20.length)/3))*86400000;
    const at=Date.now()-age-(sandbox?(state.entries20.length+1)*60000:0);
    state.entries20.push({cat,name,grade,author,body,nick:'Мира',image,at});
  }
  seed('Газированные напитки','Манго и лайм','S','#e25c20','#ffd455','MANGO','В начале яркий манго, а в конце чувствуется лайм.','self');
  seed('Газированные напитки','Розовый грейпфрут','B','#cd3456','#ffb9ac','PINK','С лёгкой горчинкой.');
  seed('Газированные напитки','Дикий тархун','C','#007e6b','#c1ef76','WILD');
  seed('Чай','Зелёный чай с манго','A','#627e2b','#ffca46','LEAF','Совсем не приторный.');
  seed('Чай','Чёрный чай с персиком',sandbox?.queues?.home?'B':'S','#923251','#ffa678','TEA');
  seed('Кофе','Колд-брю','A','#442c2e','#ed9e63','COLD','','self');
  seed('Кофе','Ванильный латте','D','#995c36','#ffdfa0','BEAN',sandbox?'За ванилью почти не чувствуется кофе. Для меня слишком сладко.':'');
  seed('Вода','Горная вода','B','#125eb1','#6fedf7','WAVE');
  seed('Вода','Лимон и мята','F','#188997','#d7ec75','MINT');
  // Keep the staging user's two original ratings on the same side of the
  // reset regardless of the day the server starts.
  if(sandbox)for(const r of state.entries20)if(r.author==='self')r.at=Date.parse('2026-12-14T12:00:00Z');
  // Give the popularity sort a different order from the score ranking.
  for(const [index,count] of [[1,3],[2,1],[3,2],[5,4],[7,2]]){
    const row=state.entries20[index];
    for(let i=0;i<count;i++){
      const image=id();media.set(image,media.get(row.image));
      // Start the two staging feeds with different, interactive reviews.
      const body=i===2&&index===1?'Для меня сладковато, но со льдом в самый раз.':'';
      state.entries20.push({...row,image,author:'demo-'+i,body,
        nick:['Марк Лебедев','Алиса','Кирилл','Юля'][i],at:sandbox&&body?Date.now():row.at-1000*(i+1)})
    }
  }
  if(sandbox){
    state.entries20[0].taste={sweetness:4,acidity:2,intensity:5,finish:3};
    // A shared card for testing deletion of the original author's review.
    // The four other B ratings remain, changing the score from 64 to 60.
    const [post,...others]=state.entries20.filter(r=>r.name==='Колд-брю');
    post.body='Люблю этот кофе со льдом. Даже без сахара чувствуется карамель.';
    post.xpMeta={added:true,first:null,own:true};
    for(const r of others)r.grade='B';
    others[0].body='А мне больше нравится с молоком.';
    others[0].taste={sweetness:2,acidity:1,intensity:4,finish:3};
    threads.set(post.image,{mine:'heart',items:[
      {seq:1,author:'demo-1',nick:'Алиса',body:'А где ты его нашёл?',created:post.at+60000}
    ]})
  }
  // The rating test enters its third Moscow day. Both reads and the photo
  // receipt must share the same history. No synthetic XP totals.
  if(sandbox?.ratingStreak){
    const today=Math.floor((Date.now()+10800000)/86400000);
    let days=0;
    for(const row of state.entries20)if(row.author==='self'){
      row.at=(today-(++days))*86400000+32400000;
      row.xpMeta={first:row.at}
    }
  }
  if(sandbox?.queues?.activityDemo){
    for(const row of state.entries20)if(row.author==='self')row.at=Date.now()-1000;
    // Retained personal credits span two months without adding fake public reviews.
    const ms=86400000,today=Math.floor((Date.now()+10800000)/ms);
    const start=Math.floor(new Date(today*ms).setUTCDate(1)/ms);
    for(const n of [start-18,start-17,start-16,start-15,start-14,start-13,start-12,start-11,today-6,today-5,today-4,today-2,today-1]){
      const at=n*ms+7200000;
      state.xpHistory.push({cat:'Чай',name:'Чай '+n,at,xpMeta:{first:at,added:true},reviewed:true})
    }
  }
  if(sandbox?.queues?.discovery){
    // Identical ratings for both preview builds, created only for this sandbox.
    const noon=Date.now()-12*60000;
    const liked={sweetness:3,acidity:4,intensity:5,finish:3};
    for(const [index,name,grade,label,color] of [
      [0,'Лайм и мята','A','LIME','#22896a'],[1,'Манго и маракуйя','S','TROPIC','#c0600a'],
      [2,'Имбирь и лимон','A','LEMON','#b88726'],[3,'Инжир и карамель','D','FIG','#831567'],
      [4,'Манго и ананас','A','ISLE','#2264b7'],[5,'Кислый апельсин','B','ZEST','#ce5c45']
    ]){
      const cat=['Вода','Соки','Чай','Кофе','Смузи','Газированные напитки'][index];
      seed(cat,name,grade,color,'#fff484',label,index<4?'Яркий вкус. Больше всего нравится охлаждённым.':'','self');
      const mine=state.entries20.at(-1);
      mine.at=noon-Math.floor(index/2)*86400000;
      mine.xpMeta={first:mine.at,own:true,added:true};
      mine.taste=index===3?{...liked,sweetness:5}:liked;
      for(const author of ['other','demo-1']){
        seed(cat,name,author==='other'&&index===3?'S':grade,color,'#fff484',label,'',author);
        const row=state.entries20.at(-1);
        row.at=mine.at+120000;
        if(author==='demo-1')row.nick='Алиса'
      }
    }
    for(const [cat,name,brand,color,grade] of [
      ['Соки','Манго и гуава','GUAVA','#d14255','S'],['Морсы','Облепиха и мёд','GOLD','#ce7219','A'],
      ['Чай','Лайм и жасмин','JADE','#008769','A'],['Смузи','Лесная клубника','BERRY','#9b2655','B']
    ]){
      seed(cat,name,grade,color,'#fff38c',brand);
      state.entries20.at(-1).taste=liked
    }
    state.entries20.find(r=>r.name==='Зелёный чай с манго').taste={...liked,sweetness:2}
  }
  if(sandbox?.queues?.passport){
    const labels=[
      ['Red Bull','RB','#284d91','A','B','S'],['Red Bull Tropical','SUN','#bd6509','S','S','B'],
      ['Red Bull Red Edition','RED','#bd2941','','','A'],['Red Bull Sugarfree','ICE','#0980a8','','A',''],
      ['Burn Original','FIRE','#371829','B','A','C'],['Burn Apple Kiwi','KIWI','#377d43','A','','B'],
      ['Burn Mango','SUN','#d54e24','S','S',''],
      ['Monster Energy','M','#165138','','B','D'],['Monster Energy Ultra','ULTRA','#67769b','A','A','C'],
      ['Monster Energy Mango Loco','LOCO','#1661a7','','',''],
      ['Monster Energy Pipeline Punch','PUNCH','#bc4488','','',''],
      ['Adrenaline Rush','RUSH','#292f50','A','C',''],['Adrenaline Rush Zero','ZERO','#467b92','','','']
    ];
    for(const name of sandbox.almost||[])labels.push([name,'RUSH','#292f50','A','','']);
    // Two catalogue examples per line, rated by a demo participant only.
    // Keep the visitor's medals, shared drinks and personal XP unchanged.
    const energyPairs=[
      ["Flash Up Energy Мохито", "Flash UP Energy Апельсиновый ритм"],
      ["Tornado Max Energy Green Apple", "Tornado Energy Барбарис"],
      ["Volt Energy Сакура и персик", "Volt Energy Помело и мята"],
      ["Gorilla Mint", "Gorilla Energy Pomegranate"],
      ["Drive Me Цитрус", "Drive me Original"],
      ["Black Monster", "Black Monster Khaos"],
      ["Lit Energy Original Zero Sugar", "Lit Energy Mango Coconut"],
      ["HQD Energy Mango Nectar", "HQD Energy Тропические фрукты"],
      ["E-ON Energy Lemon Grass", "E-ON Киви-ананас"],
      ["Genesis Yellow Star", "Genesis Фиолетовая звезда"],
      ["Power Torr", "Power Torr Gold"],
      ["Jaguar Cult Energy Ягодный микс", "Jaguar Extra Urban Energy Kiwi Cactus"],
      ["Rockstar Тропические ягоды", "Rockstar Original"],
      ["Hell Арбуз", "Hell Zero"],
      ["PulseUp Double Power Prosecco Mango", "PulseUp Drive"],
      ["Solar Power Natural Energy Drink Vitamin D", "Solar Power Recovery"],
      ["Iguana Energy Drink Original", "Iguana Tropical"],
      ["The Scandalist Raspberry Strawberry Caramel", "The Scandalist Apple Raspberry"],
      ["Reckful Energy Orange Blast Zero Sugar", "Reckful Клубника"],
      ["Нефть Апельсин-маракуйя", "Нефть Клюква-арония"],
      ["Озверин В светлом", "Озверин В тёмном"],
      ["Сова Классик", "С.О.В.А. Оранж"],
      ["By Баста Original без сахара", "By Баста Голубая малина"],
      ["King Kong Зелёный", "King Kong Tropic"],
      ["Mr Be Brave Тропик", "Mr Be Smart Яблоко"],
      ["WK UP Малина и мята", "WK UP Оригинал"],
      ["Bombbar Energy Guarana L-Carnitine Оригинал", "Bombbar Energy Guarana Пина Колада без сахара"],
      ["King Energy Тропический апельсин", "King Energy Мохито"],
      ["Байкал Natural Energy Земляника-чёрная вишня", "Байкал Кофе и лимон"],
      ["Borjomi Energia Оригинальный", "Borjomi Energia Цитрус"],
      ["Ninja Star Energy Wild Strawberry Vanilla", "Ninja Star Energy Персик и личи"],
      ["Powercell Energy Drink Cherry", "Powercell Original"],
      ["Battery Juiced Peach Lemon", "Battery Juiced Bright Sour Apple"],
      ["Target Питахайя", "Target Active"],
      ["Крым Energy", "Крым Energy Citrus Storm"],
      ["Krating Daeng Extra Zinc", "Krating Daeng Extra ABC"],
      ["Black Flame Мохито", "Black Flame Экстра"],
      ["Black Wolf Mad Max", "Black Wolf Wild Berry"],
      ["Rocket Ride", "Rocket Ride Манго-абрикос"],
      ["Dynamite Melon & Cinnamon", "Dynamit Original"],
      ["Milano Классический", "Milano Манго"],
      ["Dizzy Jabe", "Dizzy Cola"],
      ["POWRAN Original", "POWRAN XXL"],
      ["Tusa Energy", "TUSA RED CHERRY"],
      ["DOMA Ориджинал", "DOMA Энергия"],
      ["Bizon Exotic", "Bizon Bubble Gum"],
      ["Fitness Shock Грейпфрут-ананас", "Fitness Shock Манго-маракуйя"],
      ["Buzz Original", "Buzz Tropic"],
      ["X-Turbo Active ежевика-малина", "X-Turbo Focus оригинальный"],
      ["Actibo Яблоко", "Actibo Tropical Mix"],
      ["Денеб Турбо Энерджи Berry", "Денеб Турбо Энерджи Флэш"],
      ["Реактив Классик", "Реактив Слэш"],
      ["Spring Energy Max Ягоды", "Spring Energy Max Цитрус"],
      ["Шокер Барбарис", "Шокер Чёрная смородина"],
      ["Madforce Black", "Madforce Red"],
      ["Дерни Тропик", "Дерни Бэрри"],
      ["My Element Оригинальный", "My Element Ягодный"],
      ["Alligator Ориджинал", "Alligator Классик"],
      ["Rave Energy Orange Strike", "Rave Lime Mint"],
      ["EZO Wolf", "Ezo Wolf Мохито"],
      ["Sweet Life Original", "Sweet Life Berry"],
      ["T.G.R. Force Energy Bubble", "T.G.R. Force Energy Exotic"],
      ["Slam Мохито", "Slam Классик"],
      ["Storm Ville Energy", "Storm Ville Original"],
      ["Бенерджи Тропик", "Бенерджи Манго-кокос"],
      ["Hi Energy Cherry", "Hi Energy Цитрус"],
      ["Non Stop Тоник-лемон", "Non Stop Арбуз-кактус"],
      ["ENR Trigger Фрут", "ENR Trigger Max"],
      ["Vast Tropic", "Vast Original"],
      ["Конг Ягодный взрыв", "Конг Чистая энергия"],
      ["Well Red", "Well Blue"],
      ["Мустанг Классик", "Мустанг Экзотик"],
      ["MTV Классик", "MTV UP Energy drink light"],
      ["Армия России Тайга", "Армия России Тропический"],
      ["Nitro Energy Классик", "Nitro Energy Berry Mix"],
      ["Rusking Киви-кокос", "Rusking Манго-дыня"],
      ["Ritmfruit Classic", "Ritmfruit Ягодный микс"],
      ["NRGet Белый", "NRGet Серебро"],
      ["Effect", "Effect Мохито"],
      ["Derzi Тропические фрукты", "Derzi Красные ягоды"],
      ["Berdinberg Energy Original", "Berdinberg Energy Тропик"],
      ["Из Лавки Энергетик Красный апельсин и лемонграсс без сахара", "Из Лавки Энергетик Манго и кокос без сахара"],
      ["Инвок Черника", "Инвок Вишня"],
      ["WOW Energy Манго-маракуйя", "WOW Energy Баблгам"],
      ["Haunt Зелёная дыня", "Haunt Голубая малина"],
      ["Dragon Белый персик", "Dragon Черника"],
      ["Let's Go Мохито", "Let's Go Клюква"],
      ["The King Power", "The King Zero"],
      ["Terminator", "Терминатор Турбо"],
      ["Solar Cherry Berry", "Солар Энерджи Кэнди Шоп"],
      ["CELSIUS PEACH VIBE", "Celsius Sparkling Watermelon Drink"],
      ["C4 Frozen Bombsicle", "C4 Energy"],
      ["Ghost energy", "Ghost Tropical Mango"],
      ["Reign Energy White Gummy Bear Energy Drink", "REIGN Total Body Fuel Orange Dreamsicle"],
      ["Prime Energy Drink Blue Raspberry", "Prime Energy Original Flavor"],
      ["Bang Sour Ropes Energy Drink", "Bang Energy Bang Any Means Orange"],
      ["NOCCO Ramonade", "NOCCO BCAA Drink Peach"],
      ["Kong strong Colossus Guava", "Kong Strong Cassis Flavour Energydrink"],
      ["Predator shot energy drink", "Predator energy Gold strike"],
      ["Alani NU Orange Kiss", "Alani Nu Dream Float"],
      ["Rubicon Raw energy blueberry and raspberry", "Rubicon Raw Energy Cherry & Pomegranate"],
      ["Lucozade Energy Original", "Lucozade energy Apple blast"],
      ["Black Energy Classic", "Black Energy Wild Strawberry"],
      ["Tiger blue screen", "Tiger bubble gum"],
      ["Hype Energy MFP", "Hype Cherry Energy Drink"],
      ["Nos energy drink", "Nos energy drink grape"]
    ];
    for(const [first,second] of energyPairs){
      const mark=first.split(' ')[0].slice(0,7).toUpperCase();
      labels.push([first,mark,'#185689','','',''],[second,mark,'#702666','','',''])
    }
    const today=Date.now()-40000;
    for(const [i,[name,label,color,...grades]] of labels.entries()){
      for(const [j,g] of [...grades,'A'].entries())if(g){
        const person=['self','other','demo-1','demo-2'][j];
        seed('Энергетики',name,g,color,'#fff484',label,'',person);
        const row=state.entries20.at(-1);
        row.at=today-(Math.floor(i/2)+1)*86400000;
        if(name==='Burn Original'&&j>0){
          row.at-=j*86400000;
          row.body=['','Понравилась кислинка и аромат вишни.','На мой вкус слишком сладкий, но с кислинкой.','Хороший аромат и немного кислоты.'][j]
        }
        row.taste={sweetness:[2,4,1,3,2][i%5],acidity:1+i%3,intensity:5,finish:3+i%2};
        row.xpMeta={first:row.at,own:true,added:false};
        row.nick=['Саша','Мира','Алиса','Кирилл'][j]
      }
    }
    const first=state.entries20[0];first.at=today;first.xpMeta={first:today,own:true,added:true};
  }
  // Identical fictional votes for comparing raw means and adjusted places.
  if(sandbox?.queues?.rating){
    const sample=[
      ['5060639124275','Black Monster','S',1],
      ['5060466510982','Burn Apple Kiwi','SSSSAA',3],
      ['4600494694202','Adrenaline Rush','SSSSAAAAAB',2],
      ['9002490210397','Red Bull Energy Drink','SSAABBBB',5],
      ['4680036912698','Gorilla Mint','AA',6],
      ['4600682557456','Flash UP Energy','SAACDF',4],
      ['4600494666612','Adrenaline Rush Zero Sugar','BBBCC',7]
    ];
    state.testPlaces=[];
    for(const [code,name,votes,place] of sample){
      const photo=sandbox.cardPhoto(code),cat='Энергетики';
      state.testPlaces.push([cat+':'+name.toLowerCase().replace(/ /g,''),place]);
      for(const [i,grade] of [...votes].entries()){
        const image=id();media.set(image,photo);
        const author=i||!['Adrenaline Rush','Black Monster','Flash UP Energy'].includes(name)?'demo-rank-'+i:'self';
        if(name==='Adrenaline Rush'){
          const notes=[
            'Холодным понравился больше. Кислинка хорошо уравновешивает сладость.',
            'Яркий цитрус, после пары глотков чувствуется мандарин. Сладкий, но послевкусие лёгкое.',
            'Попробовал со льдом. Сначала чувствуется апельсин, потом лёгкая горчинка. Без льда вкус показался слишком сладким, особенно в конце. В следующий раз возьму маленькую банку и хорошо охлажу её перед прогулкой. В большой банке к последним глоткам уже почти не осталось пузырьков.',
            'Хорошо освежает, особенно в жару.', 'Для меня слишком сладко, зато аромат отличный.',
            'Вкус знакомый, с заметной кислинкой.', 'Напоминает апельсиновый лимонад.',
            'Очень яркий аромат.', 'Нравится послевкусие.', ''
          ];
          const at=Date.now()-i*86400000;
          state.entries20.push({cat,name,grade,author:i===1?'other':author,body:notes[i],image,at,
            nick:['Саша','Мира','Никита','Лена','Марк','Даша','Кирилл','Юля','Тимур','Павел'][i],
            xpMeta:i===4?undefined:{first:i===1?at-90000000:at,added:i===9,own:i===1||i===2||i===5},
            taste:{sweetness:i%2?4:5,acidity:i%3+2,intensity:i%2?5:3,finish:i%2?3:2}});
          if(i===2)threads.set(image,{items:[{seq:1,nick:'Мира',body:'Тоже пью со льдом.',created:at+60000}],mine:null});
          continue
        }
        state.entries20.push({cat,name,grade,author,body:'',nick:i?'Участник '+i:'Саша',image,at:Date.now()-(i+1)*60000})
      }
    }
  }
  if(sandbox?.queues?.home){
    // Shared, fictional activity. All three views run the real XP and
    // recommendation models, including day boundaries in Moscow.
    const today=Math.floor((Date.now()+10800000)/86400000);
    const at=days=>Math.min(Date.now()-1000,(today-days)*86400000+32400000);
    const sample=[
      ['5060466510982','Burn Apple Kiwi','SSSSSAA',null],
      ['4680036912698','Gorilla Mint','SSAAAAB',null],
      ['9002490250126','Red Bull The Red Edition Арбуз','SSSAAAA',null],
      ['5060608742707','Burn Тропический Микс','AAABB',null],
      ['4600494694202','Adrenaline Rush','SSAAAB','S'],
      ['9002490210397','Red Bull Energy Drink','SAAABB','A'],
      ['4600682557456','Flash UP Energy','AABBC','B'],
      ['4600494666612','Adrenaline Rush Zero Sugar','AABBC','A'],
      ['5060337508636','Monster Energy Lewis Hamilton','AAABB','B'],
      ['5060639124275','Black Monster','SAAAB','A']
    ];
    let age=2;
    for(const [code,name,votes,mine] of sample){
      const photo=sandbox.cardPhoto(code);
      for(const [i,grade] of [...((mine||'')+votes)].entries()){
        const own=!!mine&&!i,author=own?'self':i===1?'other':'demo-'+i;
        const image=id(),time=at(own?age++:i+2);
        media.set(image,photo);
        state.entries20.push({cat:'Энергетики',name,grade,author,image,packaging:'can',catalogueCode:code,
          nick:own?'Саша':['Лена','Мира','Кирилл','Тимур','Юля','Даша','Павел'][i],
          body:own?'Люблю охлаждённым.':i===1?'Хорошо освежает, особенно со льдом.':'',
          taste:{sweetness:3+i%2,acidity:2+i%3,intensity:5,finish:3},at:time,
          xpMeta:{first:time,own,added:own}})
      }
    }
    // Sample packs belong to this isolated account only. Use the same photo
    // endpoint for the shelf, ranking, detail and all individual reviews.
    for(const [sampleKey,cat,name,packaging,votes] of [
      ['soda','Газированные напитки','Zest Апельсин','bottle','SSSAA'],
      ['juice','Соки','Leto Вишня','carton','SSSSSSA'],
      ['water','Вода','Alta Горная вода','bottle','SSSSSA'],
      ['coffee','Кофе','Bean Айс-латте','cup','SSSSS'],
      ['milk','Молочные коктейли','Mio Клубника','dairy','SSSSA'],
      ['smoothie','Смузи','Kivi Киви и лайм','pouch','SSSAA']
    ]){
      for(const [i,grade] of [...votes].entries()){
        const image=id(),time=at(i+2);
        media.set(image,sandbox.samples.get(sampleKey));
        state.entries20.push({cat,name,grade,image,packaging,sampleKey,
          author:i?'taster-'+i:'other',nick:['Мира','Лена','Кирилл','Тимур','Юля','Даша','Павел'][i],
          taste:{sweetness:sampleKey==='water'?1:3,acidity:2+i%2,intensity:4,finish:3},
          at:time,body:'',xpMeta:{first:time,added:i===0,own:false}})
      }
    }
    for(const {cat,name,photo} of sandbox.examples){
      if(state.entries20.some(r=>r.cat===cat&&r.name===name))continue;
      const image=id(),time=at(8);
      media.set(image,photo);
      state.entries20.push({cat,name,grade:'B',author:'demo-2',nick:'Кирилл',image,
        body:'',at:time,xpMeta:{first:time,own:false,added:true}})
    }
    const own=state.entries20.filter(r=>r.author==='self'&&r.cat!=='Энергетики');
    own.forEach((r,i)=>{r.at=at(i);r.xpMeta={first:r.at,added:true,own:true}});
  }
  if(sandbox?.queues&&!sandbox.queues.gameEntries){
    sandbox.queues.gameEntries=state.entries20.map(({cat,name,image,grade,author})=>({cat,name,image,grade,author,mine:author==='self'}))
  }
  if(sandbox?.queues?.passport&&sandbox.role==='participant'){
    state.identity.nick='Мира';
    for(const row of state.entries20){
      if(row.author==='self'){row.author='other';row.nick='Саша'}
      else if(row.author==='other')row.author='self'
    }
  }
  if(postExample){
    const first=state.entries20[0];
    first.xpMeta={first:first.at,own:true,added:true};
    seed(first.cat,first.name,'B','#f99620','#f9dc38','MANGO','Мне больше нравится со льдом. Так меньше чувствуется сладость.');
    threads.set(first.image,{mine:null,items:[
      {seq:1,author:'demo-1',nick:'Алиса',body:'А лайм сильно кислит?',created:Date.now()-190000}
    ]})
  }
  if(xpExample){
    // Leave one rating until the daily goal. Every rotating category has
    // an unrated item that can be tried without a local camera or photo.
    for(const i of [0,5]){
      const r=state.entries20[i];
      r.at=Date.now();
      r.xpMeta={first:r.at,own:true,added:i===0}
    }
    for(const [cat,name,color,brand] of [
      ['Соки','Яблоко и груша','#4d9028','APPLE'],['Смузи','Банан и киви','#77961f','KIWI'],
      ['Молочные коктейли','Клубничный шейк','#c24472','BERRY'],['Какао','Горячий шоколад','#784739','COCOA'],
      ['Морсы','Клюквенный морс','#a92447','CRAN'],['Квас','Хлебный квас','#954d2c','KVAS']
    ])seed(cat,name,'B',color,'#ffdea6',brand)
  }
  threads.set(state.entries20[1].image,{mine:null,items:[
    {seq:2,author:'demo-1',nick:'Алиса',body:'А мне понравился со льдом!',created:Date.now()-190000},
    {seq:1,author:'demo-0',nick:'Марк Лебедев',body:'Похож на свежий грейпфрут?',created:Date.now()-360000}
  ]});
  function discussion({op,ids,val}) {
    const stats={};
    for (const key of ids) {
      if(!state.entries20.some(r=>r.image===key&&r.body)){
        if(op==='list')return {items:[],total:0};
        continue
      }
      const t=threads.get(key)||{items:[],mine:null};
      threads.set(key,t);
      if(op==='vote')t.mine=val==='clear'?null:val;
      if(op==='add')t.items.unshift({seq:Date.now(),mine:true,nick:state.identity.nick,removable:true,body:val,created:Date.now()});
      if(op==='remove')t.items=t.items.filter(c=>String(c.seq)!==val);
      if(op!=='vote'&&op!=='stats')return {items:t.items,total:t.items.length};
      stats[key]={total:t.items.length,mine:t.mine,counts:t.mine?{[t.mine]:1}:{}};
    }
    return stats;
  }
  const key=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/gu,'');
  // Synthetic relationships for an offline walkthrough. The last two
  // accounts have never rated a drink. No live RPCs or real accounts.
  const guest100=sandbox?.queues?.passport&&sandbox.role==='participant';
  const myId=guest100?'531208644':'426981735',contacts=[
    {id:guest100?'426981735':'531208644',name:guest100?'Саша':'Мира',author:'other',status:'friend'},
    {id:'781509342',name:'Алиса',author:'demo-1',status:guest100?'none':'friend'},
    {id:'214671908',name:'Марк Лебедев',author:'demo-0',status:'incoming'},
    {id:'639152486',name:'Юля',author:'demo-3',status:'outgoing'},
    {id:'685132479',name:'Кирилл',status:'none',author:'demo-2'},
    {id:'652541630',name:'Дима',status:'incoming'},
    {id:'123456789',name:'Алиса',status:'none'}
  ];
  let change=0;
  function friends({op,target,token}){
    const summary=c=>({id:c.id,name:c.name,status:c.status,ticket:c.ticket||c.id});
    if(op==='list'||op==='sync')return {id:myId,items:contacts.filter(c=>c.status!=='none').map(summary)};
    if(myId===target)return {error:'self'};
    const c=contacts.find(p=>p.id===target);
    if(!c)return {error:'unknown'};
    if(op==='request'&&c.status==='none'){c.status='outgoing';c.ticket='ticket'+ ++change}
    if(!['view','request'].includes(op)){
      if(token!==summary(c).ticket||c.status!==({accept:'incoming',decline:'incoming',cancel:'outgoing',remove:'friend'})[op])
        return {error:'changed'};
      c.status=op==='accept'?'friend':'none'
    }
    const card=summary(c);
    if(c.status==='friend')card.photos=state.entries20.filter(r=>r.author===c.author).map(r=>r.image);
    return card
  }
  // The isolated fixture has one signed-in participant per session.
  const claimed=new Map();
  const stamp=r=>r.cat+':'+key(r.name);
  function retain(r){
    if(r.xpMeta?.repeat||state.xpHistory.some(x=>stamp(x)===stamp(r)))return;
    const match=/^По сравнению с «([^»]{1,100})»\s+([\s\S]*)$/u.exec(r.body);
    const comparisonId=match&&(match[2].match(/\p{L}/gu)||[]).length>=20?key(match[1]):undefined;
    state.xpHistory.push({cat:r.cat,name:r.name,at:r.at,xpMeta:r.xpMeta,reviewed:!!r.body?.trim(),comparisonId})
  }
  function handle(name,p) {
    if(name==='udtl_social35')return friends(p);
    if(name==='udtl_discuss26')return discussion(p);
    if(name==='udtl_delete_review'){
      const {image,cat,name:title,grade,body,at}=p.args;
      const matches=state.entries20.filter(r=>r.image===image);
      const row=matches[0];
      if(matches.length!==1||row.author!=='self'||row.cat!==cat||row.name!==title||
         row.grade!==grade||(row.body||'').trim()!==body||(row.at??null)!==at)throw Error('changed_review');
      retain(row);
      state.entries20.splice(state.entries20.indexOf(row),1);
      threads.delete(image);media.delete(image);
      return structuredClone({...state,xpNow:Date.now(),deleted:image})
    }
    if(name!=='udtl_tiers21'&&name!=='udtl_xp57')return null;
    const {op,args:a}=p;
    if(op==='photo')return media.get(a.id);
    if(op==='save') {
      const prev=state.entries20.find(x=>x.author==='self'&&x.cat===a.cat&&key(a.name)===key(x.name));
      const {taste,code,...rating}=a;
      if(taste!==undefined&&(!['sweetness','acidity','intensity','finish'].every(k=>Number.isInteger(taste?.[k])&&taste[k]>=1&&taste[k]<=5)||
         Object.keys(taste).length!==4))throw Error('invalid_taste');
      if(!prev&&!code)throw Error('scan_required');
      const image=prev?.image||id();
      if(a.image)media.set(image,a.image);
      if(!media.has(image))throw Error('bad_photo');
      if(!a.body)threads.delete(image);
      const same=state.entries20.filter(r=>r.cat===a.cat&&key(r.name)===key(a.name));
      const meta=prev?.xpMeta||{first:prev?null:Date.now(),originalAt:prev?.at,added:!same.length,
        shared:!prev&&contacts.some(c=>c.status==='friend'&&same.some(r=>r.author===c.author))};
      const next={...rating,taste:taste??prev?.taste,image,author:'self',at:Date.now(),xpMeta:{...meta,own:a.image?!p.catalog_photo:!!meta.own}};
      if(prev?.body&&!a.body)retain(prev);
      const gtin=code?.padStart(14,'0');
      if(!prev&&!claimed.has(gtin))claimed.set(gtin,stamp(next));
      if(state.xpHistory.some(x=>stamp(x)===stamp(next))||(!prev&&claimed.get(gtin)!==stamp(next))){
        Object.assign(next.xpMeta,{repeat:true,first:null,originalAt:null})
      }
      if(prev)Object.assign(prev,next);else state.entries20.push(next);
    }else if(op==='hide'){
      state.entries20=state.entries20.filter(r=>r.image!==a.id);
    }else if(op==='profile'){
      state.identity.nick=a.name;state.avatar=a.image;
    }else if(op!=='get')throw Error('Unknown operation');
    return structuredClone({...state,xpNow:Date.now()});
  }
  state.mod=sandbox?.role!=='participant';
  const memory=new Map();
  const shared=path=>path==='categories'&&sandbox?.queues?sandbox.queues.categories:memory;
  const communityStore={
    latest:async path=>structuredClone(shared(path).get(path)),
    async insert(path,value){shared(path).set(path,structuredClone(value));return true}
  };
  memory.set('contacts',{people:Object.fromEntries(contacts.filter(p=>p.author).map(p=>[p.id,
    state.entries20.filter(r=>r.author===p.author).map(r=>r.image)]))});
  const reportFiles=sandbox?.queues?.reports||new Map();
  const reportStore={
    isOwner:async()=>sandbox?.role==='owner',
    approvedCategory:async name=>shared('categories').get('categories')?.requests.some(r=>r.name===name&&r.status==='approved'),
    read:async p=>structuredClone(reportFiles.get(p)||null),
    async latest(){return this.read([...reportFiles.keys()].filter(k=>k.startsWith('decisions/')).sort().at(-1))},
    async insert(p,o){if(reportFiles.has(p))return false;reportFiles.set(p,structuredClone(o));return true},
    async reserve(){return true},
    async *batches(){yield [...reportFiles.keys()].filter(k=>k.startsWith('reports/')).map(k=>k.split('/')[1].split('.')[0])}
  };
  // The GTIN registry owns a product and its photo independently of reviews.
  const product=({name,cat,image})=>({name,cat,photo:media.get(image)});
  const codes=new Map([['04006381333931',product(state.entries20[0])],
    ['00000096385074',product(state.entries20.find(row=>row.name==='Ванильный латте'))]]);
  if(sandbox){
    // The two profile fixtures have separate private XP histories.
    if(sandbox.queues?.individual){state.otherGrants=[];state.xpBonus=0}
    sandbox.collectorRows=()=>state.entries20;
    if(sandbox.queues){
      const peers=sandbox.queues.reviewPeers??=new Map();
      const recent=sandbox.queues.reviewSamples??=[];
      const other=(row,photo)=>{
        if(state.entries20.some(x=>x.image===row.image))return;
        const {xpMeta,...visible}=row;
        media.set(row.image,photo);
        state.entries20.push({...visible,author:'proposal-author',nick:'Саша'})
      };
      for(const saved of recent)if(saved.role!==sandbox.role)other(saved.row,saved.photo);
      peers.set(sandbox.role,{other,save(args){
        if(state.entries20.some(r=>r.author==='self'&&r.cat===args.cat&&key(args.name)===key(r.name)))return false;
        handle('udtl_xp57',{op:'save',args,catalog_photo:true});
        const row=state.entries20.at(-1);
        recent.push({row,photo:args.image,role:sandbox.role});
        for(const [role,peer] of peers)if(role!==sandbox.role)peer.other(row,args.image);
        return true
      }})
    }
    if(sandbox.queues?.passport){
      for(const [code,name] of [['04006381333931','Adrenaline Rush Zero'],['00000096385074','Burn Original']])
        codes.set(code,product(state.entries20.find(row=>row.name===name)))
    }
  }
  let profileStyle=null;
  if(sandbox)sandbox.drawLabel=label;
  (sandbox||window).supabase={createClient:()=>({
    functions:{async invoke(name,{body}){
      if(name==='community'&&body.op==='profile'){
        const card=friends({op:'view',target:body.target});
        if(card.error||card.status==='friend')return {data:card};
        const member=contacts.find(p=>p.id===card.id);
        const entries20=state.entries20.filter(r=>member.author&&r.author===member.author);
        const style=sandbox?.queues.styles?.get(card.id)||{title:'taster',badges:[]};
        const snapshot={entries20,xpHistory:[],otherGrants:[],xpBonus:0,xpNow:Date.now()};
        if(sandbox?.publicProfile)return {data:sandbox.publicProfile(card,{id:card.id,snapshot},{},style)};
        const rows=entries20.map(r=>({cat:r.cat,d:{id:key(r.name)},r}));
        const {level}=udtlXP.balance(rows,new Map(),snapshot,snapshot.xpNow,(cat,name)=>({cat,id:key(name)}));
        return {data:{...card,photos:entries20.map(r=>r.image),level,style}}
      }
      if(name==='community')return {data:await community(body,{actor,store:communityStore,
        authorId:async(photo,reply)=>{
          const row=reply===null?state.entries20.find(r=>r.image===photo):
            threads.get(photo)?.items.find(c=>c.seq===reply);
          return row?.author&&contacts.find(p=>p.author===row.author)?.id
        },
        catalog:async()=>state,social:async(op,target)=>friends({op,target})})};
      if(name==='profile-style'){
        if(sandbox?.queues?.passport){
          const profiles=sandbox.queues.styles??=new Map();
          if(sandbox.queues.individual&&!profiles.size){
            const follow=sandbox.queues.cup;
            profiles.set('531208644',{background:follow?'level':'space',frame:follow?'level':'facets',title:'taster',badges:['star','chat','map']});
            profiles.set('426981735',{background:follow?'level':'marble',frame:follow?'level':'royal',title:'founder',badges:['star','chat','map']})
          }
          if(body.target&&!contacts.some(c=>c.id===body.target&&c.status==='friend'))return {data:{error:'forbidden'}};
          if(body.op==='save')profiles.set(myId,structuredClone(body.style));
          if(profiles.has(body.target||myId))return {data:{style:structuredClone(profiles.get(body.target||myId))}}
        }
        if(body.op==='save')profileStyle=structuredClone(body.style);
        const style=body.target==='531208644'?{background:'citrus',frame:'tide',title:'scout',badges:['star','chat','map']}:
          body.target?null:profileStyle;
        return {data:{style:structuredClone(style)}}
      }
      if(name==='drink-duplicates')return {data:await reports(body,reportStore,actor,async()=>state)};
      if(name==='publish-rating'){
        const entry=sandbox?body.entry:JSON.parse(body.get('entry'));
        const item=codes.get(entry.code.padStart(14,'0'));
        if(!item||item.name!==entry.name||item.cat!==entry.cat)return {error:'mismatch'};
        const args={name:item.name,cat:item.cat,image:item.photo,body:entry.body,grade:entry.grade,taste:entry.taste,code:entry.code};
        return {data:{data:handle('udtl_xp57',{op:'save',args,catalog_photo:true})}}
      }
      if(name!=='drink-barcode')throw Error('offline');
      const code=body.code.padStart(14,'0');
      const d=codes.get(code);
      if(!d&&body.op==='product')return {data:{error:'demo_only'}};
      return {data:{drink:d?{name:d.name,cat:d.cat,udtl:code}:null,
        image:d&&body.op==='product'?d.photo:undefined}}
    }},
    auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user:{id:actor}}}}),signOut:async()=>{
     try{
       localStorage.removeItem('udtl-library-v1:offline-demo');
       for(let n=1;n<=cupLevels.max;n++)localStorage.removeItem('udtl-cup-view-v2:offline-demo:'+n)
     }catch{}
     try{indexedDB.deleteDatabase('udtl-drafts-v1:offline-demo')}catch{}
     return {}
    }},
    rpc:async(name,p)=>{
      try{return {data:handle(name,p)}}catch(e){
        if(e.message==='changed_review')return {error:{message:e.message,code:'P0001'},status:409};
        if(['invalid_taste','scan_required'].includes(e.message))return {error:{message:e.message,code:'P0001'},status:400};
        throw e
      }
    }
  })};
}
if(require.main!==module){module.exports=installDemo;return}
const input=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const notices=[];
const reader=fs.readFileSync(path.join(__dirname,'..','scanner','v2','reader.mjs')).toString('base64');
notices.push(fs.readFileSync(path.join(__dirname,'..','scanner','LICENSE-ZXing'),'utf8'));
const reportModule=fs.readFileSync(path.join(__dirname,'..','supabase','functions','drink-duplicates','reports.mjs'),'utf8').replace(/^export /gm,'');
const communityModule=fs.readFileSync(path.join(__dirname,'..','supabase','functions','community','community.mjs'),'utf8').replace(/^export /gm,'');
const cups=fs.readFileSync(path.join(__dirname,'..','cup-levels.js'),'utf8');
const workshop=name=>fs.readFileSync(path.join(__dirname,'..','workshop',name));
notices.push(workshop('LICENSE-three').toString());
const args=process.argv.slice(2),xpExample=args.includes('--xp'),postExample=args.includes('--post');
const html=input
 .replace(/import\('\.\/(scanner\/browser\.mjs|workshop\/(?:customize\.mjs|medals\.js))\?v=[\d.]+'\)/g,
  (_,file)=>"import('data:text/javascript;base64,"+fs.readFileSync(path.join(__dirname,'..',file)).toString('base64')+"')")
 .replace(/xlink:href="\.\/(art\/ratings\/cup-[a-z]+\.[a-f0-9]{10}\.png)"/g,
  (_,file)=>'xlink:href="data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'..',file)).toString('base64')+'"')
 .replace(/<script src="\.\/media\.js[^"]*"><\/script>/,()=>'<script>'+fs.readFileSync(path.join(__dirname,'..','media.js'),'utf8')+'</script>')
 .replace(/<script src="\.\/experience\.js[^"]*"><\/script>/,()=>'<script>'+fs.readFileSync(path.join(__dirname,'..','experience.js'),'utf8')+'</script>')
 .replace("'./workshop/groove.mp3'",()=>"'data:audio/mpeg;base64,"+workshop('groove.mp3').toString('base64')+"'")
 .replace(/<template id="cup-dependencies">([\s\S]*?)<\/template>/,(_,scripts)=>scripts)
 .replace(/<script (?:defer )?src="\.\/workshop\/([a-z.]+)(?:\?[^"]*)?"><\/script>/g,(_,name)=>'<script>'+workshop(name)+'</script>')
 .replace(/<script src="\.\/cup-levels\.js[^"]*"><\/script>/,()=>'<script>'+cups+'</script>')
 .replace("'./scanner/v2/reader.mjs'",()=>"'data:text/javascript;base64,"+reader+"'")
 .replace('</body>',()=>'<script type="application/json" id="demo-licenses">'+
  JSON.stringify(notices).replaceAll('<','\\u003c')+'</script></body>')
 .replace(/<link\b[^>]+>|<meta name="udtl-supabase-key"[^>]+>/g,'')
 .replace(/<script src="\.\/vendor\/supabase-js\/[^]*?<\/script>/,()=>'<script>('+installDemo.toString()+')((()=>{'+reportModule+';return reports})(),'+xpExample+','+postExample+',(()=>{'+communityModule+';return community})())</script>')
 .replace(/const url='https:[^\n]+?,status=/,"const url='',key='',status=")
 .replace(/async function checkVersion\(\)\{[^]*?\n\}/,'function checkVersion(){}')
 .replace(/id="buildTag">Версия ([\d.]+)/,'id="buildTag">Демо $1 · офлайн')
 .replace('rememberGrades(state.entries20);',`{
  let seedDemo=true;
  try{seedDemo=!localStorage.getItem(libraryKey)}catch{}
  if(seedDemo){
  const sample=i=>drinkKey(state.entries20[i].cat,key(state.entries20[i].name));
  library.favorites=[sample(5),sample(0)];
  library.wishlist=[sample(3),sample(7),sample(1)];
  library.history=[{id:sample(0),grade:'B',at:state.entries20[0].at-86400000}];
  saveLibrary()
  }
 }
 rememberGrades(state.entries20);`)
 .replace('Попроси друга скопировать 9 цифр под именем в его профиле.','В демо введи 123 456 789. У этого участника пока нет оценок.')
 .replace('Выйти из аккаунта','Начать демо заново');
if(html.includes('supabase.co')||html.includes('sb_publishable_')||html.includes('<script src='))throw Error('Offline build failed');
const result=args.includes('--cups')?require('./cup-demo.cjs')(html):
 postExample?html.replace('else rank();\nrefreshDirectory(true);',"else detail('Газированные напитки',drinkId('Газированные напитки','Манго и лайм'));\nrefreshDirectory(true);"):
 xpExample?html.replace('else rank();\nrefreshDirectory(true);','else xpGuide(myProgress(),()=>showAchievements(0));\nrefreshDirectory(true);'):html;
fs.writeFileSync(args.find(arg=>!arg.startsWith('--'))||'demo.html',result);
