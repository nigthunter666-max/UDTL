// Bundle as described in README.md. Only a verified GTIN leaves this module.
import Reader from '@zxing/library/es2015/core/oned/MultiFormatUPCEANReader';
import QRCodeReader from '@zxing/library/es2015/core/qrcode/QRCodeReader';
import DataMatrixReader from '@zxing/library/es2015/core/datamatrix/DataMatrixReader';
import BinaryBitmap from '@zxing/library/es2015/core/BinaryBitmap';
import RGBLuminanceSource from '@zxing/library/es2015/core/RGBLuminanceSource';
import HybridBinarizer from '@zxing/library/es2015/core/common/HybridBinarizer';
import Hint from '@zxing/library/es2015/core/DecodeHintType';
import Format from '@zxing/library/es2015/core/BarcodeFormat';

const hints = new Map([[Hint.POSSIBLE_FORMATS,[Format.EAN_13,Format.EAN_8,Format.UPC_A]]]);
const readers=[new Reader(hints),new QRCodeReader(),new DataMatrixReader()];

export function productCode(value) {
  if(typeof value!=='string'||value.length>2048)return '';
  const text=value.trim();
  // GS1 Digital Link or AI (01) in a GS1 element string. Ignore serials,
  // tracking parameters and signatures. Never follow a URL on the label.
  const link=/^https:\/\/[^/?#\s]+\/01\/(\d{14})(?:[/?#]|$)/i.exec(text);
  const gs1=/^(?:\][dQ]2)?(?:\(01\)|01)(\d{14})(?:$|\x1d|\(?[0-9]{2})/.exec(text);
  const code=link?.[1]||gs1?.[1]||text;
  if(!/^(?:\d{8}|\d{12,14})$/.test(code)||/^0+$/.test(code))return '';
  let sum=0;
  for(let i=0;i<code.length;i++)sum+=Number(code[code.length-1-i])*(i%2?3:1);
  return sum%10?'':code
}

export function read(image) {
  const {data,width,height}=image;
  const pixels=new Int32Array(data.buffer,data.byteOffset,width*height);
  const source=new RGBLuminanceSource(pixels,width,height);
  const bitmap=new BinaryBitmap(new HybridBinarizer(source));
  for(const reader of readers){
    try{
      const code=productCode(reader.decode(bitmap,hints).getText());
      if(code)return code
    }catch{/* try next symbology */}finally{reader.reset()}
  }
  return null
}
