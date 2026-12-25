'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { formatPrice } from '@/components/ds/data/bicim'
import { SpecGrid } from '@/components/ds/data/SpecGrid'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'
import { FormFrame, type FormFrameAdim } from '@/components/ds/form/FormFrame'
import { SelectField } from '@/components/ds/form/SelectField'
import { Segmented } from '@/components/ds/form/Segmented'
import { TextField } from '@/components/ds/form/TextField'
import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'
import {
  BOS_DURUM,
  adresGerekli,
  eksikler,
  etkinYontem,
  ilkEksikAdim,
  ozetHesapla,
  sunulanTeslimatlar,
  type FaturaBilgisi,
  type OdemeAyari,
  type OdemeYolu,
  type SiparisDurumu,
  type TeslimYontemi,
  type TeslimatAdresi,
} from './hesap'
import { odemeMetni, type OdemeMetni } from './metin'
import { OdemeReddiKarti } from './odeme-reddi'

/**
 * ÖDEME FORMU: dört adım (01 Teslimat · 02 Fatura · 03 Ödeme · 04 Onay) + sağda sipariş özeti (URN-353, şartname OD-7..OD-31; prototip
 * `Odeme.dc.html`). YALNIZ satış kipinde çizilir (üst bileşen `OdemeGovdesi` kipi okur); misafir akışıdır.
 *
 * ⛔ GERÇEK PARA/SİPARİŞ YOK. Bu bileşen ödeme isteği, sipariş kaydı, kupon denetimi ya da herhangi bir ağ çağrısı ÜRETMEZ; `lib/odeme/*` içe alınmaz.
 * Girilen değerler yalnız bu bileşenin bellek durumundadır: depoya yazılmaz, günlüğe düşmez, adrese konmaz. Kart numarası/CVV/son kullanma alanı
 * YOKTUR (OD-17: kesikli kutuda "kart bilgileri ödeme kuruluşunun güvenli formunda girilir" yazar; kart alanı ödeme kuruluşunundur).
 * Son adımın eylemi (OD-31) HER ZAMAN çizilir: ancak üst bileşen `onGonder` verirse ve kapılar açıksa etkindir; verilmezse (bugün) düğme PASİF çizilir ve
 * yanında kalıcı "Henüz açık değil" (`odeme.henuz-acik-degil`) yazar. Gönderim sürerken de pasiftir (çift gönderim yok). Kupon alanı (OD-25) ve kart
 * yeri (OD-17) aynı kalıpla HAD yüzeyidir: arka ucu (kuponun tahsile yansıması, kart formu) olmayan öğe çizilir, pasiftir, yanında yazı durur.
 *
 * Fiyatsız kalem (OD-26, TASARIM + OPS kararı): satır tutarı "Fiyat sorulur", toplamın altına "Fiyatsız n kalem toplama dahil değildir."; ayrıca
 * fiyatsız kalem varken gönderim AÇILMAZ (sipariş engeli ödeme kuralıdır; fail-closed).
 */
export interface OdemeFormuAdresleri {
  /** "Hesabınız varsa giriş yapın" bağlantısı; yoksa çizilmez. */
  giris: string | null
  /** Ön bilgilendirme ve mesafeli satış metni ("Oku"): yeni sekmede açılır (form durumu kaybolmaz). Yoksa "Oku" çizilmez. */
  onBilgi: string | null
  mesafeli: string | null
  destek: string
}

export interface OdemeFormuProps {
  dil: 'tr' | 'en'
  mobil: boolean
  metin: OdemeMetni
  ayar: OdemeAyari
  kalemler: readonly QuotePanelUrun[]
  /** İl listesi; boşsa il alanı serbest yazıdır (liste yokken form kilitlenmez). */
  iller: readonly string[]
  adresler: OdemeFormuAdresleri
  /** "Sepeti düzenle": kabuğun liste panelini açar. */
  listeyiDuzenle: () => void
  /** Ödeme kuruluşu reddetmiş olarak açılır (OD-33): ret kartı gösterilir. */
  reddedildi?: boolean
  /**
   * Gönderim ucu (bugün YOK). Verilmezse son adım gönderilemez. Gönderim sürerken düğme kilitlidir: söz (Promise) dönerse sonuçlanınca (başarı ya da hata)
   * açılır; söz dönmezse (eşzamanlı çağrı) sayfa değişene dek kilitli kalır. Çağrıya yalnız dört adımı da geçmiş, etkin yöntemi yazılmış durum gider.
   */
  onGonder?: (durum: SiparisDurumu) => void | Promise<void>
  /** Ödeme kuruluşunun kart formu sayfada hazır mı (bugün YOK, varsayılan false): kart seçiliyken gönderim yalnız hazırsa açılır (STS-106 K1). */
  kartHazir?: boolean
}

type Adim = 1 | 2 | 3 | 4
const ADIMLAR: readonly Adim[] = [1, 2, 3, 4]

/**
 * Ö1 (STS-106): 3. adımın "Devam" düğmesi ile 4. adımın son düğmesi aynı düğmedir; Enter'a basılı tutmak ya da çift tıklamak son kontrol ekranı görülmeden
 * gönderim yapabilirdi. 4. adıma girildikten sonra bu süre içindeki tıklamalar yok sayılır (kullanıcı ekranı okuyamadan gönderim olmaz).
 */
export const SON_ADIM_KILIDI_MS = 800
/** Saat okuması bileşen dışında (React Compiler: olay işleyicisinde bile doğrudan `Date.now` saf olmayan çağrı sayılır). */
const saatMs = (): number => Date.now()

const t = (x: string): string => x.trim()
const KOLON_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', minWidth: 0 } as const
const IKI_SUTUN_STILI = { display: 'grid', gridTemplateColumns: 'var(--izgara-form-site)', gap: 'var(--bosluk-12)' } as const

function adresMetni(a: TeslimatAdresi): string {
  return [a.ad, a.adres, [a.ilce, a.il].filter(Boolean).join(' / '), a.tel].map(t).filter(Boolean).join(' · ')
}

function sayfaBasinaGit(): void {
  try {
    window.scrollTo({ top: 0 })
  } catch {
    // Ortamda kaydırma yoksa (test, eski tarayıcı) adım yine değişir.
  }
}

export function OdemeFormu({ dil, mobil, metin, ayar, kalemler, iller, adresler, listeyiDuzenle, reddedildi = false, onGonder, kartHazir = false }: OdemeFormuProps) {
  const [ham, setDurum] = useState<SiparisDurumu>(BOS_DURUM)
  const [onayImza, setOnayImza] = useState<string | null>(null)
  const [adim, setAdim] = useState<Adim>(1)
  const [hataK, setHataK] = useState<readonly string[] | null>(null)
  const [red, setRed] = useState(reddedildi)
  const [gonderiliyor, setGonderiliyor] = useState(false)
  const [gonderimHatasi, setGonderimHatasi] = useState<'kesin' | 'belirsiz' | null>(null)

  const M = (anahtar: string, degerler?: Readonly<Record<string, string | number>>) => odemeMetni(metin, anahtar, degerler)
  const yerel = dil === 'en' ? 'en-US' : 'tr-TR'
  const para = (tutar: number) => formatPrice(tutar, yerel)

  const yontem = etkinYontem(ham, ayar)
  const adresGerek = adresGerekli(yontem)
  const sunulan = sunulanTeslimatlar(ayar)
  const ozet = ozetHesapla(kalemler, ayar, yontem)
  // İki onay, verildikleri andaki kalem, teslimat ve ödeme yoluna aittir: bunlardan biri değişince onaylar kendiliğinden geçersiz olur (yeniden verilmeli).
  const imza = JSON.stringify([kalemler.map((k) => [k.sku, k.adet, k.fiyat ?? null]), yontem, ham.teslimat, ham.odeme])
  const onayGecerli = onayImza === imza
  const durum: SiparisDurumu = { ...ham, onBilgi: ham.onBilgi && onayGecerli, mesafeli: ham.mesafeli && onayGecerli }
  const E = eksikler(adim, durum, ayar)
  const gosterilen = hataK !== null && E.length > 0 ? hataK : null
  const hatali = (anahtar: string): boolean => gosterilen !== null && gosterilen.includes(anahtar)

  const a = durum.teslimat
  const f = durum.fatura
  const firma = f.tur === 'firma'
  // Gönderim ancak: gönderim ucu bağlı, fiyatsız kalem yok ve iki yasal metnin adresi var (okunamayan metne onay alınmaz).
  // Havale seçiliyken alıcı ve IBAN dolu olmalı (boş değerle "havale yapın" denmez); kart seçiliyken ödeme kuruluşunun kart yeri hazır olmalı (STS-106 K1).
  const odemeHazir =
    durum.odeme === 'havale' ? t(ayar.havale?.alici ?? '') !== '' && t(ayar.havale?.iban ?? '') !== '' : durum.odeme === 'kart' ? kartHazir : true
  const gonderimAcik = onGonder !== undefined && ozet.fiyatsizSayi === 0 && adresler.onBilgi !== null && adresler.mesafeli !== null && odemeHazir

  const teslimatYaz = (alan: keyof TeslimatAdresi) => (v: string) => setDurum((s) => ({ ...s, teslimat: { ...s.teslimat, [alan]: v } }))
  const faturaYaz = <K extends keyof FaturaBilgisi>(alan: K, v: FaturaBilgisi[K]) => setDurum((s) => ({ ...s, fatura: { ...s.fatura, [alan]: v } }))
  const adimaGirisi = useRef(0)
  const baslikRef = useRef<HTMLHeadingElement | null>(null)
  const ilkCizim = useRef(true)
  // K3: adım değişince odak, yeni adımı adlandıran başlığa gider (ekran okuyucu ve klavye kullanıcısı yeni adımda başlar).
  useEffect(() => {
    if (ilkCizim.current) {
      ilkCizim.current = false
      return
    }
    baslikRef.current?.focus({ preventScroll: true })
  }, [adim])
  const adimaGit = (n: Adim) => {
    adimaGirisi.current = saatMs()
    setAdim(n)
    setHataK(null)
    sayfaBasinaGit()
  }

  // Özetler: geçilen adımın altındaki tek satır ve 4. adımdaki "Kontrol edin" tablosu (prototip :105-:107).
  const teslimOzet = yontem === null ? '' : M(`ck.y-${yontem}`) + (adresGerek && t(a.adres) ? ` · ${adresMetni(a)}` : '')
  const fatOzet = firma ? [f.unvan, f.vkn].map(t).filter(Boolean).join(' · ') : t(f.ad || a.ad)
  const odemeOzet = durum.odeme === null ? '' : M(`ck.o-${durum.odeme}`)

  const adimlar: FormFrameAdim[] = ADIMLAR.map((n) => {
    const ozetSatiri = [teslimOzet, fatOzet, odemeOzet, ''][n - 1]
    return {
      ad: M(`ck.a${n}`),
      durum: n < adim ? 'bitti' : n === adim ? 'simdi' : 'sonra',
      ...(n < adim && ozetSatiri ? { ozet: ozetSatiri } : {}),
      ...(n < adim ? { onClick: () => adimaGit(n) } : {}),
    }
  })

  const ileriTikla = (e?: MouseEvent) => {
    // Ö1: 4. adıma girer girmez gelen tekrar (çift tıklama, basılı Enter) gönderim sayılmaz.
    if (adim === 4 && ((e?.detail ?? 0) > 1 || saatMs() - adimaGirisi.current < SON_ADIM_KILIDI_MS)) return
    if (E.length > 0) {
      setHataK(E)
      return
    }
    if (adim === 4) {
      if (!gonderimAcik || onGonder === undefined || gonderiliyor) return
      // Dört adım birden denetlenir: ret kartından 3. adıma dönüş 1-2. adımı atlatamaz. Eksik varsa ilk eksik adıma dönülür.
      const ilk = ilkEksikAdim(durum, ayar)
      if (ilk !== null) {
        setAdim(ilk.adim)
        setHataK(ilk.eksik)
        sayfaBasinaGit()
        return
      }
      setGonderiliyor(true)
      setGonderimHatasi(null)
      // K2: gönderim hangi yoldan düşerse düşsün düğme açılır ve görünür hata çıkar; sessiz takılma yok.
      // İki hata AYRI söylenir: eşzamanlı fırlatma = istek hiç gitmedi (kesin "alınmadı"); reddedilen söz = istek sunucuya ulaşmış, cevap kaybolmuş olabilir
      // (belirsiz: "alınmadı" DENMEZ, müşteri siparişlerini kontrol etmeye yönlenir; yoksa ikinci sipariş verir).
      const basarisiz = (tur: 'kesin' | 'belirsiz') => {
        // Kilit hatadan sonra yeniden kurulur: basılı tutulan Enter düşen uca ardışık gönderim üretmez.
        adimaGirisi.current = saatMs()
        setGonderiliyor(false)
        setGonderimHatasi(tur)
      }
      try {
        // Gönderilen durumda etkin teslim şekli yazılır (tek seçenekte kendiliğinden seçilmişse `yontem` boş kalmasın).
        const sonuc = onGonder({ ...durum, yontem })
        if (sonuc !== undefined) sonuc.then(() => setGonderiliyor(false), () => basarisiz('belirsiz'))
      } catch {
        basarisiz('kesin')
      }
      return
    }
    adimaGit((adim + 1) as Adim)
  }

  if (red) {
    // OD-33: ödeme reddedildi. "Yeniden dene" aynı yöntemle 03'e, "Başka yöntem seç" yöntemi boşaltıp 03'e döner (prototip :72).
    return (
      <OdemeReddiKarti
        metin={metin}
        destek={adresler.destek}
        yeniden={{
          onClick: () => {
            setRed(false)
            adimaGit(3)
          },
        }}
        baska={{
          onClick: () => {
            setRed(false)
            setDurum((s) => ({ ...s, odeme: null }))
            adimaGit(3)
          },
        }}
      />
    )
  }

  const ozetKarti = {
    baslik: M('ck.ozet'),
    satirlar: ozet.satirlar.map((s) => ({
      ad: s.ad,
      ...(s.foto === undefined ? {} : { foto: s.foto }),
      alt: `${s.kod} · ${s.adet} ${M('tx.e_adetKN')}`,
      deger: s.tutar === null ? M('sp.fiyat-sorulur') : para(s.tutar),
    })),
    // `alt` tutar satırlarıdır (ürün satırı değil). DS özet kartında `not` alanı henüz yok: fiyatsız kalem uyarısı bu listenin son satırıdır.
    alt: [
      { ad: `${M('ck.ara')} · ${para(ozet.ara)}` },
      { ad: `${M('ck.kdv')} %${ozet.kdvOrani} · ${para(ozet.kdv)}` },
      ...(ozet.kargo === null ? [] : [{ ad: `${M('ck.kargo')} · ${ozet.kargo > 0 ? para(ozet.kargo) : M('ck.kargo-yok')}` }]),
      ...(ozet.fiyatsizSayi > 0 ? [{ ad: M(ozet.fiyatsizSayi === 1 ? 'sp.fiyatsiz-1' : 'sp.fiyatsiz-n', { n: ozet.fiyatsizSayi }) }] : []),
    ],
    toplam: M('ck.toplam', { t: para(ozet.genel) }),
    eylem: { ad: M('ck.duzenle'), onClick: listeyiDuzenle },
  }

  const ileriAd = adim === 4 ? M(durum.odeme === 'kart' ? 'ck.ode' : 'ck.ver') : M('ck.ileri')
  const ileri = {
    ad: ileriAd,
    son: adim === 4,
    ...(gosterilen !== null ? { kalan: M('ck.kalan', { n: E.length }) } : {}),
    ...(adim === 4 && (!gonderimAcik || gonderiliyor) ? { disabled: true } : {}),
    onClick: ileriTikla,
  }

  const teslimAlani = (alan: keyof TeslimatAdresi, anahtar: string, tip: 'text' | 'tel', otomatik: string, zorunlu: boolean) => (
    <TextField
      etiket={M(anahtar)}
      tip={tip}
      otomatik={otomatik}
      zorunlu={zorunlu}
      {...(zorunlu ? {} : { ek: M('hf.istege') })}
      deger={a[alan]}
      onDeger={teslimatYaz(alan)}
      hata={zorunlu && hatali('ck.h-adres') && t(a[alan]) === ''}
    />
  )

  const onayAlani = (alan: 'onBilgi' | 'mesafeli', anahtar: 'ck.ob' | 'ck.ms', hedef: string | null) => (
    <div key={alan} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 var(--bosluk-12)' }}>
      <div style={{ flex: 'var(--yazi-esnek)', minWidth: 0 }}>
        <CheckboxField zorunlu secili={durum[alan]} onDegis={(v) => {
            // Onay bu anki kalem, teslimat ve ödeme yoluna bağlanır; diğer onay başka imzadaysa düşer.
            setDurum((s) => ({ ...s, [alan]: v, ...(onayGecerli ? {} : { onBilgi: false, mesafeli: false, [alan]: v }) }))
            setOnayImza(imza)
          }} hata={hatali('ck.h-onay') && !durum[alan]}>
          {M(anahtar)}
        </CheckboxField>
      </div>
      {hedef === null ? null : (
        <Button tur="baglanti" href={hedef} target="_blank" rel="noopener noreferrer" aria-label={`${M('ck.oku')} · ${M(anahtar)}`}>
          {M('ck.oku')}
        </Button>
      )}
    </div>
  )

  return (
    <FormFrame
      adimlar={adimlar}
      adimlarEtiket={M('ck.adimlar')}
      ozet={ozetKarti}
      {...(adim > 1 ? { geri: { ad: M('ck.geri'), onClick: () => adimaGit((adim - 1) as Adim) } } : {})}
      ileri={ileri}
      hata={
        gosterilen !== null
          ? { baslik: M('ck.h-baslik'), metin: gosterilen.map((k) => M(k)).join(' ') }
          : gonderimHatasi === 'kesin'
            ? { baslik: M('odeme.gonderim-hata-baslik'), metin: M('odeme.gonderim-hata') }
            : gonderimHatasi === 'belirsiz'
              ? { baslik: M('odeme.gonderim-belirsiz-baslik'), metin: M('odeme.gonderim-belirsiz') }
              : null
      }
      mobil={mobil}
      dil={dil === 'en' ? 'EN' : 'TR'}
    >
      <div style={KOLON_STILI} data-odeme-adim={adim}>
        {/* Başlık sırası: h1'den sonra h3 ("Teslim şekli", "Kontrol edin") gelir; görünmeyen h2 adımı adlandırır ve değişimini duyurur. */}
        <h2 ref={baslikRef} tabIndex={-1} className="sr-only" aria-live="polite">
          {M(`ck.a${adim}`)}
        </h2>

        {adim === 1 ? (
          <div style={KOLON_STILI}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
              <TextField
                etiket={M('ck.eposta')}
                tip="email"
                otomatik="email"
                zorunlu
                deger={durum.eposta}
                onDeger={(v) => setDurum((s) => ({ ...s, eposta: v }))}
                hata={hatali('ck.h-eposta')}
                metin={{ 'ds.teklif-eposta-hata': M('ds.teklif-eposta-hata') }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-12)', fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>
                <span>{M('tx.e_uyeGerekmez')}</span>
                {adresler.giris === null ? null : (
                  <Button tur="baglanti" href={adresler.giris}>
                    {M('ck.giris')}
                  </Button>
                )}
              </div>
            </div>

            <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
              <SectionHeading seviye={3} baslik={M('ck.yontem')} />
              <div role="radiogroup" aria-label={M('ck.yontem')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                {sunulan.map((y: TeslimYontemi) => {
                  const alt = y === 'kargo' ? M('ck.y-kargo-alt') : y === 'nakliye' ? M('ck.y-nakliye-alt') : t(ayar.magazaAdresi ?? '')
                  return (
                    <ChoiceRow
                      key={y}
                      tur="tek"
                      baslik={M(`ck.y-${y}`)}
                      {...(alt === '' ? {} : { alt })}
                      secili={yontem === y}
                      onClick={() => setDurum((s) => ({ ...s, yontem: y }))}
                    />
                  )
                })}
              </div>
              {yontem === 'magaza' && t(ayar.magazaAdresi ?? '') !== '' ? (
                <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
                  {M('ck.magaza', { a: t(ayar.magazaAdresi ?? '') })}
                </p>
              ) : null}
            </section>

            {adresGerek ? (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
                <SectionHeading seviye={3} baslik={M('ck.adres')} />
                <div style={IKI_SUTUN_STILI}>
                  {teslimAlani('ad', 'ck.ad', 'text', 'name', true)}
                  {teslimAlani('tel', 'ck.tel', 'tel', 'tel', true)}
                  {iller.length > 0 ? (
                    <SelectField
                      baslik={M('ck.il')}
                      etiket={M('ck.il')}
                      zorunlu
                      yerTutucu={M('ck.il')}
                      secenekler={iller.map((il) => ({ deger: il, ad: il }))}
                      secili={a.il === '' ? null : a.il}
                      onSec={teslimatYaz('il')}
                      hata={hatali('ck.h-adres') && t(a.il) === ''}
                    />
                  ) : (
                    teslimAlani('il', 'ck.il', 'text', 'address-level1', true)
                  )}
                  {teslimAlani('ilce', 'ck.ilce', 'text', 'address-level2', false)}
                </div>
                {teslimAlani('adres', 'ck.adres-satir', 'text', 'street-address', true)}
              </section>
            ) : null}
          </div>
        ) : null}

        {adim === 2 ? (
          <div style={KOLON_STILI}>
            <Segmented
              etiket={M('hf.tur')}
              baslik={M('hf.tur')}
              secenekler={[
                { id: 'bireysel', ad: M('hf.bireysel') },
                { id: 'firma', ad: M('hf.firma') },
              ]}
              secili={f.tur}
              onSec={(id) => faturaYaz('tur', id === 'firma' ? 'firma' : 'bireysel')}
            />
            <div style={IKI_SUTUN_STILI}>
              {firma ? (
                <>
                  <TextField etiket={M('hf.unvan')} otomatik="organization" zorunlu deger={f.unvan} onDeger={(v) => faturaYaz('unvan', v)} hata={hatali('hf.h-firma') && t(f.unvan) === ''} />
                  <TextField etiket={M('hf.vkn')} otomatik="off" zorunlu deger={f.vkn} onDeger={(v) => faturaYaz('vkn', v)} hata={hatali('hf.h-firma') && !/^\d{10}$/.test(t(f.vkn))} />
                  <TextField etiket={M('hf.vd')} otomatik="off" zorunlu deger={f.vd} onDeger={(v) => faturaYaz('vd', v)} hata={hatali('hf.h-firma') && t(f.vd) === ''} />
                </>
              ) : (
                <>
                  <TextField
                    etiket={M('hf.ad')}
                    otomatik="name"
                    zorunlu
                    deger={f.ad ?? a.ad}
                    onDeger={(v) => faturaYaz('ad', v)}
                    hata={hatali('hf.h-ad') && t(f.ad || a.ad) === ''}
                  />
                  <TextField
                    etiket={M('hf.tckn')}
                    otomatik="off"
                    ek={M('hf.istege')}
                    deger={f.tckn}
                    onDeger={(v) => faturaYaz('tckn', v)}
                    hata={hatali('hf.h-tckn') ? M('hf.h-tckn') : false}
                  />
                </>
              )}
            </div>
            <CheckboxField secili={adresGerek ? f.adresAyni : false} onDegis={(v) => faturaYaz('adresAyni', v)}>
              {M('ck.fat-ayni')}
            </CheckboxField>
            {!f.adresAyni || !adresGerek ? (
              <TextField
                etiket={M('ck.fat-adres')}
                zorunlu
                deger={f.adres}
                onDeger={(v) => faturaYaz('adres', v)}
                hata={hatali('ck.h-fadres') && t(f.adres) === ''}
              />
            ) : null}
          </div>
        ) : null}

        {adim === 3 ? (
          <div style={KOLON_STILI}>
            <div role="radiogroup" aria-label={M('ck.odeme')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
              {ayar.odemeler.map((y: OdemeYolu) => {
                const taksit = (ayar.taksit ?? 0) > 1 ? M('ck.o-taksit', { n: ayar.taksit ?? 0 }) : ''
                const alt = y === 'kart' ? [M('ck.o-kart-alt'), taksit].filter(Boolean).join(' · ') : M('ck.o-havale-alt')
                return <ChoiceRow key={y} tur="tek" baslik={M(`ck.o-${y}`)} alt={alt} secili={durum.odeme === y} onClick={() => setDurum((s) => ({ ...s, odeme: y }))} />
              })}
            </div>
            {durum.odeme === 'kart' ? (
              <div
                data-odeme-kart-yeri=""
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  minHeight: 'calc(3 * var(--hedef-min))',
                  padding: 'var(--bosluk-16)',
                  border: 'var(--cizgi-ince) dashed hsl(var(--border-control))',
                  borderRadius: 'var(--radius-kucuk)',
                  textAlign: 'center',
                  fontSize: 'var(--size-body-small)',
                  lineHeight: 1.5,
                  color: 'hsl(var(--text-body))',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                  <span>{M('ck.kart-yer')}</span>
                  {/* OD-17: kart formu (ödeme kuruluşunun güvenli formu) bu sayfaya bağlı değil: kalıcı "Henüz açık değil". */}
                  <span data-odeme-kart-henuz="" style={{ fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
                    {M('odeme.henuz-acik-degil')}
                  </span>
                </div>
              </div>
            ) : null}
            {durum.odeme === 'havale' ? (
              // OD-21 (S8): veriye bağlı öğe değer yokken de çizilir; ayar yoksa değerler "—" (alıcı unvanı ve IBAN uydurulmaz).
              <SpecGrid
                mobil={mobil}
                satirlar={[
                  { ad: M('ck.alici'), v: t(ayar.havale?.alici ?? '') || '—' },
                  { ad: M('ck.iban'), v: t(ayar.havale?.iban ?? '') || '—' },
                ]}
              />
            ) : null}
          </div>
        ) : null}

        {adim === 4 ? (
          <div style={KOLON_STILI}>
            <SectionHeading seviye={3} baslik={M('ck.kontrol')} />
            <SpecGrid
              mobil={mobil}
              satirlar={[
                { ad: M('ck.a1'), v: teslimOzet || null },
                { ad: M('ck.a2'), v: fatOzet || null },
                { ad: M('ck.a3'), v: odemeOzet || null },
              ]}
            />
            {/* OD-25: kupon HAD yüzeyi. Edge `apply-coupon` indirimi istemcinin ara toplamından hesaplıyor ve tahsile yansıtılmıyor (`coupon_discount: 0`):
                uygulanmış gibi görünen indirim tahsil edilmezdi. Alan ve "Uygula" pasif, yanında kalıcı "Henüz açık değil"; ağ çağrısı yok. */}
            <div data-odeme-kupon="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
              <div style={{ flex: 'var(--yazi-esnek)', minWidth: 0 }}>
                <TextField etiket={M('ck.kupon')} id="odeme-kupon" disabled deger="" />
              </div>
              <Button tur="cerceveli" disabled aria-describedby="odeme-kupon-henuz">
                {M('ck.kupon-uygula')}
              </Button>
              <span id="odeme-kupon-henuz" style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('odeme.henuz-acik-degil')}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
              {onayAlani('onBilgi', 'ck.ob', adresler.onBilgi)}
              {onayAlani('mesafeli', 'ck.ms', adresler.mesafeli)}
            </div>
            <p style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('mo.cayma')}</p>
            {!gonderimAcik ? (
              <p data-odeme-gonderim-kapali="" role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.5 }}>
                {M('odeme.henuz-acik-degil')}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </FormFrame>
  )
}
