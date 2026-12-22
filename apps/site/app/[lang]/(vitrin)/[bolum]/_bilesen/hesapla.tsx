import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { HESAPLA_YUKLEYICILERI } from '@/lib/katalog/sayfa/hesapla-yukleyiciler'
import { hesaplaUrunleri } from '@/lib/katalog/sayfa/hesapla-urunler'
import { KATALOG_HAZIRLIGI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { HesaplaGovdesi } from './hesapla-govdesi'
import { HESAPLA_ANAHTARLARI } from './hesapla-ortak'

/**
 * Hesapla (URN-206, TSR-166): `/tr/hesapla`, `/en/calculate`. SUNUCU bileşeni; statik/ISR (çerez, başlık ve `searchParams` okunmaz). Hesap kartları
 * `HesaplaGovdesi`'nin istemci ucudur ve `useSearchParams` kullanmaz: "Bu debiyle ürün bul" ve "Uygun fanları göster" adresine `ihtD`/`ihtP`
 * yazar, o sorguyu okumak hedef sayfaların işidir (HS-143: ürünler kökü ve ürün grubu şu an okumaz; sorgu etkisizdir). Dört kart: Hava debisi,
 * Basınç kaybı, Hava perdesi, Jet fan; HRV hesaplayıcısı yoktur (OPS-701). Metin yalnız çizilen anahtarlar (`HESAPLA_ANAHTARLARI`) sözlükten süzülerek gider;
 * sözlük modülü istemci kapanışına girmez (INV-YENI-SITE-SOZLUK-3).
 *
 * Öneri kartlarının model adı, fotoğrafı ve adresi, üretici verisindeki 45 SKU için okunur (`hesaplaUrunleri`, önbellekli yükleyiciler, yeni sorgu yok).
 * Derleme anında katalog okunamıyorsa sayfa katalogsuz üretilir (SKU ad yerine yazılır, fotoğraf ve bağlantı çizilmez; ana sayfayla aynı kapı);
 * çalışma zamanında okuma hatası yükselir ve Next son iyi sayfayı sunar.
 *
 * "Sırada ne var" bandında teklif listesine git eylemi YOKTUR: sayı tarayıcıdaki liste deposundandır (HS-101, HS-146) ve statik sayfa bunu bilemez.
 */

const SERIT_ANAHTARLARI = ['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n'] as const

/** Sözlükteki sondaki ok düşer: oku kart kendisi çizer. */
const okSuz = (ad: string): string => ad.replace(/\s*→\s*$/, '')

/** Üretici verisindeki her model (8 perde + 37 jet fan), SKU tekil. */
const HESAP_SKULARI: readonly string[] = [...new Set([...(HESAP_VERISI.perde?.model ?? []), ...(HESAP_VERISI.jet?.model ?? [])].map((m) => m.sku))]

async function urunBilgileri(dil: Dil) {
  const derleme = process.env.NEXT_PHASE === 'phase-production-build'
  if (derleme && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return {}
  return hesaplaUrunleri(dil, HESAP_SKULARI, HESAPLA_YUKLEYICILERI)
}

export async function hesaplaGovdesi(dil: Dil) {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of HESAPLA_ANAHTARLARI) {
    const deger = s[anahtar]
    if (deger !== undefined) metin[anahtar] = deger
  }
  const serit: Record<string, string> = {}
  for (const anahtar of SERIT_ANAHTARLARI) serit[anahtar] = s[anahtar] ?? ''
  const urunler = await urunBilgileri(dil)
  // Adresler rota tablosundan (kural 7); tablo çözmezse yedek yalnız burada (kaynak bekçisi `lib/katalog/sayfa` içinde elle adres istemez).
  const anasayfa = `/${dil}`
  const urunlerKoku = rotaAdresi('kok', 'urunler', dil) ?? anasayfa
  const fanGrubu = rotaAdresi('kategori', 'ticari-fan', dil) ?? urunlerKoku
  const teklifFormu = rotaAdresi('sabit', 'teklif-iste', dil) ?? anasayfa
  return (
    <HesaplaGovdesi
      dil={dil === 'en' ? 'EN' : 'TR'}
      anasayfaHref={anasayfa}
      metin={metin}
      serit={serit}
      urunler={urunler}
      urunlerHref={urunlerKoku}
      fanHref={fanGrubu}
      teklifHref={teklifFormu}
      veri={HESAP_VERISI}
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
