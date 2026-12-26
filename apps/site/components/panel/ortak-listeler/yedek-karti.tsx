'use client'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import type { OrtakMetni } from '@/lib/panel/ortak-listeler/metin'

/**
 * Ayar yedeği kartı (URN-413 B; şartname OL-22, prototip `PanelOrtakListe` ve `ortak-liste-mantik.js` yedek bölümü). Tam genişlik kart: başlık `ol.yd-baslik`, açıklama
 * `ol.yd-ac`; masaüstünde "Yedeği indir (JSON)", "Dosya seç" ve "Seçilenleri yaz", telefonda (< 768 px) prototipin iki eylem kartı (yedeği indir, yedekten geri yükle).
 * YAZMA VE İNDİRME YOK: hepsi devre dışıdır ve "Henüz açık değil" ipucunu taşır; dosya okunmaz, fark listesi çizilmez. Yetkisi olmayan rol (`admin`) için `ol.yd-yetki`
 * metni çıkar (`yetkiMetni`); kartı çizip çizmeyeceğine çağıran karar verir (`lib/panel/ortak-listeler/yedek.ts`). "Dosya seç" `FileField` değil devre dışı düğmedir (`FileField` kapatılamaz).
 * İstemci bileşeni: yalnız dar ekran bilgisi için (`useDarEkran`); sunucuda geniş çizilir, tarayıcıda gerçek genişliğe geçer.
 */
export function YedekKarti({ metin, yetkiMetni }: { metin: OrtakMetni; yetkiMetni: boolean }) {
  const dar = useDarEkran()
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  return (
    <div data-ol-yedek="" style={{ gridColumn: '1 / -1', minWidth: 0 }}>
      <Card>
        <section data-ol-yedek-kart={dar ? 'telefon' : 'masaustu'} aria-labelledby="ol-yedek-baslik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <SectionHeading id="ol-yedek-baslik" seviye={3} baslik={M('ol.yd-baslik')} />
          {dar ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
              <Card>
                <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('bk.yd-indir')}</p>
                <div>
                  <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
                    {M('ol.yd-indir')}
                  </Button>
                </div>
              </Card>
              <Card>
                <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('ol.yd-ac')}</p>
                <div>
                  <Button tur="ana" disabled aria-disabled="true" title={HAD}>
                    {M('ol.yd-sec')}
                  </Button>
                </div>
              </Card>
            </div>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('ol.yd-ac')}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
                <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
                  {M('ol.yd-indir')}
                </Button>
                <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
                  {M('ol.yd-sec')}
                </Button>
                <Button tur="ana" disabled aria-disabled="true" title={HAD}>
                  {M('ol.yd-yaz')}
                </Button>
              </div>
            </>
          )}
          {yetkiMetni ? (
            <p data-ol-yd-yetki="" style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-muted))' }}>
              {M('ol.yd-yetki')}
            </p>
          ) : null}
        </section>
      </Card>
    </div>
  )
}
