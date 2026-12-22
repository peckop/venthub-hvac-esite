'use client'

import { useEffect, useState } from 'react'
import { Button } from '../ds/button/Button'
import { Segmented } from '../ds/form/Segmented'
import { TextField } from '../ds/form/TextField'
import { Panel } from '../ds/surface/Panel'
import { useMobil } from './mobil-mi'

/** Panelin açılış olayı (prototip `vh-geri-arama-ac`): iletişim, destek ve alt çubuk kartları bu olayı yollar. */
export const GERI_ARAMA_OLAYI = 'vh-geri-arama-ac'

/** Prototipteki numara kuralı (SiteShell `geri` formu): ayraçlar atılır, en az 10 rakam, başta isteğe bağlı +. */
export function telefonGecerliMi(deger: string): boolean {
  return /^\+?\d{10,}$/.test(deger.replace(/[\s\-().]/g, ''))
}

const ZAMANLAR = [
  { id: 'simdi', anahtar: 'ds.geri-arama-simdi' },
  { id: 'ogleden-sonra', anahtar: 'ds.geri-arama-ogleden-sonra' },
  { id: 'yarin', anahtar: 'ds.geri-arama-yarin' },
] as const

/**
 * Geri arama paneli ("Beni arayın", IL-8 / TSR-155). Prototip: DS `SiteShell` `geri` paneli (bundle.js 51713, 52920): `vh-geri-arama-ac`
 * olayıyla açılır, `Panel` 440 px (telefonda alttan), telefon alanı + "Ne zaman arayalım?" seçimi + gönder düğmesi.
 * FARK (bilinçli, STS-45): gönderim sunucuda henüz yok; düğme "Gönderim henüz açık değil" der ve devre dışıdır, "Talebiniz alındı"
 * ekranı ve yerel kayıt (localStorage) YOKTUR; gönderilmiş izlenimi verilmez. `metin`: `bant.metin` (kabuk sözlüğü).
 */
export function GeriArama({ metin }: { metin: Record<string, string> }) {
  const mobil = useMobil()
  const [acik, setAcik] = useState(false)
  const [tel, setTel] = useState('')
  const [zaman, setZaman] = useState<string>('simdi')
  const [dokunuldu, setDokunuldu] = useState(false)
  useEffect(() => {
    const ac = () => {
      setTel('')
      setZaman('simdi')
      setDokunuldu(false)
      setAcik(true)
    }
    window.addEventListener(GERI_ARAMA_OLAYI, ac)
    return () => window.removeEventListener(GERI_ARAMA_OLAYI, ac)
  }, [])
  if (!acik) return null
  const hata = dokunuldu && tel.trim() !== '' && !telefonGecerliMi(tel)
  const M = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`
  return (
    <Panel acik mobil={mobil} genislik={440} onKapat={() => setAcik(false)} metin={metin} baslik={M('ds.beni-arayin')} alt={M('ds.geri-arama-not')}>
      <form onSubmit={(e) => e.preventDefault()} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
        <div onBlur={() => setDokunuldu(true)}>
          <TextField
            etiket={M('tx.e_telefonN')}
            tip="tel"
            otomatik="tel"
            zorunlu
            hata={hata}
            deger={tel}
            onDeger={setTel}
            yerTutucu={M('ds.teklif-telefon-ph')}
            aciklama={hata ? M('ds.teklif-telefon-hata') : undefined}
            metin={metin}
          />
        </div>
        <Segmented
          tur="secim"
          baslik={M('ds.geri-arama-zaman')}
          secenekler={ZAMANLAR.map((z) => ({ id: z.id, ad: M(z.anahtar) }))}
          secili={zaman}
          onSec={setZaman}
        />
        <Button tur="ana" tam type="submit" disabled>
          {M('geriarama.kapali')}
        </Button>
      </form>
    </Panel>
  )
}
