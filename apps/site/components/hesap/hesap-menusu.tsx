import { HESAP_SEKMELERI, SEKME_ANAHTARLARI, rozetHarfleri, sadeEtiket, sekmeHref, type HesapSekmesi } from './sekmeler'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { TeklifSayisi } from './teklif-kalemleri'

/**
 * Hesabım yan menüsü (TSR-199, HT-2, HT-3, HT-4): kimlik kartı (harf rozeti, ad, e-posta), yedi sekme bağlantısı ve çıkış.
 * SUNUCU bileşenidir; yalnız teklif sayısı istemci ucudur (liste tarayıcıdadır). Sekme bağlantısı göreli sorgudur (`?sekme=…`),
 * seçili sekme `aria-current="page"` taşır. Sayı rozeti 0'ı da gösterir (şartname HT-3); sayısı bilinmeyen (okuma hatası) sekmede
 * rozet çizilmez, "0" yazılmaz (yanlış bilgi vermemek için). Çıkış bağlantısı yalnız adresi verilmişse çizilir: yeni sitede oturum
 * kapatma rotası henüz yoksa ölü bağlantı konmaz.
 */

export interface HesapSayilari {
  talepler: number | null
  iadeServis: number | null
  siparisler: number | null
  adresler: number | null
}

export interface HesapMenusuProps {
  metin: HesapMetni
  sekme: HesapSekmesi
  ad: string
  eposta: string | null
  sayilar: HesapSayilari
  /** Oturumu kapatan adres (rota tablosu); yoksa çıkış bağlantısı çizilmez. */
  cikisHref: string | null
  /** Çizilecek sekmeler ve sırası (`menuSirasi`); verilmezse temel yedi sekme. */
  sekmeler?: readonly HesapSekmesi[]
}

const KART: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-grid)',
  padding: 'var(--bosluk-16)',
  boxSizing: 'border-box',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
  minWidth: 0,
}

const SEKME_STILI = (secili: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--bosluk-12)',
  minHeight: 'var(--hedef-min)',
  padding: '0 var(--bosluk-12)',
  boxSizing: 'border-box',
  borderRadius: 'var(--radius-kart)',
  fontSize: 'var(--size-body)',
  fontWeight: 600,
  textDecoration: 'none',
  color: secili ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))',
  background: secili ? 'hsl(var(--primary-navy))' : 'transparent',
})

const ROZET_STILI: React.CSSProperties = {
  flex: 'none',
  minWidth: 'var(--bosluk-24)',
  padding: '0 var(--bosluk-6)',
  boxSizing: 'border-box',
  textAlign: 'center',
  fontSize: 'var(--size-caption)',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
}

export function HesapMenusu({ metin, sekme, ad, eposta, sayilar, cikisHref, sekmeler = HESAP_SEKMELERI }: HesapMenusuProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const sayi = (kod: HesapSekmesi): number | null | 'istemci' => {
    if (kod === 'teklif') return 'istemci'
    if (kod === 'talepler') return sayilar.talepler
    if (kod === 'iade-servis') return sayilar.iadeServis
    if (kod === 'siparisler') return sayilar.siparisler
    if (kod === 'adresler') return sayilar.adresler
    return null
  }
  return (
    <div data-hesap-menu="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)', minWidth: 0 }}>
      <div data-hesap-kimlik="" style={{ ...KART, flexDirection: 'row', alignItems: 'center' }}>
        {ad === '' ? null : (
          <span
            aria-hidden="true"
            style={{
              flex: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 'var(--hedef-min)',
              height: 'var(--hedef-min)',
              borderRadius: '50%',
              background: 'hsl(var(--primary-navy))',
              color: 'hsl(var(--text-on-dark))',
              fontSize: 'var(--size-body)',
              fontWeight: 700,
            }}
          >
            {rozetHarfleri(ad)}
          </span>
        )}
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {ad === '' ? null : <strong style={{ fontSize: 'var(--size-body)', overflowWrap: 'anywhere' }}>{ad}</strong>}
          {eposta === null ? null : <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', overflowWrap: 'anywhere' }}>{eposta}</span>}
        </div>
      </div>
      <nav aria-label={m('hs.menu')} style={KART}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          {sekmeler.map((kod) => {
            const adet = sayi(kod)
            return (
              <li key={kod}>
                <a href={sekmeHref(kod)} aria-current={kod === sekme ? 'page' : undefined} style={SEKME_STILI(kod === sekme)}>
                  <span>{sadeEtiket(m(SEKME_ANAHTARLARI[kod] as HesapAnahtari))}</span>
                  {adet === null ? null : (
                    <span style={ROZET_STILI}>{adet === 'istemci' ? <TeklifSayisi yedek="–" /> : adet}</span>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
        {cikisHref === null ? null : (
          <a href={cikisHref} style={{ ...SEKME_STILI(false), fontSize: 'var(--size-caption)' }}>
            {m('hs.cikis')}
          </a>
        )}
      </nav>
    </div>
  )
}
