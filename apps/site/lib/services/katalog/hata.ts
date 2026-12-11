/** Postgrest ya da ağ kaynaklı hatanın servis katmanındaki karşılığı; kod yoksa `undefined`. */
export interface KatalogHataKaynagi {
  message: string
  code?: string
}

/**
 * Katalog okuma hatası (URN-188 D2). Servisler veritabanı hatasını YUTMAZ ve boş sonuca çevirmez: "veri yok"
 * ile "okuyamadım" ayrı durumlardır (boş katalog sayfası sessizce 404 ya da boş kategori olmasın). Çağıran
 * (sayfa) hatayı error sınırına bırakır ya da bilerek yakalar.
 */
export class KatalogOkumaHatasi extends Error {
  readonly tablo: string
  readonly kod: string | undefined

  constructor(tablo: string, kaynak: KatalogHataKaynagi) {
    super(`katalog okuma hatası (${tablo}): ${kaynak.message}`)
    this.name = 'KatalogOkumaHatasi'
    this.tablo = tablo
    this.kod = kaynak.code
    this.cause = kaynak
  }
}
