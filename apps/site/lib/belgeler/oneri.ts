import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { belgeAyari, belgeDizini, belgeKartlari, type BelgeAyari } from './veri'
import { normalle } from './suzgec'

/**
 * Arama önerisinde "Belgeler" grubu (AR-39; prototip `katalog.js` 250-255, OPS 22 Aralık): yazılan sözcüklerin HEPSİ katalog adı + marka içinde
 * geçiyorsa katalog önerilir (BL-39 ile aynı eşleme: küçük harf, aksan sökme). En çok `BELGE_ONERI_AZAMI` satır; satır `belgeler?q=<katalog adı>`
 * adresine gider (sayfa tarafı `belgeler-sorgu.tsx` arama kutusunu ve süzgeci o sözcükle açar). Eşleşme ya da belgeler sayfası adresi yoksa liste boş.
 */
export const BELGE_ONERI_AZAMI = 3

export interface BelgeOnerisi {
  /** Katalog adı (satırda "<ad> · katalog" yazılır, ek metni istemci sözlükten ekler). */
  ad: string
  marka: string
  kapak: string | null
  /** `belgeler?q=<ad>` (dil önekli, rota tablosundan). */
  adres: string
}

export function belgeOnerileri(q: string, dil: Dil, ayar: BelgeAyari = belgeAyari(), ham: unknown = belgeDizini()): BelgeOnerisi[] {
  const sozler = normalle(q).split(' ').filter((s) => s.length > 2) // prototip: 2 harften kısa sözcük sayılmaz
  if (sozler.length === 0) return []
  const sayfa = rotaAdresi('sabit', 'belgeler', dil)
  if (sayfa === null) return []
  const bulunan: BelgeOnerisi[] = []
  for (const k of belgeKartlari(ham, dil, ayar)) {
    // Satırda "<ad> · katalog" yazılır; "lineo katalog" yazan kullanıcı satırı görebildiği sözcükle arar (OPS D2: öneri çıkmıyordu).
    const yazi = normalle(`${k.ad} ${k.marka} katalog catalog`)
    if (!sozler.every((s) => yazi.includes(s))) continue
    bulunan.push({ ad: k.ad, marka: k.marka, kapak: k.kapak, adres: `${sayfa}?q=${encodeURIComponent(k.ad)}` })
    if (bulunan.length === BELGE_ONERI_AZAMI) break
  }
  return bulunan
}
