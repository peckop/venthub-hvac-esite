'use client'

import { type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { TextField } from '@/components/ds/form/TextField'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { Card } from '@/components/ds/surface/Card'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import type { Dil } from '@/lib/dil'
import { type YaziGorunumu, yazilariSuz } from '@/lib/panel/yazilar/suzgec'

/**
 * Panel › Yazılar liste kipi (TSR-262, URN-400; şartname YZ-2, YZ-3, YZ-16; prototip PanelYazi.dc.html 17-24): arama + "Yeni yazı" satırı, "Panelde yazılanlar" ve
 * "Sitedeki yazılar" bölümleri (SectionHeading + alt metin), satırlar kartın içinde tek bağlantı satırı (LinkRow, alt satır "durum · kod · güncellendi · dil", sağda ›).
 * Yazma ve düzenleme arka ucu yok: "Yeni yazı" ve satırlar etkindir, basılınca "Henüz açık değil" iletisi çıkar (ortak liste kalıbındaki ana düğme gibi, ListeSuzgecSatiri).
 * Panelde yazılan yazılar bu oturumda okunamaz (okuma politikası yalnız yayındakileri verir): o bölümde "yok" denmez, nedeni söylenir.
 */

export interface YaziListesiMetni {
  /** Arama kutusunun yer tutucusu. */
  ara: string
  /** Arama kutusunun görünür etiketi ("Ara"). */
  araEtiket: string
  yeni: string
  /** Arama sonuçsuz. */
  bos: string
  /** Hiç yazı okunamadı/yok (arama boşken). */
  hicYok: string
  /** "Henüz açık değil": basılınca çıkan ileti. */
  acikDegil: string
  panelde: string
  panelAlt: string
  /** "Panelde yazılanlar" bölümünün gövdesi: neden listelenemediği. */
  panelNot: string
  sitede: string
  siteAlt: string
}

/** Prototip alt satırı: durum · kod · güncellendi gg.aa.yyyy · dil durumu (boş parça atılır). */
function altSatir(y: YaziGorunumu): string {
  return [y.durumAd, y.kod, y.tarihMetni, y.dilMetni].filter((p) => p !== '').join(' · ')
}

export function YaziListesi({ satirlar, dil, metin }: { satirlar: readonly YaziGorunumu[]; dil: Dil; metin: YaziListesiMetni }): ReactNode {
  const [sorgu, setSorgu] = useState('')
  const [ileti, setIleti] = useState('')
  const dar = useDarEkran()
  const gorunen = yazilariSuz(satirlar, sorgu, dil)
  const acikDegil = (): void => setIleti(metin.acikDegil)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <TextField id="yz-ara" etiket={metin.araEtiket} deger={sorgu} onDeger={setSorgu} yerTutucu={metin.ara} />
        </div>
        <Button tur="ana" onClick={acikDegil}>
          {metin.yeni}
        </Button>
      </div>
      {/* Durum iletisi yalnız basılınca eklenir (ListeSuzgecSatiri ile aynı kalıp): sayfada başka `role="status"` varsa boş bölge onu bozmasın. */}
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
      <section data-panelde-yazilanlar="" aria-labelledby="yz-panelde" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <SectionHeading id="yz-panelde" baslik={metin.panelde} alt={metin.panelAlt} mobil={dar} />
        <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{metin.panelNot}</p>
      </section>
      <section aria-labelledby="yz-sitede" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <SectionHeading id="yz-sitede" baslik={metin.sitede} alt={metin.siteAlt} mobil={dar} />
        {gorunen.length === 0 ? (
          <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{satirlar.length === 0 ? metin.hicYok : metin.bos}</p>
        ) : (
          <Card dolgu="0 var(--bosluk-16)">
            {gorunen.map((y) => (
              <div key={y.id} data-yazi={y.kod}>
                <LinkRow ad={y.ad} alt={altSatir(y)} ok onClick={acikDegil} />
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  )
}
