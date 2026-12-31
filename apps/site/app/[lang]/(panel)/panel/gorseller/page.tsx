import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { gorselSorgusuUret } from '@/lib/panel/gorseller/sorgu'
import { sayfaOkumaSiniri } from '@/lib/panel/liste/sayfa-oku-siniri'
import { cagiranBilgisi } from '@/lib/panel/teklifler/kimlik'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { GorsellerGovdesi } from './govde'
import { gorselKimlikleriniOku, gorselSecilileriDisaAktar } from './kimlik-eylemi'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Görseller (URN-386; şartname sartname-panelgorsel GK-1..GK-9, prototip panel-gorsel/PanelGorsel.dc.html): SALT OKUNUR.
 * Kapı ilk satırda (page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle ve `katalog_model_gorsel` + `katalog_model` okumasıyla gelir
 * (`lib/panel/gorseller/okuma.ts`: sayfalı tarama, her sorguda kiracı süzgeci; kiracı yoksa sorgu atılmaz ve "yetkisiz" gösterilir). Yazma, RPC ve depolama yok.
 * Canlıda görsel KÜTÜPHANESİ tablosu yoktur; bu ekran model galerisini (`katalog_model_gorsel`) gösterir ve kayıtta OLMAYAN alanları (kod GR, ad, boyut, etiket,
 * yazı/sayfa/tema kullanımı) çizmez. Bir not bunu söyler; yükleme, silme, değiştirme, alt metin düzenleme, Kaydet ve Vazgeç "Henüz açık değil" kalır.
 * `?gorsel=<kimlik>`: o görsel varsa ayrıntısı üstte çerçevelenir, yoksa hiçbir şey seçilmez. Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer);
 * kapı ve gerçek istemci YALNIZ burada kalır.
 */
export default async function GorsellerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = gorselSorgusuUret(await searchParams)
  const supabase = await supabaseSunucuIstemcisi()
  // URN-438: tam tarama okumasına kullanıcı anahtarlı oran sınırı (sınıf `sayfa-oku`, kilitsiz); kimlik yalnız doğrulanmış belirteçten. Ölçüm yolu sınır VERMEZ.
  const sinir = sayfaOkumaSiniri(async () => {
    const kim = await cagiranBilgisi(supabase)
    return { kiraciId: kim.kiraciId, aktorId: kim.benimId }
  })
  return GorsellerGovdesi({ supabase, lang, sorgu, kimlikleriOku: gorselKimlikleriniOku, seciliDisaAktar: gorselSecilileriDisaAktar, sinir })
}
