import type { ReactNode } from 'react'

import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { RecordSummary } from '@/components/ds/erp/RecordSummary'
import { Card } from '@/components/ds/surface/Card'
import { fiyatYaz } from '@/lib/panel/urunler/bicim'
import { alanYazilabilirMi, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import { kdvDahilFiyat } from '@/lib/panel/urunler/kart-yardim'

import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün kartı sekme gövdeleri (TSR-260 PR1, UK-3, UK-6, UK-7, UK-10, UK-12, HL-5, HL-6). Hepsi SALT OKUNUR gösterimdir (yazma PR2'dir); form kutusu
 * çizilmez, çünkü DS alanlarında salt okunur kip yoktur ve düzenlenemeyen kutu yanıltır. Her satırda `data-yazilabilir`: o kaynakta (UnoPIM ya da
 * elle eklenen) PR2'de yazılabilecek alan. Boş değer "–" yazar; teknik değerde boş satır hiç çizilmez (K7).
 * Sunucu bileşenleri: durum yok, DS bileşenleri istemci uçlarıdır.
 */

type Dil = 'tr' | 'en'
export const TIRE = '–'

interface Ortak {
  metin: UrunKartiMetni
  dil: Dil
}

export const kutu = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const

export function Satir({ ad, alan, kaynak, children }: { ad: string; alan: string; kaynak: UrunKaynagi; children: ReactNode }) {
  return (
    <div data-alan={alan} data-yazilabilir={alanYazilabilirMi(kaynak, alan) ? 'true' : 'false'} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 'var(--bosluk-4) var(--bosluk-16)' }}>
      <dt style={{ flex: '0 0 var(--kolon-mini, 160px)', color: 'hsl(var(--text-body))', fontSize: 'var(--size-body-small)' }}>{ad}</dt>
      <dd style={{ flex: '1 1 var(--kolon-mini, 160px)', margin: 0, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600, fontSize: 'var(--size-body-small)' }}>{children}</dd>
    </div>
  )
}

export const dl = { margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const

/**
 * Kayıtlı ürünün özet bandı (UK-3, yeni görünüm): veri kaynağı olmayan kutu prototipteki yerinde "Henüz açık değil" yazar. Stok kutuları (Stok, Yolda,
 * Ayrılmış) hareketten hesaplanır (D-12, K19); `stok_adedi` kartta gösterilmez. Satış fiyatının altında "KDV hariç · dahil <tutar>" (liste fiyatı KDV hariçtir).
 * Fotoğraf yoksa eksik notu yazar (UK-3); fotoğraf önizlemesi çizilmez (karta görsel adresi gelmiyor, VB-10).
 */
export function OzetBandi({ kart, metin, dil }: Ortak & { kart: UrunKarti }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const satis = fiyatYaz(kart.fiyat, dil)
  const dahil = fiyatYaz(kdvDahilFiyat(kart.fiyat, kart.kdvOrani), dil)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <RecordSummary
        etiket={metin['pk.s-genel']}
        ogeler={[
          { ad: metin['pk.ob-stok'] ?? '', deger: HAD },
          { ad: metin['pk.ob-yolda'] ?? '', deger: HAD },
          { ad: metin['pk.ob-ayrilmis'] ?? '', deger: HAD },
          { ad: metin['pk.ob-son-alis'] ?? '', deger: HAD },
          { ad: metin['pk.ob-satis'] ?? '', deger: satis ?? HAD, alt: satis !== null && dahil !== null ? `${metin['pk.ob-kdv-haric'] ?? ''} · ${metin['pk.ob-kdv-dahil'] ?? ''} ${dahil}` : undefined },
        ]}
      />
      {kart.gorselSayisi > 0 ? null : (
        <p data-not="foto-yok" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
          {metin['pk.ob-foto-yok']}
        </p>
      )}
    </div>
  )
}

/** Veri ya da yazma yolu olmayan alanlar: prototipteki yerinde, her biri "Henüz açık değil" yazan ad/değer satırları (D-4, D-7). */
export function HenuzAcikSatirlari({ adlar, metin }: { adlar: readonly string[]; metin: UrunKartiMetni }) {
  return (
    <dl style={dl}>
      {adlar.map((ad) => (
        <div key={ad} data-henuz-acik="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 'var(--bosluk-4) var(--bosluk-16)' }}>
          <dt style={{ flex: '0 0 var(--kolon-mini, 160px)', color: 'hsl(var(--text-body))', fontSize: 'var(--size-body-small)' }}>{ad}</dt>
          <dd style={{ flex: '1 1 var(--kolon-mini, 160px)', margin: 0, minWidth: 0, color: 'hsl(var(--text-body))', fontSize: 'var(--size-body-small)' }}>{metin['pu.henuz-acik-degil']}</dd>
        </div>
      ))}
    </dl>
  )
}

/** UnoPIM kaynaklı ürün bandı (UK-6, D-3, HL-6). */
export function UnopimBandi({ metin }: { metin: UrunKartiMetni }) {
  return (
    <div role="note" data-bant="unopim">
      <Card>
        <p style={{ margin: 0, fontWeight: 600 }}>{metin['pk.merkezi-salt']}</p>
        <p style={{ margin: 0 }}>{metin['pk.unopim-firma']}</p>
      </Card>
    </div>
  )
}

/** Arka ucu olmayan sekme (Görseller ve belgeler, Satış ve fiyat, Tedarik, İlişkiler, Ürün ağacı, Geçmiş): gizlenmez, prototipteki yerinde "Henüz açık değil" (D-4, D-7). */
export function YokSekmesi({ baslik, metin }: { baslik: string; metin: UrunKartiMetni }) {
  return (
    <section style={kutu} aria-label={baslik} data-sekme-yok="">
      <SectionHeading baslik={baslik} seviye={3} />
      <Card>
        <p role="status" style={{ margin: 0 }}>
          {metin['pu.henuz-acik-degil']}
        </p>
      </Card>
    </section>
  )
}
