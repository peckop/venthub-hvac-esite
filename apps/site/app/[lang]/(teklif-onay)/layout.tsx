import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { CerezBandi } from '@/components/kabuk'
import { bantAyariDilden, cerezMetniDilden } from '@/components/kabuk/dilden-metin'
import { IlkMobilBaglam } from '@/components/kabuk/mobil-mi'
import { dilMi, dilParams } from '@/lib/dil'

/**
 * Müşteri teklif onay rota grubu (STS-92, FARK 2): `/tr/teklif/{no}` ve `/en/quote/{no}`. Grup adı adrese girmez; adres, dil ve
 * sayfa ayarları (`generateMetadata`, noindex) önceki yerindeki (`(vitrin)`) ile aynıdır. Prototipte bu sayfa yalnız portal başlığı
 * taşır (`MusteriPortalBaslik`, sayfanın kendisi çizer): sitenin kampanya şeridi, menüsü ve alt bilgisi (`SiteShell`) BURADA YOKTUR.
 * Çerez bandı KALIR (kişisel veri onayı site genelidir). Menü grupları okunmaz (kabuk yok, veritabanı sorgusu da yok); çerez
 * politikası adresi bant ayarındaki adresten gelir. Kabuk listesi sağlayıcısı (`TeklifKabugu`) yalnız kabuğun tepsilerine bağlıydı,
 * bu sayfada kabuk olmadığı için taşınmadı.
 */
export default async function TeklifOnayDuzeni({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang, mobil } = await dilParams(params)
  /* Next iç içe düzenleri paralel çizer: her düzen kendi doğrulamasını yapar (kök düzenle aynı karar). */
  if (!dilMi(lang)) notFound()
  const politikaHref = bantAyariDilden(lang).adresler?.cerez
  return (
    <IlkMobilBaglam.Provider value={mobil}>
      {children}
      <CerezBandi metin={cerezMetniDilden(lang)} {...(politikaHref !== undefined ? { politikaHref } : {})} />
    </IlkMobilBaglam.Provider>
  )
}
