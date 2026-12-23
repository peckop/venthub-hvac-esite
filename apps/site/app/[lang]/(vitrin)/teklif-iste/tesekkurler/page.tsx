import { talepAlindiAdresi } from '../_bilesen/talep-alindi-yonlendirme'

/** `/tr/teklif-iste/tesekkurler` (B11, TT-31): talep verisiz açılışta forma yönlendirir. Ayrıntı: `talepAlindiAdresi`. */
export default async function TesekkurlerRotasi({ params }: { params: Promise<{ lang: string }> }): Promise<never> {
  return await talepAlindiAdresi(params, 'tr')
}
