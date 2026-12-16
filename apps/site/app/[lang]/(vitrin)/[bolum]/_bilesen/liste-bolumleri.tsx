import type { CSSProperties } from 'react'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import { SeriesCard } from '@/components/ds/listing/SeriesCard'
import type { Dil } from '@/lib/dil'
import type { KategoriKarti, ModelBaglantisi, SeriKarti } from '@/lib/katalog/sayfa/icerik'
import { yerelAd } from '@/lib/katalog/sayfa/metin'

/**
 * Ürünler kökü, kategori ve seri sayfalarının liste bölümleri (URN-189). SUNUCU bileşenidir: kartlar (`CategoryCard`,
 * `SeriesCard`) istemci ucudur ama yalnız düz veri ve bağlantı alır (işlev prop'u yok); model listesi düz bağlantıdır.
 * Boş bölüm çizilmez. Başlık metinleri çağırandan gelir (sözlük, kural 7); bağlantılar `icerik.ts`'te tabloya göre süzülmüştür.
 */
/** Kart ızgarası, prototiple aynı en küçük kart genişliği: kategori 250 px (Urunler.dc.html:24), seri 240 px (UrunTuru.dc.html:23). */
const izgara = (enKucuk: string): CSSProperties => ({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${enKucuk}), 1fr))`,
  alignItems: 'stretch',
})
const KATEGORI_IZGARASI = izgara('250px')
const SERI_IZGARASI = izgara('240px')

const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)' }

/**
 * Katalog sayfalarının `<main>` kabı: kabuk başlığıyla aynı yatay hiza (en çok `--icerik-max`, yan dolgu telefonda
 * `--space-page-mobile`, masaüstünde `--space-page`) ve kabuk altında `--kapak-ust` boşluk (Tasarım 16 Ara: kategori
 * sayfası ritmi bu token; ana sayfanın ferah bölüm arası burada kullanılmaz). Kabuk ikinci `main` üretmez, dolgu sayfadadır.
 */
export const SAYFA_KABI_SINIFI = 'mx-auto flex w-full max-w-icerik flex-col gap-block px-page-mobile pb-block md:px-page'
export const SAYFA_KABI_STILI: CSSProperties = { paddingTop: 'var(--kapak-ust)' }

export function KategoriIzgarasi({ kartlar, baslik, dil, metin }: { kartlar: readonly KategoriKarti[]; baslik: string; dil: Dil; metin: Record<string, string> }) {
  if (kartlar.length === 0) return null
  return (
    <section aria-labelledby="liste-kategoriler" style={BOLUM}>
      <h2 id="liste-kategoriler">{baslik}</h2>
      <ul style={KATEGORI_IZGARASI}>
        {kartlar.map((kart) => (
          <li key={kart.slug}>
            <CategoryCard kategori={{ slug: kart.slug, ad: kart.ad, foto: kart.foto ?? null }} altlar={kart.altlar} href={kart.href} metin={metin} yerel={yerelAd(dil)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function SeriIzgarasi({ kartlar, baslik, dil, metin }: { kartlar: readonly SeriKarti[]; baslik: string; dil: Dil; metin: Record<string, string> }) {
  if (kartlar.length === 0) return null
  return (
    <section aria-labelledby="liste-seriler" style={BOLUM}>
      <h2 id="liste-seriler">{baslik}</h2>
      <ul style={SERI_IZGARASI}>
        {kartlar.map((kart) => (
          <li key={kart.slug}>
            <SeriesCard
              seri={{ slug: kart.slug, ad: kart.ad, foto: kart.foto ?? null, ...(kart.kisaAd === undefined ? {} : { kisaAd: kart.kisaAd }) }}
              href={kart.href}
              metin={metin}
              dil={dil === 'tr' ? 'TR' : 'EN'}
              yerel={yerelAd(dil)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ModelListesi({ modeller, baslik }: { modeller: readonly ModelBaglantisi[]; baslik: string }) {
  if (modeller.length === 0) return null
  return (
    <section aria-labelledby="liste-modeller" style={BOLUM}>
      <h2 id="liste-modeller">{baslik}</h2>
      <ul>
        {modeller.map((model) => (
          <li key={model.sku}>{model.href === undefined ? <span>{model.ad}</span> : <a href={model.href}>{model.ad}</a>}</li>
        ))}
      </ul>
    </section>
  )
}
