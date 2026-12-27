import type { TeklifDurumu } from './gorunum'

/**
 * Müşteri onay sayfasının AŞAMA ŞERİDİ adımları (TO3-7). Prototip kaynağı: `_kart/belge.js` `asamaAdim(k, A, { musteri: true })`.
 * Saf ve durumsuzdur: sözlük okumaz; adım adı için yalnız sözlük anahtarı (`bl.d-<durum>`) verir, metni çağıran çözer.
 *
 * Kural (prototiple aynı):
 *  - Yol = Gönderildi · Kabul edildi · Siparişe döndü. "Taslak" ve "Onay bekliyor" iç aşamadır, müşteride gizlidir.
 *  - Ret ve süresi dolmuş durumda "Kabul edildi" adımının yerine o durum yazılır ("Reddedildi", "Süresi doldu").
 *  - İptalde şerit TEK adımdır: "İptal" (müşteri filtresinden sonra yol yalnız budur).
 *  - Yolda olmayan durumda (kısmi sipariş, iş emrine döndü, taslak, onay bekliyor) aktif adım ilk adımdır; eski sürümde de Gönderildi.
 *  - Geçen adımlar `tamam`, aktif adım `sirada`, sonrakiler `bos`. Aktif adım belge durum renginde çizilir (`durumKod`).
 */
export interface AsamaAdimi {
  id: string
  /** Sözlük anahtarı: `bl.d-<durum>`. */
  anahtar: string
  durum: 'tamam' | 'sirada' | 'bos'
  /** Yalnız aktif adımda: belge durum kodu (renk için `[data-durum]`). */
  durumKod?: TeklifDurumu
}

const YOL = ['gonderildi', 'kabul', 'siparise_dondu'] as const

export function asamaAdimlari(durum: TeklifDurumu): AsamaAdimi[] {
  let yol: string[] = [...YOL]
  if (durum === 'kayip' || durum === 'suresi_doldu') yol = yol.map((x) => (x === 'kabul' ? durum : x))
  if (durum === 'iptal') yol = ['iptal']
  const aranan = durum === 'eski_surum' ? 'gonderildi' : durum
  const aktif = Math.max(0, yol.indexOf(aranan))
  return yol.map((x, j) => ({
    id: x,
    anahtar: `bl.d-${x}`,
    durum: j < aktif ? 'tamam' : j === aktif ? 'sirada' : 'bos',
    ...(j === aktif ? { durumKod: durum } : {}),
  }))
}
