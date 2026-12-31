// Stil dosyaları sunucu girişinden alınır: istemci dosyası CSS içe alırsa sözlük sızma kapısı (INV-YENI-SITE-SOZLUK-3) yolu çözemez.
import './hesapla-arac.css'
import './hesapla-sahne.css'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { SEKME_SIRASI, aracKaydi, type FormAraci, type HesaplaAraci } from '@/lib/hesaplayici/araclar'
import { satirlariZenginlestir, urunKartBilgileri } from '@/lib/hesaplayici/fan-urun-bilgi'
import { fanUrunBilgisiYukle, fanVeriSetiYukle } from '@/lib/hesaplayici/fan-veri-yukle'
import { secHesapla } from '@/lib/hesaplayici/hesapla-sec'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { HESAPLA_YUKLEYICILERI } from '@/lib/katalog/sayfa/hesapla-yukleyiciler'
import { KATALOG_HAZIRLIGI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { BAS, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi } from './hesapla-govdesi'
import type { OneriYaniti } from './hesapla-oneri'
import { haMetinSuz, seritMetni, type HesaplaUrun } from './hesapla-ortak'

/**
 * Hesapla araç sayfaları (URN-206, TSR-166, TSR-311, TSR-331): `/tr/hesapla/oda-icin-fan` vb. (giriş ekranı `hesapla-giris.tsx`). SUNUCU bileşeni; statik/ISR (çerez, başlık ve `searchParams` okunmaz). Tek araç
 * (fan, hava perdesi, jet fan; sekmeli, canlı kesitli) `HesaplaGovdesi`'nin istemci ucudur ve `useSearchParams` kullanmaz: adres parametrelerini ilk
 * yüklemede `window.location.search`'ten okur (şartname HS2-12). Fan önerisi `/api/hesapla-sec` ucundan gelir (1.238 modelin listesi tarayıcıya gitmez);
 * varsayılan girdi için sunucu aynı hesabı burada yapar ve ilk HTML'e koyar (HS2-5). HRV hesaplayıcısı yoktur (OPS-701). Metin yalnız çizilen anahtarlar
 * (`HESAPLA_ANAHTARLARI`, `ha.*`) sözlükten süzülerek gider; sözlük modülü istemci kapanışına girmez (INV-YENI-SITE-SOZLUK-3).
 *
 * Perde ve jet fan önerilerinin model adı, fotoğrafı ve adresi, üretici verisindeki 45 SKU için okunur (`hesaplaUrunleri`, önbellekli yükleyiciler, yeni
 * sorgu yok). Derleme anında katalog okunamıyorsa sayfa katalogsuz üretilir (SKU ad yerine yazılır, fotoğraf ve bağlantı çizilmez; ilk fan önerisi de yoktur,
 * istemci uçtan ister); çalışma zamanında ürün okuma hatası yükselir ve Next son iyi sayfayı sunar, ilk öneri okuması düşerse öneri istemciden gelir.
 *
 * "Sırada ne var" bandında teklif listesine git eylemi YOKTUR: sayı tarayıcıdaki liste deposundandır (HS-101, HS-146) ve statik sayfa bunu bilemez.
 */

/** Sözlükteki sondaki ok düşer: oku kart kendisi çizer. */
const okSuz = (ad: string): string => ad.replace(/\s*→\s*$/, '')

/** Üretici verisindeki her model (8 perde + 37 jet fan), SKU tekil. */
const HESAP_SKULARI: readonly string[] = [...new Set([...(HESAP_VERISI.perde?.model ?? []), ...(HESAP_VERISI.jet?.model ?? [])].map((m) => m.sku))]

const derlemeMi = (): boolean => process.env.NEXT_PHASE === 'phase-production-build'

async function urunBilgileri(dil: Dil) {
  if (derlemeMi() && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return {}
  /* Perde ve jet kartı: ad, foto, adres + marka ve seri (HS2-78). Aynı önbellekli yükleyiciler, SKU başına tek okuma. */
  const tam = await urunKartBilgileri(dil, HESAP_SKULARI, HESAPLA_YUKLEYICILERI)
  const sonuc: Record<string, HesaplaUrun> = {}
  for (const [sku, b] of Object.entries(tam)) {
    const u: HesaplaUrun = { ad: b.ad }
    if (b.gorsel !== undefined) u.foto = b.gorsel
    if (b.href !== undefined) u.href = b.href
    if (b.marka !== undefined) u.marka = b.marka
    if (b.seri !== undefined) u.seri = b.seri
    sonuc[sku] = u
  }
  return sonuc
}

/**
 * İlk fan önerisi (HS2-5): varsayılan girdi (oda, kanalla dışarı, 325 m³/h, 130 Pa) için ucun yaptığı hesap. Okuma düşerse null (öneriler istemciden gelir);
 * sahte ya da gömülü veri YOKTUR. Sorgu istemcininkiyle aynı işlevden (`fanSorgusu`) çıkar: istemci aynı anahtarla ağa çıkmadan bu yanıtı kullanır.
 */
async function ilkOneri(dil: Dil): Promise<OneriYaniti | null> {
  try {
    if (derlemeMi() && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return null
    const sorgu = fanSorgusu(BAS, dil)
    if (sorgu === null) return null
    const ham = secHesapla(await fanVeriSetiYukle(dil), sorgu)
    if (ham === null) return null
    // Marka, seri, fotoğraf ve adres ilk HTML'de de gelir (HS2-113); okuma düşerse eksik alanlı sayfa yazılmaz, öneri istemciden istenir.
    const z = await satirlariZenginlestir(ham, dil, fanUrunBilgisiYukle)
    return z.tamam ? { yanit: z.yanit, sorgu } : null
  } catch {
    return null
  }
}

/**
 * Araç sayfası gövdesi (TSR-331, HS3-4): `/tr/hesapla/oda-icin-fan`, `/tr/hesapla/hava-perdesi`, `/tr/hesapla/jet-fan` ve EN eşleri. Araç yoldan gelir (HS3-7);
 * perde ve jet de artık ilk HTML'de kendi varsayılan ekranını taşır. Ürün adı, fotoğraf ve adres yalnız perde ve jet için okunur; ilk fan önerisi yalnız fan için hesaplanır.
 * Sekme, giriş ve yol adresleri rota kaydından (kural 7).
 */
export async function hesaplaAracGovdesi(dil: Dil, arac: FormAraci) {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  // Otopark kat planının metinleri (`ha.ot-*`) bu üç sayfaya inmez.
  const metin = Object.fromEntries(Object.entries(haMetinSuz(s, dil)).filter(([k]) => !k.startsWith('ha.ot-')))
  const [urunler, ilk] = await Promise.all([arac === 'fan' ? Promise.resolve({}) : urunBilgileri(dil), arac === 'fan' ? ilkOneri(dil) : Promise.resolve(null)])
  // Adresler rota tablosundan (kural 7); tablo çözmezse yedek yalnız burada (kaynak bekçisi `lib/katalog/sayfa` içinde elle adres istemez).
  const anasayfa = `/${dil}`
  const urunlerKoku = rotaAdresi('kok', 'urunler', dil) ?? anasayfa
  const teklifFormu = rotaAdresi('sabit', 'teklif-iste', dil) ?? anasayfa
  const girisHref = rotaAdresi('sabit', 'hesapla', dil) ?? anasayfa
  const sekmeler = Object.fromEntries(SEKME_SIRASI.map((k) => [k, rotaAdresi('sabit', aracKaydi(k).adresKimligi, dil) ?? girisHref])) as Record<FormAraci, string>
  return (
    <HesaplaGovdesi
      dil={dil === 'en' ? 'EN' : 'TR'}
      arac={arac}
      sekmeler={sekmeler}
      girisHref={girisHref}
      anasayfaHref={anasayfa}
      metin={metin}
      serit={seritMetni(s)}
      urunler={urunler}
      teklifHref={teklifFormu}
      veri={HESAP_VERISI}
      ilkOneri={ilk}
      sonraki={{
        baslik: s['ss.sirada'] ?? '',
        durum: '',
        basaDon: s['ss.basa-don'] ?? '',
        satirBaslik: '',
        satirlar: [],
        // HS-101/146: liste doluyken "Teklif listesine git (n ürün)"; boşken kart yok (sayı tarayıcıdaki liste deposundan gelir).
        liste: { ad: s['ss.listeye-git'] ?? '', alt: s['ss.alt-teklif'] ?? '', bosGizle: true },
        eylemler: [{ ad: okSuz(s['ss.urunler'] ?? ''), alt: s['ss.alt-urunler'] ?? '', href: urunlerKoku }],
      }}
    />
  )
}

/** Araç sayfasının üst verisi (HS3-15): başlık = araç adı + " hesabı" (`ha.arac-ust-baslik`), açıklama aracın bugünkü giriş cümlesi (`ds.hesapla-alt`). Otopark kat planının kendi başlığı ve açıklaması vardır (HS3-103). */
export function hesaplaAracMetinleri(dil: Dil, arac: HesaplaAraci): { baslik: string; aciklama: string } {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  if (arac === 'otopark') return { baslik: s['ha.ot-baslik'] ?? '', aciklama: s['ha.ot-ust-veri'] ?? '' }
  const ad = s[aracKaydi(arac).ad] ?? ''
  return { baslik: (s['ha.arac-ust-baslik'] ?? '').split('{ad}').join(ad), aciklama: s['ds.hesapla-alt'] ?? '' }
}
