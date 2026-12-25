import type { NextConfig } from 'next'
import { AUTH_SAYFA_BASLIKLARI, AUTH_SAYFA_KAYNAKLARI } from './lib/rota/auth-basliklari'
import { HTML_ONBELLEK_BASLIGI, HTML_ONBELLEK_KAYNAGI, HTML_OZEL_BASLIGI, HTML_OZEL_KAYNAKLARI } from './lib/rota/html-onbellek'
import { bilinmeyenAdresKurallari } from './lib/bilinmeyen-adres'
import { telefonVaryantKurallari } from './lib/mobil-istek'
import { derlemeKimligiHazirla } from './lib/supabase/derleme-kimligi'
import { icYazimKurallari } from './lib/rota/ic-yazim'
import { TEKLIF_ONAY_BASLIKLARI, TEKLIF_ONAY_KAYNAKLARI } from './lib/rota/teklif-basliklari'

/**
 * Yeni site Next yapılandırması (ALT-261, Dalga 0). Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.2, §2.12.
 *
 * Dizine kapalı varsayılan: `VENTHUB_YAYIN=canli` verilmedikçe her yanıt `X-Robots-Tag: noindex, nofollow` taşır.
 * Önizleme ve unutulmuş ortam böylece arama motoruna sızmaz; açmak geçiş günü (G) adımıdır, varsayılanı değiştirmek değil.
 */
const canli = process.env.VENTHUB_YAYIN === 'canli'

// ALT-460 madde 2: `next build` işçileri katalog anlık görüntüsünü tek kez okuyup dosyadan paylaşsın diye derlemeye rastgele kimlik verilir (işçilere miras kalır; `lib/supabase/derleme-kimligi.ts`).
derlemeKimligiHazirla(process.argv, process.env, process.cwd())

/**
 * ALT-375: proxy matcher uzantılı tek parçalı yolları (`/x.png`, `/x.css`) dışlar; `public/` dosyası ya da uygulama yolu olmayan böyle bir istek
 * `app/[lang]` dinamik parçasına `lang=x.png` diye düşer ve 404 yanıtı ISR önbelleğine adres başına kalıcı kayıt olarak girerdi (canlıda ölçüldü).
 * `afterFiles` kuralı dosya sisteminden (public ve uygulama yolları) SONRA, dinamik rotalardan ÖNCE işler: bilinmeyen dosya adı her zaman 404 veren,
 * önbelleğe girmeyen yakalayıcı rotaya (`[...yakala]`) yazılır; durum kodu aynı (404), adres değişmez.
 */
const BILINMEYEN_DOSYA_KURALI = { source: '/:dosya([^/]+\\.[A-Za-z0-9]+)', destination: '/tr/yok/yok/yok' }
/** Dil önekli uzantılı tek parça (`/tr/x.png`, `/trm/x.css`): proxy matcher'ı uzantılı yolları dışladığı için `[bolum]` ISR rotasına düşer ve kalıcı 404 kaydı bırakırdı. */
const BILINMEYEN_DILLI_DOSYA_KURALI = { source: '/:dil(tr|en|trm|enm)/:dosya([^/]+\\.[A-Za-z0-9]+)', destination: '/tr/yok/yok/yok' }

const yapilandirma: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactCompiler: true,
  // URN-313: tek şalter derlemede sunucu paketine sabit yazılır. Seri sayfası ISR; yeniden üretim çalışma anında olur, orada
  // değişken verilmemiştir ve gizlenen boş bölümler canlıda geri gelirdi. Ayrı bayrak yok: değer yukarıdaki `canli`dan türer.
  env: { VENTHUB_YAYIN: canli ? 'canli' : '' },
  // ALT-332: derleme sayfaları veritabanından okuyarak üretir; işçi başına aynı anda 8 (varsayılan) sayfa küçük
  // veritabanının bağlantılarını doldurup sorguları zaman aşımına düşürüyordu.
  experimental: { staticGenerationMaxConcurrency: 2 },
  // Sondaki "/" yönlendirmesini Next değil `proxy.ts` verir: Next'inki proxy'den ÖNCE koşar ve dilsiz yolda ikinci
  // sıçrama doğurur (`/contact/` → 308 `/contact` → 307 `/tr/contact`). Proxy tek sıçramayla normalleştirir (A9,
  // lib/dil-oneki.ts); bayrak kapanırsa INV-YENI-SITE-DIL-1 kırmızı verir.
  skipTrailingSlashRedirect: true,
  // ALT-320: dile göre adı farklı sabit sayfa (`/en/account`) içeride TR adlı klasöre yazılır; kaynak rota tablosu.
  async rewrites() {
    return { beforeFiles: [...bilinmeyenAdresKurallari(), ...telefonVaryantKurallari(), ...icYazimKurallari()], afterFiles: [BILINMEYEN_DOSYA_KURALI, BILINMEYEN_DILLI_DOSYA_KURALI], fallback: [] }
  },
  async headers() {
    // URN-277: tarayıcı yayından sonra eski HTML kopyasını göstermesin (kök sebep ve çözüm lib/rota/html-onbellek.ts).
    const onbellek = { source: HTML_ONBELLEK_KAYNAGI, headers: [{ key: 'Cache-Control', value: HTML_ONBELLEK_BASLIGI }] }
    // Oturumlu sayfalar genel kuraldan SONRA gelir: private/no-store geri yazılır (aynı anahtarda son kural kazanır).
    const ozel = HTML_OZEL_KAYNAKLARI.map((source) => ({ source, headers: [{ key: 'Cache-Control', value: HTML_OZEL_BASLIGI }] }))
    // ALT-369: teklif onay adresi belirteci adreste taşır; başlıklar canlıda da geçerlidir (noindex genel kuralda yalnız önizlemede).
    const teklif = TEKLIF_ONAY_KAYNAKLARI.map((source) => ({ source, headers: [...TEKLIF_ONAY_BASLIKLARI] }))
    // ALT-371 aşama 2: giriş sayfaları (`/auth/*`): çerçeveye alınamaz, Referer yalnız aynı kaynakta, canlıda da noindex.
    const auth = AUTH_SAYFA_KAYNAKLARI.map((source) => ({ source, headers: [...AUTH_SAYFA_BASLIKLARI] }))
    if (canli) return [onbellek, ...ozel, ...teklif, ...auth]
    return [{ source: '/:yol*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }, onbellek, ...ozel, ...teklif, ...auth]
  },
}

export default yapilandirma
