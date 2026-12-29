import { basHarf } from '@/lib/kimlik/gorunen-ad'

import { Cikis } from './cikis'
import { type HesapAnahtari, type HesapMetni,hesapMetni } from './metin'
import { HESAP_SEKMELERI, type HesapSekmesi, sadeEtiket, SEKME_ANAHTARLARI, sekmeHref } from './sekmeler'
import { TeklifSayisi } from './teklif-kalemleri'

/**
 * Hesabım yan menüsü (TSR-199, HT-2, HT-3, HT-4; STS-58): prototipteki TEK kart (`aside`, Hesap.dc): kimlik (48 px daire harf, ad, e-posta), üstten çizgili
 * nav (sekme bağlantıları, seçili satır `--p2-tint`, sayaçlar), çizgi altında çıkış. Görünüş `hesap.css` `[data-hesap-menu]` kurallarındadır.
 * SUNUCU bileşenidir; yalnız teklif sayısı istemci ucudur (liste tarayıcıdadır). Sekme bağlantısı göreli sorgudur (`?sekme=…`),
 * seçili sekme `aria-current="page"` taşır. Sayı rozeti 0'ı da gösterir (şartname HT-3); sayısı OKUNAMAYAN (okuma hatası, `null`)
 * sekmede rozet "–" olur ve "şu an okunamadı, yeniden deneyin" ipucunu taşır: "0" yazılmaz (kayıt yok ile okunamadı ayrı iletilerdir).
 * Kimlik (HT-2): ad profilden, yoksa e-postadan; harf rozeti adın, ad yoksa e-postanın baş harfidir. Çıkış (HT-4) `Cikis`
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
  /** Görünen ad: profil adı, yoksa e-postanın yerel kısmı (prototip ad0; `kimlikAdi`). */
  ad: string
  /** Rozet harfinin kaynağı: profil adı varsa o, yoksa e-posta (STS-143 ortak kural: e-postadan tek harf). Verilmezse `ad`. */
  profilAdi?: string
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

export function HesapMenusu({ metin, sekme, ad, profilAdi, eposta, sayilar, cikisHref, sekmeler = HESAP_SEKMELERI, yonetimHref = null }: HesapMenusuProps) {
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
  const rozet = basHarf((profilAdi ?? ad) !== '' ? (profilAdi ?? ad) : eposta)
  return (
    <aside data-hesap-menu="" aria-label={m('hs.menu')}>
      <div data-hesap-kimlik="">
        {rozet === '' ? null : (
          <span aria-hidden="true" data-hesap-harf="">
            {rozet}
          </span>
        )}
        <span data-hesap-ad-blok="">
          {ad === '' ? null : <strong data-hesap-ad="">{ad}</strong>}
          {eposta === null ? null : <span data-hesap-eposta="">{eposta}</span>}
        </span>
      </div>
      <nav aria-label={m('hs.menu')} data-hesap-nav="">
        <ul>
          {sekmeler.map((kod) => {
            const adet = sayi(kod)
            return (
              <li key={kod}>
                <a href={sekmeHref(kod)} aria-current={kod === sekme ? 'page' : undefined} data-hesap-oge="">
                  <span data-hesap-oge-ad="">{sadeEtiket(m(SEKME_ANAHTARLARI[kod] as HesapAnahtari))}</span>
                  {adet === 'yok' ? null : adet === null ? (
                    <span role="img" aria-label={m('hesap.sayi.okunamadi')} title={m('hesap.sayi.okunamadi')} data-hesap-sayac="">
                      –
                    </span>
                  ) : (
                    <span data-hesap-sayac="">{adet === 'istemci' ? <TeklifSayisi yedek="–" /> : adet}</span>
                  )}
                </a>
              </li>
            )
          })}
          {yonetimHref === null ? null : (
            <li data-hesap-yonetim="">
              <a href={yonetimHref} data-hesap-oge="">
                <span data-hesap-oge-ad="">{m('hs.yonetim-paneli')}</span>
              </a>
            </li>
          )}
        </ul>
      </nav>
      {/* Prototip (Hesap.dc `aside`): Çıkış yap aynı kartın İÇİNDE, nav'ın altında, üstten çizgili bloktadır. */}
      <div data-hesap-cikis="">
        <Cikis etiket={m('hs.cikis')} kullanilamaz={m('hesap.cikis.kullanilamaz')} href={cikisHref} />
      </div>
    </aside>
  )
}
