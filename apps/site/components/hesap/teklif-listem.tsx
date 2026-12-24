'use client'

import { useId } from 'react'

import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import type { Dil } from '@/lib/dil'
import { kalemAdi, kalemAdresi, type ListeKalemi } from '@/lib/teklif/liste-deposu'

import { BosDurum } from './bos-durum'
import { type HesapAnahtari, type HesapMetni,hesapMetni } from './metin'
import { sekmeHref } from './sekmeler'
import { useTeklifKalemleri } from './teklif-kalemleri'

/**
 * Hesabım "Teklif listem" (TSR-199, HT-9, HT-10). Liste tarayıcıdadır (`vh-liste`); bu uç onu okur ve çizer, sunucuya hiçbir şey göndermez.
 *  - Boş: "Teklif listeniz boş" kartı ve "Ürün gruplarına git" (adres rota tablosundan, yoksa bağlantı çizilmez).
 *  - Dolu: kalem satırları (görsel, ad, "N adet"; ürün adresi olan satır ürün sayfasına bağlanır) ve "Teklif formuna geç".
 *  - `onizleme` (Genel bakış): en çok üç satır, "Teklif formuna geç" ve "Tümünü gör" (teklif sekmesine; YALNIZ liste 3'ten uzunsa, ALT-400); liste boşsa h2 "Teklif listeniz" altında aynı boş durum bloğu (prototip A1).
 * Ad ve adres kalemin kendi dilindedir (`kalemAdi`/`kalemAdresi`): başka dilden ad ödünç alınmaz (kural 7). Liste henüz okunmadıysa
 * (sunucu çizimi, hidrasyon) hiçbir şey çizilmez: boş kartı bir an göstermek yanlış bilgidir.
 */

export interface TeklifListemProps {
  metin: HesapMetni
  dil: Dil
  /** Ürün gruplarının adresi (rota tablosu); yoksa null. */
  urunlerHref: string | null
  /** Teklif formunun adresi (rota tablosu); yoksa null. */
  teklifIsteHref: string | null
  /** Genel bakış önizlemesi: en çok üç satır ve "Tümünü gör". */
  onizleme: boolean
}

const ONIZLEME_SATIRI = 3

const SATIR: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--bosluk-12)',
  minHeight: 'var(--hedef-min)',
  padding: 'var(--bosluk-8) var(--bosluk-16)',
  boxSizing: 'border-box',
  color: 'hsl(var(--primary-navy))',
  textDecoration: 'none',
}

export function TeklifListem({ metin, dil, urunlerHref, teklifIsteHref, onizleme }: TeklifListemProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const baslikId = useId()
  const kalemler = useTeklifKalemleri()
  if (kalemler === null) return null

  if (kalemler.length === 0) {
    const bos = <BosDurum baslik={m('hs.teklif-bos')} aciklama={m('hs.teklif-bos-ac')} eylemAdi={m('hs.gruplara')} eylemHref={urunlerHref} seviye={onizleme ? 3 : 2} />
    if (!onizleme) return bos
    // Prototip A1 (satır 6-9): Genel bakışta liste boşken de h2 "Teklif listeniz" + boş durum bloğu çizilir (gizlenmez); "Tümünü gör" yalnız dolu listede.
    return (
      <section aria-labelledby={baslikId} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <SectionHeading seviye={2} id={baslikId} baslik={m('hs.teklif-liste')} />
        {bos}
      </section>
    )
  }

  const gorunen = onizleme ? kalemler.slice(0, ONIZLEME_SATIRI) : kalemler
  const satir = (kalem: ListeKalemi) => {
    const ad = kalemAdi(kalem, dil)
    const adres = kalemAdresi(kalem, dil)
    const icerik = (
      <>
        {kalem.foto === undefined ? null : <PhotoStage src={kalem.foto} alt="" boy="satir" zemin="zeminsiz" genislik="62px" yukseklik={62} kose="9px" />}
        <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 'var(--size-body)', fontWeight: 600, overflowWrap: 'anywhere' }}>{ad}</span>
        <span style={{ flex: 'none', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>
          {m('hs.adet').replace('{n}', String(kalem.adet))}
        </span>
      </>
    )
    return (
      <li key={kalem.sku} style={{ borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
        {adres === undefined ? <div style={SATIR}>{icerik}</div> : <a href={adres} style={SATIR}>{icerik}</a>}
      </li>
    )
  }

  const liste = (
    <ul
      style={{
        listStyle: 'none',
        margin: 0,
        padding: 0,
        background: 'hsl(var(--surface-card))',
        border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
        borderRadius: 'var(--radius-kart)',
      }}
    >
      {gorunen.map(satir)}
    </ul>
  )

  const formDugmesi =
    teklifIsteHref === null ? null : (
      <div>
        <Button tur="ana" href={teklifIsteHref}>
          {m('hs.teklif-gonder')}
        </Button>
      </div>
    )

  if (onizleme) {
    // Prototip Hesap.dc.html (Genel bakış teklif bloğu): dolu blokta "Teklif formuna geç" (`teklifGit`) her zaman çizilir; "Tümünü gör" YALNIZ liste 3'ten
    // uzunsa (`teklifSag: LI.length > 3`). Prototip onu başlığın sağına koyar; burada başlık bölümün erişilebilir adıdır (aria-labelledby), içine bağlantı
    // girerse bölüm adı "Teklif listeniz Tümünü gör" olur, bu yüzden bağlantı listenin altında durur.
    const tumuGor = kalemler.length > ONIZLEME_SATIRI
    return (
      <section aria-labelledby={baslikId} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <SectionHeading seviye={2} id={baslikId} baslik={m('hs.teklif-liste')} />
        {liste}
        {teklifIsteHref === null && !tumuGor ? null : (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
            {teklifIsteHref === null ? null : (
              <Button tur="ana" href={teklifIsteHref}>
                {m('hs.teklif-gonder')}
              </Button>
            )}
            {tumuGor ? (
              <Button tur="baglanti" href={sekmeHref('teklif')}>
                {m('hs.tumu')}
              </Button>
            ) : null}
          </div>
        )}
      </section>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      {liste}
      {formDugmesi}
    </div>
  )
}
