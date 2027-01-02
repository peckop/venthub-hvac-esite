import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { RAF_ANAHTARLARI } from '@/lib/katalog/sayfa/anasayfa-metin'
import { gunYaz } from '@/lib/panel/fiyatlar/kur'
import { yazilariOku } from '@/lib/panel/katalog-icerigi/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'

import type { KatalogIcerigiMetni } from '../metin'

/**
 * Bilgi Merkezi yazı listesi (KI-7; prototip KatalogIcerik.dc.html 24): her yazı için ad, "raf · tarih" ve "Göster" onay kutusu. Onay kutusu = `durum === 'yayinda'`;
 * yazının görünürlüğünü saklayan ayrı alan yoktur, bu yüzden kutu devre dışıdır (nedeni "Henüz açık değil"). Okuma politikası yalnız yayındaki yazıyı gösterir:
 * taslak ve arşiv yazı bu listede görünmez. Konu adı bilinmiyorsa (sitedeki üç konu dışında) yazılmaz; ham kod gösterilmez.
 */
export async function YaziVerisi({ supabase, dil, metin }: { supabase: SupabaseClient<Database>; dil: Dil; metin: KatalogIcerigiMetni }) {
  const okuma = await yazilariOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['liste.yetkisiz']}</p>
  if (okuma.yazilar.length === 0) return <p>{metin['liste.bos-deger']}</p>
  const HAD = metin['pu.henuz-acik-degil']
  const rafAdi = (raf: string | null): string => {
    const anahtar = Object.entries(RAF_ANAHTARLARI).find(([kod]) => kod === raf)?.[1]
    return anahtar === undefined ? '' : (metin[anahtar] ?? '')
  }
  return (
    <Card dolgu="var(--bosluk-8) var(--bosluk-16)">
      <ul aria-label={metin['kt.rehber']} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
        {okuma.yazilar.map((y) => {
          const alt = [rafAdi(y.raf), y.yayinTarihi === null ? '' : gunYaz(y.yayinTarihi, dil)].filter((p) => p !== '').join(' · ')
          return (
            <li
              key={y.id}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--bosluk-6) var(--bosluk-12)',
                padding: 'var(--bosluk-6) 0',
                borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))',
              }}
            >
              <span style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
                <span style={{ fontWeight: 600, fontSize: 'var(--size-body-small)' }}>{y.baslik}</span>
                {alt === '' ? null : <span style={{ fontSize: 'var(--size-caption)' }}>{alt}</span>}
              </span>
              <CheckboxField secili={y.gorunur} disabled neden={HAD}>
                {metin['kt.goster']}
              </CheckboxField>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
