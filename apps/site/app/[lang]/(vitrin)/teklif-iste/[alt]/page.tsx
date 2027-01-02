import { talepAlindiAdresi } from '../_bilesen/talep-alindi-yonlendirme'

/**
 * B11 (TT-31): `/tr/teklif-iste/tesekkurler` ve dışarıdaki `/en/request-quote/thank-you` (içeride `/en/teklif-iste/thank-you`, `lib/rota/ic-yazim`
 * alt yolu taşır). Tek şablon iki dilin adresini karşılar; alt yol dile uymazsa 404. Talep verisiz açılışta forma yönlendirir. Ayrıntı: `talepAlindiAdresi`.
 */
export default async function TalepAlindiRotasi({ params }: { params: Promise<{ lang: string; alt: string }> }): Promise<never> {
  return await talepAlindiAdresi(params)
}
