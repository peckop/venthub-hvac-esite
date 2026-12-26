import { basHarf } from '@/lib/kimlik/gorunen-ad'

import { Cikis } from './cikis'
import { type HesapAnahtari, type HesapMetni,hesapMetni } from './metin'
import { HESAP_SEKMELERI, type HesapSekmesi, sadeEtiket, SEKME_ANAHTARLARI, sekmeHref } from './sekmeler'
import { TeklifSayisi } from './teklif-kalemleri'

/**
 * Hesabım yan menüsü (TSR-199, HT-2, HT-3, HT-4): kimlik kartı (harf rozeti, ad, e-posta), yedi sekme bağlantısı; çıkış menü kartının dışında, altında ayrıdır (prototip A0).
 * SUNUCU bileşenidir; yalnız teklif sayısı istemci ucudur (liste tarayıcıdadır). Sekme bağlantısı göreli sorgudur (`?sekme=…`),
 * seçili sekme `aria-current="page"` taşır. Sayı rozeti 0'ı da gösterir (şartname HT-3); sayısı OKUNAMAYAN (okuma hatası, `null`)
 * sekmede rozet "–" olur ve "şu an okunamadı, yeniden deneyin" ipucunu taşır: "0" yazılmaz (kayıt yok ile okunamadı ayrı iletilerdir).
 * Kimlik kartı (HT-2): ad profilden, yoksa e-postadan; harf rozeti adın, ad yoksa e-postanın baş harfidir. Çıkış (HT-4) `Cikis`
 * bileşenindedir: uç yokken düğme çizilir ve dürüst ileti verir, uç gelince POST formu olur.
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
  /** Oturumu kapatan POST adresi (rota tablosu); yoksa düğme yine çizilir ve tıklanınca "Çıkış şu an kullanılamıyor" der. */
  cikisHref: string | null
  /** Çizilecek sekmeler ve sırası (`menuSirasi`); verilmezse temel yedi sekme. */
  sekmeler?: readonly HesapSekmesi[]
  /**
   * "Yönetim paneli" satırının adresi (Bilgilerim'in altı, AYNI sekmede açılır). Yalnız panel yetkisi olan kişi için verilir: sayfa sunucuda
   * panelin kendi kapısından (`lib/hesap/yonetim-paneli.ts`) karar verir; verilmezse ya da null ise satır DOM'da hiç yoktur. Bu ipucudur,
   * yetki vermez (panel rotası kapısını yine çalıştırır). Prototipte aynı yerde "Firma paneli" satırı var; etiket iki tarafta "Yönetim paneli" (STS-142).
   */
  yonetimHref?: string | null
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

export function HesapMenusu({ metin, sekme, ad, eposta, sayilar, cikisHref, sekmeler = HESAP_SEKMELERI, yonetimHref = null }: HesapMenusuProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  /** `number`: rozet; `null`: okunamadı (rozet "–"); `'istemci'`: tarayıcıdaki teklif listesi; `'yok'`: bu sekmede rozet tasarımda yok. */
  const sayi = (kod: HesapSekmesi): number | null | 'istemci' | 'yok' => {
    if (kod === 'teklif') return 'istemci'
    if (kod === 'talepler') return sayilar.talepler
    if (kod === 'iade-servis') return sayilar.iadeServis
    if (kod === 'siparisler') return sayilar.siparisler
    if (kod === 'adresler') return sayilar.adresler
    return 'yok'
  }
  // Rozet vitrin bandı, panel ve alt çubukla AYNI kuraldan gelir (STS-143): ad yoksa e-postanın kendisi verilir (tek harf).
  const rozet = basHarf(ad !== '' ? ad : eposta)
  return (
    <div data-hesap-menu="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)', minWidth: 0 }}>
      <div data-hesap-kimlik="" style={{ ...KART, flexDirection: 'row', alignItems: 'center' }}>
        {rozet === '' ? null : (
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
            {rozet}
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
                  {adet === 'yok' ? null : adet === null ? (
                    <span role="img" aria-label={m('hesap.sayi.okunamadi')} title={m('hesap.sayi.okunamadi')} style={ROZET_STILI}>
                      –
                    </span>
                  ) : (
                    <span style={ROZET_STILI}>{adet === 'istemci' ? <TeklifSayisi yedek="–" /> : adet}</span>
                  )}
                </a>
              </li>
            )
          })}
          {yonetimHref === null ? null : (
            <li data-hesap-yonetim="">
              <a href={yonetimHref} style={SEKME_STILI(false)}>
                <span>{m('hesap.yonetim-paneli')}</span>
              </a>
            </li>
          )}
        </ul>
      </nav>
      {/* Prototip (A0 satır 12): Çıkış yap menü kartının İÇİNDE değil, kartın altında ayrıdır; menüden 29 px aşağıda (kapsayıcı aralığı 10 px + bu boşluk 19 px). */}
      <div data-hesap-cikis="" style={{ paddingTop: 'calc(var(--bosluk-20) - var(--cizgi-ince))' }}>
        <Cikis etiket={m('hs.cikis')} kullanilamaz={m('hesap.cikis.kullanilamaz')} href={cikisHref} />
      </div>
    </div>
  )
}
