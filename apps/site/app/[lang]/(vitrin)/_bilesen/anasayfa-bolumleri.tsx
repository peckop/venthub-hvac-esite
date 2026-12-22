import type { CSSProperties, ReactNode } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { BrandTile } from '@/components/ds/home/BrandTile'
import { StepCard } from '@/components/ds/home/StepCard'
import type { MarkaKarosu } from '@/lib/katalog/sayfa/anasayfa'

/**
 * Ana sayfanın sunucu bölümleri (URN-212 D1). SUNUCU bileşenleridir: DS parçaları istemci ucudur ama yalnız düz veri alır
 * (işlev prop'u yok). Boş bölüm çizilmez. Prototip: `AnaSayfa.dc.html` Amazon düzeni, satır 23 (Nasıl teklif alınır) ve 25 (Markalar);
 * bölüm sırası satır 13'teki `order` kurallarından: adım → marka → ürün şeritleri.
 */

/**
 * Sayfa kabı: `<main>` kabuk başlığıyla (DS `ShellBand`) aynı yatay hizadadır. Başlığın yan dolgusu masaüstünde
 * `max(--space-page, (100% - --icerik-max) / 2)`, telefonda 16 px; aynı sonuç keyfi değer olmadan şöyle verilir: yan dolgu TAM
 * genişlikteki `<main>`'de (`px-bosluk-16 md:px-page`), `--icerik-max` sınırı ve ortalama iç kapta (`mx-auto max-w-icerik`). Dolgu iç
 * kapta olsaydı 1440 px üstünde içerik başlıktan `--space-page` kadar içeride kalırdı (#3030 doğrulayıcı bulgusu).
 *
 * Yapı, Ürünler sayfalarındaki `SayfaKabi` ile (`[bolum]/_bilesen/liste-bolumleri.tsx`, #3030) AYNIDIR; #3030 henüz birleşmediği için
 * o dosya içe alınmaz, yapı burada kurulur. Birleşince tek yerden alınır (ortak bileşen). İki bilinçli fark prototipten gelir:
 *  - alt boşluk 64 px (`pb-bosluk-64`; prototip `AnaSayfa.dc.html` satır 14 `padding-bottom: var(--bosluk-64)`), Ürünler'de `pb-block`;
 *  - bölümler arası boşluk prototipteki `[data-oluk]{gap:var(--sayfa-ara)}` (`olcu.css`: masaüstü 56, telefonda 24), Ürünler'de `gap-block`.
 * Üstte `--kapak-ust` boşluk (Tasarım 16 Ara). Kabuk ikinci `main` üretmez, dolgu sayfadadır.
 */
const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-bosluk-64 md:px-page'
// `md:mb-bosluk-40`: prototipte `SiteShell` içeriği masaüstünde ayrıca `padding-bottom: var(--bosluk-40)` ile alt bilgiden ayırır (64 + 40 = 105 px ölçüldü, TSR-149); telefonda alt bilgi yok. Kabuk bu payı vermez.
const SAYFA_ICI_SINIFI = 'mx-auto mb-0 flex w-full max-w-icerik flex-col md:mb-bosluk-40'
const SAYFA_KABI_STILI: CSSProperties = { paddingTop: 'var(--kapak-ust)' }
const SAYFA_ICI_STILI: CSSProperties = { gap: 'var(--sayfa-ara)' }

export function SayfaKabi({ children }: { children: ReactNode }) {
  return (
    <main id="icerik" data-tur="anasayfa" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={SAYFA_ICI_STILI}>
        {children}
      </div>
    </main>
  )
}

const KART_BOYU: CSSProperties = { width: '100%', height: '100%' }
/** Marka karosunun boyu DS'indir (masaüstü 96, telefon 72 px; prototip ile aynı): yükseklik verilmez, yoksa logo boyuna iner. */
const MARKA_KARO_BOYU: CSSProperties = { width: '100%' }

/** "Nasıl teklif alınır": üç numaralı adım (teklif kipi). Telefonda tek sütun (prototip satır 13). */
export function NasilTeklif({ baslik, adimlar }: { baslik: string; adimlar: readonly string[] }) {
  if (adimlar.length === 0) return null
  return (
    <section data-as="adim" className="flex flex-col gap-bosluk-14">
      <SectionHeading baslik={baslik} />
      <div data-izgara="adim" className="grid grid-cols-1 gap-bosluk-12 md:grid-cols-3">
        {adimlar.map((metin, i) => (
          <StepCard key={metin} no={String(i + 1)} metin={metin} style={KART_BOYU} />
        ))}
      </div>
    </section>
  )
}

/**
 * Marka karoları grid'i: masaüstünde 7 sütun, telefonda 104 px karoluk yatay kayan şerit (prototip satır 13, 25). Telefonda şerit
 * kenardan kenara akar: taşırma, dolgu ve kaydırma payı `<main>`'in telefon yan dolgusuyla (`px-bosluk-16`) AYNI 16 px'tir (prototipte
 * `--space-page-mobile`, telefon kipinde 16).
 */
export function MarkaIzgarasi({
  baslik,
  tumu,
  karolar,
}: {
  baslik: string
  tumu?: { metin: string; href: string; aria: string }
  karolar: readonly MarkaKarosu[]
}) {
  if (karolar.length === 0) return null
  return (
    <section data-as="marka" className="flex flex-col gap-bosluk-14">
      <SectionHeading baslik={baslik} tumu={tumu} />
      <ul
        data-izgara="marka"
        className="m-0 grid list-none grid-cols-7 gap-bosluk-10 p-0 max-md:-mx-bosluk-16 max-md:snap-x max-md:snap-proximity max-md:scroll-px-bosluk-16 max-md:grid-flow-col max-md:grid-cols-none max-md:gap-bosluk-8 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-bosluk-16"
        style={{ gridAutoColumns: '104px' }}
      >
        {karolar.map((karo) => (
          <li key={karo.slug} className="min-w-0 snap-start">
            <BrandTile ad={karo.ad} logo={karo.logo} href={karo.href} style={MARKA_KARO_BOYU} />
          </li>
        ))}
      </ul>
    </section>
  )
}
