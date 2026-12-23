// Fixture generator uses the existing documented temporary bwip-js 4.7.0 dependency.
// Run from repo root: NODE_PATH="$deps/node_modules" node tests/fixtures/verified-codes.cjs
const bwip=require('bwip-js'),fs=require('node:fs/promises'),path=require('node:path');
const a='04006381333931',b='00000096385074',gs='\x1d';
const samples=[
 ['upce','upce','04252614'],
 ['qr-gs1-prefix','qrcode','https://example.test/brand/catalog/01/'+a+'/10/LOT/21/SYNTHETIC?tracking=PRIVATE'],
 ['qr-gs1-conflict','qrcode','https://example.test/01/'+a+'?%30%31='+b],
 ['qr-gs1-invalid','qrcode','https://example.test/01/04006381333932/21/SYNTHETIC'],
 ['matrix-gs1-marking','datamatrix','01'+a+'21SYNTHETIC'+gs+'91ABCD'+gs+'92NOT-REAL-CRYPTO'],
 ['matrix-gs1-conflict','datamatrix','01'+a+'21SYNTHETIC'+gs+'01'+b],
];
(async()=>{
 for(const [name,bcid,text] of samples){
  const image=await bwip.toBuffer({bcid,text,scale:5,...(bcid==='upce'?{height:18}:{}),paddingwidth:10,paddingheight:10,backgroundcolor:'FFFFFF'});
  await fs.writeFile(path.join(__dirname,name+'.png'),image)
 }
})().catch(err=>{console.error(err);process.exitCode=1});
