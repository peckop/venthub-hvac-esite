/**
 * INV-YENI-SITE-404-DURUM-1 (ALT-461): olmayan adres HTTP 404 verir; ikinci istek (önbellekten) de 404 dönmelidir.
 * Neden: 404 sayfası için ilk HTML'de h1 isteyen deneme (yakalayıcı rotada Suspense yedeği) durumu 200'e çevirdi (soft-404, CI koşusu 51867357591).
 * Next 16.5.1'de sayfa düzeyinde `notFound()` boş `__next_error__` kabuğu basar ve gövde istemcide çizilir; durum kodu bu sayfa için h1'den önemlidir,
 * bu yüzden test h1 değil durum kodunu bekçiler. Derlenmiş uygulamaya (`next start`) karşı koşar; `request` ham yanıtı okur.
 */
import { expect, test } from '@playwright/test'

const ADRESLER = [
  ['yakalayıcı TR', '/tr/yok-boyle-sayfa'],
  ['yakalayıcı EN', '/en/no-such-page'],
  ['olmayan ürün grubu', '/tr/urunler/yok-boyle-grup'],
] as const

// Olmayan rehber yazısı YALNIZ CANLI KİPTE (`E2E_CANLI=1`, yeni-site-canli.yml) ölçülür: yazı yükleyicisi veri kaynağını (Supabase) okur ve
// okuma hatasını bilerek fırlatır (sessiz boş sayfa yok); yerel CI'daki `next start` koşusunda veri kaynağı olmadığından 404 değil 500 döner
// (ölçüldü: koşu 51867357591).
const CANLI = process.env.E2E_CANLI === '1'
const REHBER = ['olmayan rehber yazısı (yalnız canlı kip)', '/tr/bilgi-merkezi/yok-yazi'] as const

for (const [ad, yol] of [...ADRESLER, REHBER]) {
  test(`404: ${ad} (${yol}) durum 404; ikinci istek de 404`, async ({ request }) => {
    test.skip(yol === REHBER[1] && !CANLI, 'Rehber yazısı veri kaynağı ister; yalnız yayındaki sitede koşar (E2E_CANLI=1, yeni-site-canli.yml)')
    for (const sira of [1, 2]) {
      const yanit = await request.get(yol, { maxRedirects: 0 })
      expect(yanit.status(), `${sira}. istek durum kodu`).toBe(404)
    }
  })
}
