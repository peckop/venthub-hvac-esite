/// <reference types="next/image-types/global" />
import { notFound } from 'next/navigation'
import { AcilisEkrani } from '@/components/ds/acilis/AcilisEkrani'
import { acilisMetniDilden } from '@/components/kabuk/dilden-metin'
import { dilMi, type Dil } from '@/lib/dil'
import { anaSayfaMetni, urunKartiMetniDilden } from '@/lib/katalog/sayfa/anasayfa-metin'
import { BOS_ANA_SAYFA, anaSayfaVerisi, type AnaSayfaVerisi } from '@/lib/katalog/sayfa/anasayfa-yukle'
import { ANASAYFA_YUKLEYICILERI } from '@/lib/katalog/sayfa/anasayfa-yukleyiciler'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { KATALOG_HAZIRLIGI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { MarkaIzgarasi, NasilTeklif, SayfaKabi } from './_bilesen/anasayfa-bolumleri'
import { kisaYollar } from './_bilesen/kisa-yollar'
import { MahalSecici } from './_bilesen/mahal-secici'
import { RehberBolumu } from './_bilesen/rehber-bolumu'
import { UrunSeridi } from './_bilesen/urun-seridi'
import kapakDosyasi from './_gorsel/kapak-genel.webp'

/**
 * Vitrin ana sayfası (URN-212: D1 + D2 + D3). Prototip: `AnaSayfa.dc.html`, Amazon düzeni (tek geçerli düzen). Genel sırası
 * prototipteki `order` kurallarından: kapak (`WelcomeGuide`, mekân sekmeleri) → Nasıl teklif alınır → Markalar → ana kategori ürün şeritleri
 * (en çok 3, ilk ziyaret: son şeritte "Tüm ürün ağacı →"). Mekân (mahal) seçilince (`?mekan=` ya da son seçim, tarayıcıda; bkz.
 * `_bilesen/mahal-secici.tsx`) kapak mahale döner, mahalin bölüm şeritleri üste gelir ve Genel'in ürün şeritleri gizlenir. Sunucu çıktısı
 * HER ZAMAN Genel'dir: sayfa statik kalır. Açılış marka animasyonu (`AcilisEkrani`, prototip satır 58-96) sunucu bileşeninde bir kez bağlanır:
 * sunucuda hiçbir şey çizilmez, katman yalnız istemcide ve oturumda bir kez gelir. Telefon kipi (`data-olcu`, `OlcuBaglam`) KABUKTAN
 * gelir (`OlcuKoku`); sayfa kendi sağlayıcısını kurmaz. En altta Bilgi Merkezi (D4, iki düzende de son bölüm). Bu dilimde YOK: son baktıklarınız.
 * Cetvel: rendering-cache-standard.md §1 (statik + ISR; tazeleme yükleyicilerin etiketleri, `revalidate` 24 saatlik yedek).
 * Statik: çerez, başlık ve `searchParams` okunmaz. Fiyat görünmez (`FIYAT_YUZEYLERI['ana-sayfa']` = false).
 */
export const revalidate = 86400

/** Dil dışındaki adres (`/x.png` gibi) statik 404; ilk istekte üretilip önbelleğe yazılmaz (URN-248). */
export const dynamicParams = false

/** Genel kapak görseli: prototipin sahne verisindeki ilk ürün fotoğrafı (assets/sahne/grup-fan.png, WebP). Test ortamında içe aktarma düz metindir. */
const KAPAK_GORSELI = typeof kapakDosyasi === 'string' ? kapakDosyasi : kapakDosyasi.src

/**
 * Derleme anında katalog okunamıyorsa (ortam yok ya da CI'nin sahte adresi: okuma 'fetch failed' ile düşer) sayfa katalogsuz
 * üretilir; hata yutulmaz ama derleme düşmez (`katalogHazirMi`, `[bolum]` sayfasıyla aynı kapı). ÇALIŞMA zamanında kapı yoktur:
 * ISR yenilemesi okuyamazsa hata yükselir ve Next son iyi sayfayı sunmaya devam eder.
 */
async function katalogVerisi(dil: Dil): Promise<AnaSayfaVerisi> {
  const derleme = process.env.NEXT_PHASE === 'phase-production-build'
  if (derleme && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return BOS_ANA_SAYFA
  return anaSayfaVerisi(dil, ANASAYFA_YUKLEYICILERI)
}

export default async function AnaSayfa({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const metin = anaSayfaMetni(lang)
  const veri = await katalogVerisi(lang)
  const kartMetni = urunKartiMetniDilden(lang)
  const oklar = { onceki: metin.onceki, sonraki: metin.sonraki }
  const yerel = lang === 'tr' ? 'tr-TR' : 'en-US'
  // Adresler rota tablosundan (kural 7). Sayfası olmayan hedefe bağlantı verilmez; "#" yer tutucu yazılmaz.
  const markalarKoku = rotaAdresi('kok', 'markalar', lang)
  const urunlerKoku = rotaAdresi('kok', 'urunler', lang)
  const bilgiKoku = rotaAdresi('kok', 'bilgi-merkezi', lang)
  const rehberler = veri.rehberler.map(({ raf, ...kart }) => ({ ...kart, tur: metin.rafAdi(raf) }))

  return (
    <>
      <AcilisEkrani {...acilisMetniDilden(lang)} />
      <SayfaKabi>
        {/* Kapak (sayfanın tek h1'i, `WelcomeGuide`) ve mahal seçimi istemci ucudur; bölümler sunucuda hazırlanıp ona verilir, seçime göre yer değiştirir. */}
        <MahalSecici
          veri={veri.mahal}
          metin={{ ...metin.mahal, baslik: metin.baslik, alt: metin.kimlikAlt(veri.markalar.length, veri.modelSayisi, yerel), gorsel: KAPAK_GORSELI }}
          kartMetni={kartMetni}
          oklar={oklar}
          yerel={yerel}
          kisaYollar={kisaYollar(lang, metin.kisaYollar)}
          nasil={<NasilTeklif baslik={metin.nasil} adimlar={metin.adimlar} />}
          markalar={
            <MarkaIzgarasi
              baslik={metin.markalar}
              tumu={markalarKoku === null ? undefined : { metin: metin.markaTumu.metin, href: markalarKoku, aria: metin.markaTumu.aria }}
              karolar={veri.markalar}
            />
          }
          genel={veri.seritler.map((serit, i) => (
            <UrunSeridi
              key={serit.id}
              id={serit.id}
              ilk={i === 0}
              baslik={serit.ad}
              tumu={serit.href === undefined ? undefined : { metin: metin.tumu, href: serit.href, aria: metin.tumuAria(serit.ad) }}
              devam={i === veri.seritler.length - 1 && urunlerKoku !== null ? { ad: metin.agac, href: urunlerKoku } : undefined}
              kartlar={serit.kartlar}
              metin={kartMetni}
              oklar={oklar}
              yerel={yerel}
            />
          ))}
        />
        <RehberBolumu
          baslik={metin.rehber.baslik}
          tumu={bilgiKoku === null ? undefined : { ...metin.rehber.tumu, href: bilgiKoku }}
          rehberler={rehberler}
          oklar={oklar}
          dil={lang === 'tr' ? 'TR' : 'EN'}
        />
      </SayfaKabi>
    </>
  )
}
