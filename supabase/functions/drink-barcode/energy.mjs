// An OFF entry may have a front image and an informative label but no category.
// Keep this fallback narrower than a search for "energy" or a stimulant.
function fold(s){
 return s.toLowerCase().normalize('NFD').replace(/([a-z])\p{M}+/gu,'$1').normalize('NFC')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
const productType=/(?:^| )(?:energy ?(?:drinks?|shots?)|energie ?drinks?|energidryck(?:er)?|energidrik(?:ke|ker)?|energidrink|energiaital|energiajuoma|energeticky napoj|napoj energetyczny|bebidas? (?:energeticas?|energizantes?)|boissons? energisantes?|drink energetico|energiedrank(?:en)?|энергетический (?:безалкогольный )?(?:газированный )?напиток|напиток (?:безалкогольный )?(?:газированный )?(?:тонизирующий )?энергетический|енергетичний напій)(?: |$)|エナジードリンク|能量[饮飲]料/u;
const line=/(?:^| )(?:red ?bull|ред ?булл?|monster energy|монстр энерджи|adrenaline? (?:rush|zero sugar|silver energy)|адреналин (?:раш|зеро|без сахара|сильвер энерджи)|rockstar (?:energy|revolt|recovery|freeze|xd thermo|juiced|punched|boom)|cel[sc]ius (?:live fit|sparkling|heat)|lucozade energy|rubicon raw energy|predator energy|flash energy|gorilla energy|горилла энерджи|flash ?up|фл[еэ]ш ?ап|drive ?me|драйв ?ми|tornado energy|торнадо энерджи|volt energy|burn energy|hell energy|c4 energy|bang energy|ghost energy|reign total body fuel|prime energy|alani nu energy|power torr|kong strong|reckful energy|black monster|black energy)(?: |$)/u;
const monster=/^monster (?:ultra|juice|juiced|mango loco|pipeline punch|pacific punch|the doctor|lewis hamilton|rehab|reserve|nitro|bad apple|rio punch|aussie lemonade|zero sugar|white pineapple|viking berry|khaotic|monarch|absolutely zero|green zero|punch|mule|lo carb)(?: |$)/;
const knownLine=s=>line.test(s)||monster.test(s);
export const energyLine=name=>knownLine(fold(name));

const solid=/(?:^| )(?:bars?|balls?|gels?|chews?|gummies|tablets?|tabs?|pills?|capsules?|sachets?|poudre|pulver|polvo|powders?|syrups?|sirup|sirop|concentrates?|squash|drink mix|energy mix|sodastream|delical|pre workout|effervescent|ice cream|munch|cookies?|cand(?:y|ies)|snacks?|chips|cereal|gum|beef|meat|detergent|shampoo|nicotine|vape|батончик[а-я]*|смесь|гель|сироп|порошок|концентрат|мармелад|конфеты|драже|шоколад|леденцы|капсулы|таблетки|чипсы|никотин)(?: |$)/u;
const otherDrink=/(?:^| )(?:organics|red ?bull cola|coca cola red bull|simply cola|tonic water|ginger ale|bitter lemon|mutant super soda|tour water|black orange|superior hydration|cel[sc]ius hydration|kong strong lemon hydration|vodka|beer|alcoholic|cocktail|hard seltzer|пиво|алкогольный)(?: |$)/;
const dry=/\d\s*(?:[kк]?[gг]|гр|grams?|grammes?|lbs?)(?!\p{L})/iu;
const neutral=/^(?:beverages(?: and beverages preparations)?|drinks|(?:non alcoholic|sweetened|unsweetened|artificially sweetened|carbonated|caffeinated) beverages|(?:functional|soft|carbonated|caffeinated|sugared|non alcoholic) drinks|напитки|bebidas|bebidas no azucaradas|drikke|boissons|null|undefined)$/;
// Free-text tags like “energy drink mix” also occur on powders.
const energyTag=t=>productType.exec(t)?.[0]===t||/^(?:[эе]нергетик[иі]?|energeticos?|boisssons energisantes)$/.test(t);
export function energyHint(title,brand,tags,quantity,description){
 if(!title||title.length>200||dry.test(quantity)||dry.test(title)||/[£€$]|\d{8,}/.test(title))return;
 const classes=tags.map(fold);
 const label=fold(brand+' '+title),branded=knownLine(label);
 if(classes.some(t=>!neutral.test(t)&&!energyTag(t)&&!(branded&&/^(?:energy|energi|redbull drink)$/.test(t))))return;
 const detail=fold(description);
 if(!label||solid.test(label)||solid.test(detail)||otherDrink.test(label)||otherDrink.test(detail))return;
 if(classes.some(energyTag))return 'tag';
 if(productType.test(label)||productType.test(detail)||branded)return 'name';
 const maker=fold(brand);
 if(/^(?:rockstar|cel[sc]ius)$/.test(maker)||maker==='monster'&&fold(title)!==maker)return 'name';
 // "Лит Энерджи" alone is also printed on chips. Vapes can carry
 // "энергетик" as a flavour. Require a liquid unit for these weaker hints.
 if(/\d\s*(?:[мm]?[лl]|cl|fl oz)(?!\p{L})/iu.test(quantity)&&
    /(?:^| )(?:[эе]нергетик|лит энерджи|lit energy|gorilla|горилла|торнадо|tornado)(?: |$)/.test(label))return 'name'
}
