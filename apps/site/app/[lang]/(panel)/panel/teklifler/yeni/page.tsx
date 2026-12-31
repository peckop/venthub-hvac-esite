import { notFound } from 'next/navigation'

import { PlanSayfaKabi } from '@/components/panel/plan-sayfa-kabi'
import { YeniTeklif } from '@/components/panel/teklifler/yeni-teklif'
import { dilMi } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'
import { panelKapisi } from '@/lib/yetki'

import { teklifTaslakAc, teklifUrunAra } from '../eylemler'

export const dynamic = 'force-dynamic'

/**
 * Panel › Satış › Teklifler › Yeni teklif (STS-169; şartname STS-130 TB-6, TB-7, TB-8, ilk dilim). Kapı ilk satırda (page.test.tsx ölçer). Sayfa veri OKUMAZ: ürün arama ve taslak
 * açma sunucu eylemleridir (kapı ve yetki orada ve işlevin içinde). Taslak numarasızdır ve müşteriye ileti GİTMEZ. Ölçüm yolu: eylemsiz çizilen ekran (`YeniTeklif` eylemler vermeden).
 */
export default async function YeniTeklifSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const metin = yeniTeklifMetniDilden(lang)
  const liste = `${tabanAdresi(PANEL_KOKU, lang)}/teklifler`
  return (
    <PlanSayfaKabi baslik={metin['tk.yeni'] ?? ''} alt={metin['yen.alt']}>
      <YeniTeklif metin={metin} eylemler={{ urunAra: teklifUrunAra, taslakAc: teklifTaslakAc }} listeAdresi={liste} yerel={lang === 'tr' ? 'tr-TR' : 'en-US'} />
    </PlanSayfaKabi>
  )
}
