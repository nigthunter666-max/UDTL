// Source and shipped bundle must agree. All IDs, serials and URLs below
// are synthetic fixtures; the parser never dereferences or returns a URL.
import assert from 'node:assert/strict';
import {productCode} from '../scanner/product-code.mjs';
import {productCode as bundled,read} from '../scanner/v2/reader.mjs';
const a='04006381333931',b='00000096385074',gs='\x1d';
for(const parse of [productCode,bundled]){
  for(const [text,expected] of [
    ['4006381333931','4006381333931'],['96385074','96385074'],['036000291452','036000291452'],
    ['(01)'+a,a],['01'+a,a],['01'+a+'21SYNTHETIC',a],
    [']d2'+'01'+a+'21TEST'+gs+'91ABCD'+gs+'92NOT-REAL-CRYPTO',a],
    [gs+'01'+a+'17271231'+'10LOT'+gs+'21TEST',a],
    ['(01)'+a+'(17)271231(10)LOT(21)TEST',a],
    ['https://id.gs1.org/01/'+a+'/21/PRIVATE?token=SKIP',a],
    ['https://example.test/brand/catalog/01/'+a+'/22/2A/10/LOT/21/01?17=271231#read',a],
    ['https://example.test/01/'+a+'/10/LOT%20ONE',''], // GS1 XCHAR excludes space
    ['https://example.test/01/'+a+'/21/A%2FB',a],
    ['01'+a+'21BAD@CHAR',''],
    ['https://example.test/01/'+a+'/235/EXAMPLE',a],
    [null,''],['00000000',''],['4006381333932',''],['04252614',''],
    ['00000096385073',''],['01'+a+'garbage',''],
    ['(01)'+a+'(17)261231(10)AB123(240)LOTREF',a],
    ['(01)'+a+'(11)261222(13)261223(422)643',a],
    ['01'+a+'240LOTREF'+gs+'422643',a],
    ['01'+a+'422643'+gs+'17280229',a],
    ['01'+a+'422643'+gs+'01'+b,''],
    ['01'+a+'42264A',''],['01'+a+'4226430',''],
    ['01'+a+'240'+'A'.repeat(31),''],['01'+a+'240',''],
    ['01'+a+'17991399',''],['01'+a+'17270229',''],['01'+a+'17270200',a],
    ['01'+a+'17BAD',''],['01'+a+'21',''],['01'+a+gs,a],
    ['01'+a+'21TEST'+gs+gs+'91ABCD',''],
    ['01'+a+'21TEST'+gs+'01'+b,''],
    ['(01)'+a+'(21)TEST(01)'+b,''],
    ['01'+a+'21'+'X'.repeat(21),''],
    ['https://example.test/ad/4006381333931',''],
    ['https://example.test/?01='+a,''],['http://example.test/01/'+a,''],
    ['https://user@example.test/01/'+a,''],
    ['https://example.test/01/'+a+'/01/'+b,''],
    ['https://example.test/01/'+a+'?%30%31='+b,''],
    ['https://example.test/01/'+a+'?tracking=1;01='+b,''],
    ['https://example.test/01/'+a+'/21/TEST/10/LOT',''],
    ['https://example.test/01/'+a+'/garbage/123',''],
    ['https://example.test/01/'+a+'/21',''],
    ['https://example.test/01/'+a+'/10/%ZZ',''],
    ['https://example.test/01/'+a+'/../21/TEST',''],
    ['01'+a+'21'+'X'.repeat(2048),'']
  ])assert.equal(parse(text),expected,'unexpected product-code parser output');
}
assert.equal(read({width:2081,height:1,data:new Uint8Array(8324)}),null);
assert.equal(read({width:2,height:2,data:new Uint8Array(12)}),null);
console.log('PASS GTIN checksums, no UPC-E reinterpretation, GS1 element fields and Digital Link, source/bundle parity');
