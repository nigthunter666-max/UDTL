// Run the generated handlers in a VM with minimal controls, not a browser.
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import rows from './drafts.json' with {type:'json'};
const page=readFileSync(process.argv[2],'utf8');
const controls=Object.fromEntries([...page.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],{value:''}]));
const {pick,barcode,title,category,size,status,confirm,reset}=controls;
const options=[];
pick.add=o=>options.push(o);
vm.runInNewContext(page.split('<script>')[1].split('</script>')[0],{
 document:{getElementById:id=>controls[id]},Option:class{constructor(label,value){this.value=value}}
});
assert.equal(options.length,9);
for(const [i,r] of rows.entries()){
 pick.value=options[i].value;pick.onchange();
 assert.deepEqual([title.value,category.value,size.value],[r.name,r.cat,r.size]);
 assert.match(status.textContent,/Фото не подтверждено. Данные не проверены/);
 assert.equal(confirm.disabled,false);
 confirm.onclick();assert(confirm.disabled);assert.match(status.textContent,/Статус черновика не меняется/);
 barcode.value=r.code;barcode.oninput();assert.equal(size.value,r.size);
 title.value='Своё название';title.oninput();pick.value=options[(i+1)%9].value;pick.onchange();
 assert.equal(title.value,'Своё название');assert(confirm.disabled);
 reset.onclick();assert.equal(title.value,'');
}
for(const ean of ['4810014020750','4780051070400','4810093012271','4660128251140']){
 pick.value=options[0].value;pick.onchange();barcode.value=ean;barcode.oninput();
 assert(confirm.disabled);assert.equal(title.value+category.value+size.value,'');
}
console.log('PASS VM 9 exact prefill + notice + confirmation + manual override + reset, 4 excluded clear prior automatic values');
