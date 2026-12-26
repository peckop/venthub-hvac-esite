import { Fragment } from 'react'
import { BelgeOnizle } from '@/components/ds/belge/BelgeOnizle'
import type { BelgeMetni } from '@/components/ds/belge/metin'
import type { BelgeSaticisi } from '@/components/ds/belge/tipler'
import { SecimKaydi } from '@/components/ds/product/SecimKaydi'
import type { Dil } from '@/lib/dil'
import { ONAY_UCLARI_ACIK } from '@/lib/teklif/gonderim'
import { iskontoYaz, miktarYaz, ozetParaYaz, paraYaz, tarihYaz } from '@/lib/teklif/onay/bicim'
import type { TeklifOnayEylemleri } from '@/lib/teklif/onay/eylemler'
import { KOSUL_ANAHTARLARI, kararDurumu, secimKaydiCoz, type KosulAnahtari, type TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'
import { teklifBelgeVerisi } from './belge-esle'
import { KararKutusu } from './karar-kutusu'
import { teklifOnayMetni, type TeklifOnayMetni } from './metin'
import '@/styles/belge-cikti.css'
import './teklif-onay.css'

/**
 * Müşteri TEKLİF ONAY ekranı (STS-52, şartname TSR-200, TO-1..TO-27). Sunucu bileşenidir (kural 4): görünüm modelini ve düz metni
 * alır, kalem tablosunu, toplamları, koşulları ve sorumluyu çizer; yalnız etkileşimli sağ sütun (`KararKutusu`) istemcidir.
 * Bu dosya `@/i18n`'i içe almaz: metin `metin` prop'undan gelir (sayfa `teklifOnayMetniDilden` ile hazırlar).
 *
 * Yerleşim (TO-9): sol sütun özet, kalemler, toplamlar, koşullar; sağ sütun ÜSTTEN başlar, içinde A4 belge önizlemesi (STS-92; prototipte iframe,
 * burada `BelgeOnizle` doğrudan gömülü), altında karar kutusu ve sorumlu kutusu TEK yapışkan sarmalayıcıda (üstten 24; prototipteki sağ aside, Tasarım kararı 22 Aralık).
 * 375'te tek sütundur: DOM sırası sol sonra sağdır, yani karar kutusu kalemlerden SONRA gelir. Portal başlığı site menüsü değildir
 * (TO-1); sayfa içi bir çubuktur ve `main` içinde durur (ikinci bir sayfa başlığı ana işaretçisi doğurmaz). Bu dosya alt bilgi ÇİZMEZ: sayfa kendi rota grubundadır (`app/[lang]/(teklif-onay)`), site kabuğu (menü, şerit) çizilmez; çerez bandı ve YALNIZ TELEFON yerleşimli alt bilgi (prototip 375'te çizer, 1366'da çizmez; STS-132) grubun düzenindedir (STS-92, TO-26).
 *
 * ⛔ UÇLAR YOK: `ucAcik` varsayılanı `ONAY_UCLARI_ACIK`tır (kapalı). Sayfa `eylemler` vermez; düğmeler "Gönderim henüz açık değil" der.
 * Müşteri modeli maliyet, kâr, alış ve iç not taşımaz (tipte yok): bu dosya modelin dışından alan okumaz (TO-5).
 */
export interface TeklifOnaySayfasiProps {
  gorunum: TeklifOnayGorunumu
  metin: TeklifOnayMetni
  dil: Dil
  /** Bugünün Türkiye günü (`YYYY-MM-DD`); sayfa hesaplar, görünüm saat okumaz. */
  bugun: string
  /** Satış kipi açık mı: tüketici onayları yalnız açıkken çizilir (TO-13). */
  satisKipiAcik: boolean
  ucAcik?: boolean | undefined
  eylemler?: TeklifOnayEylemleri | undefined
  /** A4 belge önizlemesinin metni (sayfa `belgeMetniDilden` ile hazırlar). Verilmezse önizleme alanı "Henüz açık değil" der. */
  belgeMetin?: BelgeMetni | undefined
  /** Satıcı künyesi (veri sağlayıcıdan). Tam gelmedikçe belge çizilmez; bugün hiçbir çağıran vermez. */
  kunye?: BelgeSaticisi | undefined
  /** ÖNİZLEME ÖRNEĞİ (`?ornek=1`, yalnız canlı olmayan yayın): belge künye tam olmasa da prototipteki gibi çizilir. Gerçek yolda hiç verilmez. */
  belgeOrnek?: boolean | undefined
  adresler: { onBilgi: string | null; mesafeli: string | null }
}

const KOSUL_ETIKETLERI: Readonly<Record<KosulAnahtari, string>> = {
  odeme: 'ta.kt-odeme',
  teslim: 'ta.kt-teslim',
  garanti: 'ta.kt-garanti',
  montaj: 'js.Montaj',
  kur: 'ta.kt-kur',
  genel: 'ta.kt-genel',
}

/** Yeni sürüm bağlantısı yalnız site içi yoldan çizilir (`/` ile başlar; `//` ve ters bölü yok). */
function siteIciAdres(adres: string | null | undefined): string | null {
  if (typeof adres !== 'string') return null
  // Tarayıcı sekme, satır sonu ve kontrol karakterlerini adresten SİLER ("/\t/x" → "//x": şemasız dış adres); boşluk da reddedilir.
  for (const harf of adres) {
    const kod = harf.codePointAt(0) ?? 0
    if (kod <= 0x20 || (kod >= 0x7f && kod <= 0x9f) || harf === '\\') return null
  }
  return adres.startsWith('/') && !adres.startsWith('//') ? adres : null
}

/** Telefon ya da WhatsApp numarasından yalnız rakamlar (başta `+` korunur); rakam yoksa null. */
function numara(ham: string | null): { rakam: string; arti: boolean } | null {
  if (ham === null) return null
  const rakam = ham.replace(/\D/g, '')
  return rakam === '' ? null : { rakam, arti: ham.trim().startsWith('+') }
}

const EPOSTA = /^[^\s@?&#]+@[^\s@?&#]+$/

export function TeklifOnaySayfasi({ gorunum: g, metin, dil, bugun, satisKipiAcik, ucAcik = ONAY_UCLARI_ACIK, eylemler, belgeMetin, kunye, belgeOrnek, adresler }: TeklifOnaySayfasiProps) {
  const M = (anahtar: string, degerler?: Readonly<Record<string, string | number>>) => teklifOnayMetni(metin, anahtar, degerler)
  const dsDil = dil === 'en' ? 'EN' : 'TR'
  const para = (tutar: number) => paraYaz(tutar, g.para)
  // Özet şeridi ve karar kutusundaki genel toplam simge ÖNDE ("₺14.976,58"); tablo ve toplamlar simge sonda (prototip).
  const ozetPara = (tutar: number) => ozetParaYaz(tutar, g.para)
  const d = kararDurumu({ durum: g.durum, gecerlilik: g.gecerlilik, toplamlar: g.toplamlar, kalemler: g.kalemler }, bugun)
  const kimlik = `${M('bl.tur-teklif')} · ${g.no}`

  // Geçerlilik metni: tarih yoksa ya da teklif kabul edilmişse boş (hücre ve satır çizilmez).
  const gecerlilik = d.gun === null || d.kabul ? '' : d.bitti ? M('mo.suresi') : M('mo.gecerli', { n: d.gun })

  const kalemSayisi = g.kalemler.length === 0 ? '' : g.kalemler.length === 1 ? M('teklifOnay.kalem-1') : M('ql.bolum-n', { n: g.kalemler.length })
  const kosullar = KOSUL_ANAHTARLARI.map((k) => [k, (g.kosullar[k] ?? '').trim()] as const).filter(([, deger]) => deger !== '')

  // Karar kutusu metinleri sunucuda hesaplanır (istemci yalnız düz metin alır).
  const durumAdi = d.bitti ? M('mo.suresi') : M(`bl.d-${g.durum}`)
  const kapali = d.kapali ? (d.eskiSurum ? { baslik: M('mo.yeni-surum'), alt: M('mo.yeni-surum-alt') } : { baslik: M('mo.kapali'), alt: M('mo.kapali-alt', { d: durumAdi }) }) : null
  const kabulOzeti = d.kabul
    ? [
        M('mo.kabul-alt', {
          ad: g.kabul === null ? '–' : [g.kabul.ad, g.kabul.unvan ?? ''].filter((x) => x.trim() !== '').join(' · ') || '–',
          tarih: tarihYaz(g.kabul?.tarih ?? null),
        }),
        g.kabul?.tuketici === true ? M('mo.kopya-tuketici') : M('mo.kopya'),
      ].join(' ')
    : null

  // Üç satır HER ZAMAN vardır (TO-24, REC-425); geçerli değer yoksa `ad` ve `href` null kalır ve kutu "—" çizer.
  const telHam = g.iletisim?.tel ?? null
  const tel = numara(telHam)
  const eposta = g.iletisim?.eposta?.trim() ?? ''
  const wa = numara(g.iletisim?.whatsapp ?? null)
  const iletisim: Array<{ anahtar: 'tel' | 'eposta' | 'whatsapp'; ad: string | null; href: string | null; disarida: boolean }> = [
    { anahtar: 'tel', ad: telHam !== null && tel !== null ? telHam : null, href: tel !== null ? `tel:${tel.arti ? '+' : ''}${tel.rakam}` : null, disarida: false },
    { anahtar: 'eposta', ad: EPOSTA.test(eposta) ? eposta : null, href: EPOSTA.test(eposta) ? `mailto:${eposta}` : null, disarida: false },
    {
      anahtar: 'whatsapp',
      ad: wa !== null ? M('t.whatsapp-ile-yaz') : null,
      href: wa !== null ? `https://wa.me/${wa.rakam}?text=${encodeURIComponent(M('mo.wa-mesaj', { no: g.no }))}` : null,
      disarida: true,
    },
  ]

  // A4 belge (sürüm 3). Metin verilmemişse ya da sayılar ekrandaki toplamla tutmuyorsa belge ÇİZİLMEZ (`belge-esle.ts`).
  const belge = belgeMetin === undefined ? null : teklifBelgeVerisi(g, (k) => M(KOSUL_ETIKETLERI[k]), d.bitti, kunye, { ornek: belgeOrnek === true })

  const hucre = (etiket: string, deger: string, uyari = false) => (
    <div data-ozet-hucre="" {...(uyari ? { 'data-uyari': '' } : {})}>
      <span>{etiket}</span>
      <strong title={deger}>{deger}</strong>
    </div>
  )

  return (
    <main id="icerik" data-teklif-onay="" data-tur="teklif-onay">
      <header data-parca="MusteriPortalBaslik" className="to-ust">
        <strong>{g.firma ?? ''}</strong>
        <span>{kimlik}</span>
      </header>
      <div className="to-cerceve">
        <div className="to-ikili">
          <div className="to-sol" data-sol-sutun="">
            <section className="to-kutu" data-bolum="ozet">
              <div className="to-kutu-ust">
                <h1>{M('mo.baslik')}</h1>
                <span>{kimlik}</span>
              </div>
              <div className="to-ozet-serit">
                {hucre(M('tk.genel'), ozetPara(g.toplamlar.genel))}
                {gecerlilik !== '' ? hucre(M('tk.a-gecerlilik'), gecerlilik, d.uyari) : null}
                {g.musteri !== null && g.musteri.trim() !== '' ? hucre(M('tk.ad-musteri'), g.musteri) : null}
                {hucre(M('tk.a-tarih'), tarihYaz(g.tarih))}
              </div>
            </section>

            <section className="to-kutu" data-bolum="kalemler">
              <div className="to-kutu-ust">
                <h2>{M('tk.kalemler')}</h2>
                <span data-kalem-sayisi="">{kalemSayisi}</span>
              </div>
              <table className="to-tablo">
                <colgroup>
                  <col data-kol="ad" />
                  <col data-kol="adet" />
                  <col data-kol="fiyat" />
                  <col data-kol="isk" />
                  <col data-kol="tutar" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">{M('ql.urun')}</th>
                    <th scope="col" className="sag">
                      {M('ql.adet')}
                    </th>
                    <th scope="col" className="sag">
                      {M('ql.fiyat')}
                    </th>
                    <th scope="col" className="sag">
                      {M('ql.isk')}
                    </th>
                    <th scope="col" className="sag">
                      {M('ql.tutar')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {g.kalemler.map((k, i) => {
                    const secim = secimKaydiCoz(k.selection_context)
                    return (
                      <Fragment key={i}>
                        <tr data-kalem="">
                          {/* STS-132: ad ve açıklama CSS ile tek satıra kısalır (üç nokta); tam metin DOM'da durur (ekran okuyucu okur) ve title'da görünür. */}
                          <td data-ad-hucre="">
                            <div className="to-kalem-ad" title={k.ad}>
                              {k.ad}
                            </div>
                            {k.aciklama !== null && k.aciklama.trim() !== '' ? (
                              <div className="to-kalem-aciklama" title={k.aciklama}>
                                {k.aciklama}
                              </div>
                            ) : null}
                          </td>
                          <td className="sag">{miktarYaz(k.miktar, dil)}</td>
                          <td className="sag">{k.fiyat === null ? '' : para(k.fiyat)}</td>
                          <td className="sag">{iskontoYaz(k.iskontolar)}</td>
                          <td className="sag">{para(k.tutar)}</td>
                        </tr>
                        {secim !== null ? (
                          <tr data-secim-satiri="">
                            <td colSpan={5}>
                              <SecimKaydi kayit={secim} metin={metin} dil={dsDil} />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
              {/* STS-142: prototip `pt-satir-ikili`: tek satır, hücreler eşit aralıklı (1366) ve daralınca hücre içinde kendi satırlarına iner (375: iki satır = 36,37). */}
              <div data-toplamlar="">
                <div>
                  <span>{M('ql.ara-toplam')}</span> <strong>{para(g.toplamlar.araToplam)}</strong>
                </div>
                <div>
                  <span>{M('ql.kdv')}</span> <strong>{para(g.toplamlar.kdv)}</strong>
                </div>
                <div>
                  <span>{M('tk.genel')}</span> <strong>{para(g.toplamlar.genel)}</strong>
                </div>
              </div>
            </section>

            {kosullar.length > 0 ? (
              <section className="to-kutu" data-bolum="kosullar">
                <div className="to-kutu-ust">
                  <h2>{M('tk.kosullar')}</h2>
                </div>
                <div className="to-kutu-ic">
                  {kosullar.map(([k, deger]) => (
                    <div key={k} className="to-kosul" data-kosul="">
                      <span>{M(KOSUL_ETIKETLERI[k])}</span>
                      <span>{deger}</span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          <div className="to-sag" data-sag-sutun="">
            {/* TO-9: karar kutusu ve altındaki sorumlu kutusu TEK yapışkan sarmalayıcıda (üstten 24); sağ sütun üstten başlar. */}
            <div data-sag-yapiskan="" style={{ position: 'sticky', top: 'var(--bosluk-24)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {/* STS-142 (TASARIM kararı): belge önizleme ve karar kutusu prototipteki gibi TEK beyaz kartın içinde (pt-kutu > pt-onay-kutu-ic); sorumlu kutusu kartın ALTINDA ayrı kutu. */}
            <div className="to-kutu to-sag-kart" data-sag-kart="">
              <div className="to-sag-ic">
            {/* STS-92: A4 belge önizlemesi karar kutusunun ÜSTÜNDE, aynı sağ sütunda (prototip: iframe; burada doğrudan gömülü, kutu zoom'lu kâğıdın boyunda). */}
            <section
              data-belge-onizleme=""
              aria-label={M('mo.belge')}
              tabIndex={0}
              className="to-belge"
            >
              {belge !== null && belgeMetin !== undefined ? (
                <BelgeOnizle metin={belgeMetin} dil={dil} tur="teklif" veri={belge} pay={16} />
              ) : (
                <p data-belge-yok="" className="to-not" style={{ margin: 0, padding: 'var(--bosluk-16)' }}>
                  {M('odeme.henuz-acik-degil')}
                </p>
              )}
            </section>
            <KararKutusu
              metin={metin}
              dil={dil}
              kimlik={kimlik}
              genelAd={M('tk.genel')}
              genel={ozetPara(g.toplamlar.genel)}
              surum={g.surum}
              gorulenToplam={g.toplamlar.araToplam}
              haricToplam={para(g.toplamlar.araToplam)}
              paraBirimi={g.para}
              gecerlilik={gecerlilik}
              uyari={d.uyari}
              islem={d.islem}
              kabulOzeti={kabulOzeti}
              kapali={kapali}
              yeniSurumAdres={siteIciAdres(g.yeniSurum?.adres)}
              /* BİLİNÇLİ FARK (STS-142): prototip örnekte iki tüketici onay kutusunu (ön bilgilendirme, mesafeli satış) gösterir; sitede satış kipi kapalıyken ÇİZİLMEZ (kip 'kapali-hazir'; yasal metinler MEVZUAT onayına bağlı, TO-13). */
              tuketiciOnayi={g.tuketiciMi && satisKipiAcik}
              yasalAdresler={adresler}
              imzaliDosyaAdi={g.imzaliDosyaAdi}
              iletisim={iletisim}
              ucAcik={ucAcik}
              {...(eylemler !== undefined ? { eylemler } : {})}
            />
              </div>
            </div>
            {g.sorumlu !== null && g.sorumlu.trim() !== '' ? (
              <section className="to-kutu to-sorumlu" data-bolum="sorumlu">
                <div className="to-kutu-ic">
                  <div>
                    <strong>{g.sorumlu}</strong>
                  </div>
                  <div className="to-not">{M('teklifOnay.satis-sorumlusu')}</div>
                </div>
              </section>
            ) : null}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
