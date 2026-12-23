import { talepAlindiAdresi } from '../_bilesen/talep-alindi-yonlendirme'

/** `/en/request-quote/thank-you` (B11, TT-31; içeride `/en/teklif-iste/thank-you`): talep verisiz açılışta forma yönlendirir. Ayrıntı: `talepAlindiAdresi`. */
export default async function ThankYouRotasi({ params }: { params: Promise<{ lang: string }> }): Promise<never> {
  return await talepAlindiAdresi(params, 'en')
}
