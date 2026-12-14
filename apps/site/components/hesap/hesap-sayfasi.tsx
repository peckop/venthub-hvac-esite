import { PageTitle } from '@/components/ds/cover/PageTitle'
import { Button } from '@/components/ds/button'
import { VerdictBox } from '@/components/ds/surface'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import type { HesapSonucu } from '@/lib/hesap/ortak'
import { AdresDefteri, type AdresEylemleri } from './adres-defteri'
import { FaturaProfilleri, type FaturaProfiliEylemleri } from './fatura-profilleri'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

/**
 * Hesabım sayfa gövdesi (STS-27): sunucu bileşeni, durumsuz. Sayfa (`app/[lang]/(vitrin)/hesap/page.tsx`) servisleri çağırır ve
 * sonuçları buraya verir; bu bileşen üç durumu çizer:
 *  1. OTURUM YOK (`oturum_yok`, iki okumadan biri): tek mesaj ve giriş bağlantısı; kişisel veri bölümü, form ve düğme çizilmez.
 *     Panelin 404 kapısından ayrıdır: müşteri sayfasına gelen ziyaretçiye yol gösterilir (vitrin sayfası, panel değil).
 *  2. BÖLÜM HATASI (ağ, yetki, veri): her bölüm kendi sonucuyla çizilir; biri okunamasa öteki çalışır, hata sözlük metniyle
 *     bölümün içinde görünür ve "tekrar dene" bağlantısı sayfanın kendisine döner. Ham hata ekrana gitmez.
 *  3. BAŞARI: adres defteri ve fatura bilgisi (boş liste hata değildir).
 * Etkileşim istemci bileşenlerindedir (`AdresDefteri`, `FaturaProfilleri`); yazma işlemleri `adresEylemleri` ve `faturaEylemleri`
 * (sunucu eylemleri) ile yapılır. Metin `metin` prop'undan gelir; adresler (giriş, tekrar dene) rota tablosundan çözülüp verilir.
 */

export interface HesapSayfasiProps {
  metin: HesapMetni
  adresler: HesapSonucu<{ adresler: HesapAdresi[] }>
  profiller: HesapSonucu<{ profiller: HesapFaturaProfili[] }>
  /** Giriş sayfasının adresi (rota tablosu); yoksa null (bağlantı çizilmez). */
  girisHref: string | null
  /** Bu sayfanın adresi ("tekrar dene"); yoksa null. */
  hesapHref: string | null
  adresEylemleri: AdresEylemleri
  faturaEylemleri: FaturaProfiliEylemleri
}

const KAP_STILI = {
  width: '100%',
  maxWidth: 'var(--icerik-max)',
  margin: '0 auto',
  padding: 'var(--space-page)',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-block)',
  fontFamily: 'var(--font-sans)',
} as const

function oturumYokMu(sonuc: HesapSonucu<object>): boolean {
  return sonuc.tur === 'hata' && sonuc.kod === 'oturum_yok'
}

export function HesapSayfasi({ metin, adresler, profiller, girisHref, hesapHref, adresEylemleri, faturaEylemleri }: HesapSayfasiProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)

  if (oturumYokMu(adresler) || oturumYokMu(profiller)) {
    return (
      <main id="icerik" style={KAP_STILI}>
        <PageTitle baslik={m('hs.baslik-giris')} />
        <VerdictBox hal="bilgi" etiket={null}>
          {m('hesap.hata.oturum_yok')}
        </VerdictBox>
        {girisHref === null ? null : (
          <div>
            <Button tur="cerceveli" href={girisHref}>
              {m('hs.giris')}
            </Button>
          </div>
        )}
      </main>
    )
  }

  return (
    <main id="icerik" style={KAP_STILI}>
      <PageTitle baslik={m('hs.baslik-giris')} />
      <AdresDefteri
        metin={metin}
        adresler={adresler.tur === 'tamam' ? adresler.adresler : []}
        hataAnahtari={adresler.tur === 'hata' ? adresler.sozlukAnahtari : undefined}
        eylemler={adresEylemleri}
        girisHref={girisHref ?? undefined}
        yenileHref={hesapHref ?? undefined}
      />
      <FaturaProfilleri
        metin={metin}
        profiller={profiller.tur === 'tamam' ? profiller.profiller : []}
        hataAnahtari={profiller.tur === 'hata' ? profiller.sozlukAnahtari : undefined}
        eylemler={faturaEylemleri}
        girisHref={girisHref ?? undefined}
        yenileHref={hesapHref ?? undefined}
      />
    </main>
  )
}
