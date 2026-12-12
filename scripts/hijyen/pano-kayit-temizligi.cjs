'use strict'
/**
 * PANO KAYIT TEMİZLİĞİ (ARC-327) — pano dizinindeki oturum başına kayıt dosyaları birikiyordu (12 Aralık ölçümü:
 * 5490 dosya, ~2050'si bu üç önekten). YALNIZ .bir-kez.*, .uyari-gosterildi.*, .sage-dersi-* ve yalnız 14 günden
 * eski olanları siler; başka dosyaya dokunmaz. .sage-dersi-nesil-* sayaçtır (yalnız compact/clear yazar), silinmez. Açılışta session-board çağırır. Vana: VENTHUB_PANO_TEMIZLIK_KAPAT=1.
 */
const fs = require('node:fs')
const path = require('node:path')

const ONEK = /^\.(bir-kez\.|uyari-gosterildi\.|sage-dersi-(?!nesil-))/
const YAS_MS = 14 * 24 * 60 * 60 * 1000

/** @returns {number} silinen dosya sayısı. Hata yutulur (fail-open): silinemeyen dosya bir sonraki açılışta denenir. */
function temizle(pano, simdi = Date.now()) {
  if (process.env.VENTHUB_PANO_TEMIZLIK_KAPAT === '1') return 0
  let silinen = 0
  let adlar
  try {
    adlar = fs.readdirSync(pano)
  } catch {
    return 0
  }
  for (const ad of adlar) {
    if (!ONEK.test(ad)) continue
    const yol = path.join(pano, ad)
    try {
      const s = fs.lstatSync(yol)
      if (!s.isFile() || simdi - s.mtimeMs <= YAS_MS) continue
      fs.unlinkSync(yol)
      silinen++
    } catch {
      /* başka oturum silmiş ya da kilitli */
    }
  }
  return silinen
}

module.exports = { temizle, ONEK, YAS_MS }
