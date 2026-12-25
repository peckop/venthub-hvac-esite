import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { Button } from '@/components/ds/button/Button'
import { OrderRow } from '@/components/ds/data/OrderRow'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { Segmented } from '@/components/ds/form/Segmented'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { Chip } from '@/components/ds/surface/Chip'
import type { Dil } from '@/lib/dil'
import { ANA_SAYFA_BOLUMLERI } from '@/lib/panel/katalog-icerigi/bolumler'
import { sekmeleriOku } from '@/lib/panel/katalog-icerigi/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import type { BinaSekmesi } from '@/lib/panel/katalog-icerigi/tipler'

import type { KatalogIcerigiMetni } from '../metin'
import { Bolum } from '../ortak'

/**
 * Ana sayfa bölümleri (KI-3..KI-6). Hepsi SALT OKUNUR: anahtarlar, ↑ ↓ ve seçiciler çizilir ama devre dışıdır, nedeni başlıktadır ("Henüz açık değil").
 * Kayıtlı bir ayar gibi gösterilen hiçbir şey yoktur (canlıda tablo yok): Bölümler sitenin bugünkü bölümleridir (repo kaynağı), Duyuru ve açılış boştur,
 * Öne çıkan seriler boştur; yalnız Sekmeler gerçek okumadır.
 */

/** Bölümler (KI-3): sitenin ana sayfa bölümleri, sitedeki sırayla. Hepsi sitede çizilir, bu yüzden "Göster" işaretlidir; değiştirilemez. */
export function BolumlerBolumu({ metin }: { metin: KatalogIcerigiMetni }) {
  const HAD = metin['pu.henuz-acik-degil']
  const satirlar = ANA_SAYFA_BOLUMLERI.map((b) => ({ kimlik: b.kimlik, ad: metin[b.ad] ?? '', alt: metin[b.alt] ?? '' })).filter((b) => b.ad !== '')
  return (
    <Bolum kimlik="duzen" baslik={metin['pn.as-baslik'] ?? ''} alt={metin['pn.as-baslik-alt']}>
      <Card dolgu="var(--bosluk-8) var(--bosluk-16)">
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
          {satirlar.map((b, i) => (
            <OrderRow key={b.kimlik} no={String(i + 1)}>
              <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontWeight: 600, fontSize: 'var(--size-body-small)' }}>{b.ad}</span>
                {b.alt === '' ? null : <span style={{ fontSize: 'var(--size-caption)' }}>{b.alt}</span>}
              </span>
              <CheckboxField secili disabled neden={HAD}>
                {metin['kt.goster']}
              </CheckboxField>
              <Button tur="sade" disabled aria-disabled="true" aria-label={metin['kt.yukari']} title={HAD}>
                ↑
              </Button>
              <Button tur="sade" disabled aria-disabled="true" aria-label={metin['kt.asagi']} title={HAD}>
                ↓
              </Button>
            </OrderRow>
          ))}
        </ol>
      </Card>
    </Bolum>
  )
}

/**
 * Duyuru ve açılış (KI-4): tek satırlık duyuru alanı ve açılış seçici. `vitrin_ayari`'nda duyuru ya da açılış kolonu YOKTUR: alan boş, hiçbir seçenek seçili değildir.
 * `fieldset disabled` iç düğmeleri de kapatır (Segmented'in kendi `disabled` prop'u yoktur).
 */
export function DuyuruBolumu({ metin }: { metin: KatalogIcerigiMetni }) {
  const HAD = metin['pu.henuz-acik-degil']
  return (
    <Bolum kimlik="duyuru" baslik={metin['pn.as-duyuru'] ?? ''}>
      <Card>
        <fieldset disabled title={HAD} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)', margin: 0, padding: 0, border: 0, minWidth: 0 }}>
          <TextField id="ka-duyuru" etiket={metin['ma.duyuru']} aciklama={metin['ma.duyuru-ac']} deger="" disabled />
          <Segmented
            tur="secim"
            baslik={metin['ma.acilis']}
            secenekler={[
              { id: 'bir-kez', ad: metin['ma.acilis-bir'] ?? '' },
              { id: 'kapali', ad: metin['ma.acilis-kapali'] ?? '' },
            ]}
          />
        </fieldset>
      </Card>
    </Bolum>
  )
}

/**
 * Öne çıkan seriler (KI-5): seçilen serilerin kaydı yoktur (`katalog_aile`'de `one_cikan` kolonu yok); site bandı kendisi seçer. Bu yüzden liste boştur ve sayaç ("n / 10")
 * ÇİZİLMEZ: okunan bir sayı yok. Sıra ve Kaldır düğmeleri satır olmadığından çizilmez.
 */
export function OneCikanBolumu({ metin }: { metin: KatalogIcerigiMetni }) {
  return (
    <Bolum kimlik="one" baslik={metin['kt.one-baslik'] ?? ''} alt={metin['kt.one-alt']}>
      <Card>
        <span style={{ fontSize: 'var(--size-body-small)' }}>{metin['kt.one-bos-tablo']}</span>
      </Card>
    </Bolum>
  )
}

/** Sekme adı bu dilde; yoksa sekme çizilmez (sitenin kuralı: adı bu dilde boş bina girmez, ödünç yok). */
function sekmeAdi(s: BinaSekmesi, dil: Dil): string {
  return (dil === 'tr' ? s.adTr : (s.adEn ?? '')).trim()
}

/** Sekmeler (KI-6): ana sayfadaki bina sekmeleri, çip olarak. Sitede görünenlerin hepsi seçili gelir (gizleme kaydı yoktur); çipler değişmez. */
export async function SekmeVerisi({ supabase, dil, metin }: { supabase: SupabaseClient<Database>; dil: Dil; metin: KatalogIcerigiMetni }) {
  const okuma = await sekmeleriOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['liste.yetkisiz']}</p>
  const cipler = okuma.sekmeler.map((s) => ({ kod: s.kod, ad: sekmeAdi(s, dil) })).filter((s) => s.ad !== '')
  if (cipler.length === 0) return <p>{metin['liste.bos-deger']}</p>
  return (
    <ul aria-label={metin['kt.sekmeler']} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none' }}>
      {cipler.map((c) => (
        <li key={c.kod}>
          <Chip secili disabled title={metin['pu.henuz-acik-degil']}>
            {c.ad}
          </Chip>
        </li>
      ))}
    </ul>
  )
}
