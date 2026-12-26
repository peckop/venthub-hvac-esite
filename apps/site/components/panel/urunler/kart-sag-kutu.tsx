'use client'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import { eksikBilgiler } from '@/lib/panel/urunler/kart-yardim'
import type { KartSekmesi, UrunKarti } from '@/lib/panel/urunler/kart-tipleri'

import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün kartı bilgi kutusu (URN-404; UK-22): kayıtlı üründe Eksik bilgiler, Tekliflerde ve Bağlantılar. Yalnız okunabilen veri çizilir:
 *  - Eksik bilgiler: görsel, teknik değer ve satış fiyatı ölçülür (`eksikBilgiler`); her satırda "Düzelt" ilgili sekmeye götürür. Tedarik ve GTİP için kaynak yok
 *    (EV-7, EV-8): satır yerinde durur ve "Henüz açık değil" yazar, "n eksik" sayısına girmez.
 *  - Tekliflerde: teklif tabloları dilim dışında (EV-14): üç sayı "Henüz açık değil"; "Teklifler" eylemi sayı olmadan çizilmez.
 *  - Bağlantılar: İlişki sayısı okunur (`katalog_model_iliski`), Ürün ağacı ve Tedarik "Henüz açık değil"; her biri ilgili sekmeye bağlıdır.
 * Ürün tipi rozeti (başlıkta, UK-22) için kolon yok (EV-7): kutunun başında "Henüz açık değil" yazar.
 */

interface Props {
  kart: UrunKarti
  metin: UrunKartiMetni
  onSekme: (s: KartSekmesi) => void
  /** İlişki okuması: sayı yalnız başarılı okumada yazılır; kayıt yok (0) ≠ okunamadı ≠ yetkisiz (özellik AÇIKTIR, "Henüz açık değil" yazılmaz). */
  iliski: KartIliskiOkuma
  /** Türün liste sütunlarındaki ilk üç alan anahtarı (UK-22 teknik ölçütü); tür çözülemediyse `null`. */
  teknikIlkUc: readonly string[] | null
}

const satirStili = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontSize: 'var(--size-body-small)' } as const

/** İlişki sayısı hücresi: durum başına kendi metni. */
function iliskiDegeri(iliski: KartIliskiOkuma, M: (k: string) => string): { metin: string; durum: KartIliskiOkuma['durum'] } {
  if (iliski.durum === 'tamam') return { metin: String(iliski.satirlar.length), durum: 'tamam' }
  if (iliski.durum === 'bos') return { metin: '0', durum: 'bos' }
  return { metin: M(iliski.durum === 'yetkisiz' ? 'pk.yetkisiz' : 'pk.il-okunamadi'), durum: iliski.durum }
}

export function SagKutu({ kart, metin, onSekme, iliski, teknikIlkUc }: Props) {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const eksik = eksikBilgiler(kart, teknikIlkUc)
  const sayi = iliskiDegeri(iliski, M)
  const bagSatiri = (ad: string, deger: string, sekme: KartSekmesi, durum?: string) => (
    <li key={sekme} style={satirStili} data-bag={sekme} data-durum={durum}>
      <Button tur="baglanti" onClick={() => onSekme(sekme)}>
        {ad}
      </Button>
      <span>{deger}</span>
    </li>
  )
  const liste = { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' } as const
  return (
    <aside aria-label={M('tk.kutu')} data-sag-kutu="" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-mini, 160px)), 1fr))', gap: 'var(--bosluk-12)' }}>
      <Card>
        <div data-kutu="eksik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
          <SectionHeading baslik={M('ca.k-eksik')} seviye={3} />
          <p data-rozet="tip" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
            {`${M('pk.tip')}: ${HAD}`}
          </p>
          {eksik.length === 0 ? null : (
            <p data-eksik-sayisi={eksik.length} style={{ margin: 0, fontWeight: 600 }}>
              {M('tk.kk-eksik').replace('{n}', String(eksik.length))}
            </p>
          )}
          <ul style={liste}>
            {eksik.map((e) => (
              <li key={e.id} data-eksik={e.id} style={satirStili}>
                <span>{M(`pk.e-${e.id}`)}</span>
                <Button tur="sade" onClick={() => onSekme(e.sekme)}>
                  {M('kk.duzelt')}
                </Button>
              </li>
            ))}
            {(['tedarik', 'gtip'] as const).map((id) => (
              <li key={id} data-eksik={id} data-olculemedi="" style={satirStili}>
                <span>{M(`pk.e-${id}`)}</span>
                <span>{HAD}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card>
        <div data-kutu="teklif" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
          <SectionHeading baslik={M('pk.k-teklif')} seviye={3} />
          <ul style={liste}>
            {(['tk.km-acik', 'tk.hz-kazanilan', 'pk.k-teklif-top'] as const).map((k) => (
              <li key={k} style={satirStili}>
                <span>{M(k)}</span>
                <span>{HAD}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card>
        <div data-kutu="bag" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
          <SectionHeading baslik={M('pk.k-bag')} seviye={3} />
          <ul style={liste}>
            {bagSatiri(M('pk.s-iliski'), sayi.metin, 'iliski', sayi.durum)}
            {bagSatiri(M('pk.s-agac'), HAD, 'agac')}
            {bagSatiri(M('pk.s-tedarik'), HAD, 'tedarik')}
          </ul>
        </div>
      </Card>
    </aside>
  )
}
