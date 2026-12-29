import type { CSSProperties } from 'react'

/**
 * Model listesinin sayfalaması (URN-203 AR-26). SUNUCU bileşeni, düz bağlantı: sayfa numarası ADRESE yazılır (`?q=…&sayfa=n`, sayfa 1'de
 * yazılmaz), açılışta okunur, süzgeç adreste korunur. ≤1 sayfada çizilmez. Masaüstü: ‹ 1 2 … N ›; telefon: ‹ Sayfa n / N › (aynı iki ok
 * bağlantısı, numaralar `md` altında gizlenir; iki ayrı düzen çizilmediği için bağlantılar ve landmark tekildir).
 */

/** Görünürlük (`inline-flex`, `hidden md:inline-flex`) sınıftadır: satır içi `display` sınıfı ezerdi. */
const DUGME: CSSProperties = {
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 'var(--hedef-min)',
  height: 'var(--hedef-min)',
  padding: '0 var(--bosluk-10)',
  borderRadius: 'var(--radius-dugme)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-control))',
  background: 'hsl(var(--surface-card))',
  color: 'hsl(var(--text-strong))',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  textDecoration: 'none',
}
const DUGME_SECILI: CSSProperties = { ...DUGME, background: 'hsl(var(--primary-navy))', borderColor: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))' }
const DUGME_PASIF: CSSProperties = { ...DUGME, borderColor: 'hsl(var(--border-hairline))', color: 'hsl(var(--text-muted))' }

/** Sayfa numaraları: ilk, son ve geçerli ±1; aralarda boşluk varsa "…" (`null`). */
export function sayfaNumaralari(sayfa: number, sayi: number): (number | null)[] {
  const kume = [...new Set([1, sayi, sayfa - 1, sayfa, sayfa + 1].filter((k) => k >= 1 && k <= sayi))].sort((a, b) => a - b)
  const cikti: (number | null)[] = []
  kume.forEach((k, i) => {
    const onceki = kume[i - 1]
    if (onceki !== undefined && k - onceki > 1) cikti.push(null)
    cikti.push(k)
  })
  return cikti
}

/**
 * URN-189 (TSR-308): oklar prototip DS Pagination'daki gibi `--size-h3` (masaüstü 18, telefon 16) ve 400'dür (`font: inherit; fontSize: var(--size-h3)`);
 * sayfa numaraları 600 kalır. Sitede oklar numaralarla aynı 16/600 çiziliyordu.
 */
const OK_YAZISI: CSSProperties = { fontSize: 'var(--size-h3)', fontWeight: 400 }
/** URN-429: etkin ok yazısı prototip `ok(pasif=false)` gibi `--primary-navy` (numaralar `--text-strong` kalır); pasif ok `--text-muted` (DUGME_PASIF). */
const OK_ETKIN: CSSProperties = { color: 'hsl(var(--primary-navy))' }

function OkBagi({ etiket, yazi, href }: { etiket: string; yazi: string; href: string | undefined }) {
  if (href === undefined) {
    return (
      <span aria-label={etiket} aria-disabled="true" className="inline-flex" style={{ ...DUGME_PASIF, ...OK_YAZISI }}>
        {yazi}
      </span>
    )
  }
  return (
    <a href={href} aria-label={etiket} className="inline-flex no-underline" style={{ ...DUGME, ...OK_YAZISI, ...OK_ETKIN }}>
      {yazi}
    </a>
  )
}

export function Sayfalama({
  sayfa,
  sayfaSayisi,
  adres,
  metin,
}: {
  sayfa: number
  sayfaSayisi: number
  /** Verilen sayfanın adresi; arama sayfası rota tablosunda yoksa `undefined`. */
  adres: (sayfa: number) => string | undefined
  /** `nav` etiketi, ok etiketleri ve telefon biçimi ("Sayfa {n} / {N}") sözlükten gelir. */
  metin: { sayfalar: string; onceki: string; sonraki: string; sayfaN: string }
}) {
  if (sayfaSayisi <= 1) return null
  const telefon = metin.sayfaN.split('{n}').join(String(sayfa)).split('{N}').join(String(sayfaSayisi))
  return (
    /* URN-410: telefonda DS Pagination `kisa` biçimi: düğmeler arası boşluk 8 ve "Sayfa n / N" kutusu en az 120 px (prototip Pagination.tsx kisa); masaüstünde boşluk 6. */
    <nav aria-label={metin.sayfalar} data-arama-sayfalama="" className="gap-bosluk-8 md:gap-bosluk-6" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
      <OkBagi etiket={metin.onceki} yazi="‹" href={sayfa > 1 ? adres(sayfa - 1) : undefined} />
      <span className="md:hidden" style={{ minWidth: '120px', textAlign: 'center', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums' }}>
        {telefon}
      </span>
      {sayfaNumaralari(sayfa, sayfaSayisi).map((k, i) =>
        k === null ? (
          <span key={`bosluk-${i}`} aria-hidden="true" className="hidden md:inline-block" style={{ minWidth: 'var(--simge-24)', textAlign: 'center' }}>
            …
          </span>
        ) : (
          <a key={k} href={adres(k)} aria-current={k === sayfa ? 'page' : undefined} className="hidden no-underline md:inline-flex" style={k === sayfa ? DUGME_SECILI : DUGME}>
            {k}
          </a>
        ),
      )}
      <OkBagi etiket={metin.sonraki} yazi="›" href={sayfa < sayfaSayisi ? adres(sayfa + 1) : undefined} />
    </nav>
  )
}
