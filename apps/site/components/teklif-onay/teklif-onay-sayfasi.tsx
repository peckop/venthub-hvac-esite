import type { ReactNode } from 'react'
import { BelgeOnizle } from '@/components/ds/belge/BelgeOnizle'
import type { BelgeMetni } from '@/components/ds/belge/metin'
import type { BelgeSaticisi } from '@/components/ds/belge/tipler'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { Timeline } from '@/components/ds/erp/Timeline'
import { Card } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import { ONAY_UCLARI_ACIK } from '@/lib/teklif/gonderim'
import { asamaAdimlari } from '@/lib/teklif/onay/asama'
import { paraYaz, tarihYaz } from '@/lib/teklif/onay/bicim'
import type { TeklifOnayEylemleri } from '@/lib/teklif/onay/eylemler'
import { kararDurumu, type KosulAnahtari, type TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'
import { teklifBelgeVerisi } from './belge-esle'
import { KararSutunu } from './karar-sutunu'
import { teklifOnayMetni, type TeklifOnayMetni } from './metin'
import { TeklifSerit } from './teklif-serit'
import '@/styles/belge-cikti.css'

/**
 * Müşteri TEKLİF ONAY ekranı, v3 (STS-148, şartname TO3-1..TO3-31; prototip `templates/teklif-onay/TeklifOnay.dc.html`). Sunucu bileşenidir (kural 4):
 * görünüm modelini ve düz metni alır; başlık, aşama şeridi ve A4 belgeyi çizer; yalnız etkileşimli karar sütunu (`KararSutunu`) istemcidir.
 * Bu dosya `@/i18n`'i içe almaz: metin `metin` prop'undan gelir (sayfa `teklifOnayMetniDilden` ile hazırlar).
 *
 * Sayfa = vitrin kabuğu (menü, kırıntı, alt bilgi: rota grubunun `SiteShell`'i, TO3-3) + başlık + aşama şeridi + SOL büyük belge + SAĞ karar sütunu.
 * Kalem tablosu, toplamlar, koşullar ve sorumlu sayfada DEĞİL belgenin içindedir (`belge-esle.ts`, TO3-9). Yerleşim yalnız `flex-wrap: wrap-reverse`
 * ve `flex-basis`'ten gelir, `@media` yoktur (TO3-8, şablon gibi): dar genişlikte karar sütunu belgenin ÜSTÜNE sarar.
 *
 * ⛔ UÇLAR YOK: `ucAcik` varsayılanı `ONAY_UCLARI_ACIK`tır (kapalı). Sayfa `eylemler` vermez; düğmeler "Gönderim henüz açık değil" der.
 * Müşteri modeli maliyet, kâr, alış ve iç not taşımaz (tipte yok): bu dosya modelin dışından alan okumaz.
 * Seçim özeti (TO3-28, S-2) UYGULANMAZ: v3'te kalem tablosu belgenin içindedir ve yeri açık sorudur.
 */
export interface TeklifOnaySayfasiProps {
  gorunum: TeklifOnayGorunumu
  metin: TeklifOnayMetni
  /** Sayfa dili: sayfa (rota) çözer; teklifin belge dili varsa o kazanır (S-7). Kök etiketin `lang` değeri budur. */
  dil: Dil
  /** Telefon düzeni (kabuğun ilk çizim ölçüsü): başlık ve aşama şeridi boyunu buna göre alır. */
  mobil?: boolean | undefined
  /** Bugünün Türkiye günü (`YYYY-MM-DD`); sayfa hesaplar, görünüm saat okumaz. */
  bugun: string
  /** Satış kipi açık mı: tüketici onayları yalnız açıkken çizilir (TO3-14). */
  satisKipiAcik: boolean
  ucAcik?: boolean | undefined
  eylemler?: TeklifOnayEylemleri | undefined
  /** A4 belge önizlemesinin metni (sayfa `belgeMetniDilden` ile hazırlar). Verilmezse belge alanı "Henüz açık değil" der. */
  belgeMetin?: BelgeMetni | undefined
  /** Satıcı künyesi (veri sağlayıcıdan). Tam gelmedikçe belge çizilmez; bugün hiçbir çağıran vermez. */
  kunye?: BelgeSaticisi | undefined
  /** ÖNİZLEME ÖRNEĞİ (`?ornek=1`, yalnız canlı olmayan yayın): belge künye tam olmasa da prototipteki gibi çizilir. Gerçek yolda hiç verilmez. */
  belgeOrnek?: boolean | undefined
  adresler: { onBilgi: string | null; mesafeli: string | null; anasayfa: string }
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

const SATIR_CIZGISI = 'var(--cizgi-ince) solid hsl(var(--border-row))'

export function TeklifOnaySayfasi({ gorunum: g, metin, dil, mobil = false, bugun, satisKipiAcik, ucAcik = ONAY_UCLARI_ACIK, eylemler, belgeMetin, kunye, belgeOrnek, adresler }: TeklifOnaySayfasiProps) {
  const M = (anahtar: string, degerler?: Readonly<Record<string, string | number>>) => teklifOnayMetni(metin, anahtar, degerler)
  const para = (tutar: number) => paraYaz(tutar, g.para, dil)
  const d = kararDurumu({ durum: g.durum, gecerlilik: g.gecerlilik, toplamlar: g.toplamlar, kalemler: g.kalemler }, bugun)
  const kimlik = `${M('bl.tur-teklif')} · ${g.no}`

  // Geçerlilik metni: tarih yoksa ya da teklif kabul edilmişse boş (satır çizilmez).
  const gecerlilik = d.gun === null || d.kabul ? '' : d.bitti ? M('mo.suresi') : M('mo.gecerli', { n: d.gun })

  // Kapalı kutu: {d} = bitti ? "Geçerlilik süresi doldu" : "bl.d-<durum>" (durumdan bağımsız, TO3-18 Tasarım düzeltmesi 3).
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

  // Aşama şeridi (TO3-7): her durumda çizilir (S-4: kiracı anahtarı yok, varsayılan açık).
  const asama = asamaAdimlari(g.durum).map((a) => ({ id: a.id, ad: M(a.anahtar), durum: a.durum, ...(a.durumKod !== undefined ? { durumKod: a.durumKod } : {}) }))

  // A4 belge (sürüm 3). Metin verilmemişse ya da sayılar ekrandaki toplamla tutmuyorsa belge ÇİZİLMEZ (`belge-esle.ts`).
  const belge = belgeMetin === undefined ? null : teklifBelgeVerisi(g, (k) => M(KOSUL_ETIKETLERI[k]), d.bitti, kunye, { ornek: belgeOrnek === true })

  // Ödeme planı ve ekler: veri yoksa kart ÇİZİLMEZ (S-1; prototip `planVar` / `ekVar`).
  const plan = (g.odemePlani ?? []).filter((s) => s.ad.trim() !== '')
  const ekler = (g.ekler ?? []).filter((e) => e.ad.trim() !== '')
  const planKarti: ReactNode =
    plan.length > 0 ? (
      <Card>
        <div data-mo-plan="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
          <SectionHeading seviye={3} baslik={M('mo.plan')} />
          {plan.map((s, i) => (
            <div
              key={i}
              data-plan-satiri=""
              style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--bosluk-4) var(--bosluk-12)', padding: 'var(--bosluk-6) 0', borderTop: SATIR_CIZGISI, fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))' }}
            >
              <span style={{ minWidth: 0 }}>{s.ad}</span>
              <span style={{ display: 'flex', gap: 'var(--bosluk-12)' }}>
                <span style={{ color: 'hsl(var(--text-body))' }}>{tarihYaz(s.tarih)}</span>
                <b style={{ fontWeight: 600 }}>{para(s.tutar)}</b>
              </span>
            </div>
          ))}
        </div>
      </Card>
    ) : null
  const eklerKarti: ReactNode =
    ekler.length > 0 ? (
      <Card>
        <div data-mo-ekler="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
          <SectionHeading seviye={3} baslik={M('mo.ekler')} alt={M('mo.ek-not')} />
          {ekler.map((e, i) => (
            <span key={i} data-ek-satiri="" style={{ fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))', padding: 'var(--bosluk-4) 0', borderTop: SATIR_CIZGISI, overflowWrap: 'anywhere' }}>
              {e.ad}
            </span>
          ))}
        </div>
      </Card>
    ) : null

  // Mesaj geçmişi: "{Satıcı | Siz} · {tarih}" + metin (kartın kendisi her durumda çizilir, TO3-23).
  const mesajlar = (g.mesajlar ?? []).map((x) => ({ kim: [M(x.yon === 'satici' ? 'mo.pm-satici' : 'mo.pm-siz'), tarihYaz(x.tarih)].filter((y) => y !== '').join(' · '), metin: x.metin }))

  // İletişim (TO3-26): yalnız geçerli değeri olan satır çizilir; üçü de yoksa bölüm çizilmez. Numara ya da e-posta uydurulmaz.
  const telHam = g.iletisim?.tel ?? null
  const tel = numara(telHam)
  const eposta = g.iletisim?.eposta?.trim() ?? ''
  const wa = numara(g.iletisim?.whatsapp ?? null)
  const iletisimSatirlari: Array<{ anahtar: string; ad: string; href: string; disarida: boolean }> = []
  if (telHam !== null && tel !== null) iletisimSatirlari.push({ anahtar: 'tel', ad: telHam, href: `tel:${tel.arti ? '+' : ''}${tel.rakam}`, disarida: false })
  if (EPOSTA.test(eposta)) iletisimSatirlari.push({ anahtar: 'eposta', ad: eposta, href: `mailto:${eposta}`, disarida: false })
  if (wa !== null) iletisimSatirlari.push({ anahtar: 'whatsapp', ad: M('t.whatsapp-ile-yaz'), href: `https://wa.me/${wa.rakam}?text=${encodeURIComponent(M('mo.wa-mesaj', { no: g.no }))}`, disarida: true })
  const iletisim: ReactNode =
    iletisimSatirlari.length > 0 ? (
      <div data-bolum="iletisim" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', fontSize: 'var(--size-body-small)' }}>
        <b>{M('mo.soru')}</b>
        {iletisimSatirlari.map((o) => (
          <a
            key={o.anahtar}
            data-iletisim-satiri={o.anahtar}
            href={o.href}
            {...(o.disarida ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', color: 'hsl(var(--primary-navy))', fontWeight: 600 }}
          >
            {o.ad}
          </a>
        ))}
      </div>
    ) : null

  const firma = g.firma !== null && g.firma.trim() !== '' ? g.firma : M('tk.firma-yok')

  return (
    <main id="icerik" data-tur="teklif-onay" className="w-full px-bosluk-16 pb-0 md:px-page md:pb-bosluk-40" style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div
        data-teklif-onay=""
        lang={dil}
        className="mx-auto w-full max-w-icerik"
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minHeight: '60vh', boxSizing: 'border-box' }}
      >
        <TeklifSerit metin={metin} anasayfaAdresi={adresler.anasayfa} />
        <PageTitle baslik={M('mo.baslik')} alt={M('mo.alt', { firma, no: g.no })} mobil={mobil} />
        <Timeline kip="sik" adimlar={asama} baslik={M('tk.asama')} mobil={mobil} />
        <div data-screen-label="Teklif onayı" style={{ display: 'flex', flexWrap: 'wrap-reverse', alignItems: 'flex-end', gap: 'var(--bosluk-24)' }}>
          <section
            data-belge-onizleme=""
            aria-label={M('mo.belge')}
            style={{ flex: '999 1 var(--sayfa-form)', minWidth: 0, background: 'hsl(var(--surface-page))', borderRadius: 'var(--radius-kart)', overflow: 'hidden' }}
          >
            {belge !== null && belgeMetin !== undefined ? (
              <BelgeOnizle metin={belgeMetin} dil={dil} tur="teklif" veri={belge} />
            ) : (
              <p data-belge-yok="" style={{ margin: 0, padding: 'var(--bosluk-16)', fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>
                {M('odeme.henuz-acik-degil')}
              </p>
            )}
          </section>
          <KararSutunu
            metin={metin}
            dil={dil}
            kimlik={kimlik}
            genelAd={M('tk.genel')}
            genel={para(g.toplamlar.genel)}
            surum={g.surum}
            gorulenToplam={g.toplamlar.araToplam}
            paraBirimi={g.para}
            gecerlilik={gecerlilik}
            uyari={d.uyari}
            islem={d.islem}
            kabulOzeti={kabulOzeti}
            kapali={kapali}
            yeniSurumAdres={siteIciAdres(g.yeniSurum?.adres)}
            /* BİLİNÇLİ FARK (STS-142, OPS kararı 3): prototip örnekte tüketici onay kutularını gösterir; sitede satış kipi kapalıyken ÇİZİLMEZ (kip 'kapali-hazir'; yasal metinler MEVZUAT onayına bağlı, TO3-14). */
            tuketiciOnayi={g.tuketiciMi && satisKipiAcik}
            yasalAdresler={{ onBilgi: adresler.onBilgi, mesafeli: adresler.mesafeli }}
            imzaliDosyaAdi={g.imzaliDosyaAdi}
            mesajlar={mesajlar}
            planKarti={planKarti}
            eklerKarti={eklerKarti}
            iletisim={iletisim}
            ucAcik={ucAcik}
            {...(eylemler !== undefined ? { eylemler } : {})}
          />
        </div>
      </div>
    </main>
  )
}
