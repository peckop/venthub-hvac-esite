/// <reference types="next/image-types/global" />
import type { WelcomeGuideKisaYol } from '@/components/ds/home/WelcomeGuide'
import type { KisaYolKimligi, KisaYolMetni } from '@/lib/katalog/sayfa/anasayfa-metin'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import type { KisaYolEylemi } from './kisa-yol-eylemi'
import aramaDosyasi from '../_gorsel/venthub-ui-arama-22.svg'
import hesaplaDosyasi from '../_gorsel/venthub-ui-hesapla-22.svg'
import belgelerDosyasi from '../_gorsel/venthub-ui-indir-pdf-22.svg'
import teklifDosyasi from '../_gorsel/venthub-ui-teklif-listesi-22.svg'

/**
 * Telefonda kapağın altındaki 4 kare karo (URN-245; prototip `AnaSayfa.dc.html` `kisaYollar`, yalnız telefon). SUNUCU tarafıdır.
 * Simgeler prototipin `assets/icons/ui` dosyalarıdır. Adresler rota tablosundandır (kural 7). Prototipte "Teklif" ve "Model ara"
 * sayfa açmak yerine kabuktaki paneli açar: karo bağlantısı sayfa adresidir (JS yoksa oraya gider), tıklamada Teklif listesi panelini açar ve Model ara
 * üst arama kutusuna odaklanır (AN-36/77; `kisa-yol-eylemi.ts`, MahalSecici).
 */

/** Next içe aktarımı `{src}`, vitest düz adres verir. */
const dosyaAdresi = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

const YOLLAR = [
  { kimlik: 'teklif', rota: 'teklif-iste', ikon: dosyaAdresi(teklifDosyasi), eylem: 'liste' },
  { kimlik: 'ara', rota: 'arama', ikon: dosyaAdresi(aramaDosyasi), eylem: 'arama' },
  { kimlik: 'belgeler', rota: 'belgeler', ikon: dosyaAdresi(belgelerDosyasi) },
  { kimlik: 'hesapla', rota: 'hesapla-fan', ikon: dosyaAdresi(hesaplaDosyasi) },
] as const satisfies ReadonlyArray<{ kimlik: KisaYolKimligi; rota: string; ikon: string; eylem?: KisaYolEylemi }>

/** Adresi rota tablosunda olmayan yol çizilmez ("#" yer tutucu yazılmaz). */
/** Karo verisi: bağlantı sunucuda kurulur, `eylem` varsa istemci ucu (MahalSecici) tıklamayı sayfa açmadan çalıştırır (JS yoksa bağlantı gider). */
export type KisaYolVerisi = WelcomeGuideKisaYol & { eylem?: KisaYolEylemi }

export function kisaYollar(dil: Dil, metin: Record<KisaYolKimligi, KisaYolMetni>): KisaYolVerisi[] {
  return YOLLAR.flatMap(({ kimlik, rota, ikon, ...geri }) => {
    const href = rotaAdresi('sabit', rota, dil)
    return href === null ? [] : [{ ...metin[kimlik], href, ikon, ...('eylem' in geri ? { eylem: geri.eylem } : {}) }]
  })
}
