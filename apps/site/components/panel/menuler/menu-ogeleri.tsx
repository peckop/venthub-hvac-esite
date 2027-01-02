import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import type { MenuOgesi } from '@/lib/panel/menuler/okuma'

/**
 * Panel › Menüler öğe listesi (URN-385; şartname MN-6, MN-7, MN-8). SALT OKUNUR: öğe kartları, sıralama, alt öğe ekleme ve kaldırma düğmeleri çizilir ama
 * devre dışıdır ve nedenini başlıkta söyler ("Henüz açık değil"; menü kayıt tablosu yok). Ad (TR), Ad (EN) ve Hedef alanları da devre dışıdır;
 * ad alanları BOŞTUR, gri yer tutucu varsayılan addır (şartname MN-7: boş bırakılırsa gri yazılan ad kullanılır); hedef, sitenin bugün çizdiği adrestir.
 * Sunucu bileşenidir (durum yok); tüm metin sayfadan gelir.
 */

export interface MenuOgeMetni {
  ogeNo: string
  altNo: string
  yukari: string
  asagi: string
  altEkle: string
  kaldir: string
  adTr: string
  adEn: string
  adVarsayilan: string
  hedefTur: string
  hedefTurSite: string
  hedef: string
  acikDegil: string
  liste: string
}

const kartStili = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--bosluk-8)',
  padding: 'var(--bosluk-12)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
} as const

const duzenSatiri = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' } as const

function doldur(sablon: string, degerler: Readonly<Record<string, number>>): string {
  return Object.entries(degerler).reduce((s, [ad, deger]) => s.replaceAll(`{${ad}}`, String(deger)), sablon)
}

interface KartProps {
  oge: MenuOgesi
  etiket: string
  metin: MenuOgeMetni
  adTr: Readonly<Record<string, string>>
  adEn: Readonly<Record<string, string>>
  /** "+ Alt öğe" yalnız üst düzey öğede çizilir (şartname MN-6). */
  ustDuzey: boolean
  /** Üst düzey öğenin alt öğeleri (kart içinde 32 px girintili liste). */
  cocuklar?: ReactNode
}

function OgeKarti({ oge, etiket, metin, adTr, adEn, ustDuzey, cocuklar }: KartProps): ReactNode {
  const HAD = metin.acikDegil
  return (
    <li data-oge={oge.kimlik} data-seviye={ustDuzey ? 'ust' : 'alt'} style={kartStili}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
        <div style={{ minWidth: 0 }}>
          <span data-oge-etiket="">{etiket}</span> <strong data-oge-ad="">{oge.ad}</strong>
        </div>
        <div style={duzenSatiri}>
          <Button tur="sade" disabled aria-disabled="true" title={HAD}>
            {metin.yukari}
          </Button>
          <Button tur="sade" disabled aria-disabled="true" title={HAD}>
            {metin.asagi}
          </Button>
          {ustDuzey ? (
            <Button tur="sade" disabled aria-disabled="true" title={HAD}>
              {metin.altEkle}
            </Button>
          ) : null}
          <Button tur="sade" disabled aria-disabled="true" title={HAD}>
            {metin.kaldir}
          </Button>
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-12)' }}>
        <div style={{ flex: '1 1 14rem', minWidth: 0 }}>
          <TextField etiket={metin.adTr} deger="" yerTutucu={adTr[oge.anahtar] ?? ''} aciklama={metin.adVarsayilan} disabled />
        </div>
        <div style={{ flex: '1 1 14rem', minWidth: 0 }}>
          <TextField etiket={metin.adEn} deger="" yerTutucu={adEn[oge.anahtar] ?? ''} disabled />
        </div>
        <div style={{ flex: '1 1 10rem', minWidth: 0 }}>
          <TextField etiket={metin.hedefTur} deger={metin.hedefTurSite} disabled />
        </div>
        <div style={{ flex: '1 1 14rem', minWidth: 0 }}>
          <TextField etiket={metin.hedef} deger={oge.adres ?? ''} disabled />
        </div>
      </div>
      {cocuklar}
    </li>
  )
}

export function MenuOgeleri({
  ogeler,
  metin,
  adTr,
  adEn,
}: {
  ogeler: readonly MenuOgesi[]
  metin: MenuOgeMetni
  adTr: Readonly<Record<string, string>>
  adEn: Readonly<Record<string, string>>
}): ReactNode {
  return (
    <ul aria-label={metin.liste} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none' }}>
      {ogeler.map((oge, i) => (
        <OgeKarti
          key={oge.kimlik}
          oge={oge}
          etiket={doldur(metin.ogeNo, { n: i + 1 })}
          metin={metin}
          adTr={adTr}
          adEn={adEn}
          ustDuzey
          cocuklar={
            oge.altOgeler.length === 0 ? null : (
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', margin: 0, marginInlineStart: 'var(--bosluk-32)', padding: 0, listStyle: 'none' }}>
                {oge.altOgeler.map((alt, k) => (
                  <OgeKarti key={alt.kimlik} oge={alt} etiket={doldur(metin.altNo, { n: i + 1, k: k + 1 })} metin={metin} adTr={adTr} adEn={adEn} ustDuzey={false} />
                ))}
              </ul>
            )
          }
        />
      ))}
    </ul>
  )
}

export { doldur as menuMetniDoldur }
