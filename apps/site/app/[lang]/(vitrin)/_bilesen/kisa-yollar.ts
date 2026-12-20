/// <reference types="next/image-types/global" />
import type { WelcomeGuideKisaYol } from '@/components/ds/home/WelcomeGuide'
import type { KisaYolKimligi, KisaYolMetni } from '@/lib/katalog/sayfa/anasayfa-metin'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import aramaDosyasi from '../_gorsel/venthub-ui-arama-22.svg'
import hesaplaDosyasi from '../_gorsel/venthub-ui-hesapla-22.svg'
import belgelerDosyasi from '../_gorsel/venthub-ui-indir-pdf-22.svg'
import teklifDosyasi from '../_gorsel/venthub-ui-teklif-listesi-22.svg'

/**
 * Telefonda kapağın altındaki 4 kare karo (URN-245; prototip `AnaSayfa.dc.html` `kisaYollar`, yalnız telefon). SUNUCU tarafıdır.
 * Simgeler prototipin `assets/icons/ui` dosyalarıdır. Adresler rota tablosundandır (kural 7). Prototipte "Teklif" ve "Model ara"
 * sayfa açmak yerine kabuktaki paneli açar; yeni sitenin kabuğunda o panel olayları yoktur, karo sayfa adresine gider.
 */

/** Next içe aktarımı `{src}`, vitest düz adres verir. */
const dosyaAdresi = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

const YOLLAR = [
  { kimlik: 'teklif', rota: 'teklif-listesi', ikon: dosyaAdresi(teklifDosyasi) },
  { kimlik: 'ara', rota: 'arama', ikon: dosyaAdresi(aramaDosyasi) },
  { kimlik: 'belgeler', rota: 'belgeler', ikon: dosyaAdresi(belgelerDosyasi) },
  { kimlik: 'hesapla', rota: 'hesapla', ikon: dosyaAdresi(hesaplaDosyasi) },
] as const satisfies ReadonlyArray<{ kimlik: KisaYolKimligi; rota: string; ikon: string }>

/** Adresi rota tablosunda olmayan yol çizilmez ("#" yer tutucu yazılmaz). */
export function kisaYollar(dil: Dil, metin: Record<KisaYolKimligi, KisaYolMetni>): WelcomeGuideKisaYol[] {
  return YOLLAR.flatMap(({ kimlik, rota, ikon }) => {
    const href = rotaAdresi('sabit', rota, dil)
    return href === null ? [] : [{ ...metin[kimlik], href, ikon }]
  })
}
