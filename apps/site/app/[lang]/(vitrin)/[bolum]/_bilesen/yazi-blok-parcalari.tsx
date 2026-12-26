import React from 'react'
import { ArticleBody, type ArticleBlok } from '@/components/ds/content/ArticleBody'
import { FAQ } from '@/components/ds/content/FAQ'
import { Ref, type VhAdres } from '@/components/ds/content/satirIci'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { yaziDuzMetin } from './yazi-ortak'

/**
 * Yazı sayfasının gövde parçaları (TSR-169 parça 3; BM-97, BM-98, BM-104, BM-105, BM-151…BM-156, BM-163). Saf sunum, sözlük almaz:
 * metinler çağıranın verdiği yazılardır. Bloklar `yaziGovdesiCoz` çıktısıdır (OPS hükmü 16: gövdedeki Markdown bölümleri tek kaynak); `vhAdres` ve
 * `satirBaglari` Ürün'ün çözücüleridir, çözülemeyen bağlantı düz yazı kalır (hüküm 13). Kaynak adresleri düz metindir (hüküm 22).
 */

/** Yan yana okuma sütunu: başlık bloğu ve Kısaca 960 (`--yazi-okuma`), SSS/kaynak/not 880 (`--yazi-okuma-dar`). */
const OKUMA: React.CSSProperties = { maxWidth: 'var(--yazi-okuma)' }

/** "Kısaca" kutusu: düz özet maddeleri, numaralı rozet, atıf numaraları silinir (BM-97, BM-98). Madde yoksa çizilmez. */
export function YaziKisaca({ baslik, maddeler, mobil = false }: { baslik: string; maddeler: ReadonlyArray<{ x: string }>; mobil?: boolean }) {
  const li = maddeler.map((m) => ({ x: yaziDuzMetin(m.x), bolum: '' })).filter((m) => m.x !== '')
  if (!li.length) return null
  return (
    <div data-vh-kisaca="" style={OKUMA}>
      <ArticleBody bloklar={[{ t: 'kisaca', baslik, li, duz: true }]} mobil={mobil} />
    </div>
  )
}

/**
 * Öne çıkan tablo (BM-104, BM-105): içinde en az bir tablo bulunan İLK bölümün adı üst etiket, yalnız o bölümün İLK tablo bloğu.
 * Aynı tablo bölümün tam metninde de durur. Tablo yoksa çizilmez (şema yer tutucusu çizilmez, BM-103).
 */
export function yaziOneCikanTablo(bolumler: ReadonlyArray<{ ad: string; bloklar: readonly ArticleBlok[] }>): { bolumAd: string; blok: ArticleBlok } | null {
  for (const b of bolumler) {
    const blok = b.bloklar.find((x) => x.t === 'tablo')
    if (blok) return { bolumAd: b.ad, blok }
  }
  return null
}

export function YaziOneCikanTablo({ bolumAd, blok, satirBaglari, vhAdres, metin, mobil = false }: { bolumAd: string; blok: ArticleBlok; satirBaglari?: Record<string, string>; vhAdres?: VhAdres; metin?: Record<string, string | null>; mobil?: boolean }) {
  return (
    <section data-vh-yazi-tablo="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
      <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{bolumAd}</span>
      <ArticleBody bloklar={[blok]} metin={metin} satirBaglari={satirBaglari} vhAdres={vhAdres} mobil={mobil} />
    </section>
  )
}

export interface YaziSoruBlogu {
  soru: string
  bloklar: ArticleBlok[]
}

export interface YaziSayfaSonuProps {
  /** "Sık sorulan sorular" (`tx.e_sss`); SSS yoksa bölüm ve başlık çizilmez. */
  sssBaslik: string
  sss?: ReadonlyArray<YaziSoruBlogu>
  /** "Kaynaklar" (`ds.yazi-kaynaklar`). */
  kaynakBaslik: string
  /** `kaynaklar` parçasının blokları (numaralı `ol`); kaynak adresi düz metin. Boşsa bölüm çizilmez. */
  kaynaklar?: ReadonlyArray<ArticleBlok>
  /** "Not" (`ds.yazi-not`). */
  notEtiketi: string
  /** `not` parçasının blokları (yalnız paragraflar çizilir). Boşsa çizilmez. */
  not?: ReadonlyArray<ArticleBlok>
  vhAdres?: VhAdres
  metin?: Record<string, string | null>
  mobil?: boolean
}

/** SSS, kaynaklar ve not: tek sütun, en çok 880 px, pano sütununun dışında tam genişlik (BM-151). Sırası SSS → Kaynaklar → Not (BM-163). */
export function YaziSayfaSonu({ sssBaslik, sss = [], kaynakBaslik, kaynaklar = [], notEtiketi, not = [], vhAdres, metin, mobil = false }: YaziSayfaSonuProps) {
  const sorular = sss.filter((s) => s.soru && s.bloklar.length)
  const notParagraflari = not.filter((b) => b.t === 'p' && b.x)
  if (!sorular.length && !kaynaklar.length && !notParagraflari.length) return null
  return (
    <div data-vh-yazi-son="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ara, var(--bosluk-40))', maxWidth: 'var(--yazi-okuma-dar)' }}>
      {sorular.length ? (
        <section id="y-sss" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
          <FAQ
            baslik={sssBaslik}
            dil="TR"
            sorular={sorular.map((s) => ({ soru: s.soru, cevap: <ArticleBody bloklar={s.bloklar} metin={metin} vhAdres={vhAdres} mobil={mobil} /> }))}
          />
        </section>
      ) : null}
      {kaynaklar.length ? (
        <section id="y-kaynak" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', scrollMarginTop: 'var(--capa-pay)', minWidth: 0 }}>
          <SectionHeading baslik={kaynakBaslik} seviye={2} mobil={mobil} />
          {/* URN-410 (prototip `bundle.js:30265` `ol`: satır kırma kuralı yok, uzun adres SARMAZ, taşar): satır her adreste tek satır kalır; URN-285 taşmasını (sayfa 375 yerine 725 px) gövdenin kendi yatay kaydırması karşılar. */}
          <ArticleBody bloklar={[...kaynaklar]} vhAdres={vhAdres} mobil={mobil} style={{ overflowX: 'auto' }} />
        </section>
      ) : null}
      {notParagraflari.length ? (
        <VerdictBox hal="bilgi" etiket={notEtiketi} dil="TR">
          <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {notParagraflari.map((b, i) => <span key={i}><Ref x={b.x} vhAdres={vhAdres} /></span>)}
          </span>
        </VerdictBox>
      ) : null}
    </div>
  )
}
