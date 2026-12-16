import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { sozluk } from '@/i18n'
import { DILLER, dilMi } from '@/lib/dil'
import { sayfaCoz } from '@/lib/katalog/sayfa/cozum'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { statikParametreler } from '@/lib/katalog/sayfa/statik-parametreler'
import { listeIcerigi } from '@/lib/katalog/sayfa/liste'
import { BASLIK_ANAHTARLARI, kartMetniDilden } from '@/lib/katalog/sayfa/metin'
import { TUR_ETIKETI } from '@/lib/katalog/sayfa/tur'
import { KATALOG_HAZIRLIGI, LISTE_YUKLEYICILERI, SAYFA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { KategoriIzgarasi, ModelListesi, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI, SeriIzgarasi } from '../_bilesen/liste-bolumleri'

/**
 * Ürünler ve uygulama alanları: `/<dil>/<bölüm>/<ad>` (URN-189 D0, YALNIZ ROTA İSKELETİ; liste, seri ve model içeriği,
 * fiyat ve görsel sonraki dilimlerdir). Cetvel: docs/standards/rendering-cache-standard.md §1 (statik + ISR) ve
 * adres-semasi-standard.md; plan docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.8.
 *
 * Tek dinamik rota beş türü karşılar (kategori, üst aile, seri, model, uygulama alanı; üst aile URN-190'dan beri). Bölüm adı dile göre doğrulanır
 * (`lib/katalog/sayfa/bolum.ts`), adres `adresCoz` ile çözülür (`lib/katalog/sayfa/cozum.ts`); çözülemeyen ya da DB'de
 * olmayan adres 404'tür. Middleware ve rewrite yoktur.
 *
 * Statik: `cookies`, `headers` ve `searchParams` okunmaz; katalog çerezsiz anon istemciyle okunur (`yukleyiciler.ts`).
 * `revalidate` 24 saatlik YEDEKTİR; birincil tazeleme webhook etiketidir ve URN-193'ten beri BAĞLIDIR: bu sayfanın katalog okumaları
 * (`lib/services/katalog/yukleyici.ts`, `unstable_cache`) kalıcı veri önbelleğine yazar ve `lib/tazeleme/etiket.ts` kurucularıyla
 * etiketlenir: satırın kendi sayfasını okuyan kategori, üst aile, seri ve model yükleyicileri `etiket.sayfa(kiraci, dil, adres)`,
 * uygulama alanı listesi ve derleme sondajındaki kategori ağacı `etiket.liste` taşır. Galeri (`etiket.gorsel`), özellik sözlüğü
 * (`etiket.ozellik`) ve serinin model listesi aynı kalıpla etiketlidir; bu sayfa onları içerik dilimleri gelince okur.
 * Webhook TETİKLERİ katalog M3 migration'ına kadar canlıda yoktur: o güne dek olay gelmez, tek tazeleme 24 saatlik emniyet
 * kemeridir (veri önbelleği `ONBELLEK_EMNIYET_SN` ve bu `revalidate` birleşince en kötü bayatlık yaklaşık 48 saat).
 *
 * `dynamicParams` BİLEREK dışa verilmez. Next 16.5.1 yolun etkin değerini TÜM katmanların `!== false` olmasıyla (`every`) hesaplar
 * (node_modules/next/dist/build/static-paths/app.js:716); `[lang]/layout.tsx` zaten `false` verdiğinden bu sayfada `true` ölü bir
 * cümle olurdu, `false` ise env'siz derlemede boş liste dönünce Next derlemeyi düşürür (aynı dosya 679-684: "param is missing from
 * the generated route params"). Sonuç: önceden üretilmeyen adres 404'tür; yeni bir kaydın talep üzerine (ISR) gelmesi için
 * `[lang]/layout.tsx` ve rota çözümünün DB'ye taşınması birlikte değişmelidir (plan §2.8 madde 2).
 */
export const revalidate = 86400

type SayfaParametreleri = { params: Promise<{ lang: string; bolum: string; slug: string }> }

/**
 * Önceden üretilecek adresler, YALNIZ istenen dilin adresleri (üst `[lang]` katmanı dilleri üretir, bu işlev her dil için çağrılır;
 * iki dilin çiftlerini birleştirmek `/tr/products/x` gibi var olmayan adresleri de üretirdi). Katalog hazır değilse (Supabase
 * ortamı yok ya da tablolar okunamıyor) boş liste: derleme düşmez, neden derleme çıktısına yazılır (`hazirlik.ts`).
 */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!dilMi(params.lang)) return []
  if (!(await katalogHazirMi(KATALOG_HAZIRLIGI))) return []
  return statikParametreler(params.lang)
}

export async function generateMetadata({ params }: SayfaParametreleri): Promise<Metadata> {
  const { lang, bolum, slug } = await params
  if (!dilMi(lang)) return {}
  const cozum = await sayfaCoz(lang, bolum, slug, SAYFA_YUKLEYICILERI)
  if (cozum.durum !== 'var') return {}
  // Alternates: sayfası olan her dilin adresi (kendisi dahil, karşılıklı). `x-default` eklenmedi (SEO sahibinin kararı).
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = cozum.adresler[dil]
    if (adres !== null) languages[dil] = adres
  }
  return { title: cozum.ad, alternates: { canonical: cozum.adres, languages } }
}

export default async function KatalogSayfasi({ params }: SayfaParametreleri) {
  const { lang, bolum, slug } = await params
  if (!dilMi(lang)) notFound()
  const cozum = await sayfaCoz(lang, bolum, slug, SAYFA_YUKLEYICILERI)
  if (cozum.durum === 'yok') notFound()
  if (cozum.durum === 'yonlen') permanentRedirect(cozum.adres)
  const s = sozluk(lang)
  const etiket = s[TUR_ETIKETI[cozum.tur]]
  // Liste içeriği (URN-189 D1 + D2, OPS-754): kategori → alt kategoriler + seriler, üst aile → seriler, seri → modeller.
  const icerik = await listeIcerigi(cozum.tur, slug, lang, LISTE_YUKLEYICILERI)
  const metin = kartMetniDilden(lang)
  return (
    <main id="icerik" data-tur={cozum.tur} className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      {/* Kapak (PageCover) sonraki dilimde; o zamana kadar kapaksız başlık bileşeni (tek h1, kabla aynı hiza). */}
      <PageTitle
        baslik={
          <>
            <span>{etiket}</span> <span>{cozum.ad}</span>
          </>
        }
      />
      <KategoriIzgarasi kartlar={icerik.altKategoriler} baslik={s[BASLIK_ANAHTARLARI.altKategoriler]} dil={lang} metin={metin} />
      <SeriIzgarasi kartlar={icerik.seriler} baslik={s[BASLIK_ANAHTARLARI.seriler]} dil={lang} metin={metin} />
      <ModelListesi modeller={icerik.modeller} baslik={s[BASLIK_ANAHTARLARI.modeller]} />
    </main>
  )
}
