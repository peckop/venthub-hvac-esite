/// <reference types="next/image-types/global" />
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AcilisEkrani } from '@/components/ds/acilis/AcilisEkrani'
import { acilisMetniDilden } from '@/components/kabuk/dilden-metin'
import { dilMi, type Dil, dilParams } from '@/lib/dil'
import { kokAdresi } from '@/lib/katalog/sayfa/anasayfa-adres'
import { dilAlternatifleriKur } from '@/lib/katalog/sayfa/dil-alternatifleri'
import { anaSayfaMetni, urunKartiMetniDilden } from '@/lib/katalog/sayfa/anasayfa-metin'
import { BOS_ANA_SAYFA, anaSayfaVerisi, type AnaSayfaVerisi } from '@/lib/katalog/sayfa/anasayfa-yukle'
import { ANASAYFA_YUKLEYICILERI } from '@/lib/katalog/sayfa/anasayfa-yukleyiciler'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { KATALOG_HAZIRLIGI } from '@/lib/katalog/sayfa/yukleyiciler'
import { sahteOrtamBayragiVarMi } from '@/lib/supabase/derleme-asamasi'
import { MarkaIzgarasi, NasilTeklif, SayfaKabi } from './_bilesen/anasayfa-bolumleri'
import { kisaYollar } from './_bilesen/kisa-yollar'
import { MahalSecici } from './_bilesen/mahal-secici'
import { RehberBolumu } from './_bilesen/rehber-bolumu'
import kapakDosyasi from './_gorsel/kapak-genel.webp'

/**
 * Vitrin ana sayfası (URN-212: D1 + D2 + D3). Prototip: `AnaSayfa.dc.html`, Amazon düzeni (tek geçerli düzen). Genel sırası
 * prototipteki `order` kurallarından: kapak (`WelcomeGuide`, mekân sekmeleri) → Nasıl teklif alınır → Markalar → ana kategori ürün şeritleri
 * (en çok 3, ilk gelen ziyaretçide son şeritte "Tüm ürün ağacı →"; tekrar gelende kapağın üstünde "Son baktıklarınız", son bakılan grup şeridi başta, ağaç bağlantısı yok). Mekân (mahal) seçilince (`?mekan=` ya da son seçim, tarayıcıda; bkz.
 * `_bilesen/mahal-secici.tsx`) kapak mahale döner, mahalin bölüm şeritleri üste gelir ve Genel'in ürün şeritleri gizlenir. Sunucu çıktısı
 * HER ZAMAN Genel'dir: sayfa statik kalır. Açılış marka animasyonu (`AcilisEkrani`, prototip satır 58-96) sunucu bileşeninde bir kez bağlanır:
 * sunucuda hiçbir şey çizilmez, katman yalnız istemcide ve oturumda bir kez gelir. Telefon kipi (`data-olcu`, `OlcuBaglam`) KABUKTAN
 * gelir (`OlcuKoku`); sayfa kendi sağlayıcısını kurmaz. En altta Bilgi Merkezi (D4, iki düzende de son bölüm). İlk/tekrar gelen kararı ve "Son baktıklarınız" tarayıcı kaydındandır (URN-262; sunucuya kişisel veri gitmez).
 * Cetvel: rendering-cache-standard.md §1 (statik + ISR; tazeleme yükleyicilerin etiketleri, `revalidate` 24 saatlik yedek).
 * Statik: çerez, başlık ve `searchParams` okunmaz. Fiyat görünmez (`FIYAT_YUZEYLERI['ana-sayfa']` = false).
 */
export const revalidate = 86400

/*
 * `dynamicParams = false` BURADA YOK (ALT-375): telefon varyantı parçası (`trm`, `enm`) kök düzenin `generateStaticParams` listesinde
 * değil (tr, en); `false` iken proxy'nin içeride yazdığı `/trm` 404 olurdu (CI e2e'de ölçüldü: telefon /tr 404). Telefon varyantı ilk
 * istekte üretilip önbelleğe yazılır (ISR). Dil dışındaki adres (`/x.png`) kök düzende `notFound()` ile 404 alır (önbelleğe girmez, URN-248).
 */

/** Genel kapak görseli: prototipin sahne verisindeki ilk ürün fotoğrafı (assets/sahne/grup-fan.png, WebP). Test ortamında içe aktarma düz metindir. */
const KAPAK_GORSELI = typeof kapakDosyasi === 'string' ? kapakDosyasi : kapakDosyasi.src
const KAPAK_OLCU = typeof kapakDosyasi === 'string' ? undefined : { g: kapakDosyasi.width, y: kapakDosyasi.height }

/**
 * Derleme anında katalog okunamıyorsa (ortam yok ya da CI'nin sahte adresi: okuma 'fetch failed' ile düşer) sayfa katalogsuz
 * üretilir; hata yutulmaz ama derleme düşmez (`katalogHazirMi`, `[bolum]` sayfasıyla aynı kapı). ÇALIŞMA zamanında kapı yoktur:
 * ISR yenilemesi okuyamazsa hata yükselir ve Next son iyi sayfayı sunmaya devam eder.
 */
async function katalogVerisi(dil: Dil): Promise<AnaSayfaVerisi> {
  const derleme = process.env.NEXT_PHASE === 'phase-production-build'
  // ALT-375: telefon varyantı (`/trm`) derlemede üretilmez, İLK İSTEKTE çizilir. CI'ın tarayıcı işi sahte adresle başlattığı sunucuda bu okuma ağa gidip düşerdi
  // (telefon /tr 500); menüdeki aynı kapı (URN-254, `E2E_SAHTE_SUPABASE=1` + loopback adres) burada da geçerlidir, canlıda etkisizdir.
  if ((derleme || sahteOrtamBayragiVarMi()) && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return BOS_ANA_SAYFA
  return anaSayfaVerisi(dil, ANASAYFA_YUKLEYICILERI)
}

/**
 * Sekme başlığı (URN-250, prototip): "Havalandırmada doğru model, tek seferde teklif. | VentHub". Metin kapağın h1'iyle aynı sözlük
 * anahtarından (`ds.kimlik-baslik`); "| VentHub" kök düzenin şablonundan gelir. Sayfa statik kalır (başlık yalnız dile bağlı).
 */
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  // URN-356: ana sayfa dizine açık; kendi canonical'ı ve tr/en/x-default hreflang (adres tablosuz kök: `/tr`, `/en`; tam adres `metadataBase`).
  return { title: anaSayfaMetni(lang).baslik, alternates: dilAlternatifleriKur((dil) => `/${dil}`, lang) }
}

export default async function AnaSayfa({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const metin = anaSayfaMetni(lang)
  const veri = await katalogVerisi(lang)
  const kartMetni = urunKartiMetniDilden(lang)
  const oklar = { onceki: metin.onceki, sonraki: metin.sonraki }
  // Sayı yereli prototip gibi (`AnaSayfa.dc.html`: `DIL === 'EN' ? 'en-GB' : 'tr-TR'`, URN-262 AN-7).
  const yerel = lang === 'tr' ? 'tr-TR' : 'en-GB'
  // Adresler rota modülünden (kural 7). Bölüm kökleri her zaman bir adres verir (URN-262 AN-63/74: "Tüm markalar →" ve "Tüm rehberler →" hedefi
  // çözülmediği için düşmez; sayfa önizlemede yoksa 404 kabul). "#" yer tutucu yazılmaz.
  const markalarKoku = kokAdresi('markalar', lang)
  const urunlerKoku = kokAdresi('urunler', lang)
  const bilgiKoku = kokAdresi('bilgi-merkezi', lang)
  const rehberler = veri.rehberler.map(({ raf, ...kart }) => ({ ...kart, tur: metin.rafAdi(raf) }))

  return (
    <>
      <AcilisEkrani {...acilisMetniDilden(lang, veri.kontrolGrubuAdi)} />
      <SayfaKabi>
        {/* Kapak (sayfanın tek h1'i, `WelcomeGuide`) ve mahal seçimi istemci ucudur; bölümler sunucuda hazırlanıp ona verilir, seçime göre yer değiştirir. */}
        <MahalSecici
          veri={veri.mahal}
          metin={{
            ...metin.mahal,
            baslik: metin.baslik,
            alt: metin.kimlikAlt(veri.markalar.length, veri.modelSayisi, yerel),
            gorsel: KAPAK_GORSELI,
            ...(KAPAK_OLCU === undefined ? {} : { gorselOlcu: KAPAK_OLCU }),
            agac: metin.agac,
            sonBaktiklariniz: metin.son.baslik,
            sonAlt: metin.son.alt,
            temizle: metin.son.temizle,
          }}
          kartMetni={kartMetni}
          oklar={oklar}
          yerel={yerel}
          dil={lang}
          kisaYollar={kisaYollar(lang, metin.kisaYollar)}
          nasil={<NasilTeklif baslik={metin.nasil} adimlar={metin.adimlar} />}
          markalar={<MarkaIzgarasi baslik={metin.markalar} tumu={{ metin: metin.markaTumu.metin, href: markalarKoku, aria: metin.markaTumu.aria }} karolar={veri.markalar} />}
          genel={veri.seritler}
          sonSeritKartli={veri.sonSeritKartli}
          agacHref={urunlerKoku}
          seriGrubu={veri.seriGrubu}
        />
        <RehberBolumu
          baslik={metin.rehber.baslik}
          tumu={{ ...metin.rehber.tumu, href: bilgiKoku }}
          rehberler={rehberler}
          oklar={oklar}
          dil={lang === 'tr' ? 'TR' : 'EN'}
        />
      </SayfaKabi>
    </>
  )
}
