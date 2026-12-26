import type { HesapSatiri } from '@/lib/yetki/hesap-listesi'
import { MARKA_ADI, type AuthMetni } from './auth-tipler'
import { BaslikSatiri, HataKutusu } from './auth-parcalar'

/**
 * Hesap seçimi kartı (ALT-471; prototip Giris.dc.html:31-32, giris.js:17-27): başlık + "Adım 3" ipucu, hesap satırları (simge, ad, tür satırı, "Seç" ya da
 * seçili satırda "Devam" düğmesi). Sunucu bileşenidir ve kancasızdır: form düz `action` ile gönderilir, JS kapalıyken de çalışır. Her satırın düğmesi
 * `hesap=<anahtar>` gönderir; anahtar yalnız bir istektir, sunucu listeyi yeniden okuyup doğrular (eylem). Seçili satır (ipucu çerezi ya da ilk satır)
 * yalnız görünüştür. Liste okunamadıysa (boş liste) form ÇİZİLMEZ ve Hesabım'a bağlantı verilmez (giriş tamamlanmış sayılmaz).
 */

const SIMGE = {
  kisi: (
    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.3" fill="none" />
      <path d="M3 13.5C3.4 11 5.3 9.5 8 9.5C10.7 9.5 12.6 11 13 13.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </svg>
  ),
  firma: (
    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect x="2.2" y="3" width="11.6" height="10" rx="1.2" stroke="currentColor" strokeWidth="1.3" fill="none" />
      <path d="M2.2 6.5H13.8M6 3V13" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
  calisan: (
    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M8 2L13 4.2V8.2C13 11.4 10.8 13.5 8 14.3C5.2 13.5 3 11.4 3 8.2V4.2L8 2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" fill="none" />
    </svg>
  ),
} as const

function simge(tur: HesapSatiri['tur']) {
  if (tur === 'panel') return SIMGE.calisan
  return tur === 'kisisel' ? SIMGE.kisi : SIMGE.firma
}

export interface HesapSecimListesiProps {
  readonly m: AuthMetni
  readonly dil: 'tr' | 'en'
  readonly hesaplar: readonly HesapSatiri[]
  /** Seçili gelen satırın anahtarı (ipucu ya da ilk satır). */
  readonly seciliAnahtar: string
  /** Kişisel hesap satırının adı (doğrulanmış kullanıcının e-postası); yoksa tür metni. */
  readonly eposta: string | null
  readonly next: string | null
  /** Sunucu eylemi: `(form) => Promise<void>`. */
  readonly eylem: (form: FormData) => Promise<void>
  /** Ortak sunucu hatası gösterilir (liste okunamadı ya da seçim reddedildi). Liste boşsa (okunamadı) form çizilmez ve hiçbir hesaba bağlantı verilmez. */
  readonly hata: boolean
}

/** "E-postayı değiştir" çıkış adresi (dilsiz kök route; `dil` dönüş sayfasının dilini, `donus=giris` hedefi belirler). */
export function cikisAdresi(dil: 'tr' | 'en'): string {
  return `/auth/signout?dil=${dil}&donus=giris`
}

export function HesapSecimListesi({ m, dil, hesaplar, seciliAnahtar, eposta, next, eylem, hata }: HesapSecimListesiProps) {
  const tur = (h: HesapSatiri): string => (h.tur === 'panel' ? m['gr.t-calisan'] : m['gr.t-bireysel'])
  const ad = (h: HesapSatiri): string => (h.tur === 'panel' ? MARKA_ADI : (eposta ?? m['gr.t-bireysel']))
  return (
    <div className="auth-form" data-parca="HesapSecimi">
      <BaslikSatiri id="auth-hesap-baslik" baslik={m['gr.hesap-baslik']} ipucu={m['gr.hesap-ipucu']} />
      {hata ? <HataKutusu>{m['gr.h-sunucu']}</HataKutusu> : null}
      {hesaplar.length === 0 ? null : (
        <form action={eylem} className="auth-hesap-form" aria-labelledby="auth-hesap-baslik">
          {next === null ? null : <input type="hidden" name="next" value={next} />}
          <ul className="auth-hesap-liste" role="list">
            {hesaplar.map((h) => {
              const secili = h.anahtar === seciliAnahtar
              return (
                <li key={h.anahtar} className="auth-hesap-secenek" data-aktif={secili ? '1' : '0'}>
                  <span className="auth-hesap-sol">
                    <span className="auth-hesap-ikon" data-tur={h.tur}>
                      {simge(h.tur)}
                    </span>
                    <span className="auth-hesap-metin">
                      <span className="auth-hesap-ad">{ad(h)}</span>
                      <span className="auth-hesap-alt">{tur(h)}</span>
                    </span>
                  </span>
                  <button type="submit" name="hesap" value={h.anahtar} className="auth-kucuk-dugme" data-aktif={secili ? '1' : '0'}>
                    {secili ? m['gr.devam'] : m['gr.sec']}
                  </button>
                </li>
              )
            })}
          </ul>
        </form>
      )}
      {hesaplar.length === 0 ? null : (
        // Oturum bu adımda AÇIKTIR: bağlantı mevcut çıkış route'una (`app/auth/signout`, yalnız aynı kaynaktan POST) düz formla gider; oturum ve `vh-hesap` silinir,
        // dönüş giriş sayfasıdır (`donus=giris`). GET ile çıkış yoktur. Ayrı form: hesap formundaki `hesap` alanı çıkışa karışmaz.
        // Prototipte bağlantı `pt-alt-baglantilar` satırının içindedir (üstte çizgi, 7 px iç boşluk, satırdan gelen yazı boyutu): karşılığı `auth-alt-baglantilar`.
        <div className="auth-alt-baglantilar">
          <form method="post" action={cikisAdresi(dil)}>
            <button type="submit" className="auth-baglanti auth-geri-dugme">
              {m['gr.geri']}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
