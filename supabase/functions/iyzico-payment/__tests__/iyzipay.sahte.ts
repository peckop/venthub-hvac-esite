/**
 * `npm:iyzipay` test sahtesi (denoRuntime `moduleRewrites` ile bağlanır).
 *
 * Ortak sahteden (`tests/e2e/helpers/iyzipaySahte.ts`) ayrı: bu davranış testleri sağlayıcının
 * `checkoutFormInitialize.create` çağrısının KAÇ KEZ yapıldığını da sayar ve başarılı bir yanıt döner.
 */
export const iyzipaySayac = {
  kurulum: 0,
  create: 0,
  sonIstek: null as Record<string, unknown> | null,
}

export default class IyzipaySahte {
  static LOCALE = { TR: 'tr' }
  static PAYMENT_CHANNEL = { WEB: 'WEB' }
  static BASKET_ITEM_TYPE = { PHYSICAL: 'PHYSICAL' }

  checkoutFormInitialize = {
    create: (
      istek: Record<string, unknown>,
      cb: (err: unknown, res: Record<string, unknown>) => void,
    ) => {
      iyzipaySayac.create++
      iyzipaySayac.sonIstek = istek
      cb(null, {
        status: 'success',
        token: 'sahte-token',
        paymentPageUrl: 'https://odeme.example.test/form',
        checkoutFormContent: '<div></div>',
      })
    },
  }

  constructor() {
    iyzipaySayac.kurulum++
  }
}
