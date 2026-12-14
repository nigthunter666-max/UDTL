// Bundle as described in README.md. Only EAN-8, EAN-13 and UPC-A are needed.
import Reader from '@zxing/library/es2015/core/oned/MultiFormatUPCEANReader';
import BinaryBitmap from '@zxing/library/es2015/core/BinaryBitmap';
import RGBLuminanceSource from '@zxing/library/es2015/core/RGBLuminanceSource';
import GlobalHistogramBinarizer from '@zxing/library/es2015/core/common/GlobalHistogramBinarizer';
import Hint from '@zxing/library/es2015/core/DecodeHintType';
import Format from '@zxing/library/es2015/core/BarcodeFormat';

const hints = new Map([[Hint.POSSIBLE_FORMATS,[Format.EAN_13,Format.EAN_8,Format.UPC_A]]]);
const reader = new Reader(hints);
export function read(image) {
  const {data,width,height}=image;
  const pixels=new Int32Array(data.buffer,data.byteOffset,width*height);
  const source=new RGBLuminanceSource(pixels,width,height);
  try {
    return reader.decode(new BinaryBitmap(new GlobalHistogramBinarizer(source)),hints).getText();
  } catch {
    return null;
  } finally {reader.reset()}
}
