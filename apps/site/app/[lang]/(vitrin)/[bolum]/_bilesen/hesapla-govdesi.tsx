'use client'

import Link from 'next/link'
import React from 'react'
import { PressureLoss } from '@/components/ds/data/basinc'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/kaydir'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import type { HesaplaAraci } from '@/lib/hesaplayici/araclar'
import { hatHesap, ihtiyac, kanalMi } from '@/lib/hesaplayici/fan-secim'
import { jet, jetOner, perde, perdeOner, sayiYaz, yaklasikYaz, yerSecimi, type HatSatiri, type HesapVeri } from '@/lib/hesaplayici/hesap'
import { Adim, Adim1, Adim2, JetGirdi, oneriCapBul, PerdeGirdi } from './hesapla-adim'
import { adresDurumu, BAS, fanSorgusu, hatGuncelle, type Arac, type Durum } from './hesapla-durum'
import { useHesaplaDurumu } from './hesapla-durum-kabi'
import { useEylemler } from './hesapla-eylem'
import { Formul } from './hesapla-formul'
import { IK, Yol } from './hesapla-ikon'
import { AracModelleri, FanModelleri } from './hesapla-modeller'
import { useFanOneri, type OneriYaniti } from './hesapla-oneri'
import { metinKur, type HesaplaUrun } from './hesapla-ortak'
import { FanSahne } from './hesapla-sahne-fan'
import { JetSahne } from './hesapla-sahne-jet'
import { Sahne } from './hesapla-sahne-ortak'
import { PerdeSahne } from './hesapla-sahne-perde'
import { Foto, FanSonuc, JetSonucu, kisaAd, PerdeSonucu, urunBilgisi } from './hesapla-sonuc'
import { DETAY_BASLIK_KIMLIGI, DETAY_KART_KIMLIGI, HatCubugu } from './hesapla-hat-cubugu'
import type { HesapBaglam, Koy } from './hesapla-tipler'
import { fanSahneMetni, jetSahneMetni, mekanAdi, parcaAdi, payCumlesi, perdeSahneMetni, yuzdeYaz } from './hesapla-yazi'
import { SeriSirada, type SeriSiradaProps } from './seri-sirada'

/**
 * Hesapla sayfası gövdesi: tek araç, sekmeli (TSR-311 dilim 2b; şartname HS2-1…HS2-122; çizim `app.jsx`). Yeni araç eski dört kartın yerine geçer (HS2-122).
 * Tek `'use client'` ucu (kural 4); sayfa kökü ve ilk HTML sunucudan gelir (varsayılan sonuçlar ve ilk öneriler, HS2-5). Veri okuma, ürün adı ve görseli,
 * adres ve rota bağlama çağıranın (ÜRÜN). Hesap `lib/hesaplayici/` (saf); fan önerisi `/api/hesapla-sec` ucundan (sınırlı özet).
 *
 * İstemci dosyasıdır: sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle gelir (`haMetinSuz`, `HESAPLA_ANAHTARLARI`).
 * Adres parametreleri (`arac, mekan, cikis, alan, yuk, deg, cap, adim, formul, detay`; eski `gor=muh` = `detay=1`) yalnız ilk yüklemede okunur (HS2-12);
 * "Detaylı seçim" aç/kapat adrese `detay=1` yazar (TSR-325, HS2-10). Sayfa statik kalsın diye
 * `useSearchParams` yerine `window.location.search` bir dış depo gibi okunur (sunucu çıktısı varsayılan durumdur).
 */
export interface HesaplaGovdesiProps {
  dil: 'TR' | 'EN'
  /** Sayfanın aracı (TSR-331, HS3-7): yoldan gelir; adresteki `?arac=` okunmaz (eski sorgulu adres sunucuda araca 308 ile gider, HS3-6). */
  arac: HesaplaAraci
  /** Araç sekmelerinin adresleri (HS3-9; `rotaAdresi('sabit', adresKimligi, dil)`): her sekme gerçek bağlantıdır. */
  sekmeler: Readonly<Record<HesaplaAraci, string>>
  /** Giriş ekranı adresi: yol satırındaki "Hesapla" bağlantısı (HS3-12). */
  girisHref: string
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  anasayfaHref: string
  /** Sözlük anahtarı → yazı (`haMetinSuz`); eksik anahtar `⟦anahtar⟧` çizilir. */
  metin: Readonly<Record<string, string>>
  /** SectionRail sözcükleri (`tx.e_konumN`, `ds.konum-gizli-seviyeler`, `ds.bolumler`, `ds.diger-n`). */
  serit: Record<string, string>
  /** Model adı, fotoğrafı ve adresi, SKU'ya göre (perde ve jet fan kartları; en çok 45 SKU). Bilinmeyen SKU, SKU olarak yazılır. */
  urunler: Readonly<Record<string, HesaplaUrun>>
  /** Teklif formu adresi; "Bu hatla teklif iste" adrese `ihtD`, `ihtP` ekler (alıcı taraf Satış). */
  teklifHref: string
  /** Üretici verisi (perde ve jet): `HESAP_VERISI`; `null` verilirse öneri kartları "model verisi okunamadı" der. */
  veri: HesapVeri | null
  /** Sunucunun varsayılan girdi için hesapladığı fan önerisi (ilk HTML'de öneriler bulunur); yoksa istemci uçtan ister. */
  ilkOneri?: OneriYaniti | null
  /** Sayfa sonu "Sırada ne var" bandı; yoksa çizilmez. */
  sonraki?: SeriSiradaProps
}

const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page'
const KAP_STILI: React.CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }

const abone = (): (() => void) => () => undefined
const aramaOku = (): string => window.location.search
const aramaSunucu = (): string => ''

/** "Detaylı seçim" açık/kapalı hâlini adrese yazar (`detay=1`; kapalıyken parametre yok; eski `gor=muh` da kalkar). Geçmişe kayıt eklenmez. */
const detayAdreseYaz = (acik: boolean): void => {
  const u = new URL(window.location.href)
  if (acik) u.searchParams.set('detay', '1')
  else u.searchParams.delete('detay')
  if (u.searchParams.get('gor') === 'muh') u.searchParams.delete('gor')
  window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
}

const kaydir = (el: HTMLElement | null, mob: boolean): void => {
  if (!el) return
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (mob ? 72 : 116), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

export function HesaplaGovdesi({ dil, arac, sekmeler, girisHref, mobil: mobilProp, anasayfaHref, metin, serit, urunler, teklifHref, veri, ilkOneri = null, sonraki }: HesaplaGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mob = mobilProp ?? baglamMobil
  const A = React.useMemo(() => metinKur(metin), [metin])
  const yer = yerSecimi(dil)
  const f0 = React.useCallback((x: number | null | undefined, k = 0): string => sayiYaz(x, yer, k), [yer])

  /* Durum: ilk yükleme adres parametrelerinden (HS2-12), sonra kullanıcı değişiklikleri. Sunucu çıktısı ve ilk istemci çizimi `BAS`. */
  const arama = React.useSyncExternalStore(abone, aramaOku, aramaSunucu)
  /* HS3-9: durum üst kapta (`hesapla/layout.tsx`) durur, araç değişince yaşar; araç HER ZAMAN yoldan gelir (HS3-7). */
  const { elle, setElle } = useHesaplaDurumu()
  const tabanDurum = React.useMemo<Durum>(() => ({ ...BAS, arac }), [arac])
  const durumCoz = React.useCallback((x: Durum | null): Durum => (x === null ? (arama ? adresDurumu(arama, tabanDurum) : tabanDurum) : { ...x, arac }), [arama, tabanDurum, arac])
  const s = durumCoz(elle)
  const koy: Koy = React.useCallback((o) => {
    setElle((x) => {
      const c = durumCoz(x)
      return { ...c, ...(typeof o === 'function' ? o(c) : o) }
    })
  }, [setElle, durumCoz])
  const koyR = React.useCallback((id: number, o: Partial<HatSatiri>) => {
    koy((x) => ({ sec: null, ...(o.cap !== undefined && x.cikis === 'kanal' ? { elle: { ...x.elle, cap: true } } : {}), hatlar: hatGuncelle(x, (L) => L.map((r) => (r.id === id ? { ...r, ...o } : r))) }))
  }, [koy])

  /* TSR-325 (OPS-996): tek görünüm; Sade/Mühendis anahtarı yok, ayrıntı "Detaylı seçim" bölümünde. Açık/kapalı hâl durumda ve adreste (`detay=1`) saklanır. */
  const detayAc = React.useCallback((acik: boolean) => {
    koy({ detay: acik })
    detayAdreseYaz(acik)
  }, [koy])
  /* Adım 2 bağlantısı: kart açılır, sonra (render bitince) tek `bolumeKaydir` ile görünür gelir; klavyeyle basıldıysa odak başlığa geçer. */
  const [gitIstek, setGitIstek] = React.useState<{ n: number; klavye: boolean }>({ n: 0, klavye: false })
  const detayGit = React.useCallback((klavye: boolean) => {
    detayAc(true)
    setGitIstek((g) => ({ n: g.n + 1, klavye }))
  }, [detayAc])
  React.useEffect(() => {
    if (gitIstek.n === 0) return
    const kart = document.getElementById(DETAY_KART_KIMLIGI)
    if (!kart) return
    const baslik = document.getElementById(DETAY_BASLIK_KIMLIGI)
    bolumeKaydir(kart, gitIstek.klavye && baslik ? { odak: baslik } : {})
  }, [gitIstek])
  const sonR = React.useRef<HTMLElement>(null)
  const kayModel = React.useCallback(() => kaydir(document.getElementById('ha-modeller'), mob), [mob])
  const kaySonuc = React.useCallback(() => kaydir(sonR.current, mob), [mob])
  const secildi = React.useCallback((sku: string) => {
    koy({ sec: sku })
    if (window.matchMedia('(max-width: 900px)').matches) kaySonuc()
  }, [koy, kaySonuc])

  /* —— Fan hesabı (saf) —— */
  const I = ihtiyac(s)
  const hat = s.hatlar[s.cikis]
  const hs = hatHesap(PressureLoss, hat, I.HQ)
  const Q = I.HQ
  const P = hs.P
  const kan = hat.find(kanalMi)
  const kanI = kan ? hat.indexOf(kan) : -1
  const yuvarlak = hat.find((r) => r.tip === 'yuvarlak')
  const hatCap = yuvarlak?.cap ? yuvarlak.cap : null
  const hizli = hs.satir.some((x) => x.hizli)
  const oneriCap = oneriCapBul(Q, kan)
  const ihtMetin = A(s.mekan === 'ev' ? 'ha.iht-ev' : s.mekan === 'depo' ? 'ha.iht-depo' : 'ha.iht-diger')

  /* —— Fan önerisi (uç) —— */
  const sorgu = fanSorgusu(s, dil === 'EN' ? 'en' : 'tr')
  const oneri = useFanOneri(sorgu, ilkOneri)
  const satirlar = oneri.veri?.yanit.satirlar ?? []
  const secO = satirlar.find((o) => o.sku === s.sec) ?? satirlar[0] ?? null

  /* —— Perde ve jet fan (saf) —— */
  const PY = perde({ en: s.hpEn, boy: s.hpBoy, uygulama: s.hpUyg, ruzgar: s.hpRuz, trafik: s.hpTra })
  const PO = perdeOner(PY, veri)
  const J = jet({ tip: s.jfTip, mod: s.jfMod, boy: s.jfBoy, en: s.jfEn, yukseklik: s.jfYuk, kapasite: s.jfKap, trafik: s.jfTra })
  const JO = jetOner(J, veri)
  const pS = PO.liste.find((m) => m.sku === s.sec) ?? PO.liste[0]
  const jS = JO.liste.find((m) => m.sku === s.sec) ?? JO.liste[0]

  const e = useEylemler(teklifHref)
  const h: HesapBaglam = { A, dil, f0, mob, s, koy, koyR, kayModel, kaySonuc, detayAc, detayGit, I, hat, hs, Q, P, kan, kanI, hatCap, hizli, oneriCap, ihtMetin, metin, veri, urunler, teklifHref }

  /* —— Canlı kesit (HS2-35…HS2-50) —— */
  const st: Arac = s.arac
  const etiketFan = Q ? A('ha.s-fan-etiket', { mekan: mekanAdi(A, s.mekan), q: f0(Q), p: f0(P) }) : A('ha.s-fan-etiket-bos', { mekan: mekanAdi(A, s.mekan) })
  const sahneEtiket = st === 'fan' ? etiketFan : A(st === 'perde' ? 'ha.s-perde-etiket' : 'ha.s-jet-etiket')
  const Ia = { ...I, M: { ...I.M, ad: mekanAdi(A, s.mekan) } }
  const cati = s.cikis === 'kanal' && secO !== null && secO.tip === 'cati'
  const payBolum = Q === null ? (
    <div className="ha-pay"><p>{A('ha.pay-bos', { iht: ihtMetin })}</p></div>
  ) : (
    <div className="ha-pay">
      <div className="ha-pay-bas">
        <span>{A('ha.pay-baslik-sade')}</span>
        <b>{f0(P) + ' Pa'}</b>
      </div>
      <div className="ha-pay-bar">
        {hs.satir.map((x, i) => {
          const r = hat[i]
          if (!r || !(x.pay > 0)) return null
          const k = kanalMi(r)
          const ad = parcaAdi(A, r, s.cikis)
          return (
            <button type="button" key={r.id} style={{ flexGrow: x.pay }} className={k ? 'kn' : 'el'} onClick={() => koy({ adim: 2 })} aria-label={A('ha.pay-aria', { ad, yuz: x.yuz })}>
              {x.pay > (k ? (mob ? 0.36 : 0.23) : 0.16) ? <span>{ad + ' ' + yuzdeYaz(dil, x.yuz)}</span> : <span>{x.pay > 0.07 ? yuzdeYaz(dil, x.yuz) : ''}</span>}
            </button>
          )
        })}
      </div>
      {(() => {
        const c = payCumlesi(A, f0, hat, hs.satir.map((x) => x.yuz), P, s.cikis)
        const kh = s.cikis === 'kanal' ? hs.satir[kanI]?.hiz : null
        const hizT = kh ? A(hizli ? 'ha.pay-hiz-asim' : 'ha.pay-hiz', { v: f0(kh, 1), s: 8 }) : null
        /* Telefonda çizim yazıları Sade ile aynı kalır; kanalın Pa'sı ve hızı şeridin alt satırında birlikte yazılır. */
        const kPay = kh && kan ? A('ha.pay-kanal-pa', { n: Number(kan.dirsek ?? 0) || 0, p: f0((hs.satir[kanI]?.pay ?? 0) * P) }) : null
        const yazi = kPay ? [kPay, hizT] : [c]
        const metinC = yazi.filter((x) => x).join(' ')
        return metinC ? <p>{metinC}</p> : null
      })()}
    </div>
  )
  const jetNot = A('ha.jet-sahne-not') + (jS?.aralik ? ' ' + A('ha.jet-sahne-aralik', { yan: f0(jS.aralik.yan), seri: f0(jS.aralik.seri) }) : '')
  const sahne = (
    <div className="ha-sahne" data-koyu="">
      <Sahne boy={mob ? 236 : 372} etiket={sahneEtiket}>
        {(W, H) => st === 'fan'
          ? <FanSahne W={W} H={H} I={Ia} hat={hat} hs={hs} cikis={s.cikis} fmt={f0} mob={mob} cati={cati} fanTip={secO?.tip ?? null} paHiz={!mob} git={kayModel} metin={fanSahneMetni(A, dil, etiketFan)} />
          : st === 'perde'
            ? <PerdeSahne W={W} H={H} P={PY} ilk={pS ? { n: pS.n, govde: pS.govdeM } : null} ruzgar={s.hpRuz} fmt={f0} mob={mob} metin={perdeSahneMetni(A, sahneEtiket)} />
            : <JetSahne W={W} H={H} J={J} ilk={jS ? { n: jS.n, aralik: jS.aralik } : null} fmt={f0} mob={mob} metin={jetSahneMetni(A, sahneEtiket)} />}
      </Sahne>
      {st === 'fan' ? payBolum : <div className="ha-pay"><p>{st === 'perde' ? A('ha.perde-sahne-not') : jetNot}</p></div>}
    </div>
  )

  /* —— Girdi bölümü —— */
  const nUygun = oneri.veri?.yanit.say.nUygun
  const adimlar = st === 'fan' ? (
    <>
      <Adim no="1" ad={A('ha.adim-nerede')} deger={Q ? f0(Q) + ' m³/h' : '–'} acik={s.adim === 1} onAc={() => koy({ adim: s.adim === 1 ? 0 : 1 })}><Adim1 h={h} /></Adim>
      <Adim no="2" ad={A('ha.adim-cikis')} deger={Q ? f0(P) + ' Pa' : '–'} acik={s.adim === 2} onAc={() => koy({ adim: s.adim === 2 ? 0 : 2 })}><Adim2 h={h} /></Adim>
      <Adim no="3" ad={A('ha.adim-fan')} deger={nUygun === undefined ? '–' : nUygun === 1 ? A('ha.adim-model-1') : A('ha.adim-model-n', { n: f0(nUygun) })} acik={false} son onAc={kayModel} />
    </>
  ) : st === 'perde' ? <PerdeGirdi h={h} /> : <JetGirdi h={h} />

  /* —— Sonuç kartı ve telefon özet çubuğu —— */
  const pU = pS ? urunBilgisi(urunler, pS.sku) : null
  const jU = jS ? urunBilgisi(urunler, jS.sku) : null
  const ozetFoto = st === 'fan' ? secO?.gorsel : st === 'perde' ? pU?.foto : jU?.foto
  const ozetVar = st === 'fan' ? secO !== null : st === 'perde' ? pS !== undefined : jS !== undefined
  const ozD = st === 'fan'
    ? (Q ? `${f0(Q)} m³/h · ${f0(P)} Pa` : '–')
    : st === 'perde'
      ? (PY.hata !== undefined ? '–' : `≈ ${f0(PY.debi)} m³/h · ≈ ${f0(PY.cikisHiz, 1)} m/s`)
      : (J.hata !== undefined ? '–' : `${yaklasikYaz(J.yaklasik.debi, f0(J.debi))} m³/h` + (jS ? ` · ${A('ha.jet-adet-kisa', { n: jS.n })}` : ''))
  const ozM = st === 'fan'
    ? (secO ? kisaAd(secO.ad) : A(Q ? (oneri.durum === 'yukleniyor' ? 'ha.araniyor' : oneri.durum === 'hata' ? 'ha.yuklenemedi-kisa' : 'ha.sec-yok') : 'ha.sec-once-olcu'))
    : st === 'perde' ? (pS && pU ? A('hs.adet', { n: pS.n }) + ' ' + pU.ad : A('ha.sec-yok')) : (jS && jU ? jU.ad : A('ha.sec-yok'))
  const [gorunur, setGorunur] = React.useState(false)
  React.useEffect(() => {
    const el = sonR.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((k) => setGorunur(k[k.length - 1]?.isIntersecting ?? false), { rootMargin: '-60px 0px -160px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const araclar: ReadonlyArray<readonly [Arac, string, string]> = [
    ['fan', A('ha.arac-fan-sade'), A('ha.arac-fan-alt')],
    ['perde', A('hp.baslik'), A('ha.arac-perde-alt')],
    ['jet', A('jf.baslik'), A('ha.arac-jet-alt')],
  ]
  /* HS3-12: "Anasayfa › Hesapla › {araç adı}"; "Hesapla" girişe bağlantıdır, son parça bağlantısız. h1 = araç adı. */
  const aracAdi = araclar.find(([id]) => id === st)?.[1] ?? A('t.hesapla')
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('t.hesapla'), href: girisHref }, { ad: aracAdi }]
  return (
    <main id="icerik" data-tur="hesapla" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-20)' }}>
        <div data-hesapla-serit="" style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--bosluk-20))' }}>
          <SectionRail mobil={mob} metin={serit} konum={konum} bolumler={[]} />
        </div>
        <div data-vh-hesapla="" data-screen-label="Hesapla" lang={dil.toLowerCase()} className={'ha' + (mob ? ' mob' : '')} style={{ ...KAP_STILI, color: 'hsl(var(--text-strong))' }}>
          <header className="ha-ust">
            <h1>{aracAdi}</h1>
            {/* HS3-9: sekmeler gerçek bağlantıdır (`nav` + `a[aria-current=page]`); geçiş ayrı geçmiş kaydıdır (HS3-10), girilen değerler üst kapta kalır. */}
            <nav className="ha-arac" aria-label={A('ha.arac-nav')}>
              {araclar.map(([id, ad, alt]) => (
                <Link key={id} href={sekmeler[id]} aria-current={st === id ? 'page' : undefined} onClick={() => koy({ sec: null, formul: false })}>
                  <Yol d={IK[id]} b={mob ? 22 : 26} />
                  <span><b>{ad}</b><small>{alt}</small></span>
                </Link>
              ))}
            </nav>
          </header>
          <div className="ha-izgara">
            <div className="ha-sol">
              <div className="ha-tezgah">
                {mob ? sahne : null}
                <div className="ha-girdi">{adimlar}</div>
                {mob ? null : sahne}
              </div>
              {st === 'fan' ? <HatCubugu h={h} /> : null}
            </div>
            <aside ref={sonR} className="ha-sonuc" aria-label={A('ds.hesapla-sonuc')}>
              {st === 'fan' ? <FanSonuc h={h} e={e} secO={secO} ilkMi={secO !== null && secO === satirlar[0]} oneriDurum={oneri.durum} />
                : st === 'perde' ? <PerdeSonucu h={h} e={e} PY={PY} PO={PO} sec={s.sec} />
                  : <JetSonucu h={h} e={e} J={J} JO={JO} sec={s.sec} />}
            </aside>
            {st === 'fan' ? <FanModelleri h={h} e={e} oneri={oneri} sec={s.sec} onSec={secildi} /> : <AracModelleri h={h} e={e} PO={PO} JO={JO} sec={s.sec} onSec={secildi} />}
            {st === 'fan' ? null : <Formul h={h} />}
          </div>
          {sonraki === undefined ? null : <div style={mob ? undefined : { marginTop: 'var(--bosluk-36)' }}><SeriSirada {...sonraki} /></div>}
          <button type="button" className={'ha-ozet' + (gorunur ? ' gizli' : '')} style={{ position: 'fixed' }} tabIndex={gorunur ? -1 : undefined} aria-hidden={gorunur || undefined} onClick={kaySonuc}>
            {ozetVar ? <Foto key={ozetFoto ?? ''} foto={ozetFoto} b="kucuk" /> : null}
            <span><b>{ozD}</b><small>{ozM}</small></span>
            <em>{A('ds.hesapla-sonuc')}</em>
          </button>
        </div>
      </div>
    </main>
  )
}
