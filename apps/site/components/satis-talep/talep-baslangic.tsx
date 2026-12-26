'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button/Button'
import type { TalepMetni } from './metin'

type Kart = {
  /** Prototipteki kart adı (`BASLANGIC.talep`, baslangic.js): `data-baslangic-kart` değeri. */
  kart: 'talep-yeni' | 'site-satis' | 'teklif-yeni'
  baslik: keyof TalepMetni
  alt: keyof TalepMetni
  dugme: keyof TalepMetni
  /** Prototipte `ana`: dolu kiremit; ötekiler çerçeveli. */
  ana: boolean
}

/**
 * Prototipin üç kartı, sırasıyla (PanelTalepler.dc.html:17; baslangic.js `talep`). Düğme adları üretilmiş sözlükte zaten var olan anahtarlardır:
 * "Talep ekle" = `tl.ekle`, "Yeni teklif" = `tk.yeni`; "Mağaza ayarları" prototip anahtarıyla (`bk.k-site-satis-d`) gelir.
 */
const KARTLAR: readonly Kart[] = [
  { kart: 'talep-yeni', baslik: 'bk.k-talep-yeni', alt: 'bk.k-talep-yeni-m', dugme: 'tl.ekle', ana: true },
  { kart: 'site-satis', baslik: 'bk.k-site-satis', alt: 'bk.k-site-satis-m', dugme: 'bk.k-site-satis-d', ana: false },
  { kart: 'teklif-yeni', baslik: 'bk.k-teklif-yeni', alt: 'bk.k-teklif-yeni-m', dugme: 'tk.yeni', ana: false },
]

/**
 * Müşteri talepleri boş durumu (STS-133): kayıt HİÇ yokken başlık + üç başlangıç kartı. Süzgeç sonucu boşken, okunamadıda ve yetkisizde çizilmez (çağıran karar verir).
 * Dürüstlük: "Talep ekle" kartı, sayfa başlığındaki "Talep ekle" düğmesiyle AYNI davranır (elle talep ekleme kabuğu bağlanana dek basınca yalnız "Henüz açık değil"
 * der, hiçbir şey yazmaz); sitede hedefi olmayan "Site teklif formu" ve "Yeni teklif" kartlarının düğmesi devre dışıdır ve "Henüz açık değil" yazar, açık gibi çizilmez.
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz).
 */
export function TalepBaslangicKartlari({ metin }: { metin: TalepMetni }) {
  const henuzAcik = metin['pu.henuz-acik-degil']
  const [ileti, setIleti] = useState('')
  return (
    <section data-baslangic="" aria-label={metin['bk.talep-baslik']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <h2 style={{ margin: 0 }}>{metin['bk.talep-baslik']}</h2>
        <span>{metin['bk.alt']}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(var(--kolon-mini), 1fr))', gap: 'var(--bosluk-12)' }}>
        {KARTLAR.map(({ kart, baslik, alt, dugme, ana }) => {
          const acik = kart === 'talep-yeni'
          return (
            <div
              key={kart}
              data-baslangic-kart={kart}
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
            >
              <b>{metin[baslik]}</b>
              <span>{metin[alt]}</span>
              {acik ? (
                <Button tur={ana ? 'ana' : 'cerceveli'} onClick={() => setIleti(henuzAcik)}>
                  {metin[dugme]}
                </Button>
              ) : (
                <Button tur={ana ? 'ana' : 'cerceveli'} disabled aria-disabled="true" title={henuzAcik}>
                  {metin[dugme]}
                </Button>
              )}
              {acik ? (
                ileti === '' ? null : (
                  <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
                    {ileti}
                  </p>
                )
              ) : (
                <span>{henuzAcik}</span>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
