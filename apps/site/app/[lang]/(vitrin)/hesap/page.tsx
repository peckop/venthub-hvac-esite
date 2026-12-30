import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import type { GarantiSatiri } from '@/components/hesap/garanti-tablosu'
import { HesapSayfasi } from '@/components/hesap/hesap-sayfasi'
import { cikisDurumuCoz, HESAP_SEKMELERI, sekmeCoz, sekmeHref, VARSAYILAN_SEKME } from '@/components/hesap/sekmeler'
import { sozluk } from '@/i18n'
import { dilMi, dilParams } from '@/lib/dil'
import { adresleriListele } from '@/lib/hesap/adres'
import { faturaProfilleriniListele } from '@/lib/hesap/fatura-profili'
import { iadeleriListele } from '@/lib/hesap/iade'
import { izinleriOku } from '@/lib/hesap/izin'
import { profilAdiniOku } from '@/lib/hesap/profil'
import { siparisleriListele } from '@/lib/hesap/siparis'
import { talepleriListele } from '@/lib/hesap/talepler'
import { yonetimPaneliGorunurMu } from '@/lib/hesap/yonetim-paneli'
import { urunKartiMetniDilden } from '@/lib/katalog/sayfa/anasayfa-metin'
import { oturumKullanicisi } from '@/lib/hesap/ortak'
import { rotaAdresi } from '@/lib/rota'
import { GECICI_YENILEME_BASLIGI, yenidenDenemeAdresi } from '@/lib/yetki/gecici-yenileme'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import {
  adresKaydetEylemi,
  adresSilEylemi,
  faturaProfiliKaydetEylemi,
  faturaProfiliSilEylemi,
  faturaProfiliVarsayilanYapEylemi,
  iadeTalebiEylemi,
  izinGeriAlEylemi,
  izinVerEylemi,
} from './eylemler'
import './hesap.css'

/**
 * Hesabım (STS-27): adres defteri ve fatura bilgisi. Rota grubu (vitrin): müşteri sayfasıdır, SiteShell altında; panel grubu
 * rol kapısı ister ve `user` rolü panelsizdir (`lib/yetki`, plan §2.10). Adres: rota tablosunda `hesap` (`/tr/hesap`, `/en/account`;
 * eski `/account/addresses` ve `/account/invoices` bu kökü 308'ler, alt sayfa YOK: bölümler tek sayfadadır, `lib/yonlendirme/harita.ts`).
 *
 * Her istekte çizilir (`force-dynamic`): sayfa oturumlu ve kişiseldir, statik önbelleğe ya da paylaşılan önbelleğe girmemeli.
 * Oturum çerezden okunur (`cookies()` sayfayı zaten dinamik yapar; vitrinin statik render yolu bu sayfaya ait değildir, plan §2.10)
 * ve sayfa noindex'tir (rota tablosu `noindex: true`).
 *
 * Oturum yoksa 404 DEĞİL, giriş ekranına yönlendirme (`?next=` ile dönüş; ALT-392). Çıkıştan dönen ziyaretçi (`?cikis=`) mesajı görür.
 * Okuma servisleri DI'lıdır (ilk parametre sunucu istemcisi); okumalar (adres, fatura profili, ad, iade, sipariş, talep) paralel koşar, her bölüm kendi sonucuyla çizilir.
 */
export const dynamic = 'force-dynamic'

/**
 * Sayfanın OKUMA istemcisi. ÖLÇÜM ORTAMI (ALT-392): yerelde, geliştirme sunucusunda ve `VENTHUB_OLCUM_HESAP=dolu|bos` ile örnek hesap açılır
 * (`lib/hesap-olcum`; kapı ve kilitler orada). Dinamik içe alma `process.env.NODE_ENV !== 'production'` koşulunun İÇİNDEDİR: üretim derlemesinde koşul
 * sabit yanlıştır ve sahte oturum modülü pakete GİRMEZ (`ortam.test.ts` bu bağı kaynakta kilitler). Eylemler gerçek istemciyi kullanır, bu yola girmez.
 */
async function okumaIstemcisi() {
  if (process.env.NODE_ENV !== 'production') {
    const { olcumIstemcisi } = await import('@/lib/hesap-olcum/ortam')
    const olcum = await olcumIstemcisi()
    if (olcum !== null) return olcum
  }
  return supabaseSunucuIstemcisi()
}

/**
 * Garanti sekmesinin boş durumu. Cihaz parkı kaynağı bağlanana kadar üretimde her zaman `bos`; ölçüm ortamında (aynı koşul, aynı dinamik içe alma)
 * `VENTHUB_OLCUM_HESAP=cari-yok` müşteri kaydıyla eşleşmeyen hesabın boş hâlini gösterir.
 */
async function garantiBosDurumu(): Promise<'cari-yok' | 'bos'> {
  if (process.env.NODE_ENV !== 'production') {
    const { olcumGarantiBosDurumu } = await import('@/lib/hesap-olcum/ortam')
    const durum = await olcumGarantiBosDurumu()
    if (durum !== null) return durum
  }
  return 'bos'
}

/**
 * Garanti sekmesinin satırları. Cihaz parkı veri kaynağı (satış ve stok kaydı) yok: üretimde HER ZAMAN boş (`[]`), cihaz ya da tarih uydurulmaz. Yalnız ölçüm ortamında
 * (aynı üç kilit, aynı dinamik içe alma) `VENTHUB_OLCUM_HESAP=dolu` örnek cihaz satırlarını verir.
 */
async function garantiSatirlari(): Promise<readonly GarantiSatiri[]> {
  if (process.env.NODE_ENV !== 'production') {
    const { olcumGarantileri } = await import('@/lib/hesap-olcum/ortam')
    return olcumGarantileri()
  }
  return []
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['hs.baslik-giris'], robots: { index: false, follow: false } }
}

export default async function HesapRotasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<{ sekme?: string | string[]; cikis?: string | string[] }>
}) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const { sekme, cikis } = (await searchParams) ?? {}
  const supabase = await okumaIstemcisi()
  const oturum = await oturumKullanicisi(supabase)
  // Oturum yoksa giriş ekranına (prototipteki gibi, ALT-392); girişten sonra Hesabım'a dönülür. Dönüş adresi `next` yalnız site içi yoldur: giriş ekranı ve
  // eylemi `guvenliHedef` ile doğrular (dış ya da bozuk değer Hesabım'a düşer). Çıkıştan dönen ziyaretçi (`?cikis=`) iletiyi görsün diye yönlenmez.
  const girisAdresi = rotaAdresi('sabit', 'giris', lang)
  const hesapAdresi = rotaAdresi('sabit', 'hesap', lang)
  if (oturum.tur === 'hata' && oturum.kod === 'oturum_yok' && cikis === undefined && girisAdresi !== null && hesapAdresi !== null) {
    // ALT-292: proxy oturum yenilemesi geçici başarısız olup çerezi bu istekten düşürdüyse "çıkış yapmışsın" gibi girişe atma; aynı adrese BİR KEZ yeniden yönlen
    // (`lib/yetki/gecici-yenileme.ts`: ikinci turda `yd` var, eski davranış sürer, döngü yok). Veri okunmaz, yetki verilmez.
    const yeniden = yenidenDenemeAdresi((await headers()).get(GECICI_YENILEME_BASLIGI))
    if (yeniden !== null) redirect(yeniden)
    // STS-160: istenen sekme (geçerli ve Genel dışı) dönüş adresinde taşınır; `sekmeCoz` bilinmeyen değeri zaten Genel yapar, `guvenliHedef` ikinci kez süzer.
    const istenen = sekmeCoz(sekme)
    const donus = istenen === VARSAYILAN_SEKME || !(HESAP_SEKMELERI as readonly string[]).includes(istenen) ? hesapAdresi : `${hesapAdresi}${sekmeHref(istenen)}`
    redirect(`${girisAdresi}?next=${encodeURIComponent(donus)}`)
  }
  const sekmeKodu = sekmeCoz(sekme)
  // "Yönetim paneli" satırı (STS-142): karar panelin kendi kapısındadır (`panelKarari`, ikinci rol listesi yok); yalnız oturum VARKEN sorulur,
  // reddet, hata ya da kimlik yok = satır yok. İstemciye yalnız adres iner (yetkisize hiç inmez).
  const yonetimAdresi = `/${lang}/panel`
  const [yonetimYetkisi, adresler, profiller, profil, iadeler, siparisler, talepler, izinler] = await Promise.all([
    oturum.tur === 'tamam' ? yonetimPaneliGorunurMu(supabase) : Promise.resolve(false),
    adresleriListele(supabase),
    faturaProfilleriniListele(supabase),
    profilAdiniOku(supabase),
    iadeleriListele(supabase),
    siparisleriListele(supabase),
    talepleriListele(supabase),
    // İletişim izinleri yalnız Bilgilerim sekmesinde görünür: öteki sekmelerde gereksiz bir RPC çağrılmaz (ALT-399).
    sekmeKodu === 'bilgiler' ? izinleriOku(supabase) : Promise.resolve(null),
  ])
  return (
    <HesapSayfasi
      metin={hesapMetniDilden(lang)}
      sekme={sekmeKodu}
      // Ad kaynağı (HT-2, HB-40): profil adı; profil okunamadıysa ya da adı yoksa null ve ekran e-postaya düşer (ad bir sayı ya da liste değil,
      // karşılama satırıdır: okuma hatası ekranı bozmaz).
      kullanici={{ ad: profil.tur === 'tamam' ? profil.ad : null, eposta: oturum.tur === 'tamam' ? oturum.eposta : null }}
      adresler={adresler}
      profiller={profiller}
      iadeler={iadeler}
      siparisler={siparisler}
      talepler={talepler}
      izinler={izinler}
      garantiBos={await garantiBosDurumu()}
      garantiler={await garantiSatirlari()}
      yonetimHref={yonetimYetkisi ? yonetimAdresi : null}
      cikisDurumu={cikisDurumuCoz(cikis)}
      kartMetni={urunKartiMetniDilden(lang)}
      girisHref={rotaAdresi('sabit', 'giris', lang)}
      hesapHref={rotaAdresi('sabit', 'hesap', lang)}
      // Çıkış (HT-4): POST `/auth/signout` (Altyapı ucu) dilsiz kök yoldur, dil öneki EKLENMEZ; `dil` sorgusu uca hangi dile döneceğini söyler
      // (verilmezse uç `tr` sayar ve İngilizce kullanıcıyı `/tr`ye gönderir). Rota tablosunda "cikis" kimliği yok, adres sabit.
      cikisHref={`/auth/signout?dil=${lang}`}
      anasayfaHref={`/${lang}`}
      dil={lang}
      urunlerHref={rotaAdresi('kok', 'urunler', lang)}
      teklifIsteHref={rotaAdresi('sabit', 'teklif-iste', lang)}
      destekHref={rotaAdresi('sabit', 'destek', lang)}
      adresEylemleri={{ kaydet: adresKaydetEylemi, sil: adresSilEylemi }}
      faturaEylemleri={{ kaydet: faturaProfiliKaydetEylemi, sil: faturaProfiliSilEylemi, varsayilanYap: faturaProfiliVarsayilanYapEylemi }}
      izinEylemleri={{ ver: izinVerEylemi, geriAl: izinGeriAlEylemi }}
      iadeEylemleri={{ talepAc: iadeTalebiEylemi }}
    />
  )
}
