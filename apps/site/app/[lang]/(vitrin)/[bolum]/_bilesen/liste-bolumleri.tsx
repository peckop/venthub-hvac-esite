import type { CSSProperties, ReactNode } from 'react'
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
 * Katalog sayfalarının `<main>` kabı, kabuk başlığıyla (DS `ShellBand`) aynı yatay hiza. Başlığın yan dolgusu masaüstünde
 * `max(--space-page, (100% - --icerik-max) / 2)`, telefonda 16 px (`ShellBand.tsx`). Aynı sonucu keyfi değer olmadan
 * vermek için dolgu tam genişlikteki `<main>`'de, `--icerik-max` sınırı ortalanmış iç kaptadır: içerik
 * `max(--space-page, (genişlik - --icerik-max) / 2)` noktasından başlar. Dolgu iç kapta olsaydı 1440 px üstünde içerik
 * başlıktan `--space-page` kadar içeride kalırdı (#3030 doğrulayıcı bulgusu). Üstte `--kapak-ust` boşluk (Tasarım 16 Ara).
 * Kabuk ikinci `main` üretmez, dolgu sayfadadır. Alt boşluk: masaüstünde 40 px, telefonda 0 (alt bilgi kartı kendi 32 px üst
 * boşluğunu getirir); prototipte içerik sonundan alt bilgiye 40 / 32 px (kabul ölçümü 22 Ara: model, teklif, Hakkımızda, İletişim, Bilgi Merkezi).
 */
export const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-0 md:px-page md:pb-bosluk-40'
export const SAYFA_ICI_SINIFI = 'mx-auto flex w-full max-w-icerik flex-col gap-block'
export const SAYFA_KABI_STILI: CSSProperties = { paddingTop: 'var(--kapak-ust)' }

/**
 * `telefonBitisik` (ürün türü, kabul turu D · R8): prototip telefonda sekme şeridi başlığın hemen altında başlar (üst dolgu 0) ve şerit
 * ile kapak arası 10 px'tir; masaüstünde dolgu `--kapak-ust` (20) ve aralık `--space-block` kalır. Dolgu sınıfla verilir (satır içi değer
 * duyarlı olamaz); `md` eşiği `--space-block`'un telefon/masaüstü değişimiyle aynı sayfa eşiğidir.
 */
export const SAYFA_KABI_BITISIK_SINIFI = 'w-full px-bosluk-16 pb-0 pt-0 md:px-page md:pb-bosluk-40 md:pt-bosluk-20'
export const SAYFA_ICI_BITISIK_SINIFI = 'mx-auto flex w-full max-w-icerik flex-col gap-bosluk-10 md:gap-block'

/** Telefonda alt bilgi altı payı 154 olan sayfa türleri (prototip `yuzen`: kategori, tür, seri ve aile); `app/globals.css` `data-alt-pay` kuralı. */
const YUZEN_TURLERI: ReadonlySet<string> = new Set(['kategori', 'aile', 'aileSayfa'])

export function SayfaKabi({ tur, children, telefonBitisik = false }: { tur: string; children: ReactNode; telefonBitisik?: boolean }) {
  return (
    <main id="icerik" data-tur={tur} {...(YUZEN_TURLERI.has(tur) ? { 'data-alt-pay': 'yuzen' } : {})} className={telefonBitisik ? SAYFA_KABI_BITISIK_SINIFI : SAYFA_KABI_SINIFI} {...(telefonBitisik ? {} : { style: SAYFA_KABI_STILI })}>
      <div className={telefonBitisik ? SAYFA_ICI_BITISIK_SINIFI : SAYFA_ICI_SINIFI}>{children}</div>
    </main>
  )
}

export function KategoriIzgarasi({ kartlar, baslik, dil, metin }: { kartlar: readonly KategoriKarti[]; baslik: string; dil: Dil; metin: Record<string, string> }) {
  if (kartlar.length === 0) return null
  return (
    <section aria-labelledby="liste-kategoriler" style={BOLUM}>
      <h2 id="liste-kategoriler">{baslik}</h2>
      <ul style={KATEGORI_IZGARASI}>
        {kartlar.map((kart) => (
          <li key={kart.slug}>
            <CategoryCard kategori={{ slug: kart.slug, ad: kart.ad, foto: kart.foto ?? null, ...(kart.modelSayisi === undefined ? {} : { modelSayisi: kart.modelSayisi }) }} altlar={kart.altlar} href={kart.href} metin={metin} yerel={yerelAd(dil)} />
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
              seri={{ slug: kart.slug, ad: kart.ad, foto: kart.foto ?? null, ...(kart.kisaAd === undefined ? {} : { kisaAd: kart.kisaAd }), ...(kart.modelSayisi === undefined ? {} : { modelSayisi: kart.modelSayisi }) }}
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
