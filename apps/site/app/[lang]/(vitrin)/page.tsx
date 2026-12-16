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
import { MarkaIzgarasi, NasilTeklif, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from './_bilesen/anasayfa-bolumleri'
import { UrunSeridi } from './_bilesen/urun-seridi'

/**
 * Vitrin ana sayfası (URN-212, ilk dilim: D1 + D2). Prototip: `AnaSayfa.dc.html`, Amazon düzeni (tek geçerli düzen). Sırası
 * prototipteki `order` kurallarından: Nasıl teklif alınır → Markalar → ana kategori ürün şeritleri (en çok 3, ilk ziyaret:
 * son şeritte "Tüm ürün ağacı →"). Açılış marka animasyonu (`AcilisEkrani`, prototip satır 58-96) sunucu bileşeninde bir kez bağlanır:
 * sunucuda hiçbir şey çizilmez, katman yalnız istemcide ve oturumda bir kez gelir. Telefon kipi (`data-olcu`, `OlcuBaglam`) KABUKTAN
 * gelir (`OlcuKoku`); sayfa kendi sağlayıcısını kurmaz. Bu dilimde YOK: kimlik bandı (`WelcomeGuide`), Bilgi Merkezi, son baktıklarınız.
 * Cetvel: rendering-cache-standard.md §1 (statik + ISR; tazeleme yükleyicilerin etiketleri, `revalidate` 24 saatlik yedek).
 * Statik: çerez, başlık ve `searchParams` okunmaz. Fiyat görünmez (`FIYAT_YUZEYLERI['ana-sayfa']` = false).
 */
export const revalidate = 86400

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
  const yerel = lang === 'tr' ? 'tr-TR' : 'en-US'
  // Adresler rota tablosundan (kural 7). Sayfası olmayan hedefe bağlantı verilmez; "#" yer tutucu yazılmaz.
  const markalarKoku = rotaAdresi('kok', 'markalar', lang)
  const urunlerKoku = rotaAdresi('kok', 'urunler', lang)

  return (
    <>
      <AcilisEkrani {...acilisMetniDilden(lang)} />
      <main id="icerik" data-tur="anasayfa" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
        {/* Kimlik bandı (WelcomeGuide, görünür h1) bu dilimde yok; sayfanın tek h1'i ekran okuyucu içindir. Kimlik bandı gelince kalkar. */}
        <h1 className="sr-only">{metin.baslik}</h1>
        <NasilTeklif baslik={metin.nasil} adimlar={metin.adimlar} />
        <MarkaIzgarasi
          baslik={metin.markalar}
          tumu={markalarKoku === null ? undefined : { metin: metin.markaTumu.metin, href: markalarKoku, aria: metin.markaTumu.aria }}
          karolar={veri.markalar}
        />
        {veri.seritler.map((serit, i) => (
          <UrunSeridi
            key={serit.id}
            id={serit.id}
            ilk={i === 0}
            baslik={serit.ad}
            tumu={serit.href === undefined ? undefined : { metin: metin.tumu, href: serit.href, aria: metin.tumuAria(serit.ad) }}
            devam={i === veri.seritler.length - 1 && urunlerKoku !== null ? { ad: metin.agac, href: urunlerKoku } : undefined}
            kartlar={serit.kartlar}
            metin={kartMetni}
            oklar={{ onceki: metin.onceki, sonraki: metin.sonraki }}
            yerel={yerel}
          />
        ))}
      </main>
    </>
  )
}
