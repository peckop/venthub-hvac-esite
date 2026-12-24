import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi, dilParams } from '@/lib/dil'
import { dilAlternatifleri } from '@/lib/katalog/sayfa/dil-alternatifleri'
import { sayfaCoz } from '@/lib/katalog/sayfa/cozum'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { statikParametreler } from '@/lib/katalog/sayfa/statik-parametreler'
import { listeIcerigi } from '@/lib/katalog/sayfa/liste'
import { markaRobots, markaSayfasiIcerigi, markaTuruMu } from '@/lib/katalog/sayfa/marka'
import { BASLIK_ANAHTARLARI, kartMetniDilden } from '@/lib/katalog/sayfa/metin'
import { AGACLI_SAYFA, ETIKETLI_BASLIK, TUR_ETIKETI } from '@/lib/katalog/sayfa/tur'
import { KATALOG_HAZIRLIGI, LISTE_YUKLEYICILERI, MARKA_YUKLEYICILERI, SAYFA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { KategoriIzgarasi, ModelListesi, SayfaKabi, SeriIzgarasi } from '../_bilesen/liste-bolumleri'
import { agacVerisi, KategoriAgacli } from '../_bilesen/kategori-agacli'
import { MarkaSayfasiGovdesi } from '../_bilesen/marka-bolumleri'
import { modelGovdesiVarsa, modelSekmeBasligi } from '../_bilesen/model-govdesi'
import { GrupGovdesi, grupSayfaVerisi } from '../_bilesen/grup-govdesi'
import { aileGovdesiVarsa } from '../_bilesen/aile-govdesi'
import { seriGovdesiVarsa } from '../_bilesen/seri-govdesi'
import { turGovdesiVarsa } from '../_bilesen/tur-govdesi'
import { uygulamaAciklamasi, uygulamaGovdesiVarsa } from '../_bilesen/uygulama-alanlari'
import { yaziAdresiMi, yaziGovdesi, yaziUstVerisi } from '../_bilesen/yazi-sayfasi'
import { yaziStatikParametreleri } from '@/lib/yazi/statik'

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
 * `dynamicParams` BİLEREK dışa verilmez (ne burada ne `[lang]/layout.tsx`te, URN-248): derlemede üretilmeyen adres ilk
 * istekte üretilir. Model sayfaları derlemede üretilmez (`statik-parametreler.ts`). Rota tablosunda olmayan adres sayfanın
 * çözümünde veritabanına gitmeden 404 olur; okuma hatası fırlatılır ve sayfa önbelleğe girmez.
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
  // Bilgi Merkezi yazıları (URN-204): rota tablosundan (TR); yeni yazı derlemeyi beklemez, ilk istekte üretilir.
  return [...statikParametreler(params.lang), ...yaziStatikParametreleri(params.lang)]
}

export async function generateMetadata({ params }: SayfaParametreleri): Promise<Metadata> {
  const { lang, bolum, slug } = await dilParams(params)
  if (!dilMi(lang)) return {}
  if (yaziAdresiMi(lang, bolum)) return yaziUstVerisi({ dil: lang, bolum, slug })
  const cozum = await sayfaCoz(lang, bolum, slug, SAYFA_YUKLEYICILERI)
  if (cozum.durum !== 'var') return {}
  // Alternates: sayfası olan her dilin adresi (kendisi dahil, karşılıklı) + `x-default` (x-default = TR, INV-HREFLANG-1: docs/plans/rec-300-3e-dilim-plani-2026-09-29.md; harita ile aynı üçlü).
  const languages = dilAlternatifleri(cozum.adresler)
  // Model sekme başlığı (URN-252): marka öneki (ad markayla başlamıyorsa başa eklenir); yalnız başlık.
  const baslik = await modelSekmeBasligi({ dil: lang, slug, ad: cozum.ad, tur: cozum.tur })
  const ustVeri: Metadata = { title: baslik, alternates: { canonical: cozum.adres, languages } }
  // Uygulama alanı (UA-136): sayfada çizilen hikâyeden description; hikâyesi yoksa yalnız title.
  const aciklama = await uygulamaAciklamasi({ dil: lang, adres: cozum.adres, tur: cozum.tur })
  if (aciklama !== null) return { ...ustVeri, description: aciklama }
  if (!markaTuruMu(cozum.tur)) return ustVeri
  // Marka (URN-202): ürünü olmayan marka sayfası açık kalır ama arama motoruna kapalıdır. Marka yoksa (çözümden sonra kalkmış) üst veri boş.
  const marka = await markaSayfasiIcerigi(slug, lang, MARKA_YUKLEYICILERI)
  if (marka === null) return {}
  const robots = markaRobots(marka.urunVar)
  return robots === undefined ? ustVeri : { ...ustVeri, robots }
}

export default async function KatalogSayfasi({ params }: SayfaParametreleri) {
  const { lang, bolum, slug } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  // Bilgi Merkezi yazısı (URN-204): bölüm TR `bilgi-merkezi`; slug toplu yazı listesinden çözülür (bilinmeyen slug 404, yazı başına sorgu açılmaz).
  if (yaziAdresiMi(lang, bolum)) return yaziGovdesi({ dil: lang, bolum, slug })
  const cozum = await sayfaCoz(lang, bolum, slug, SAYFA_YUKLEYICILERI)
  if (cozum.durum === 'yok') notFound()
  if (cozum.durum === 'yonlen') permanentRedirect(cozum.adres)
  if (markaTuruMu(cozum.tur)) {
    // Marka sayfası kendi kapağını çizer (URN-202): BrandCover + seri kartları.
    const marka = await markaSayfasiIcerigi(slug, lang, MARKA_YUKLEYICILERI, LISTE_YUKLEYICILERI.kategoriAgaci)
    if (marka === null) notFound()
    return (
      <SayfaKabi tur={cozum.tur}>
        <MarkaSayfasiGovdesi dil={lang} sayfa={marka} />
      </SayfaKabi>
    )
  }
  const grup = AGACLI_SAYFA[cozum.tur] ? await grupSayfaVerisi(lang, slug, cozum.adres) : null
  if (grup !== null) {
    return <GrupGovdesi dil={lang} veri={grup} />
  }
  // Ürün türü (alt kategori) kendi gövdesini çizer (URN-220): ürün türü değilse `null`, genel gövdeye düşülür.
  const turGovdesi = await turGovdesiVarsa({ dil: lang, slug, adres: cozum.adres, ad: cozum.ad, tur: cozum.tur })
  if (turGovdesi !== null) return turGovdesi
  // Seri kendi gövdesini çizer (URN-221): seri değilse `null`, genel gövdeye düşülür.
  const seriGovdesi = await seriGovdesiVarsa({ dil: lang, slug, adres: cozum.adres, tur: cozum.tur })
  if (seriGovdesi !== null) {
    return seriGovdesi
  }
  // Seri ailesi (üst aile, en az iki seri) kendi gövdesini çizer (URN-312): aile değilse ya da tek serili ise `null`, genel gövdeye düşülür.
  const aileGovdesi = await aileGovdesiVarsa({ dil: lang, slug, adres: cozum.adres, tur: cozum.tur })
  if (aileGovdesi !== null) return aileGovdesi
  // Model (ürün) sayfası kendi gövdesini çizer (URN-226/227): model değilse `null`, genel gövdeye düşülür.
  const model = await modelGovdesiVarsa({ dil: lang, slug, tur: cozum.tur })
  if (model !== null) return model
  // Uygulama alanı (bina türü ve mekân) kendi gövdesini çizer (URN-233/234): tür uygulama değilse `null`, genel gövdeye düşülür.
  const uygulama = await uygulamaGovdesiVarsa({ dil: lang, adres: cozum.adres, tur: cozum.tur })
  if (uygulama !== null) return uygulama
  const s = sozluk(lang)
  const etiket = s[TUR_ETIKETI[cozum.tur]]
  // Liste içeriği (URN-189 D1 + D2, OPS-754): kategori → alt kategoriler + seriler, üst aile → seriler, seri → modeller.
  const icerik = await listeIcerigi(cozum.tur, slug, lang, LISTE_YUKLEYICILERI)
  const metin = kartMetniDilden(lang)
  const agac = AGACLI_SAYFA[cozum.tur] ? await agacVerisi(lang, cozum.adres) : null
  return (
    <SayfaKabi tur={cozum.tur}>
      <KategoriAgacli dil={lang} veri={agac}>
      {/* Kapak (PageCover) sonraki dilimde; o zamana kadar kapaksız başlık bileşeni (tek h1, kabla aynı hiza). */}
      <PageTitle
        baslik={
          <>
            {/* Kategori H1'i prototipteki gibi yalnız addır (URN-219/220 fark 14, 20): bayrak tur.ts'te. */}
            {ETIKETLI_BASLIK[cozum.tur] ? <span>{etiket} </span> : null}
            <span>{cozum.ad}</span>
          </>
        }
      />
      <KategoriIzgarasi kartlar={icerik.altKategoriler} baslik={s[BASLIK_ANAHTARLARI.altKategoriler]} dil={lang} metin={metin} />
      <SeriIzgarasi kartlar={icerik.seriler} baslik={s[BASLIK_ANAHTARLARI.seriler]} dil={lang} metin={metin} />
      <ModelListesi modeller={icerik.modeller} baslik={s[BASLIK_ANAHTARLARI.modeller]} />
      </KategoriAgacli>
    </SayfaKabi>
  )
}
