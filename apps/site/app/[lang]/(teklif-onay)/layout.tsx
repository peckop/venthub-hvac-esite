import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { CerezBandi } from '@/components/kabuk'
import { bantAyariDilden, cerezMetniDilden } from '@/components/kabuk/dilden-metin'
import { SiteAltBant } from '@/components/kabuk/site-alt-bant'
import { MobilSaglayici } from '@/components/teklif-onay/mobil-saglayici'
import { dilMi, dilParams } from '@/lib/dil'

/**
 * Müşteri teklif onay rota grubu (STS-92, FARK 2): `/tr/teklif/{no}` ve `/en/quote/{no}`. Grup adı adrese girmez; adres, dil ve
 * sayfa ayarları (`generateMetadata`, noindex) önceki yerindeki (`(vitrin)`) ile aynıdır. Prototipte bu sayfa yalnız portal başlığı
 * taşır (`MusteriPortalBaslik`, sayfanın kendisi çizer): sitenin kampanya şeridi, menüsü ve alt bilgisi (`SiteShell`) BURADA YOKTUR.
 * Çerez bandı KALIR (kişisel veri onayı site genelidir). Menü grupları okunmaz (kabuk yok, veritabanı sorgusu da yok); çerez
 * politikası adresi bant ayarındaki adresten gelir. Kabuk listesi sağlayıcısı (`TeklifKabugu`) yalnız kabuğun tepsilerine bağlıydı,
 * bu sayfada kabuk olmadığı için taşınmadı.
 *
 * STS-132 (TASARIM ölçümü, 26 Aralık): prototip bu sayfada alt bilgiyi YALNIZ telefon genişliğinde çizer (375: firma, iletişim, yasal bağlantılar, çerez
 * tercihleri, telif; 1366'da çizmez). Bu yüzden yalnız telefon yerleşimi çizilir (`md:hidden` sarmalayıcı; masaüstünde alt bilgi yoktur, STS-92 hükmü aynen).
 * Menü, kampanya şeridi ve üst bant yine YOKTUR; sabit alt sekme çubuğu da yoktur (`sekmeCubugu={false}`: alttaki 96 px pay çizilmez).
 */
export default async function TeklifOnayDuzeni({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang, mobil } = await dilParams(params)
  /* Next iç içe düzenleri paralel çizer: her düzen kendi doğrulamasını yapar (kök düzenle aynı karar). */
  if (!dilMi(lang)) notFound()
  const bant = bantAyariDilden(lang)
  const politikaHref = bant.adresler?.cerez
  return (
    <MobilSaglayici mobil={mobil}>
      {/* STS-144: prototip zemini (`--surface-page`) ekranın tamamını boyar; ana kök yalnız içeriğin yüksekliği kadardır. */}
      <div data-teklif-onay-zemin="">
        {children}
        <div data-teklif-onay-alt="" className="md:hidden">
          <SiteAltBant bant={bant} sekmeCubugu={false} />
        </div>
      </div>
      <CerezBandi metin={cerezMetniDilden(lang)} {...(politikaHref !== undefined ? { politikaHref } : {})} />
    </MobilSaglayici>
  )
}
