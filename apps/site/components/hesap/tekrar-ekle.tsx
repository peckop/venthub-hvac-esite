'use client'

import { useState } from 'react'

import { Button } from '@/components/ds/button'
import { listeDeposu, type TopluOge } from '@/lib/teklif/liste-deposu'

import { type HesapAnahtari, type HesapMetni, hesapMetni } from './metin'

/**
 * Siparişlerim "Tekrar sepete ekle" (ALT-400; prototip Hesap.dc `siparisler[].tekrar` ve `sepetOldu`). Yeni sitede "sepet" teklif listesidir (`vh-liste`);
 * kalemler adetle, var olan satırın adedine eklenir (`topluEkle`: stok ya da satış kontrolü yok, prototipteki gibi). Liste tarayıcıdadır, sunucuya
 * hiçbir şey gitmez; bu yüzden bu uç istemcidir ve sayfanın geri kalanı sunucuda kalır (kural 4).
 *  - Eklenecek satır yoksa (hepsi kodsuz ya da kalem yok) düğme ÇİZİLMEZ: yarım bağlanmış düğme olmaz.
 *  - Sonuç metni `hf.tekrar-oldu` YALNIZ en az bir satır gerçekten yazıldığında görünür; hiç satır yazılamadıysa "eklendi" DENMEZ (OPS, 24 Aralık).
 *  - Depo beklenmedik biçimde hata verirse `hesap.hata.genel` görünür ("eklendi" yok).
 */
export interface TekrarEkleProps {
  metin: HesapMetni
  /** Eklenecek öğeler (`tekrarEkleOgeleri`); boşsa hiçbir şey çizilmez. */
  ogeler: readonly TopluOge[]
}

type Durum = 'bekliyor' | 'oldu' | 'bos' | 'hata'

export function TekrarEkle({ metin, ogeler }: TekrarEkleProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const [durum, setDurum] = useState<Durum>('bekliyor')
  if (ogeler.length === 0) return null

  const ekle = () => {
    try {
      setDurum(listeDeposu().topluEkle(ogeler) > 0 ? 'oldu' : 'bos')
    } catch {
      setDurum('hata')
    }
  }

  const ileti = durum === 'oldu' ? m('hf.tekrar-oldu') : durum === 'hata' ? m('hesap.hata.genel') : null

  return (
    <>
      <Button tur="cerceveli" onClick={ekle}>
        {m('hf.tekrar')}
      </Button>
      {/* Boşken akış dışıdır (flex satırında boş öğe fazladan 12 px aralık açıyordu; prototipte düğmeler arası 12); dolunca satıra girer. Canlı bölge yerinde kalır. */}
      <span role="status" style={ileti === null ? { position: 'absolute', width: 1, height: 1, overflow: 'hidden' } : { fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
        {ileti}
      </span>
    </>
  )
}
