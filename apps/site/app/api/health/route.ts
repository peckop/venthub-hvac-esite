/**
 * Sağlık ucu (imaj HEALTHCHECK'i ve Coolify sağlık kontrolü). Canlı siteyle aynı yol: /api/health.
 * Veritabanına gitmez: süreç ayakta ve istek karşılıyorsa 200. Önbelleğe alınmaz.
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
  return Response.json({ durum: 'ok', surum }, { headers: { 'Cache-Control': 'no-store' } })
}
