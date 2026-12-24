import { notFound } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { UrunlerListe, type UrunListeDurumu } from '@/components/panel/urunler/urunler-liste'
import { dilMi } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import { URUN_BOYUT, urunSorgusu } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { serileriOku, urunleriOku } from '@/lib/panel/urunler/okuma'

import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { listeSorgusu } from './liste-sorgusu'
import { urunMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Ürünler (TSR-259, D1a): SALT OKUNUR model listesi. Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu
 * istemcisiyle ve `katalog_panel_model_liste` RPC'siyle okunur (yetki RPC içinde), yönetici anahtarı yok, hiçbir yazma RPC'si çağrılmaz.
 * Kiracı oturum belirtecindeki `app_metadata.tenant_id`'den gelir; belirteçte yoksa RPC çağrılmaz ve "yetkisiz" gösterilir.
 * "Kayıt yok" ile "okunamadı" ve "yetkisiz" ayrı durumlardır: hata boş liste gibi gösterilmez. Arama, süzgeç, sıralama ve sayfa adrestedir
 * (`lk-` parametreleri) ve burada, sunucuda, beyaz listeden geçirilerek RPC parametresine çevrilir.
 */
export default async function UrunlerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const sorgu = listeSorgusu(await searchParams)
  const rpc = urunSorgusu(adresiOku(sorgu))
  const [kiraci, seriler] = await Promise.all([kiraciKimligiOku(supabase), serileriOku(supabase)])
  const okuma = await urunleriOku(supabase, kiraci, rpc)
  const metin = urunMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const durum: UrunListeDurumu = okuma.durum

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pu.baslik']}</h1>
          <p style={{ margin: 0 }}>{metin['pu.alt-katalog']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* Üst eylemler (UL-74..76): yazma/aktarma arka ucu yok; prototipteki yerinde, devre dışı. K5: sayfada dolu kiremit düğme yok. */}
          {(['pu.ekle', 'pu.ice', 'pu.disa'] as const).map((anahtar) => (
            <Button key={anahtar} tur="cerceveli" disabled aria-disabled="true" title={HAD}>
              {metin[anahtar]}
            </Button>
          ))}
          {/* Kayıt çubuğu (UL-8): taslak değişiklik üreten eylem olmadığından durum hep "Kayıtlı". */}
          <span role="status">{metin['ma.kayitli']}</span>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['tm.vazgec']}
          </Button>
        </div>
      </header>
      <UrunlerListe
        durum={durum}
        satirlar={okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []}
        toplam={okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0}
        sayfa={okuma.durum === 'tamam' ? okuma.sayfa.sayfa : 1}
        boyut={okuma.durum === 'tamam' ? okuma.sayfa.boyut : URUN_BOYUT}
        sorgu={sorgu}
        seriler={seriler.durum === 'tamam' ? seriler.seriler : []}
        dil={lang}
        metin={metin}
      />
    </main>
  )
}
