import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { belgeMetniDilden } from '@/components/teklif-onay/belge-dilden'
import { teklifOnayMetniDilden } from '@/components/teklif-onay/dilden-metin'
import { ORNEK_BUGUN, ORNEK_KUNYE, ORNEK_TEKLIF } from '@/components/teklif-onay/ornek-teklif'
import { TeklifOnaySayfasi } from '@/components/teklif-onay/teklif-onay-sayfasi'
import { sozluk } from '@/i18n'
import { dilMi, dilParams, type Dil } from '@/lib/dil'
import { canliYayinMi } from '@/lib/harita/yayin'
import { satisKipiYukle } from '@/lib/kip/satis-kipi'
import { rotaAdresi } from '@/lib/rota'
import { ONAY_UCLARI_ACIK } from '@/lib/teklif/gonderim'
import { bugunIso } from '@/lib/teklif/onay/bicim'
import { teklifOku } from '@/lib/teklif/onay/oku'

/**
 * Müşteri teklif onay sayfası (STS-52, TSR-200): `/tr/teklif/{no}?k=<belirteç>`, `/en/quote/{no}?k=<belirteç>` (EN adres içeride bu
 * klasöre yazılır, `lib/rota/ic-yazim.ts`; rota tablosu `teklif-onay`: noindex, site haritasında yok, belirteç zorunlu). Kişiye
 * özel ve belirteçlidir: her istekte çizilir (`force-dynamic`), önbelleğe girmez; arama motoruna girmez. Cetvel: rendering-cache-standard.md.
 *
 * ⛔ VERİ SAĞLAYICISI BAĞLI DEĞİL: yeni sitede müşteri bağlantısıyla teklif okuyan uç yoktur (kabul, kod, istek, ret, imzalı yükleme
 * uçları da yoktur). `teklifOku()` bu yüzden HER istekte `yok` döner ve sayfa `notFound()` verir: UCU OLMAYAN SAYFA CANLIDA 404
 * VERİR; görünüm `components/teklif-onay` testleriyle, bu sayfanın bulunan-teklif dalı sahte sağlayıcıyla kanıtlanır. Sağlayıcı ve
 * uçlar AYRI kart ve AYRI güvenlik incelemesidir (ödeme, KVKK, yetki alanı; INV-AUTH-DEFINER-ANON-1).
 *
 * Satış kipi yalnız teklif bulunduktan sonra okunur (tüketici onayları satış kipine bağlıdır). Kip okunamazsa kapalı sayılır: tüketici
 * onayları ÇİZİLMEZ ve kabul sunucuda REDDEDİLİR (sunucu alıcı türünü ve kipi kendisi okur, istemciden almaz; `lib/teklif/onay/eylemler.ts`).
 * Bugün sunucuda hesaplanır (Türkiye günü); görünüm saat okumaz.
 */
export const dynamic = 'force-dynamic'

type Ozellikler = {
  params: Promise<{ lang: string; no: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Pick<Ozellikler, 'params'>): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['mo.baslik'], robots: { index: false, follow: false } }
}

export default async function TeklifOnayRotasi({ params, searchParams }: Ozellikler) {
  const { lang, no, mobil } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  // STS-84 (OPS kararı A): ÖNİZLEME ÖRNEĞİ. Yalnız `?ornek=1` ve yalnız canlı olmayan yayında (mevcut tek şalter `canliYayinMi`, yeni bayrak yok);
  // parametresiz ya da başka değerli istek örneğe girmez. Sağlayıcı ÇAĞRILMAZ, satış kipi okunmaz (veritabanı yok); kabul/ret/istek düğmeleri
  // uçlar kapalı olduğundan "Gönderim henüz açık değil" der. Canlıda bu dal yoktur: istek aşağıdaki 404 yoluna düşer.
  if (!canliYayinMi() && sorgu['ornek'] === '1') {
    return (
      <TeklifOnaySayfasi
        gorunum={ORNEK_TEKLIF}
        metin={teklifOnayMetniDilden(lang)}
        belgeMetin={belgeMetniDilden(lang)}
        kunye={ORNEK_KUNYE}
        belgeOrnek
        dil={lang}
        mobil={mobil}
        bugun={ORNEK_BUGUN}
        satisKipiAcik={false}
        ucAcik={ONAY_UCLARI_ACIK}
        adresler={sayfaAdresleri(lang)}
      />
    )
  }
  const ham = sorgu['k']
  const belirtec = typeof ham === 'string' && ham !== '' ? ham : null
  // Belirteçsiz açılmaz (rota tablosu notu): numara tek başına teklifi açmaz.
  if (belirtec === null) notFound()

  const sonuc = await teklifOku({ no, belirtec, dil: lang })
  if (sonuc.tur === 'yok') notFound()

  const kip = await satisKipiYukle()
  // S-7 (TO3-30): prototipte sayfa dili teklifin belge dilinden gelir ve rota dilini EZER; belge dili yoksa rota dili geçerlidir.
  const sayfaDili: Dil = sonuc.gorunum.belgeDil ?? lang
  return (
    <TeklifOnaySayfasi
      gorunum={sonuc.gorunum}
      metin={teklifOnayMetniDilden(sayfaDili)}
      belgeMetin={belgeMetniDilden(sayfaDili)}
      dil={sayfaDili}
      mobil={mobil}
      bugun={bugunIso(new Date())}
      satisKipiAcik={kip.acik}
      ucAcik={ONAY_UCLARI_ACIK}
      adresler={sayfaAdresleri(sayfaDili)}
    />
  )
}

/** Yasal metin ve anasayfa adresleri rota tablosundan (manuel `/tr/` yok, kural 7). */
function sayfaAdresleri(dil: Dil) {
  return { onBilgi: rotaAdresi('sabit', 'yasal-onbilgi', dil), mesafeli: rotaAdresi('sabit', 'yasal-mesafeli', dil), anasayfa: `/${dil}` }
}
