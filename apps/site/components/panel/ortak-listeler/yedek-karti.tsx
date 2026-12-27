'use client'

import type { CSSProperties, ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { FileField } from '@/components/ds/form/FileField'
import { Card } from '@/components/ds/surface/Card'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import type { OrtakMetni } from '@/lib/panel/ortak-listeler/metin'
import { ACIK_ANA, ACIK_CERCEVELI } from './kart'

/**
 * Ayar yedeği kartı (URN-413 B; şartname OL-22, prototip `PanelOrtakListe` ve `ortak-liste-mantik.js` yedek bölümü). Tam genişlik kart: başlık `ol.yd-baslik`, açıklama
 * `ol.yd-ac`; masaüstünde "Yedeği indir (JSON)" düğmesi ile "Yedek dosyası" dosya alanı (alta uç hizalı, prototipteki gibi; "Seçilenleri yaz" yalnız dosya seçilip fark
 * çıkınca belirir, o durum yok), telefonda (< 768 px) prototipin iki eylem kartı (yedeği indir, yedekten geri yükle; üstte büyük harfli küçük başlık).
 * YAZMA VE İNDİRME YOK: düğmeler devre dışıdır ve "Henüz açık değil" ipucunu taşır; dosya alanı `fieldset disabled` içindedir (`FileField` kapatılamaz; fieldset yerel
 * dosya girdisini kapatır, seçici açılmaz). Yetkisi olmayan rol (`admin`) için `ol.yd-yetki` metni çıkar (`yetkiMetni`); kartı çizip çizmeyeceğine çağıran karar verir
 * (`lib/panel/ortak-listeler/yedek.ts`). İstemci bileşeni: yalnız dar ekran bilgisi için (`useDarEkran`); sunucuda geniş çizilir, tarayıcıda gerçek genişliğe geçer.
 */

const GOVDE_YAZISI: CSSProperties = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }

/** Prototip `BilgiKartlari` eylem kartı: yazı solda (esner), düğme sağda; dar yerde düğme alta sarar. */
const EYLEM_KARTI: CSSProperties = {
  boxSizing: 'border-box',
  display: 'flex',
  flexFlow: 'wrap',
  gap: 'var(--bosluk-12)',
  minWidth: 0,
  padding: 'var(--bosluk-16)',
  borderRadius: 'var(--radius-kart)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  background: 'hsl(var(--surface-card))',
  fontFamily: 'var(--font-sans)',
  alignItems: 'center',
  justifyContent: 'space-between',
}

function EylemKarti({ yazi, children }: { yazi: string; children: ReactNode }): ReactNode {
  return (
    <div style={EYLEM_KARTI}>
      <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <span style={{ ...GOVDE_YAZISI, overflowWrap: 'anywhere' }}>{yazi}</span>
      </div>
      {children}
    </div>
  )
}

export function YedekKarti({ metin, yetkiMetni }: { metin: OrtakMetni; yetkiMetni: boolean }) {
  const dar = useDarEkran()
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  return (
    <div data-ol-yedek="" style={{ gridColumn: '1 / -1', minWidth: 0 }}>
      <Card>
        <section data-ol-yedek-kart={dar ? 'telefon' : 'masaustu'} aria-labelledby="ol-yedek-baslik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          {dar ? (
            <>
              <h3 id="ol-yedek-baslik" style={{ margin: 0, fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>
                {M('ol.yd-baslik')}
              </h3>
              <EylemKarti yazi={M('bk.yd-indir')}>
                <Button tur="cerceveli" disabled aria-disabled="true" title={HAD} style={ACIK_CERCEVELI}>
                  {M('ol.yd-indir')}
                </Button>
              </EylemKarti>
              <EylemKarti yazi={M('ol.yd-ac')}>
                <Button tur="ana" disabled aria-disabled="true" title={HAD} style={ACIK_ANA}>
                  {M('ol.yd-sec')}
                </Button>
              </EylemKarti>
            </>
          ) : (
            <>
              <SectionHeading id="ol-yedek-baslik" seviye={3} baslik={M('ol.yd-baslik')} />
              <p style={GOVDE_YAZISI}>{M('ol.yd-ac')}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
                <Button tur="cerceveli" disabled aria-disabled="true" title={HAD} style={ACIK_CERCEVELI}>
                  {M('ol.yd-indir')}
                </Button>
                <fieldset disabled title={HAD} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                  <FileField baslik={M('ol.yd-dosya')} dugme={M('ol.yd-sec')} aciklama={M('ol.yd-dosya-ac')} cok={false} dosyalar={[]} />
                </fieldset>
              </div>
            </>
          )}
          {yetkiMetni ? (
            <p data-ol-yd-yetki="" style={{ ...GOVDE_YAZISI, color: 'hsl(var(--text-muted))' }}>
              {M('ol.yd-yetki')}
            </p>
          ) : null}
        </section>
      </Card>
    </div>
  )
}
