import { ROTA_TABLOSU } from './tablo'
import type { RotaKaydi } from './tipler'

/**
 * Sayfası henüz çizilmeyen tek parçalı sabit adresler (TSR-157). `[bolum]` rotası `dynamicParams=false` olduğu için listede olmayan
 * bölüm adı statik 404'tür; bu liste sabit kayıtlardan (rota tablosu, elle liste yok) türetilir ve sayfa `notFound()` verir.
 * Böylece tablodaki her tek parçalı adres iki dilde de gerçek bir 404 sayfasıyla önceden üretilir. Sayfası çizilen kayıt
 * (`sayfali`: kimlik kümesi) listeden çıkar; tabloya yeni sabit kayıt eklenince listeye girer, sayfası yazılınca `sayfali`ye eklenir.
 * Segment TR adıdır: sabit sayfaların klasörü tektir ve EN adres içeride ona yazılır (`lib/rota/ic-yazim.ts`).
 */
export function sayfasizBolumler(sayfali: ReadonlySet<string>, tablo: readonly RotaKaydi[] = ROTA_TABLOSU): string[] {
  const cikti: string[] = []
  for (const kayit of tablo) {
    if (kayit.tur !== 'sabit' || sayfali.has(kayit.kimlik)) continue
    const parcalar = kayit.adres.tr.split('/').filter((p) => p !== '')
    // [dil, bolum]: iki parça ve yer tutucusuz; `yasal/kvkk`, `auth/login`, `teklif/{no}` gibi çok parçalılar başka rotaların işidir.
    if (parcalar.length !== 2 || parcalar[1] === undefined || parcalar[1].startsWith('{')) continue
    cikti.push(parcalar[1])
  }
  return cikti
}
