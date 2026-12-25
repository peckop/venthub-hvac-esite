'use client'

import { useActionState, useState, type FormEvent, type ReactNode } from 'react'
import {
  AUTH_ALANLARI,
  type AuthEylemi,
  type GirisDurumu,
  type GirisHataKodu,
  type GoogleDurumu,
  type KayitDurumu,
  type KayitHataKodu,
  type SifremiUnuttumDurumu,
  type SifremiUnuttumHataKodu,
} from '@/lib/yetki/auth-sozlesmesi'
import type { AuthAnahtari, AuthMetni } from './auth-tipler'
import { girisKontrol, kayitKontrol, unuttumKontrol, type GirisIstemciHatasi, type KayitIstemciHatasi } from './auth-dogrulama'
import { Alan, Ayrac, BaslikSatiri, HataKutusu, OnayKutusu, Secici, SifreKurallari } from './auth-parcalar'

/**
 * Giriş, kayıt ve şifremi unuttum formları (STS-57, STS-64). Hepsi `useActionState` + sunucu eylemidir: `action={eylem}` ile gönderilir,
 * JS kapalıyken de POST olur (GET'e düşüp şifreyi adrese yazmaz). Hata KODU eylemden gelir, metin sözlükten seçilir; giriş hatasında
 * tek ortak ileti vardır (`gr.h-hatali`, hesap varlığı sızmaz). Kilit ve hız sınırı sunucudadır: istemci depolamada sayaç YOKTUR.
 * E-posta ve ad kontrollüdür (hata sonrası form sıfırlanınca kaybolmasın); şifre alanları gönderimden sonra boşalır. Bir alan
 * değişince görünen hata kalkar (GS-10).
 *
 * İSTEMCİ DOĞRULAMASI (STS-64, OPS kararı 23 Aralık): boş ya da geçersiz form sunucuya GİTMEZ. `onSubmit` içinde `auth-dogrulama.ts` çalışır, geçersizse
 * `preventDefault` ile eylem hiç çağrılmaz ve ekran prototipteki metinle uyarır; JS kapalıyken form yine sunucuya gider (sunucu aynı alanları yeniden doğrular).
 */

const GIRIS_HATA: Readonly<Record<GirisHataKodu, AuthAnahtari>> = {
  bos: 'gr.h-bos',
  eposta: 'gr.h-eposta',
  giris: 'gr.h-hatali',
  'cok-deneme': 'gr.h-cok-deneme',
  sunucu: 'gr.h-sunucu',
}

const KAYIT_HATA: Readonly<Record<KayitHataKodu, AuthAnahtari>> = {
  ad: 'auth.h-ad',
  eposta: 'gr.h-eposta',
  'sifre-kural': 'auth.h-sifre-kural',
  'cok-deneme': 'gr.h-cok-deneme',
  sunucu: 'gr.h-sunucu',
}

/** Yalnız istemcide doğan kayıt hataları (sunucu sözleşmesinde kodu yoktur). */
const KAYIT_ISTEMCI_HATA: Readonly<Record<KayitIstemciHatasi, AuthAnahtari>> = {
  kayit: 'hs.h-kayit',
  onay: 'hs.h-kvkk',
}

const UNUTTUM_HATA: Readonly<Record<SifremiUnuttumHataKodu, AuthAnahtari>> = {
  eposta: 'gr.h-eposta',
  'cok-deneme': 'gr.h-cok-deneme',
  sunucu: 'gr.h-sunucu',
}

function SonrakiAlani({ next }: { next: string | null }) {
  return next === null ? null : <input type="hidden" name={AUTH_ALANLARI.next} value={next} />
}

/** Gönderilmek üzere olan formdan bir alanın değeri (alan yoksa boş). */
function alanDegeri(form: HTMLFormElement, ad: string): string {
  const v = new FormData(form).get(ad)
  return typeof v === 'string' ? v : ''
}

/** "Google ile devam et": giriş ve kayıtta aynı düğme (K4); yalnız sağlayıcı açıkken çizilir (sayfa karar verir). */
export function GoogleDugmesi({ m, eylem, next }: { m: AuthMetni; eylem: AuthEylemi<GoogleDurumu>; next: string | null }) {
  const [durum, form] = useActionState(eylem, { durum: 'bos' } as GoogleDurumu)
  return (
    <form action={form} className="auth-google">
      <SonrakiAlani next={next} />
      <button type="submit" className="auth-dugme auth-dugme-sade" data-google="">
        {m['hs.google']}
      </button>
      {durum.durum === 'hata' ? <HataKutusu>{m[GIRIS_HATA[durum.kod]]}</HataKutusu> : null}
      <Ayrac metin={m['hs.ya-da']} />
    </form>
  )
}

/**
 * "Google ile devam et", sağlayıcı KAPALIYKEN (STS-132; prototip Hesap.dc.html kayıt kipinde düğme ve "ya da e-posta ile" ayırıcısını çizer, sitede yoktu).
 * Arka ucu yoktur: düğme çizilir, basınca yalnız "Henüz açık değil" der. Form, eylem, OAuth ya da ağ çağrısı YOKTUR; başarı taklit edilmez ve oturum açılmaz.
 * Sağlayıcı açılınca sayfa `GoogleDugmesi`ni çizer (bu bileşen o zaman çizilmez). Yalnız kayıtta kullanılır; giriş prototipinde (Giris.dc.html) düğme yoktur.
 */
export function GoogleKapaliDugmesi({ m }: { m: AuthMetni }) {
  const [basildi, setBasildi] = useState(false)
  return (
    <div className="auth-google">
      <button type="button" className="auth-dugme auth-dugme-sade" data-google="" data-google-kapali="" aria-describedby={basildi ? 'auth-google-kapali' : undefined} onClick={() => setBasildi(true)}>
        {m['hs.google']}
      </button>
      {basildi ? (
        <p id="auth-google-kapali" role="status" className="auth-not" data-google-kapali-ileti="">
          {m['odeme.henuz-acik-degil']}
        </p>
      ) : null}
      <Ayrac metin={m['hs.ya-da']} />
    </div>
  )
}

export function GirisFormu({
  m,
  eylem,
  adresler,
  next,
  baglantiHatasi,
  google,
}: {
  m: AuthMetni
  eylem: AuthEylemi<GirisDurumu>
  adresler: { uye: string | null; unuttum: string | null }
  next: string | null
  /** Callback dönüşü `?hata=bag`: bağlantı geçersiz ya da süresi dolmuş. */
  baglantiHatasi: boolean
  /** "Google ile devam et" bloğu (yalnız sağlayıcı açıksa): başlıktan sonra, alanlardan önce çizilir (GS-42). */
  google?: ReactNode
}) {
  const [durum, form, bekliyor] = useActionState(eylem, { durum: 'bos' } as GirisDurumu)
  const [eposta, setEposta] = useState('')
  const [susturulan, setSusturulan] = useState<GirisDurumu | null>(null)
  const [yerel, setYerel] = useState<GirisIstemciHatasi | null>(null)
  const hata: GirisHataKodu | null = yerel ?? (durum.durum === 'hata' && susturulan !== durum ? durum.kod : null)
  const sustur = () => {
    setYerel(null)
    setSusturulan(durum)
  }
  const kontrol = (e: FormEvent<HTMLFormElement>) => {
    const k = girisKontrol(alanDegeri(e.currentTarget, AUTH_ALANLARI.eposta), alanDegeri(e.currentTarget, AUTH_ALANLARI.sifre))
    if (k === null) {
      setYerel(null)
      return
    }
    e.preventDefault()
    setYerel(k)
  }
  return (
    <div className="auth-form">
      <BaslikSatiri id="auth-h1" baslik={m['gr.baslik']} ipucu={m['gr.ipucu']} />
      {google}
      <form action={form} onSubmit={kontrol} onInput={sustur} className="auth-ic-form" noValidate aria-labelledby="auth-h1">
        <SonrakiAlani next={next} />
        <Alan
          id="gr-eposta"
          ad={AUTH_ALANLARI.eposta}
          etiket={m['gr.eposta']}
          tip="email"
          otomatik="username"
          yerTutucu={m['gr.eposta-ph']}
          deger={eposta}
          onDeger={(d) => {
            setEposta(d)
            sustur()
          }}
          gecersiz={hata === 'eposta' || hata === 'bos'}
          tanim={hata === null ? undefined : 'auth-hata'}
        />
        <Alan
          id="gr-sifre"
          ad={AUTH_ALANLARI.sifre}
          etiket={m['gr.sifre']}
          tip="password"
          otomatik="current-password"
          yerTutucu={m['gr.sifre-ph']}
          gecersiz={hata === 'giris' || hata === 'bos'}
          tanim={hata === null ? undefined : 'auth-hata'}
        />
        {hata === null ? null : <HataKutusu id="auth-hata">{m[GIRIS_HATA[hata]]}</HataKutusu>}
        {baglantiHatasi && hata === null ? (
          <HataKutusu id="auth-baglanti-hata">
            {m['gr.h-baglanti']}
            {adresler.unuttum === null ? null : (
              <>
                {' '}
                <a href={adresler.unuttum}>{m['sy.yeni-bag']}</a>
              </>
            )}
          </HataKutusu>
        ) : null}
        <button type="submit" className="auth-dugme auth-dugme-ana" disabled={bekliyor}>
          {m['gr.giris-yap']}
        </button>
        <div className="auth-alt-baglantilar">
          {adresler.uye === null ? null : (
            <a className="auth-baglanti" href={adresler.uye}>
              {m['gr.uye']}
            </a>
          )}
          {adresler.unuttum === null ? null : (
            <a className="auth-baglanti" href={adresler.unuttum}>
              {m['gr.unuttum']}
            </a>
          )}
        </div>
      </form>
    </div>
  )
}

/** Kayıt formunun istemcide bulduğu hata ve hangi alanların geçersiz işaretleneceği. */
interface KayitYerel {
  readonly hata: KayitIstemciHatasi
  readonly ad: boolean
  readonly eposta: boolean
  readonly sifre: boolean
}

export function KayitFormu({
  m,
  eylem,
  adresler,
  google,
}: {
  m: AuthMetni
  eylem: AuthEylemi<KayitDurumu>
  /** `giris`: seçici ve gönderildi ekranı; `takip`: alt bağlantı; `kvkk`: aydınlatma metni (null ise kutu çizilir, bağlantı çizilmez). */
  adresler: { giris: string | null; takip: string | null; kvkk: string | null }
  google?: ReactNode
}) {
  const [durum, form, bekliyor] = useActionState(eylem, { durum: 'bos' } as KayitDurumu)
  const [ad, setAd] = useState('')
  const [eposta, setEposta] = useState('')
  const [onay, setOnay] = useState(false)
  const [susturulan, setSusturulan] = useState<KayitDurumu | null>(null)
  const [yerel, setYerel] = useState<KayitYerel | null>(null)
  const [sifreOdakta, setSifreOdakta] = useState(false)
  // "Yazılıyor" işareti hangi eylem sonucuna aittir: sonuç değişince (form sıfırlanıp alan boşalınca) eskir ve liste kapanır.
  const [sifreYazildi, setSifreYazildi] = useState<{ sonuc: KayitDurumu; dolu: boolean } | null>(null)
  if (durum.durum === 'gonderildi') {
    return (
      <div className="auth-form">
        <BaslikSatiri id="auth-h1" baslik={m['hs.kayit']} />
        <div className="auth-not" role="status">
          {m['auth.kayit-gonderildi']}
        </div>
        {adresler.giris === null ? null : (
          <a className="auth-baglanti" href={adresler.giris}>
            {m['hs.giris']}
          </a>
        )}
      </div>
    )
  }
  const hataDurumu = durum.durum === 'hata' && susturulan !== durum ? durum : null
  const hata = yerel !== null ? yerel.hata : hataDurumu === null ? null : hataDurumu.kod
  const hataAnahtari: AuthAnahtari | null = yerel !== null ? KAYIT_ISTEMCI_HATA[yerel.hata] : hataDurumu === null ? null : KAYIT_HATA[hataDurumu.kod]
  const sustur = () => {
    setYerel(null)
    setSusturulan(durum)
  }
  const kontrol = (e: FormEvent<HTMLFormElement>) => {
    const k = kayitKontrol({
      ad: alanDegeri(e.currentTarget, AUTH_ALANLARI.ad),
      eposta: alanDegeri(e.currentTarget, AUTH_ALANLARI.eposta),
      sifre: alanDegeri(e.currentTarget, AUTH_ALANLARI.sifre),
      onay: new FormData(e.currentTarget).has(AUTH_ALANLARI.onay),
    })
    if (k.hata === null) {
      setYerel(null)
      return
    }
    e.preventDefault()
    setYerel({ hata: k.hata, ad: k.adGecersiz, eposta: k.epostaGecersiz, sifre: k.sifreGecersiz })
  }
  const tanim = hata === null ? undefined : 'auth-hata'
  const sifreKuralAcik = sifreOdakta || (sifreYazildi?.sonuc === durum && sifreYazildi.dolu) || hata === 'sifre-kural'
  return (
    <div className="auth-form" data-kayit="1">
      <BaslikSatiri id="auth-h1" baslik={m['hs.kayit']} />
      <Secici etiket={m['hs.baslik']} giris={m['hs.giris']} kayit={m['hs.kayit']} girisHref={adresler.giris} />
      <p className="auth-ac">{m['hs.kayit-ac']}</p>
      {google}
      <form action={form} onSubmit={kontrol} onInput={sustur} className="auth-ic-form" noValidate aria-labelledby="auth-h1">
        <Alan
          id="kt-ad"
          ad={AUTH_ALANLARI.ad}
          etiket={m['hs.ad']}
          tip="text"
          otomatik="name"
          deger={ad}
          onDeger={(d) => {
            setAd(d)
            sustur()
          }}
          gecersiz={yerel === null ? hata === 'ad' : yerel.ad}
          tanim={tanim}
        />
        <Alan
          id="kt-eposta"
          ad={AUTH_ALANLARI.eposta}
          etiket={m['gr.eposta']}
          tip="email"
          otomatik="email"
          yerTutucu={m['gr.eposta-ph']}
          deger={eposta}
          onDeger={(d) => {
            setEposta(d)
            sustur()
          }}
          gecersiz={yerel === null ? hata === 'eposta' : yerel.eposta}
          tanim={tanim}
        />
        <Alan
          id="kt-sifre"
          ad={AUTH_ALANLARI.sifre}
          etiket={m['hs.sifre8']}
          tip="password"
          otomatik="new-password"
          gecersiz={yerel === null ? hata === 'sifre-kural' : yerel.sifre}
          tanim={hata === null ? 'kt-kural' : 'kt-kural auth-hata'}
          onOdak={() => setSifreOdakta(true)}
          onOdakKaybi={() => setSifreOdakta(false)}
          onYaz={(d) => setSifreYazildi({ sonuc: durum, dolu: d.length > 0 })}
        />
        <SifreKurallari id="kt-kural" m={m} acik={sifreKuralAcik} eksik={hataDurumu?.kod === 'sifre-kural' ? hataDurumu.kurallar : undefined} />
        <OnayKutusu
          id="kt-onay"
          ad={AUTH_ALANLARI.onay}
          metin={m['auth.kvkk-onay']}
          href={adresler.kvkk}
          isaretli={onay}
          onDegis={(v) => {
            setOnay(v)
            sustur()
          }}
          gecersiz={yerel?.hata === 'onay'}
          tanim={tanim}
        />
        {hataAnahtari === null ? null : <HataKutusu id="auth-hata">{m[hataAnahtari]}</HataKutusu>}
        <button type="submit" className="auth-dugme auth-dugme-ana" disabled={bekliyor}>
          {m['hs.kayit-et']}
        </button>
      </form>
      {adresler.takip === null ? null : (
        <div className="auth-alt-baglantilar auth-alt-orta">
          <a className="auth-baglanti" href={adresler.takip}>
            {m['hs.takip']} →
          </a>
        </div>
      )}
    </div>
  )
}

export function SifremiUnuttumFormu({
  m,
  eylem,
  adresler,
}: {
  m: AuthMetni
  eylem: AuthEylemi<SifremiUnuttumDurumu>
  adresler: { giris: string | null }
}) {
  const [durum, form, bekliyor] = useActionState(eylem, { durum: 'bos' } as SifremiUnuttumDurumu)
  const [eposta, setEposta] = useState('')
  const [susturulan, setSusturulan] = useState<SifremiUnuttumDurumu | null>(null)
  const [yerel, setYerel] = useState<'eposta' | null>(null)
  const geri =
    adresler.giris === null ? null : (
      <a className="auth-baglanti" href={adresler.giris}>
        {m['sy.geri']}
      </a>
    )
  if (durum.durum === 'gonderildi') {
    // Her zaman aynı ileti; e-posta ekranda yazılmaz (hesap varlığı sızmaz, ALT-371 düzeltme 1).
    return (
      <div className="auth-form">
        <BaslikSatiri id="auth-h1" baslik={m['gr.unuttum']} />
        <div className="auth-not" role="status">
          {m['auth.unuttum-gonderildi']}
        </div>
        <div className="auth-alt-baglantilar">{geri}</div>
      </div>
    )
  }
  const hata: SifremiUnuttumHataKodu | null = yerel ?? (durum.durum === 'hata' && susturulan !== durum ? durum.kod : null)
  const kontrol = (e: FormEvent<HTMLFormElement>) => {
    if (unuttumKontrol(alanDegeri(e.currentTarget, AUTH_ALANLARI.eposta)) === null) {
      setYerel(null)
      return
    }
    e.preventDefault()
    setYerel('eposta')
  }
  return (
    <form action={form} onSubmit={kontrol} className="auth-form" noValidate aria-labelledby="auth-h1">
      <BaslikSatiri id="auth-h1" baslik={m['gr.unuttum']} />
      <div className="auth-not">{m['auth.unuttum-ac']}</div>
      <Alan
        id="su-eposta"
        ad={AUTH_ALANLARI.eposta}
        etiket={m['gr.eposta']}
        tip="email"
        otomatik="username"
        yerTutucu={m['gr.eposta-ph']}
        deger={eposta}
        onDeger={(d) => {
          setEposta(d)
          setYerel(null)
          setSusturulan(durum)
        }}
        gecersiz={hata === 'eposta'}
        tanim={hata === null ? undefined : 'auth-hata'}
      />
      {hata === null ? null : <HataKutusu id="auth-hata">{m[UNUTTUM_HATA[hata]]}</HataKutusu>}
      <button type="submit" className="auth-dugme auth-dugme-ana" disabled={bekliyor}>
        {m['sy.yeni-bag']}
      </button>
      <div className="auth-alt-baglantilar">{geri}</div>
    </form>
  )
}
