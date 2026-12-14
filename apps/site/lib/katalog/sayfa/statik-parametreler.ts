import type { Dil } from '@/lib/dil'
import { ROTA_TABLOSU, adresParcala, kayitAdresi, type RotaKaydi } from '@/lib/rota'
import { sayfaBolumu } from './bolum'
import { sayfaTuruMu } from './tur'

/** `generateStaticParams` çıktısının bir satırı: adresin bölüm parçası ve son parçası (dil öneki `[lang]` katmanındadır). */
export interface SayfaParametresi {
  bolum: string
  slug: string
}

/**
 * Bir dilin önceden üretilecek `{bolum, slug}` çiftleri (URN-189 D0). Kaynak rota tablosudur (plan §2.8; tablo bugün
 * tohumdan, sonraki dalgada `katalog_*` slug kolonlarından gelir, bu işlev değişmez). Çiftler YALNIZ istenen dilin
 * adreslerinden çıkar: iki dilin çiftlerini birleştirip her dile vermek, `/tr/products/x` gibi var olmayan adresleri de
 * önceden üretirdi (her biri 404 sayfası).
 *
 * Fail-closed: tablodaki bir adres kuralla uyuşmuyorsa (dil öneki farklı, bölüm adı bu dile ait değil) sessizce atlanmaz,
 * fırlatır; eksik sayfa derlemede değil ancak canlıda 404 olarak görünürdü. Tür bu rotanın dışındaysa (`tur.ts`) kayıt atlanır.
 */
export function statikParametreler(dil: Dil, tablo: readonly RotaKaydi[] = ROTA_TABLOSU): SayfaParametresi[] {
  const cikti: SayfaParametresi[] = []
  for (const kayit of tablo) {
    if (!sayfaTuruMu(kayit.tur)) continue
    const adres = kayitAdresi(kayit, dil)
    if (adres === null) continue
    const parca = adresParcala(adres)
    if (parca === null || parca.dil !== dil || sayfaBolumu(dil, parca.bolum) === null) {
      throw new Error(`sayfa: ${kayit.tur}:${kayit.kimlik} (${dil}) adresi bu rotaya uymuyor: ${adres}`)
    }
    cikti.push({ bolum: parca.bolum, slug: parca.ad })
  }
  return cikti
}
