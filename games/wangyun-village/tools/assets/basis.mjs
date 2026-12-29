// KTX2（ETC1S / UASTC）編碼的薄包裝。直接用官方 Basis encoder wasm，好控制色彩通道與法線打包。
import BASIS from '../../node_modules/ktx2-encoder/dist/basis/basis_encoder.js';
let mod;
const init = async () => { if (!mod) { mod = await BASIS({ print() {}, printErr() {} }); mod.initializeBasis(); } return mod; };
/** rgba: Uint8Array(w*h*4)。q 1–255；srgb=false 給資料貼圖。 */
export async function encodeKtx2(rgba, w, h, { srgb = true, q = 128, level = 3, uastc = false, mips = true } = {}) {
  const m = await init(), e = new m.BasisEncoder();
  try {
    e.setCreateKTX2File(true); e.setDebug(false); e.setTexType(0); e.setUASTC(uastc); e.setMipGen(mips);
    (e.setKTX2AndBasisSRGBTransferFunc ?? e.setKTX2SRGBTransferFunc).call(e, srgb); e.setPerceptual(srgb); e.setMipSRGB?.(srgb);
    e.setQualityLevel(q); (e.setETC1SCompressionLevel ?? e.setCompressionLevel).call(e, level);
    if (uastc) { e.setKTX2UASTCSupercompression(true); e.setRDOUASTC(true); e.setRDOUASTCQualityScalar(1.5); e.setPackUASTCFlags(2); }
    if (!e.setSliceSourceImage(0, rgba, w, h, 0)) throw new Error('setSliceSourceImage');
    const out = new Uint8Array(w * h * 6 + 65536), n = e.encode(out); if (!n) throw new Error('encode'); return out.slice(0, n);
  } finally { e.delete(); }
}
