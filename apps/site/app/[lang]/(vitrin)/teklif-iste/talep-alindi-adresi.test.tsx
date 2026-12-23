import { describe, expect, it, vi } from 'vitest'
import TesekkurlerRotasi from './tesekkurler/page'
import ThankYouRotasi from './thank-you/page'

/**
 * URN-353 (şartname TT-2, TT-31): B11 adresi `/tr/teklif-iste/tesekkurler` ↔ `/en/request-quote/thank-you`. Prototipte ayrı sayfa
 * yoktur: "Talebiniz alındı" formun içindeki durumdur. Adres talep verisi taşımadan açılırsa FORMA yönlendirilir, boş ekran
 * çizilmez. Gönderim bugün kapalı (`TALEP_GONDERIMI_ACIK=false`) olduğundan bu adrese gelen herkes talep verisizdir.
 * Dışarıdaki EN adres içeride `/en/teklif-iste/thank-you` klasörüne yazılır (`lib/rota/ic-yazim.ts`, alt yol taşınır); iki klasör
 * da yalnız kendi dilinde yanıt verir: yanlış dilde 404 (tek sayfanın tek adresi, A9).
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

const params = (lang: string) => ({ params: Promise.resolve({ lang }) })

describe('talep alındı adresi (URN-353, TT-31)', () => {
  it('TR adres talep verisiz açılınca TR forma yönlendirir', async () => {
    await expect(TesekkurlerRotasi(params('tr'))).rejects.toThrow('NEXT_REDIRECT:/tr/teklif-iste')
  })

  it('EN adres talep verisiz açılınca EN forma yönlendirir', async () => {
    await expect(ThankYouRotasi(params('en'))).rejects.toThrow('NEXT_REDIRECT:/en/request-quote')
  })

  it('telefon varyantı parçası (trm, enm) gerçek dile çevrilir: yönlendirme gerçek dilin adresine gider', async () => {
    await expect(TesekkurlerRotasi(params('trm'))).rejects.toThrow('NEXT_REDIRECT:/tr/teklif-iste')
    await expect(ThankYouRotasi(params('enm'))).rejects.toThrow('NEXT_REDIRECT:/en/request-quote')
  })

  it('yanlış dilde 404: tek sayfanın tek adresi', async () => {
    await expect(TesekkurlerRotasi(params('en'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(ThankYouRotasi(params('tr'))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('geçersiz dil 404 atar', async () => {
    await expect(TesekkurlerRotasi(params('de'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(ThankYouRotasi(params('de'))).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
