// Bundle as described in README.md. Only a verified GTIN leaves this module.
import {productCode} from './product-code.mjs';
export {productCode};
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

export function read(image) {
  const {data,width,height}=image||{};
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
    Math.max(width,height)>2080||!ArrayBuffer.isView(data)||data.byteOffset%4!==0||
    data.byteLength!==4*width*height)return null;
  const pixels=new Int32Array(data.buffer,data.byteOffset,width*height);
  const source=new RGBLuminanceSource(pixels,width,height);
  const bitmap=new BinaryBitmap(new HybridBinarizer(source));
  for(const reader of readers){
    try{
      const result=reader.decode(bitmap,hints);
      const code=productCode(result.getText());
      if(code)return code
    }catch{/* try next symbology */}finally{reader.reset()}
  }
  return null
}
