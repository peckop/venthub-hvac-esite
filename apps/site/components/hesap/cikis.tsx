'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button'

/**
 * Hesabım "Çıkış yap" (TSR-199 HT-4): yan menünün altındaki TEK çıkış noktası. İstemci dosyasıdır: sözlüğü içe almaz
 * (INV-YENI-SITE-SOZLUK-3); metinler sunucuda çözülüp prop olarak gelir.
 *
 * İki durum, tek yerde:
 *  - Çıkış adresi YOK (`href` null; rota tablosunda `cikis` kaydı ve Altyapı'nın POST `/auth/signout` ucu henüz yok): düğme ÇİZİLİR
 *    ve tıklanınca dürüst ileti verir ("Çıkış şu an kullanılamıyor"). Hiçbir şey kapatılmaz, ağ çağrısı yapılmaz; ölü bağlantı konmaz.
 *  - Çıkış adresi VAR (`href` dolu): oturum kapatma durum değiştirir, bu yüzden GET bağlantısı değil POST formudur. Uç gelince
 *    sayfa `cikisHref`i verir (`rotaAdresi('sabit','cikis',…)`), başka değişiklik gerekmez.
 */
export interface CikisProps {
  /** "Çıkış yap" etiketi. */
  etiket: string
  /** Uç yokken tıklamada gösterilen ileti. */
  kullanilamaz: string
  /** Oturumu kapatan POST adresi (rota tablosu); yoksa null. */
  href: string | null
}

export function Cikis({ etiket, kullanilamaz, href }: CikisProps) {
  const [iletiAcik, setIletiAcik] = useState(false)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-4)' }}>
      {href === null ? (
        <Button tur="baglanti" onClick={() => setIletiAcik(true)}>
          {etiket}
        </Button>
      ) : (
        <form method="post" action={href}>
          <Button tur="baglanti" type="submit">
            {etiket}
          </Button>
        </form>
      )}
      {iletiAcik && href === null ? (
        <p role="status" style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
          {kullanilamaz}
        </p>
      ) : null}
    </div>
  )
}
