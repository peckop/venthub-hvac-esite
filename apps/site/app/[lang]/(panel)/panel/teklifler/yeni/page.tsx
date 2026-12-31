import { notFound } from 'next/navigation'

import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { YeniTeklif } from '@/components/panel/teklifler/yeni-teklif'
import { dilMi } from '@/lib/dil'
import { firmaAyariniOku } from '@/lib/panel/ayar/firma-okuma'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { saticiKunyesi } from '@/lib/panel/teklifler/belge-onizleme'
import { kiraciKimligiBelirtecten } from '@/lib/panel/urunler/kiraci'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'
import { yeniTeklifVerisiOku } from '@/lib/panel/teklifler/yeni-veri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { dogrulanmisKimlik } from '@/lib/yetki/oturum'

import { teklifCariOlustur, teklifFiyatlariYenile, teklifTaslakAc, teklifUrunAra, teklifYerleri, teklifYetkiliEkle, teklifYetkilileri } from '../eylemler'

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
  const kimlik = await dogrulanmisKimlik(supabase)
  const [veri, firma] = await Promise.all([yeniTeklifVerisiOku(supabase, kimlik), firmaAyariniOku(supabase, kimlik === null ? null : kiraciKimligiBelirtecten(kimlik.app_metadata))])
  const taban = tabanAdresi(PANEL_KOKU, lang)
  // Satıcı künyesi okunamazsa (yetki yok, ölçülemedi) boş künye gider: belge kendi "künye eksik" şeridini basar, uydurma değer yazılmaz.
  const belge = { adres: `${taban}/belge-onizle`, satici: firma.durum === 'tamam' ? saticiKunyesi(firma.ayar) : {} }
  return <YeniTeklif metin={metin} veri={veri} eylemler={{ urunAra: teklifUrunAra, taslakAc: teklifTaslakAc, cariOlustur: teklifCariOlustur, yetkiliEkle: teklifYetkiliEkle, yetkilileri: teklifYetkilileri, yerleri: teklifYerleri, fiyatlariYenile: teklifFiyatlariYenile }} listeAdresi={`${taban}/teklifler`} belge={belge} simgeler={panelSimgeleri()} yerel={lang === 'tr' ? 'tr-TR' : 'en-US'} />
}
