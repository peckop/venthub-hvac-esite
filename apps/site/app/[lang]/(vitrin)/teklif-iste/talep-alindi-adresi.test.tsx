import { describe, expect, it, vi } from 'vitest'
import TalepAlindiRotasi from './[alt]/page'

/**
 * URN-353 (şartname TT-2, TT-31): B11 adresi `/tr/teklif-iste/tesekkurler` ↔ `/en/request-quote/thank-you`. Prototipte ayrı sayfa
 * yoktur: "Talebiniz alındı" formun içindeki durumdur. Adres talep verisi taşımadan açılırsa FORMA yönlendirilir, boş ekran
 * çizilmez. Gönderim bugün kapalı (`TALEP_GONDERIMI_ACIK=false`) olduğundan bu adrese gelen herkes talep verisizdir.
 * Tek `[alt]` şablonu iki dilin adresini karşılar; dışarıdaki EN adres içeride `/en/teklif-iste/thank-you` olur (`lib/rota/ic-yazim.ts`,
 * alt yol taşınır). Alt yol dile uymazsa 404 (tek sayfanın tek adresi, A9).
 * `next/navigation` sahtedir: `redirect` ve `notFound` atış olur. Hedef adresler rota tablosundan gelir ve düz yazıyla doğrulanır.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const params = (lang: string, alt: string) => ({ params: Promise.resolve({ lang, alt }) })

describe('talep alındı adresi (URN-353, TT-31)', () => {
  it('TR adres talep verisiz açılınca TR forma yönlendirir', async () => {
    await expect(TalepAlindiRotasi(params('tr', 'tesekkurler'))).rejects.toThrow('NEXT_REDIRECT:/tr/teklif-iste')
  })

  it('EN adres talep verisiz açılınca EN forma yönlendirir', async () => {
    await expect(TalepAlindiRotasi(params('en', 'thank-you'))).rejects.toThrow('NEXT_REDIRECT:/en/request-quote')
  })

  it('telefon varyantı parçası (trm, enm) gerçek dile çevrilir: yönlendirme gerçek dilin adresine gider', async () => {
    await expect(TalepAlindiRotasi(params('trm', 'tesekkurler'))).rejects.toThrow('NEXT_REDIRECT:/tr/teklif-iste')
    await expect(TalepAlindiRotasi(params('enm', 'thank-you'))).rejects.toThrow('NEXT_REDIRECT:/en/request-quote')
  })

  it('alt yol dile uymazsa 404: tek sayfanın tek adresi', async () => {
    await expect(TalepAlindiRotasi(params('en', 'tesekkurler'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(TalepAlindiRotasi(params('tr', 'thank-you'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(TalepAlindiRotasi(params('tr', 'baska'))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('geçersiz dil 404 atar', async () => {
    await expect(TalepAlindiRotasi(params('de', 'tesekkurler'))).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
