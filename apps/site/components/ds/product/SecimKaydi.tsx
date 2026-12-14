import React from 'react'

import { formatNumber } from '../data/bicim'
import { Badge } from '../surface/Badge'

/** Ekranda yazılan arayüz sözcükleri. `secim.*` üçü yeni siteye özgüdür (sözlük eki); kalanı üretilmiş sözlükte vardır. */
export const SECIM_KAYDI_ANAHTARLARI = [
  'ds.kosul-secim',
  'go.c-yontem',
  't.fan-egrisi',
  'secim.yontem-debi',
  'ds.en-yuksek-debi',
  'ds.kesif-debi',
  'ds.basinc',
  't.kademe',
  'ds.bk-sonuc-nokta',
  'secim.hukum-buyuk',
  't.yeter-2',
  't.sinirda-2',
  't.yetmez-2',
  'secim.hukum-yok',
] as const
type Anahtar = (typeof SECIM_KAYDI_ANAHTARLARI)[number]

/** Kalemde saklanan seçim kaydının (`selection_context`, STS-3) ekranda gösterilen alanları. */
export interface SecimKaydiVerisi {
  yontem: 'egri' | 'debi' | 'maks_debi' | 'girilmedi'
  debiM3h: number | null
  basincPa: number | null
  kademe: string | null
  calismaNoktasi: { q: number; p: number } | null
  hukum: 'buyuk' | 'yeter' | 'sinirda' | 'yetmez' | 'yok' | null
}

const YONTEM = { egri: 't.fan-egrisi', debi: 'secim.yontem-debi', maks_debi: 'ds.en-yuksek-debi' } as const
const HUKUM = {
  buyuk: ['secim.hukum-buyuk', 'hukum'],
  yeter: ['t.yeter-2', 'hukum'],
  sinirda: ['t.sinirda-2', 'nesnel'],
  yetmez: ['t.yetmez-2', 'tehlike'],
  yok: ['secim.hukum-yok', 'soluk'],
} as const

export interface SecimKaydiProps {
  /** Kayıt yoksa (null) ya da müşteri değer girmediyse (`girilmedi`) hiçbir şey çizilmez. */
  kayit?: SecimKaydiVerisi | null
  /** Sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir. */
  metin: Record<string, string | null>
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

/** Teklif kalemi altında salt okunur seçim özeti (TSR-119). Boş alan satır açmaz. */
export function SecimKaydi({ kayit, metin, dil = 'TR', style }: SecimKaydiProps) {
  if (!kayit || kayit.yontem === 'girilmedi') return null
  const M = (k: Anahtar) => metin[k] ?? `⟦${k}⟧`
  const sayi = (n: number) => formatNumber(n, 0, dil === 'EN' ? 'en-US' : 'tr-TR')
  const { debiM3h, basincPa, kademe, calismaNoktasi: nokta, hukum } = kayit
  const satirlar: Array<[Anahtar, string | null]> = [
    ['go.c-yontem', M(YONTEM[kayit.yontem])],
    ['ds.kesif-debi', debiM3h === null ? null : `${sayi(debiM3h)} m³/h`],
    ['ds.basinc', basincPa === null ? null : `${sayi(basincPa)} Pa`],
    ['t.kademe', kademe],
    ['ds.bk-sonuc-nokta', nokta === null ? null : `${sayi(nokta.q)} m³/h · ${sayi(nokta.p)} Pa`],
  ]
  return (
    <div
      data-secim-kaydi=""
      role="group"
      aria-label={M('ds.kosul-secim')}
      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-16)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', lineHeight: 1.4, ...style }}
    >
      {hukum ? (
        <Badge sinif={HUKUM[hukum][1]} dil={dil}>
          {M(HUKUM[hukum][0])}
        </Badge>
      ) : null}
      <dl style={{ margin: 0, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-16)', minWidth: 0 }}>
        {satirlar.map(([ad, deger]) =>
          deger ? (
            <div key={ad} style={{ display: 'flex', gap: 'var(--bosluk-6)' }}>
              <dt style={{ color: 'hsl(var(--text-body))' }}>{M(ad)}</dt>
              <dd style={{ margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>{deger}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  )
}
