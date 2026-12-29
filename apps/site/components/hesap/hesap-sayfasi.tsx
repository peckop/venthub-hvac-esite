import { Button } from '@/components/ds/button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import type { HesapIade } from '@/lib/hesap/iade'
import type { IadeEylemGirdisi, IadeEylemSonucu } from '@/lib/hesap/iade-islemleri'
import type { RizaDurumu } from '@/lib/hesap/izin'
import type { HesapSonucu } from '@/lib/hesap/ortak'
import type { HesapSiparisi } from '@/lib/hesap/siparis'
import type { HesapTalebi } from '@/lib/hesap/talepler'

import { AdresDefteri, type AdresEylemleri } from './adres-defteri'
import { Belgelerim, HesapDurumu, HizliSiparis, Kisiler } from './bayi-ekranlari'
import { bayiSekmeleri, type FirmaKapisi } from './bayi-kapi'
import { type FaturaProfiliEylemleri,FaturaProfilleri } from './fatura-profilleri'
import { GenelBakis } from './genel-bakis'
import { HesapMenusu } from './hesap-menusu'
import { IadeServis } from './iade-servis'
import { iadeOzeti, iadeSiparisleri } from './iade-servis-ortak'
import { type IzinEylemleri, Izinler } from './izinler'
import { type HesapAnahtari, type HesapMetni,hesapMetni } from './metin'
import { type CikisDurumu, type HesapSekmesi,kimlikAdi, menuSirasi, sadeEtiket, SEKME_ALT_ANAHTARLARI, SEKME_BASLIK_ANAHTARLARI, sekmeHref } from './sekmeler'
import { Siparisler } from './siparisler'
import { SonBaktiklariniz } from './son-baktiklariniz'
import { Talepler } from './talepler'
import { TeklifListem } from './teklif-listem'

/**
 * Hesabım sayfa gövdesi (STS-27, TSR-199 HT-1..8): sunucu bileşeni, durumsuz. Sayfa (`app/[lang]/(vitrin)/hesap/page.tsx`) servisleri
 * çağırır, sekmeyi çözer ve sonuçları buraya verir. Yedi sekme tek adreste `?sekme=` sorgusuyla seçilir; yalnız seçili sekmenin gövdesi
 * çizilir. h1 sekme adıdır; Genel bakış, Gönderdiğim talepler ve İade ve servis "Merhaba, {ad}" der (prototip, ALT-392). Üç durum:
 *  1. OTURUM YOK (`oturum_yok`, iki okumadan biri): tek mesaj ve giriş bağlantısı; menü, kimlik, kişisel veri bölümü, form ve düğme
 *     çizilmez. Panelin 404 kapısından ayrıdır: müşteri sayfasına gelen ziyaretçiye yol gösterilir (vitrin sayfası, panel değil).
 *  2. BÖLÜM HATASI (ağ, yetki, veri): her bölüm kendi sonucuyla çizilir; biri okunamasa öteki çalışır, hata sözlük metniyle
 *     bölümün içinde görünür ve "tekrar dene" bağlantısı sayfanın kendisine döner. Ham hata ekrana gitmez. Genel bakışta ve menüde
 *     okunamayan sayı çizilmez ya da tire olur ("0" yazılıp yanıltılmaz).
 *  3. BAŞARI: kimlik kartı, yedi sekmeli menü ve seçili sekme (boş liste hata değildir).
 * Etkileşim istemci bileşenlerindedir; yazma işlemleri sunucu eylemleriyle yapılır. Metin `metin` prop'undan gelir; adresler (giriş,
 * tekrar dene, çıkış, anasayfa) rota tablosundan çözülüp verilir.
 */

export interface HesapSayfasiProps {
  metin: HesapMetni
  sekme: HesapSekmesi
  /** Firma (cari) kapısı: bayi sekmelerini açar; yoksa null (bayi sekmesi çizilmez, menüde görünmez). Sayfa `sekme`yi aynı kapıyla çözer. */
  kapi?: FirmaKapisi | null
  /** Oturumdaki kullanıcının görünen bilgisi (e-posta oturumdan; ad yoksa null, başlıkta e-postanın @ öncesi kullanılır). */
  kullanici: { ad: string | null; eposta: string | null }
  adresler: HesapSonucu<{ adresler: HesapAdresi[] }>
  profiller: HesapSonucu<{ profiller: HesapFaturaProfili[] }>
  /** İade kayıtları (İade ve servis özeti ve rozeti): okunamadıysa özet ve rozet "0" değil "–" olur (HT-3, HT-19). */
  iadeler: HesapSonucu<{ iadeler: HesapIade[] }>
  /** Siparişler (Siparişlerim sekmesi, menü rozeti, Genel bakış sayısı ve "Son siparişiniz"): okunamadıysa sayı "0" değil "–" olur, sekme "okunamadı" der (ALT-392 PR3, K1). */
  siparisler: HesapSonucu<{ siparisler: HesapSiparisi[]; toplam: number | null }>
  /** Gönderdiğim talepler (sekme ve menü rozeti): `hesap_taleplerim()` sonucu; okunamadıysa rozet "0" değil "–" olur, sekme "okunamadı" der (ALT-392). */
  talepler: HesapSonucu<{ talepler: HesapTalebi[]; toplam: number }>
  /** İletişim izinleri (Bilgilerim bölümü): `riza_durumum()` sonucu; yalnız Bilgilerim sekmesi seçiliyken okunur, diğer sekmelerde null. Okunamadıysa bölüm "okunamadı" der, "izin yok" demez (ALT-399). */
  izinler?: HesapSonucu<{ izinler: readonly RizaDurumu[] }> | null
  /** `?cikis=` geri dönüş iletisi (HT-4): çıkış ucu hata verdi ya da oturumu kapattı; yoksa null. */
  cikisDurumu?: CikisDurumu | null
  /** `ProductCard` sözcükleri (Son baktıklarınız, HB-13); sunucuda `kartMetniDilden`. */
  kartMetni?: Record<string, string>
  /** Giriş sayfasının adresi (rota tablosu); yoksa null (bağlantı çizilmez). */
  girisHref: string | null
  /** Bu sayfanın adresi ("tekrar dene"); yoksa null. */
  hesapHref: string | null
  /** Oturumu kapatan adres; yoksa null (çıkış bağlantısı çizilmez, ölü bağlantı konmaz). */
  cikisHref: string | null
  /** Ana sayfa adresi (kırıntı); yoksa null (kırıntıda düz yazı). */
  anasayfaHref: string | null
  dil: Dil
  /** Ürün gruplarının adresi (Teklif listem boş kartı); yoksa null. */
  urunlerHref: string | null
  /** Teklif formunun adresi; yoksa null. */
  teklifIsteHref: string | null
  /** Teknik destek sayfasının adresi (Gönderdiğim talepler boş kartı); yoksa null. */
  destekHref: string | null
  adresEylemleri: AdresEylemleri
  faturaEylemleri: FaturaProfiliEylemleri
  /** İletişim izni yazma eylemleri (sunucu eylemi); yoksa izin bölümü çizilmez. */
  izinEylemleri?: IzinEylemleri
  /** İade talebi eylemi (sunucu eylemi); yoksa "İade başlat" gönderemez ve "henüz açık değil" der (ALT-409). */
  iadeEylemleri?: IadeEylemleri
  /** "Yönetim paneli" satırının adresi; yalnız panel yetkisi olana sunucuda verilir (menüye iner), yoksa satır hiç çizilmez. */
  yonetimHref?: string | null
  /** Garanti sekmesinin boş durumu: `cari-yok` = hesap müşteri kaydıyla eşleşmedi, `bos` = eşleşti ama cihaz yok (varsayılan). Cihaz parkı kaynağı bağlanana dek satır verilmez. */
  garantiBos?: 'cari-yok' | 'bos'
}

/** İade ve servis ekranının sunucu eylemleri. Servis talebi yoktur (kaynak açılana dek servis formu gönderilmez). */
export interface IadeEylemleri {
  talepAc: (girdi: IadeEylemGirdisi) => Promise<IadeEylemSonucu>
}

const KAP_STILI = {
  width: '100%',
  boxSizing: 'border-box',
  /* Yan dolgu ve 1440 sınırı `hesap.css` [data-hesap-kap] kuralındadır (prototip dış kabı: `max(--space-page, (100% - --icerik-max) / 2)`, telefonda 16): 1604'te satır 1440 ortalı,
     375'te içerik 343. Bu sayfada kabuk bu dolguyu VERMİYOR (3102 ölçümü: 375'te x=0, 1024'te menü x=0, 1604'te içerik 1300). Burada yalnız üst dolgu (nav + satır prototip h1 hizası). */
  paddingTop: 'var(--bosluk-28)',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-block)',
  fontFamily: 'var(--font-sans)',
} as const

function oturumYokMu(sonuc: HesapSonucu<object>): boolean {
  return sonuc.tur === 'hata' && sonuc.kod === 'oturum_yok'
}

export function HesapSayfasi({
  metin,
  sekme,
  kapi = null,
  kullanici,
  adresler,
  profiller,
  iadeler,
  siparisler,
  talepler,
  izinler = null,
  cikisDurumu = null,
  kartMetni = {},
  girisHref,
  hesapHref,
  cikisHref,
  anasayfaHref,
  dil,
  urunlerHref,
  teklifIsteHref,
  destekHref,
  adresEylemleri,
  faturaEylemleri,
  izinEylemleri,
  iadeEylemleri,
  yonetimHref = null,
  garantiBos = 'bos',
}: HesapSayfasiProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)

  const cikisKutusu = (oturumVar: boolean) =>
    cikisDurumu === null || (oturumVar && cikisDurumu === 'giris') ? null : (
      // "Oturumunuz kapatıldı" yalnız oturum gerçekten yokken söylenir: oturumlu kullanıcı ?cikis=giris bağlantısını açsa da yanlış güven verilmez.
      <VerdictBox hal={cikisDurumu === 'hata' ? 'yetmez' : 'bilgi'} etiket={null}>
        {cikisDurumu === 'hata' ? m('hesap.cikis.hata') : m('hesap.cikis.giris')}
      </VerdictBox>
    )

  if (oturumYokMu(adresler) || oturumYokMu(profiller) || oturumYokMu(iadeler) || oturumYokMu(siparisler) || oturumYokMu(talepler) || (izinler !== null && oturumYokMu(izinler))) {
    return (
      <main id="icerik" data-hesap-kap="" style={KAP_STILI}>
        <PageTitle baslik={m('hs.baslik-giris')} />
        {cikisKutusu(false)}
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

  const sirali = menuSirasi(bayiSekmeleri(kapi))
  // Kapıdan geçmeyen bayi sekmesi hiç çizilmez (sayfa da Genel bakışa düşürür; burada ikinci savunma).
  const gorunen: HesapSekmesi = sirali.includes(sekme) ? sekme : 'genel'
  const altAnahtari = SEKME_ALT_ANAHTARLARI[gorunen]
  // Prototip Hesap.dc 184/196: Teklif listem başlık altı, firma (unvanlı) oturumda "{unvan} · {rol}" olur; aksi hâlde açıklama liste boş ya da dolu çizilir.
  const unvan = kapi?.firma === true ? (kapi.unvan?.trim() ?? '') : ''
  const firmaRolu = kapi?.rol
  const altMetni =
    gorunen === 'teklif' && firmaRolu !== undefined && unvan !== ''
      ? m('hb.firma-rol').replace('{unvan}', () => unvan).replace('{rol}', () => m(`hb.rol-${firmaRolu}` as HesapAnahtari))
      : altAnahtari === undefined
        ? undefined
        : m(altAnahtari as HesapAnahtari)
  const ad = kimlikAdi(kullanici.ad, kullanici.eposta)
  const adresSayisi = adresler.tur === 'tamam' ? adresler.adresler.length : null
  // İade okunamadıysa özet ve rozet null ("–" ve okunamadı ipucu); kayıt yoksa 0 (ayrı durum).
  const iadeOzet = iadeler.tur === 'tamam' ? iadeOzeti(iadeler.iadeler) : null
  // Sayı GERÇEK toplamdır (liste en çok 100 satır çizer, sayı 100'de takılmaz). Sipariş okunamadıysa ya da sayı gelmediyse null ("–" ve okunamadı ipucu), kayıt yoksa 0 (ayrı durum); "Son siparişiniz" yalnız sipariş varsa (en yeni: liste en yeni önce).
  const siparisSayisi = siparisler.tur === 'tamam' ? siparisler.toplam : null
  const sonSiparis = siparisler.tur === 'tamam' ? (siparisler.siparisler[0] ?? null) : null
  // Talep sayısı da GERÇEK toplamdır; okunamadıysa null ("–"), hesaba bağlı talep yoksa 0 (ayrı durum).
  const talepSayisi = talepler.tur === 'tamam' ? talepler.toplam : null
  // Prototip (ALT-392, A1/A3/A4): Genel bakış, Gönderdiğim talepler ve İade ve servis h1'i karşılamadır ("Merhaba, {ad}"); öteki sekmelerde sekme adı.
  const karsilama = ad !== '' ? m('hs.merhaba').replace('{ad}', () => ad) : m('hs.baslik-giris')
  const baslik = gorunen === 'genel' || gorunen === 'talepler' || gorunen === 'iade-servis' ? karsilama : sadeEtiket(m(SEKME_BASLIK_ANAHTARLARI[gorunen] as HesapAnahtari))

  return (
    <main id="icerik" data-hesap-kap="" style={KAP_STILI}>
      <nav aria-label={m('pn.konum')} style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
        {anasayfaHref === null ? m('tx.e_anasayfa') : <a href={anasayfaHref}>{m('tx.e_anasayfa')}</a>}
        <span aria-hidden="true"> › </span>
        <span>{m('hs.baslik-giris')}</span>
      </nav>
      <div data-hesap-yerlesim="">
        <HesapMenusu
          metin={metin}
          sekme={gorunen}
          sekmeler={sirali}
          ad={kullanici.ad?.trim() ?? ''}
          eposta={kullanici.eposta}
          sayilar={{ talepler: talepSayisi, iadeServis: iadeOzet === null ? null : iadeOzet.toplam, siparisler: siparisSayisi, adresler: adresSayisi }}
          cikisHref={cikisHref}
          yonetimHref={yonetimHref}
        />
        <div data-hesap-icerik="" style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)' }}>
          {cikisKutusu(true)}
          {gorunen === 'iade-servis' ? (
            // h1 karşılamadır; "İade ve Servis" kart başlığıdır ve iki başlatma düğmesi onunla aynı satırdadır (HT-18, prototip A4): ekranın kendisi çizer, durum (açık panel) orada yaşar.
            // Tarayıcıya yalnız gerekli alanlar gider: iade kayıtları (admin_notes ve refund_amount zaten okunmaz), sipariş seçicinin id, no, tarih ve kalem (id, ad, adet) alanları.
            <IadeServis
              metin={metin}
              karsilama={karsilama}
              dil={dil}
              adresler={adresler.tur === 'tamam' ? adresler.adresler.map(({ id, label, district, city }) => ({ id, label, district, city })) : []}
              iadeler={iadeler.tur === 'tamam' ? iadeler.iadeler : null}
              siparisler={siparisler.tur === 'tamam' ? iadeSiparisleri(siparisler.siparisler) : null}
              yenileHref={hesapHref === null ? undefined : `${hesapHref}${sekmeHref('iade-servis')}`}
              iadeEylemi={iadeEylemleri?.talepAc}
              garantiBos={garantiBos}
            />
          ) : (
            <PageTitle baslik={baslik} alt={altMetni} />
          )}
          {gorunen === 'hizli-siparis' ? <HizliSiparis metin={metin} /> : null}
          {gorunen === 'hesap-durumu' ? <HesapDurumu metin={metin} /> : null}
          {gorunen === 'belgelerim' ? <Belgelerim metin={metin} /> : null}
          {gorunen === 'kisiler' ? <Kisiler metin={metin} /> : null}
          {gorunen === 'genel' ? (
            // Prototip (Hesap.dc `ozSekme`): başlığın altında bölümler 28 aralıkla tek sütundadır (başlık ↔ gövde 24).
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-28)' }}>
              <GenelBakis metin={metin} dil={dil} siparisSayisi={siparisSayisi} sonSiparis={sonSiparis} adresSayisi={adresSayisi} />
              <TeklifListem metin={metin} dil={dil} urunlerHref={urunlerHref} teklifIsteHref={teklifIsteHref} onizleme />
              <SonBaktiklariniz metin={metin} kartMetni={kartMetni} dil={dil} />
            </div>
          ) : null}
          {gorunen === 'teklif' ? <TeklifListem metin={metin} dil={dil} urunlerHref={urunlerHref} teklifIsteHref={teklifIsteHref} onizleme={false} /> : null}
          {gorunen === 'talepler' ? (
            // Müşterinin kendi talepleri `hesap_taleplerim()` RPC'sinden gelir (kimlik oturumdan; `satis_talep.kullanici_id`). Kullanıcı kimliğini yazan uç yayına girene dek
            // ve geçmiş kayıtlar için liste boş döner: boş durum çizilir, gizlenmez (onaylı karar 6) ama "talebiniz yok" demez (`talepler.tsx`).
            <Talepler metin={metin} dil={dil} talepler={talepler} destekHref={destekHref} yenileHref={hesapHref === null ? undefined : `${hesapHref}${sekmeHref('talepler')}`} />
          ) : null}
          {gorunen === 'siparisler' ? (
            <Siparisler metin={metin} dil={dil} siparisler={siparisler} urunlerHref={urunlerHref} destekHref={destekHref} yenileHref={hesapHref === null ? undefined : `${hesapHref}${sekmeHref('siparisler')}`} />
          ) : null}
          {gorunen === 'adresler' ? (
            <AdresDefteri
              metin={metin}
              adresler={adresler.tur === 'tamam' ? adresler.adresler : []}
              hataAnahtari={adresler.tur === 'hata' ? adresler.sozlukAnahtari : undefined}
              eylemler={adresEylemleri}
              girisHref={girisHref ?? undefined}
              yenileHref={hesapHref ?? undefined}
            />
          ) : null}
          {gorunen === 'bilgiler' ? (
            <>
              <section
                aria-label={m('hs.bilgilerim')}
                style={{
                  padding: 'var(--bosluk-16)',
                  background: 'hsl(var(--surface-card))',
                  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
                  borderRadius: 'var(--radius-kart)',
                }}
              >
                <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 'var(--bosluk-8) var(--bosluk-24)' }}>
                  {/* Prototip A7: E-posta önce, Ad soyad sonra. */}
                  {kullanici.eposta === null ? null : (
                    <>
                      <dt style={{ fontWeight: 600 }}>{m('hs.eposta')}</dt>
                      <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{kullanici.eposta}</dd>
                    </>
                  )}
                  {kullanici.ad === null || kullanici.ad.trim() === '' ? null : (
                    <>
                      <dt style={{ fontWeight: 600 }}>{m('hs.ad')}</dt>
                      <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{kullanici.ad}</dd>
                    </>
                  )}
                </dl>
              </section>
              {/* Prototip HB-41 koşulu: oturumda e-posta VAR (hatırlatma e-postaya gider; e-postasız hesapta rıza anlamsızdır). */}
              {izinler === null || izinEylemleri === undefined || kullanici.eposta === null ? null : (
                <Izinler metin={metin} dil={dil} izinler={izinler} eylemler={izinEylemleri} girisHref={girisHref ?? undefined} yenileHref={hesapHref === null ? undefined : `${hesapHref}${sekmeHref('bilgiler')}`} />
              )}
              <FaturaProfilleri
                metin={metin}
                profiller={profiller.tur === 'tamam' ? profiller.profiller : []}
                hataAnahtari={profiller.tur === 'hata' ? profiller.sozlukAnahtari : undefined}
                eylemler={faturaEylemleri}
                girisHref={girisHref ?? undefined}
                yenileHref={hesapHref ?? undefined}
              />
            </>
          ) : null}
        </div>
      </div>
    </main>
  )
}
