import { notFound } from 'next/navigation'

import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { YeniTeklif } from '@/components/panel/teklifler/yeni-teklif'
import { dilMi } from '@/lib/dil'
import { PANEL_KOKU, sayfaAdresi, tabanAdresi } from '@/lib/panel/adres'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'
import { yeniTeklifVerisiOku } from '@/lib/panel/teklifler/yeni-veri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { dogrulanmisKimlik } from '@/lib/yetki/oturum'

import { teklifCariOlustur, teklifTaslakAc, teklifTaslakGuncelle, teklifTaslakSurumu, teklifUrunAra, teklifYerleri, teklifYetkiliEkle, teklifYetkilileri } from '../eylemler'

export const dynamic = 'force-dynamic'

/**
 * Panel › Satış › Teklifler › Yeni teklif belge ekranı (STS-169 parça A; şartname STS-130 TB-1..TB-8). Kapı ilk satırda (page.test.tsx ölçer). Sayfa açılışta YALNIZ okur
 * (cari, proje, kur, sorumlu adayları, çağıranın yetkisi: `yeniTeklifVerisiOku`, RLS ve belirteçten kiracı); yazma ve bağlı okumalar (yetkili, yer, ürün arama, taslak açma) sunucu eylemleridir
 * (kapı ve yetki orada ve işlevin içinde). Taslak numarasızdır ve müşteriye ileti GİTMEZ. Ölçüm yolu: `(panel-olcum)/panel-olcum/teklifler/yeni` aynı bileşeni örnek veriyle çizer.
 */
export default async function YeniTeklifSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const metin = yeniTeklifMetniDilden(lang)
  const supabase = await supabaseSunucuIstemcisi()
  const veri = await yeniTeklifVerisiOku(supabase, await dogrulanmisKimlik(supabase))
  const liste = `${tabanAdresi(PANEL_KOKU, lang)}/teklifler`
  return <YeniTeklif metin={metin} veri={veri} eylemler={{ urunAra: teklifUrunAra, taslakAc: teklifTaslakAc, taslakGuncelle: teklifTaslakGuncelle, taslakSurumu: teklifTaslakSurumu, cariOlustur: teklifCariOlustur, yetkiliEkle: teklifYetkiliEkle, yetkilileri: teklifYetkilileri, yerleri: teklifYerleri }} listeAdresi={liste} cariAdresi={sayfaAdresi(lang, 'cariler')} simgeler={panelSimgeleri()} yerel={lang === 'tr' ? 'tr-TR' : 'en-US'} />
}
