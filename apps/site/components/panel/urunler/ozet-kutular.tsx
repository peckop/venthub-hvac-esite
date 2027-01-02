'use client'

import type { CSSProperties } from 'react'

import { useDarEkran } from '@/components/panel/liste/dar-ekran'

/**
 * Stok ve fiyat özet kutularının çizimi (şablon `data-urun-sayi`; URN-404). Masaüstü: beş kutu tek satırda (yer yoksa alta iner). Dar ekran (şablon 375): Stok ayrı blok
 * (şablon `data-bk38`: ad solda, değer sağda, 14/600), altındaki Yolda · Ayrılmış · Son alış üç sütun ve Satış fiyatı tam satır ayrı grupta (şablon `data-urun-sayi`); iki blok
 * arasında sütun aralığı `--kayit-bolum-ara` (20) vardır. Veri `OzetStok`ta (sunucu) hesaplanır, burada yalnız yerleşim vardır.
 */

export interface OzetOgesi {
  ad: string
  deger: string | null
  alt?: string
}

const gizli: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }

/** Kutu grubu: şablon `data-urun-sayi` (kutular arası 8, sığmayan alta iner). */
const GRUP: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', minWidth: 0 }

export function OzetKutular({ ogeler, adAlani, henuzAcikDegil, tire, fotoYokNotu }: { ogeler: readonly OzetOgesi[]; adAlani: string; henuzAcikDegil: string; tire: string; fotoYokNotu: string | null }) {
  const dar = useDarEkran()
  const kutu = (o: OzetOgesi, i: number) => {
    // Dar ekranda ilk (Stok) ve son (Satış fiyatı) kutu tam satırdır; Stok'un adı solda, değeri sağdadır.
    const tamSatir = dar && (i === 0 || i === ogeler.length - 1)
    const yatay = dar && i === 0
    return (
      <div
        key={o.ad}
        data-ozet-kutu=""
        title={o.deger === null ? henuzAcikDegil : undefined}
        style={{
          position: 'relative',
          flex: tamSatir ? '1 1 100%' : '1 1 auto',
          minWidth: 0,
          display: 'flex',
          flexDirection: yatay ? 'row' : 'column',
          alignItems: yatay ? 'center' : undefined,
          justifyContent: yatay ? 'space-between' : undefined,
          gap: 'var(--bosluk-2)',
          padding: yatay ? 'var(--bosluk-16)' : 'var(--bosluk-8) var(--bosluk-12)',
          background: 'hsl(var(--surface-card))',
          border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
          // Liste OB-8 (375): Stok tek bilgi kartıdır, köşe 8; öteki kutular 6 (OB-9). Masaüstünde hepsi 4 (OB-9).
          borderRadius: yatay ? 'var(--radius-kart)' : dar ? 'var(--radius-dugme)' : 'var(--radius-kucuk)',
        }}
      >
        <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', ...(yatay ? { fontWeight: 600, lineHeight: 1.4, color: 'hsl(var(--text-strong))' } : {}) }}>{o.ad}</span>
        <b style={{ fontSize: yatay ? 'var(--size-body-small)' : 'var(--size-h4, 20px)', fontWeight: yatay ? 600 : 700, fontVariantNumeric: 'tabular-nums' }}>
          {o.deger === null ? (
            <>
              <span aria-hidden="true">{tire}</span>
              <span style={gizli}>{henuzAcikDegil}</span>
            </>
          ) : (
            o.deger
          )}
        </b>
        {/* Şablon 375: "KDV hariç · dahil" alt satırı 13 px (masaüstünde gövde küçük yazısı) */}
        {o.alt === undefined ? null : <span style={{ fontSize: dar ? 'var(--size-caption)' : 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{o.alt}</span>}
      </div>
    )
  }
  const not =
    fotoYokNotu === null ? null : (
      <p data-not="foto-yok" style={{ flex: '1 1 100%', margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
        {fotoYokNotu}
      </p>
    )
  if (dar) {
    // Şablon 375: `data-bk38` (Stok) ile `data-urun-sayi` iki ayrı kardeştir; `data-urun-sag` sütun aralığı (20) ikisini ayırır. Kutular arası 8 grubun içindedir.
    return (
      <div
        role="group"
        aria-label={adAlani}
        data-kayit-ozet=""
        style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--kayit-bolum-ara, var(--bosluk-20))', minWidth: 0 }}
      >
        <div data-bk38="" style={{ flex: 'none', minWidth: 0 }}>
          {ogeler.slice(0, 1).map((o, i) => kutu(o, i))}
        </div>
        <div data-urun-sayi="" style={{ flex: 'none', ...GRUP }}>
          {ogeler.slice(1).map((o, i) => kutu(o, i + 1))}
          {not}
        </div>
      </div>
    )
  }
  return (
    <div role="group" aria-label={adAlani} data-urun-sayi="" data-kayit-ozet="" style={{ flex: 'none', ...GRUP }}>
      {ogeler.map((o, i) => kutu(o, i))}
      {not}
    </div>
  )
}
