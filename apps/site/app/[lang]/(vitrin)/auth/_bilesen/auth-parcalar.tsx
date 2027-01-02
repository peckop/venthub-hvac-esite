import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { SIFRE_KURALLARI, type SifreKurali } from '@/lib/yetki/auth-sozlesmesi'
import { MARKA_ADI, type AuthMetni } from './auth-tipler'
import { AuthSerit } from './auth-serit'

/**
 * Giriş ekranlarının ortak parçaları (STS-57): kabuk (kırıntı + marka sütunu + kart alanı), alan, hata kutusu, kural listesi.
 * Kancasızdır (ne durum ne etki): hem sunucuda hem 'use client' dosyalarda kullanılır. Ölçüler ve ad sınıfları `auth.css`'tedir
 * (şartname GS-2..GS-15; prototip giris-kalip.css ve hesap-kalip.css).
 */

export interface KirintiOgesi {
  readonly ad: string
  readonly href?: string | null
}

export interface AdimOgesi {
  readonly baslik: string
  readonly aciklama?: string
}

/**
 * "Giriş yap · Kayıt ol" bölmeli seçici (GS-41): DS Segmented 'kip' görünümü, ama düğme değil sayfalar arası bağlantı (kayıt ayrı sayfadır).
 * Seçili olan `aria-current="page"` taşır ve bağlantı değildir; ötekisi bağlantıdır.
 */
export function Secici({ etiket, giris, kayit, girisHref }: { etiket: string; giris: string; kayit: string; girisHref: string | null }) {
  return (
    <nav className="auth-secici" aria-label={etiket}>
      {girisHref === null ? <span className="auth-secici-oge">{giris}</span> : <a className="auth-secici-oge" href={girisHref}>{giris}</a>}
      <span className="auth-secici-oge" data-secili="1" aria-current="page">
        {kayit}
      </span>
    </nav>
  )
}

/** İki sütunlu çerçeve (GS-2): sol marka sütunu (koyu), sağ kart alanı. Adım listesi yalnız gösterimdir, tıklanmaz (GS-6). */
export function IkiSutunKabugu({
  m,
  logoSrc,
  adimlar,
  aktif,
  kirinti,
  etiket,
  children,
}: {
  m: AuthMetni
  logoSrc: string
  adimlar: readonly AdimOgesi[]
  /** 0 tabanlı etkin adım; -1 = hiçbiri. */
  aktif: number
  kirinti: readonly KirintiOgesi[]
  etiket: string
  children: ReactNode
}) {
  return (
    <div className="vh-auth" data-auth="">
      <AuthSerit m={m} ogeler={kirinti} />
      <div className="auth-govde">
        <div className="auth-cerceve">
          <aside className="auth-marka" aria-label={MARKA_ADI}>
            <div className="auth-marka-ust">
              <span className="auth-marka-logo">
                <img src={logoSrc} alt={MARKA_ADI} height={36} />
              </span>
              <div className="auth-marka-alt">{m['gr.marka-alt']}</div>
            </div>
            <ol className="auth-adimlar">
              {adimlar.map((a, i) => (
                <li key={a.baslik} className="auth-adim" data-aktif={i === aktif ? '1' : '0'} aria-current={i === aktif ? 'step' : undefined}>
                  <span className="auth-adim-no" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <div className="auth-adim-baslik">{a.baslik}</div>
                    {a.aciklama ? <div className="auth-adim-aciklama">{a.aciklama}</div> : null}
                  </div>
                </li>
              ))}
            </ol>
            <div className="auth-marka-dip">{m['gr.marka-dip'].replace('{ad}', () => MARKA_ADI)}</div>
          </aside>
          <main id="icerik" className="auth-alan" aria-label={etiket}>
            <section className="auth-kart">{children}</section>
          </main>
        </div>
      </div>
    </div>
  )
}

/** Tek kartlı kabuk (kayıt, GS-39): ortalı, en çok 440. */
export function TekKartKabugu({ m, kirinti, etiket, children }: { m: AuthMetni; kirinti: readonly KirintiOgesi[]; etiket: string; children: ReactNode }) {
  return (
    <div className="vh-auth" data-auth="">
      <AuthSerit m={m} ogeler={kirinti} />
      <main id="icerik" className="auth-alan auth-alan-tek" data-tek="1" aria-label={etiket}>
        <section className="auth-kart">{children}</section>
      </main>
    </div>
  )
}

export function BaslikSatiri({ id, baslik, ipucu }: { id: string; baslik: string; ipucu?: string }) {
  return (
    <div className="auth-baslik-hat">
      <h1 id={id} className="auth-baslik">
        {baslik}
      </h1>
      {ipucu ? <span className="auth-hap">{ipucu}</span> : null}
    </div>
  )
}

export function Alan({
  id,
  ad,
  etiket,
  tip,
  otomatik,
  yerTutucu,
  deger,
  onDeger,
  gecersiz = false,
  tanim,
  onOdak,
  onOdakKaybi,
  onYaz,
}: {
  id: string
  ad: string
  etiket: string
  tip: 'text' | 'email' | 'password'
  otomatik: string
  yerTutucu?: string
  /** Verilirse kontrollüdür (e-posta, ad); şifre alanları kontrolsüzdür ve gönderimden sonra boşalır. */
  deger?: string
  onDeger?: (d: string) => void
  gecersiz?: boolean
  tanim?: string
  /** Kural listesi gibi odağa bağlı yüzeyler için (kayıt şifresi): odak, odak kaybı ve her yazımda alanın güncel değeri. */
  onOdak?: () => void
  onOdakKaybi?: () => void
  onYaz?: (d: string) => void
}) {
  return (
    <div className="auth-alan-grup">
      <label className="auth-etiket" htmlFor={id}>
        {etiket}
      </label>
      <input
        id={id}
        name={ad}
        type={tip}
        autoComplete={otomatik}
        placeholder={yerTutucu}
        className="auth-girdi"
        aria-invalid={gecersiz ? true : undefined}
        aria-describedby={tanim}
        {...(onOdak === undefined ? {} : { onFocus: onOdak })}
        {...(onOdakKaybi === undefined ? {} : { onBlur: onOdakKaybi })}
        {...(onYaz === undefined ? {} : { onInput: (e: FormEvent<HTMLInputElement>) => onYaz(e.currentTarget.value) })}
        {...(deger === undefined ? {} : { value: deger, onChange: (e: ChangeEvent<HTMLInputElement>) => onDeger?.(e.target.value) })}
      />
    </div>
  )
}

export function HataKutusu({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div id={id} className="auth-hata" role="alert">
      {children}
    </div>
  )
}

/** Şifre kuralı listesi (GS-57, ALT-371 düzeltme 3): beş kural her zaman görünür; eksik olanlar yazıyla da işaretlenir (yalnız renk değil). */
export function SifreKurallari({ id, m, eksik, acik = true }: { id: string; m: AuthMetni; eksik?: readonly SifreKurali[]; acik?: boolean }) {
  const ad: Record<SifreKurali, string> = {
    uzunluk: m['auth.kural-uzunluk'],
    kucuk: m['auth.kural-kucuk'],
    buyuk: m['auth.kural-buyuk'],
    rakam: m['auth.kural-rakam'],
    sembol: m['auth.kural-sembol'],
  }
  // `data-acik`: kapalıyken liste çizilmez (CSS), ama DOM'da kalır (aria-describedby hedefi). Kapalı hâlde alan odaktaysa yalnız CSS açar (`:focus-within`),
  // yani betik çalışmasa da kural görünür; "yazılırken" ve sunucu kural hatasında `acik` true gelir.
  return (
    <div id={id} className="auth-not auth-kural" data-acik={acik ? '1' : '0'}>
      <div>{m['auth.sifre-kural-baslik']}</div>
      <ul className="auth-kural-liste">
        {SIFRE_KURALLARI.map((k) => {
          const e = eksik?.includes(k) === true
          return (
            <li key={k} data-kural={e ? 'eksik' : undefined}>
              {ad[k]}
              {e ? ` ${m['auth.kural-eksik']}` : ''}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * KVKK onay kutusu (GS-47, SAPMA 3, STS-64): onay kutusu + aydınlatma metni bağlantısı, TEK sözlük anahtarından (`auth.kvkk-onay`: köşeli parantez
 * içi bağlantıdır; metin OPS-829'da değişebilir, ekran metne dokunmaz). Etiket kutuyu sarar: yazıya basmak da işaretler; bağlantı ayrı sekmede açılır,
 * form durumu kaybolmaz. Alan adı `AUTH_ALANLARI.onay`: işaretliyse gönderimde `onay=on` gider.
 */
export function OnayKutusu({
  id,
  ad,
  metin,
  href,
  isaretli,
  onDegis,
  gecersiz = false,
  tanim,
}: {
  id: string
  ad: string
  metin: string
  href: string | null
  isaretli: boolean
  onDegis: (v: boolean) => void
  gecersiz?: boolean
  tanim?: string
}) {
  const parca = /^([\s\S]*?)\[([^\]]+)\]([\s\S]*)$/.exec(metin)
  return (
    <label className="auth-onay" htmlFor={id}>
      <input
        id={id}
        name={ad}
        type="checkbox"
        className="auth-onay-kutu"
        checked={isaretli}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onDegis(e.target.checked)}
        aria-invalid={gecersiz ? true : undefined}
        aria-describedby={tanim}
      />
      <span className="auth-onay-metin">
        {parca === null ? (
          metin
        ) : (
          <>
            {parca[1]}
            {href === null ? (
              parca[2]
            ) : (
              <a href={href} target="_blank" rel="noopener noreferrer" className="auth-onay-baglanti">
                {parca[2]}
              </a>
            )}
            {parca[3]}
          </>
        )}
      </span>
    </label>
  )
}

export function Ayrac({ metin }: { metin: string }) {
  return (
    <div className="auth-ayrac">
      <span>{metin}</span>
    </div>
  )
}
