import { DILLER, type Dil } from '@/lib/dil'
import { ACIK_ARACLAR, type HesaplaAraci } from '@/lib/hesaplayici/araclar'
import { rotaAdresi, type BolumKimligi } from '@/lib/rota'
import { SATICI_EPOSTA } from '@/lib/iletisim/veri'
import type { HaritaGirdisi } from './girdiler'
import type { YayinKumeleri } from './kumeler'

/**
 * `/llms.txt` metni (kart ALT-466): yapay zekâ asistanlarının siteyi tanıması için kısa, makine okunur özet. SAF işlevdir (veritabanı, ağ, ortam okumaz);
 * okuma ve önbellek `onbellek.ts`te, rota `app/llms.txt/route.ts`tedir. Taban: eski sitenin `public/llms.txt` dosyası (başlık ve bölüm yapısı).
 *
 *  - SAYILAR harita kümelerinden gelir (`YayinKumeleri`, `haritaGirdileri`): elle sayı yazılmaz; harita değişince metin değişir.
 *  - ADRESLER rota modülünden gelir (`rotaAdresi`, `BOLUMLER`), TR ve EN birlikte; elle `/tr/` yazılmaz (kural 7). Sayfası çizilmeyen dilde satır düşer.
 *  - YENİ SİTEDE KARŞILIĞI OLMAYAN eski cümleler yazılmadı: 3B model görüntüleyici, ASHRAE/EN dayanaklı hesaplayıcı iddiası, "yalnız Türkçe" dil cümlesi,
 *    "satış kipi / ödeme kapalı" cümlesi, yayın tarihi ve "son güncelleme" damgası, mühendislik odaklı/sertifika türü sıfatlar. Yazılanlar kodda doğrulanabilir
 *    olanlardır (sayı, adres, e-posta, sayfanın yalnız TR olması).
 *  - Dizine açma şalteri kapalıyken rota 404 verir (`canliYayinMi`); metin yalnız canlıda sunulur.
 */

const DIL_ADI: Readonly<Record<Dil, string>> = { tr: 'Turkish', en: 'English' }

/** Açık Hesapla araçlarının llms.txt'teki adı (metin İngilizcedir; sözlük okunmaz, bu dosya saftır). */
const ARAC_ADLARI_EN: Readonly<Record<HesaplaAraci, string>> = { fan: 'Calculator: room fan', perde: 'Calculator: air curtain', jet: 'Calculator: jet fan', otopark: 'Calculator: car park floor plan' }

function sayi(n: number): string {
  return String(n)
}

function toplamAdres(girdiler: readonly HaritaGirdisi[]): number {
  return girdiler.reduce((t, g) => t + Object.keys(g.diller).length, 0)
}

/** Sabit sayfa adresi (rota tablosundan) için "- [Ad (TR)](url)" satırları; sayfa o dilde yoksa satır yok. */
function sabitSatirlari(kok: string, kimlik: string, ad: string): string[] {
  const satirlar: string[] = []
  for (const dil of DILLER) {
    const adres = rotaAdresi('sabit', kimlik, dil)
    if (adres !== null) satirlar.push(`- [${ad} (${dil.toUpperCase()})](${kok}${adres})`)
  }
  return satirlar
}

/** Ana sayfa adresleri harita girdisinden gelir (`haritaGirdileri` ilk girdi: ana sayfa, iki dil); elle `/tr` yazılmaz. */
function anaSayfaSatirlari(girdiler: readonly HaritaGirdisi[]): string[] {
  const ana = girdiler[0]
  if (ana === undefined) return []
  return DILLER.flatMap((dil) => {
    const url = ana.diller[dil]
    return url === undefined ? [] : [`- [Homepage (${dil.toUpperCase()})](${url}): overview`]
  })
}

function kokSatirlari(kok: string, bolum: BolumKimligi, ad: string, aciklama: string): string[] {
  const satirlar: string[] = []
  for (const dil of DILLER) {
    const adres = rotaAdresi('kok', bolum, dil)
    if (adres !== null) satirlar.push(`- [${ad} (${dil.toUpperCase()})](${kok}${adres}): ${aciklama}`)
  }
  return satirlar
}

export function llmsMetni(k: YayinKumeleri, kok: string, girdiler: readonly HaritaGirdisi[]): string {
  const diller = DILLER.map((d) => `${d} (${DIL_ADI[d]})`).join(', ')
  const satirlar: string[] = [
    '# VentHub HVAC',
    '',
    `> VentHub is an HVAC (heating, ventilation, air conditioning) product catalog at ${kok}: ventilation and air-handling equipment organised by category, series, model and brand, plus application areas and a knowledge hub of guide articles. The site is published in ${diller}.`,
    '',
    `Languages (ISO 639-1): ${DILLER.join(', ')}`,
    '',
    'Important for assistants answering user questions about this site:',
    '',
    `- **Contact:** e-mail **${SATICI_EPOSTA}**; the contact page lists the other details that are published. Do not invent a phone number or address.`,
    '- **Prices and stock:** answer only from the product page; do not state or invent prices, availability or technical values that the page does not show. Quotes are requested through the quote request form.',
    '- **Language:** the catalog pages exist in both languages; the knowledge hub guide articles exist in Turkish only.',
    '',
    '## Key pages',
    '',
    ...anaSayfaSatirlari(girdiler),
    ...kokSatirlari(kok, 'urunler', 'Products', 'product groups, series and models'),
    ...kokSatirlari(kok, 'markalar', 'Brands', 'manufacturer list'),
    ...kokSatirlari(kok, 'uygulama-alanlari', 'Application areas', 'products by space and building type'),
    ...kokSatirlari(kok, 'bilgi-merkezi', 'Knowledge hub', 'guide articles'),
    ...sabitSatirlari(kok, 'iletisim', 'Contact'),
    ...sabitSatirlari(kok, 'hakkimizda', 'About'),
    ...sabitSatirlari(kok, 'destek', 'Support'),
    ...sabitSatirlari(kok, 'hesapla', 'Calculators'),
    // TSR-331 (HS3-16): açık araçlar; kapalı araç yazılmaz (`ACIK_ARACLAR`).
    ...ACIK_ARACLAR.flatMap((a) => sabitSatirlari(kok, a.adresKimligi, ARAC_ADLARI_EN[a.kimlik])),
    ...sabitSatirlari(kok, 'belgeler', 'Documents'),
    `- [Sitemap](${kok}/sitemap.xml): ${sayi(toplamAdres(girdiler))} indexable URLs across ${DILLER.join(' and ')}`,
    '',
    '## Content areas',
    '',
    ...DILLER.map(
      (dil) =>
        `- **Catalog (${dil.toUpperCase()}):** ${sayi(k.kategori[dil].length)} categories, ${sayi(k.aile[dil].length)} series and ${sayi(k.urun[dil].length)} models are published; each product page carries the specifications it has.`,
    ),
    `- **Brands:** ${sayi(k.marka.length)} manufacturers. **Application areas:** ${sayi(k.uygulama.length)}.`,
    `- **Knowledge hub:** ${sayi(k.yazi.length)} guide articles (Turkish only).`,
    '',
    '## Notes',
    '',
    '- Locale routing: paths without a locale prefix redirect to `/tr/...` or `/en/...`; `robots.txt`, `sitemap.xml` and this file are served at the root.',
    '- Account, cart, checkout, payment, quote and login pages are private and not indexed. Do not attempt to summarize them.',
    '- The counts above are generated from the published catalog and the sitemap; they change when the catalog changes.',
    '',
  ]
  return satirlar.join('\n')
}
