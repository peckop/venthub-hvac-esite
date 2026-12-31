import { hazirMi } from '@/lib/baslangic/hazirlik'
import { isitmaGerekli } from '@/lib/baslangic/isitma'
import { kapaniyorMu } from '@/lib/baslangic/kapanis'

/**
 * Sağlık ucu (imaj HEALTHCHECK'i ve Coolify sağlık kontrolü). Canlı siteyle aynı yol: /api/health.
 * Veritabanına gitmez: süreç ayakta, istek karşılıyor ve açılış ısıtması bitmişse 200 (bitmediyse 503, ALT-494). Önbelleğe alınmaz.
 *
 * `surum` (ALT-317): yayındaki commit. Değeri imaj derlemesi verir (`GIT_SHA` derleme argümanı, apps/site/Dockerfile çalışma
 * katmanında ortam değişkeni; .github/workflows/yeni-site-imaj.yml `github.sha` geçirir). Canlı tarayıcı testleri
 * (.github/workflows/yeni-site-canli.yml) bu değerin birleşen commit'e eşit olmasını bekler: eşit olmadan koşarlarsa eski
 * sürümü ölçüp yeşil ya da kırmızı verirdi. Her istekte okunur (`force-dynamic`), derleme anında sabitlenmez. Değer yoksa ya
 * da commit özeti biçiminde değilse `null` döner; bu hata değildir (yerel geliştirme ve eski imajlar sürümsüzdür). Commit
 * özeti sır değildir, depo herkese açıktır.
 */
export const dynamic = 'force-dynamic'


/**
 * Küçük harfli onaltılık commit özeti (kısa 7, SHA-1 40 hane). Üst sınır bilerek 40: GitHub depoları SHA-1 kullanır ve
 * `GIT_SHA` yanlışlıkla 64 haneli onaltılık bir değerle (ör. bir anahtar) tanımlanırsa yanıta basılmasın (denetçi bulgusu D5).
 */
const COMMIT_BICIMI = /^[0-9a-f]{7,40}$/

export function GET() {
  const ham = (process.env.GIT_SHA ?? '').trim().toLowerCase()
  const surum = COMMIT_BICIMI.test(ham) ? ham : null
  // Açılış hazırlığı (ALT-494): ısıtma bitene (ya da 40 sn tavanına) dek 503 `isiniyor`; Docker/Traefik kapsayıcıyı "starting"
  // tutar, trafik soğuk önbellekli kapsayıcıya binmez. Bir kez hazır olan kapsayıcı bir daha 503 vermez. DB'ye gitmez.
  // Kapanış (ALT-497): SIGTERM alınmışsa sağlık 503 `kapaniyor`; sunucu drain süresince istek karşılamaya devam eder.
  if (kapaniyorMu()) {
    return Response.json({ durum: 'kapaniyor', surum }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!hazirMi(isitmaGerekli(process.env))) {
    return Response.json({ durum: 'isiniyor', surum }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  return Response.json({ durum: 'ok', surum }, { headers: { 'Cache-Control': 'no-store' } })
}
