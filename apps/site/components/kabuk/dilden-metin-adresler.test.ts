import { describe, expect, it } from 'vitest'

import { bantAdresleriDilden } from './dilden-metin'

/**
 * Bant menüsündeki "Teklif listesi" bağlantısı 404'e gidiyordu (`/tr/teklif-listesi` sayfası yok). Prototipte iki çağrı da
 * teklif formuna gider (OPS kararı: yeni sayfa açılmaz), bu yüzden hedef `teklif-iste` olmalı.
 */
describe('bant menüsü adresleri', () => {
  it('"teklif" hedefi her dilde teklif formuna gider, olmayan teklif-listesi adresine değil', () => {
    expect(bantAdresleriDilden('tr').teklif).toBe('/tr/teklif-iste')
    expect(bantAdresleriDilden('en').teklif).toBe('/en/request-quote')
  })
})
