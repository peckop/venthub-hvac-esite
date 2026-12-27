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
 * Prototipin üç kartı, sırasıyla (PanelTalepler.dc.html:17; baslangic.js `talep`). Düğme adları prototip anahtarlarıdır: "Talep ekle" = `tl.ekle` (üretilmiş sözlükte
 * zaten var), "Mağaza ayarları" = `bk.k-site-satis-d`, "Teklif aç" = `bk.k-teklif-yeni-d` (ikisi site-ek'te).
 */
const KARTLAR: readonly Kart[] = [
  { kart: 'talep-yeni', baslik: 'bk.k-talep-yeni', alt: 'bk.k-talep-yeni-m', dugme: 'tl.ekle', ana: true },
  { kart: 'site-satis', baslik: 'bk.k-site-satis', alt: 'bk.k-site-satis-m', dugme: 'bk.k-site-satis-d', ana: false },
  { kart: 'teklif-yeni', baslik: 'bk.k-teklif-yeni', alt: 'bk.k-teklif-yeni-m', dugme: 'bk.k-teklif-yeni-d', ana: false },
]

/** Prototipte alt yazılar: body-small, `text-body` rengi. */
const GOVDE_YAZISI = { fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' } as const

/** Devre dışı çerçeveli düğmenin prototip görünümü: petrol yazı ve 1 px petrol kenar, beyaz zemin (davranışı Button belirler). */
const KAPALI_DUGME = { color: 'hsl(var(--primary-navy))', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', background: 'hsl(var(--surface-card))' } as const

/**
 * Müşteri talepleri boş durumu (STS-133): kayıt HİÇ yokken başlık + üç başlangıç kartı. Süzgeç sonucu boşken, okunamadıda ve yetkisizde çizilmez (çağıran karar verir).
 * Dürüstlük: "Talep ekle" kartı, sayfa başlığındaki "Talep ekle" düğmesiyle AYNI davranır (elle talep ekleme kabuğu bağlanana dek basınca yalnız "Henüz açık değil"
 * der, hiçbir şey yazmaz); sitede hedefi olmayan "Site teklif formu" ve "Teklif aç" kartlarının düğmesi devre dışıdır; nedeni düğmenin ipucunda ("Henüz açık değil") yazar, yanına ayrı yazı konmaz (prototipte yoktur).
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz).
 */
export function TalepBaslangicKartlari({ metin }: { metin: TalepMetni }) {
  const henuzAcik = metin['pu.henuz-acik-degil']
  const [ileti, setIleti] = useState('')
  return (
    <section data-baslangic="" aria-label={metin['bk.talep-baslik']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <h2 style={{ margin: 0, fontSize: 'var(--size-h3)', fontWeight: 700 }}>{metin['bk.talep-baslik']}</h2>
        <span style={GOVDE_YAZISI}>{metin['bk.alt']}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 'var(--bosluk-12)' }}>
        {KARTLAR.map(({ kart, baslik, alt, dugme, ana }) => {
          const acik = kart === 'talep-yeni'
          return (
            <div
              key={kart}
              data-baslangic-kart={kart}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-16)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
            >
              <b>{metin[baslik]}</b>
              {/* Prototip kart alt yazısı 13 px × 1,55 = 20,15 px satır (ölçüldü 12-27, 1366); satır yüksekliği verilmeyince 15,9 px kalıyordu. */}
              <span style={{ ...GOVDE_YAZISI, lineHeight: 1.55, flex: '1 1 auto' }}>{metin[alt]}</span>
              {/* Düğme ve "Henüz açık değil" notu TEK satırda (kart yüksekliği prototipe yaklaşır; not ayrı satır olunca kart ~20 px uzuyordu). */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
                {acik ? (
                  <Button tur={ana ? 'ana' : 'cerceveli'} onClick={() => setIleti(henuzAcik)}>
                    {metin[dugme]}
                  </Button>
                ) : (
                  // Devre dışı `Button` soluk gri çizer; prototipte bu iki düğme petrol çerçeveli ve açık görünür. Görünüm sayfaya özgü stil ile prototipe yaklaştırılır;
                  // davranış değişmez (devre dışı, aria-disabled, title, "Henüz açık değil" yazısı kalır).
                  <Button tur={ana ? 'ana' : 'cerceveli'} disabled aria-disabled="true" title={henuzAcik} style={KAPALI_DUGME}>
                    {metin[dugme]}
                  </Button>
                )}
                {acik && ileti !== '' ? (
                  <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
                    {ileti}
                  </p>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
