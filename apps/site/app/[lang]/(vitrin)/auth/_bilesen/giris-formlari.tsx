'use client'

import { useActionState, useState, type ReactNode } from 'react'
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
import { Alan, Ayrac, BaslikSatiri, HataKutusu, Secici, SifreKurallari } from './auth-parcalar'

/**
 * Giriş, kayıt ve şifremi unuttum formları (STS-57). Hepsi `useActionState` + sunucu eylemidir: `action={eylem}` ile gönderilir,
 * JS kapalıyken de POST olur (GET'e düşüp şifreyi adrese yazmaz). Hata KODU eylemden gelir, metin sözlükten seçilir; giriş hatasında
 * tek ortak ileti vardır (`gr.h-giris`, hesap varlığı sızmaz). Kilit ve hız sınırı sunucudadır: istemci depolamada sayaç YOKTUR.
 * E-posta ve ad kontrollüdür (hata sonrası form sıfırlanınca kaybolmasın); şifre alanları gönderimden sonra boşalır. Bir alan
 * değişince görünen hata kalkar (GS-10).
 */

const GIRIS_HATA: Readonly<Record<GirisHataKodu, AuthAnahtari>> = {
  bos: 'gr.h-bos',
  eposta: 'gr.h-eposta',
  giris: 'gr.h-giris',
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

const UNUTTUM_HATA: Readonly<Record<SifremiUnuttumHataKodu, AuthAnahtari>> = {
  eposta: 'gr.h-eposta',
  'cok-deneme': 'gr.h-cok-deneme',
  sunucu: 'gr.h-sunucu',
}

function SonrakiAlani({ next }: { next: string | null }) {
  return next === null ? null : <input type="hidden" name={AUTH_ALANLARI.next} value={next} />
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
  const hata = durum.durum === 'hata' && susturulan !== durum ? durum.kod : null
  const sustur = () => setSusturulan(durum)
  return (
    <div className="auth-form">
      <BaslikSatiri id="auth-h1" baslik={m['gr.baslik']} />
      {google}
    <form action={form} onInput={sustur} className="auth-ic-form" noValidate aria-labelledby="auth-h1">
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

export function KayitFormu({
  m,
  eylem,
  adresler,
  google,
}: {
  m: AuthMetni
  eylem: AuthEylemi<KayitDurumu>
  adresler: { giris: string | null }
  google?: ReactNode
}) {
  const [durum, form, bekliyor] = useActionState(eylem, { durum: 'bos' } as KayitDurumu)
  const [ad, setAd] = useState('')
  const [eposta, setEposta] = useState('')
  const [susturulan, setSusturulan] = useState<KayitDurumu | null>(null)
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
  const hata = hataDurumu === null ? null : hataDurumu.kod
  const sustur = () => setSusturulan(durum)
  return (
    <div className="auth-form" data-kayit="1">
      <BaslikSatiri id="auth-h1" baslik={m['hs.kayit']} />
      <Secici etiket={m['hs.baslik']} giris={m['hs.giris']} kayit={m['hs.kayit']} girisHref={adresler.giris} />
      {google}
    <form action={form} onInput={sustur} className="auth-ic-form" noValidate aria-labelledby="auth-h1">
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
        gecersiz={hata === 'ad'}
        tanim={hata === null ? undefined : 'auth-hata'}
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
        gecersiz={hata === 'eposta'}
        tanim={hata === null ? undefined : 'auth-hata'}
      />
      <Alan
        id="kt-sifre"
        ad={AUTH_ALANLARI.sifre}
        etiket={m['gr.sifre']}
        tip="password"
        otomatik="new-password"
        gecersiz={hata === 'sifre-kural'}
        tanim={hata === null ? 'kt-kural' : 'kt-kural auth-hata'}
      />
      <SifreKurallari id="kt-kural" m={m} eksik={hataDurumu?.kod === 'sifre-kural' ? hataDurumu.kurallar : undefined} />
      {hata === null ? null : <HataKutusu id="auth-hata">{m[KAYIT_HATA[hata]]}</HataKutusu>}
      <button type="submit" className="auth-dugme auth-dugme-ana" disabled={bekliyor}>
        {m['hs.kayit-et']}
      </button>
    </form>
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
  const hata = durum.durum === 'hata' && susturulan !== durum ? durum.kod : null
  return (
    <form action={form} className="auth-form" noValidate aria-labelledby="auth-h1">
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
