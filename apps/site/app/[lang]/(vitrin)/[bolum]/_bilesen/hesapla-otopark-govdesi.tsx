'use client'

import React from 'react'
import { SelectField } from '@/components/ds/form/SelectField'
import { Segmented } from '@/components/ds/form/Segmented'
import { TextField } from '@/components/ds/form/TextField'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Badge } from '@/components/ds/surface/Badge'
import { aralik, girdiYaz, sayiYaz, yerSecimi, type HesapVeri } from '@/lib/hesaplayici/hesap'
import { adaylar, anaFan, debiHesabi, egzozHatti, itkiAdedi, kapasiteSigmaz, kapsama, kapsamaYuzdesi, secimDebisi, yakinSaft, yeniFan, type Kip } from '@/lib/hesaplayici/otopark'
import type { AnaFanKarti } from '@/lib/hesaplayici/otopark-ana-fan'
import { egzozKanali, hatalar, hesapDurur, OTOPARK_BAS, olcuHatali, otoparkAdresDurumu, otoparkIndirge, toplamAlan, type OtoparkDurumu, type OtoparkEylemi } from '@/lib/hesaplayici/otopark-durum'
import { katAlani, kolonlar, type Fan, type RampaKose, type Yon } from '@/lib/hesaplayici/otopark-geometri'
import { detayAdreseYaz } from './hesapla-detay'
import { metinKur, type HesaplaUrun } from './hesapla-ortak'
import { OtoparkDetayi } from './hesapla-otopark-detay'
import { OtoparkModelleri } from './hesapla-otopark-modeller'
import { hataYazisi, Ikili, Kutu, type OtoparkBagi } from './hesapla-otopark-ortak'
import { EgzozSimgesi, TazeSimgesi } from './hesapla-otopark-cizim'
import { donukMu, OtoparkPlani, useKap, type Nesne } from './hesapla-otopark-plan'
import { OtoparkSonucu } from './hesapla-otopark-sonuc'
import { AracUstu } from './hesapla-tum-bag'
import { yuzdeYaz } from './hesapla-yazi'

/**
 * Otopark kat planı gövdesi (TSR-332; şartname HS3-101…HS3-257; örnek otopark.html). Tek istemci ucu; ilk HTML başlangıç katını (72 × 40), sonucu ve planı taşır (HS3-104).
 * Hesap `lib/hesaplayici/otopark*.ts` (saf); burada yalnız durum, seçim, odak ve yerleşim vardır. Adres parametreleri yalnız ilk yüklemede okunur (HS3-206),
 * geri yalnız `detay` yazılır. DOM sırası: girdiler → plan → sonuç → modeller → Detaylı seçim (HS3-107).
 */
export interface OtoparkGovdesiProps {
  dil: 'TR' | 'EN'
  metin: Readonly<Record<string, string>>
  serit: Record<string, string>
  anasayfaHref: string
  /** Giriş ekranı: yol satırındaki "Hesapla" */
  girisHref: string
  /** Jet fan aracı: kat sınırı aşılınca (HS3-109) */
  jetHref: string
  listeHref: string
  teklifHref: string
  /** Yalnız tek yönlü ve yayındaki jet fanlar (HS3-131, HS3-191) */
  veri: HesapVeri
  urunler: Readonly<Record<string, HesaplaUrun>>
  /** Ana egzoz fanı seçenekleri; okuma düştüyse boş (HS3-196) */
  anaFanlar: readonly AnaFanKarti[]
}

const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page'
const KAP_STILI: React.CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }
const KIPLER: readonly Kip[] = ['gunluk', 'yangin']
const RAMPALAR: readonly RampaKose[] = ['sa', 'su', 'ga', 'gu']
/** Plan 90° dönünce köşenin ekrandaki yeri (HS3-115); değer aynı kalır. */
const DONUK_KOSE: Readonly<Record<RampaKose, RampaKose>> = { sa: 'su', su: 'gu', ga: 'sa', gu: 'ga' }
const KOSE_ADI: Readonly<Record<RampaKose, string>> = { sa: 'ha.ot-kose-sa', su: 'ha.ot-kose-su', ga: 'ha.ot-kose-ga', gu: 'ha.ot-kose-gu' }

const abone = (): (() => void) => () => undefined
const aramaOku = (): string => window.location.search
const aramaSunucu = (): string => ''

const LSimgesi = ({ l }: { l: boolean }) => (
  <svg width="30" height="22" aria-hidden="true">{l ? <path d="M2 2H12V11H28V20H2Z" fill="none" stroke="currentColor" strokeWidth="2.5" /> : <rect x="2" y="2" width="26" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" />}</svg>
)
const YolSimgesi = ({ renk }: { renk: string }) => <svg width="22" height="8" aria-hidden="true"><path d="M0 4H22" stroke={renk} strokeWidth="2.5" strokeDasharray="7 4" /></svg>

export function OtoparkGovdesi({ dil, metin, serit, anasayfaHref, girisHref, jetHref, listeHref, teklifHref, veri, urunler, anaFanlar }: OtoparkGovdesiProps) {
  const mob = React.useContext(OlcuBaglam)
  const A = React.useMemo(() => metinKur(metin), [metin])
  const yer = yerSecimi(dil), f = React.useCallback((x: number, n = 0): string => sayiYaz(x, yer, n), [yer])

  /* —— Durum —— */
  const arama = React.useSyncExternalStore(abone, aramaOku, aramaSunucu)
  const [yerel, setYerel] = React.useState<OtoparkDurumu | null>(null)
  const ilk = React.useMemo(() => (arama ? otoparkAdresDurumu(arama) : OTOPARK_BAS), [arama])
  const d = yerel ?? ilk
  const [secimHam, setSecim] = React.useState<Nesne | null>(null)
  const yap = React.useCallback((e: OtoparkEylemi): void => {
    setYerel((x) => otoparkIndirge(x ?? ilk, e))
    if (e.t === 'yaz' || e.t === 'sekil' || e.t === 'diz' || e.t === 'geri') setSecim(null)
  }, [ilk])

  /* Adreste `mevsim` varsa ve kullanıcı seçimi değiştirdiyse adres bayat kalmaz (TSR-340): paylaşılan adres görünen durumu söyler. Adres yoksa yazılmaz (parametreler yalnız ilk yüklemede okunur, HS3-205). */
  React.useEffect(() => {
    if (yerel === null) return
    const u = new URL(window.location.href), m = u.searchParams.get('mevsim')
    if (m === null || m === yerel.trafik.mevsim) return
    u.searchParams.set('mevsim', yerel.trafik.mevsim)
    window.history.replaceState(window.history.state, '', u)
  }, [yerel])

  /* —— Hesap (saf) —— */
  const H = hatalar(d), durur = hesapDurur(H), olcuBozuk = olcuHatali(H)
  const { kat, saft, trafik } = d
  const plan = React.useMemo(() => ({ kat, saft, trafik }), [kat, saft, trafik])
  const hesap = React.useMemo(() => ({ gunluk: debiHesabi(plan, 'gunluk'), yangin: debiHesabi(plan, 'yangin') }), [plan])
  const aday = React.useMemo(() => adaylar(plan, veri), [plan, veri])
  const sec = aday.find((x) => x.model.sku === d.sku) ?? aday[0] ?? null
  const ar = React.useMemo(() => (sec === null ? null : aralik(sec.model.itki, veri)), [sec, veri])
  const fanlar = React.useMemo<readonly Fan[]>(() => d.elle ?? sec?.fanlar ?? [], [d.elle, sec])
  const kap = React.useMemo(() => kapsama(kat, fanlar, ar), [kat, fanlar, ar])
  const kanalOlcusu = egzozKanali(d, H), pay = secimDebisi(hesap.yangin.Q)
  const ana = kanalOlcusu === null ? null : anaFan({ yangin: hesap.yangin.Q, gunluk: hesap.gunluk.Q, hatBasinci: egzozHatti(pay, kanalOlcusu).toplam, modeller: anaFanlar })
  const secim = secimHam?.tur === 'fan' && secimHam.i >= fanlar.length ? null : secimHam
  const sayiVar = !durur && sec !== null

  const olcu = useKap(mob), dik = donukMu(olcu.sw, kat)
  const b: OtoparkBagi = {
    A, dil, f, d, H, yap, dik, durur, hesap, aday, sec, ar, fanlar, kap, ni: sec === null ? 0 : itkiAdedi(sec.model, hesap.yangin), ana, pay,
    kanal: kanalOlcusu === null ? null : egzozHatti(hesap[d.kip].Q, kanalOlcusu), yakin: yakinSaft(plan), sigmaz: kapasiteSigmaz(kat, trafik.kapasite), toplam: toplamAlan(d, H), urunler,
  }

  /* —— Sesli duyuru: en çok saniyede bir (HS3-171) —— */
  const [istek, setIstek] = React.useState(0)
  const [duyuru, setDuyuru] = React.useState('')
  const duyuruMetni = A('ha.ot-duyuru', { n: fanlar.length, y: yuzdeYaz(dil, kapsamaYuzdesi(kap)) })
  React.useEffect(() => {
    if (istek === 0) return
    const z = window.setTimeout(() => setDuyuru(duyuruMetni), 1000)
    return () => window.clearTimeout(z)
  }, [istek, duyuruMetni])
  const duyur = (): void => setIstek((n) => n + 1)

  /* —— Odak (HS3-166, HS3-167): çizim bitince verilir —— */
  const odakR = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (odakR.current === null) return
    const el = document.getElementById(odakR.current)
    odakR.current = null
    el?.focus({ preventScroll: true })
  })

  /* —— Fan düzenleme —— */
  const fanYaz = (y: Fan[]): void => { yap({ t: 'fanlar', fanlar: y }); duyur() }
  const dondur = (i: number): void => fanYaz(fanlar.map((q, j) => (j === i ? { ...q, yon: ((q.yon + 90) % 360) as Yon } : q)))
  const sil = (i: number): void => {
    const kalan = fanlar.filter((_, j) => j !== i), s = Math.min(i, kalan.length - 1)
    setSecim(s < 0 ? null : { tur: 'fan', i: s })
    odakR.current = s < 0 ? 'ot-ekle' : `ot-fan-${s}`
    fanYaz(kalan)
  }
  const ekle = (): void => {
    const secili = secim?.tur === 'fan' ? (fanlar[secim.i] ?? null) : null
    setSecim({ tur: 'fan', i: fanlar.length })
    odakR.current = `ot-fan-${fanlar.length}`
    fanYaz([...fanlar, yeniFan(plan, kap, secili)])
  }
  const yerlesim = (t: 'diz' | 'geri'): void => { odakR.current = 'ot-ekle'; yap({ t }); duyur() }
  const detayAc = (acik: boolean): void => { yap({ t: 'detay', acik }); detayAdreseYaz(acik) }

  const kipTusu = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const o: Kip = d.kip === 'gunluk' ? 'yangin' : 'gunluk'
    yap({ t: 'kip', kip: o })
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[KIPLER.indexOf(o)]?.focus()
  }
  const secFan = secim?.tur === 'fan' ? secim.i : null
  const asim = H.w?.tur === 'ust' || H.b?.tur === 'ust' || H.h?.tur === 'ust'
  const toplamHata = hataYazisi(b, H.toplam, 'm²')
  const debiYazi = (k: Kip): string => (hesap[k].belirleyen === 'co' ? '≈ ' : '') + f(hesap[k].Q)
  const okumalar: ReadonlyArray<readonly [string, string]> = [
    ['ha.ot-kat-alani', f(katAlani(kat)) + ' m²'], ['ha.ot-hacim', f(hesap.gunluk.hacim) + ' m³'], ['ha.ot-kolon-ad', A('ha.ot-kolon-n', { n: f(kolonlar(kat).length) })],
  ]
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('t.hesapla'), href: girisHref }, { ad: A('ha.arac-otopark') }]

  return (
    <main id="icerik" data-tur="hesapla" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-20)' }}>
        <div data-hesapla-serit="" style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--bosluk-20))' }}>
          <SectionRail mobil={mob} metin={serit} konum={konum} bolumler={[]} />
        </div>
        <div data-vh-hesapla="" data-screen-label="Hesapla otopark" lang={dil.toLowerCase()} className={'ha ha-ot' + (mob ? ' mob' : '')} style={{ ...KAP_STILI, color: 'hsl(var(--text-strong))' }}>
          <AracUstu baslik={A('ha.ot-baslik')} tumAd={A('ha.tum-hesaplar')} girisHref={girisHref} />
          <p className="ha-not ha-ot-alt">{A('ha.ot-alt')}</p>

          <div className="ha-ot-izgara">
            {/* 1 · Girdiler */}
            <section className="ha-ot-girdi" aria-label={A('ha.ot-olculer')}>
              <fieldset className="ha-ot-grup">
                <legend>{A('ha.ot-sekil')}</legend>
                <div className="ha-ot-sekil" data-dik={dik ? '' : undefined}>
                  {(['dik', 'l'] as const).map((s) => (
                    <button key={s} type="button" data-etkin="secim" aria-pressed={d.sekil === s} onClick={() => yap({ t: 'sekil', sekil: s })}><LSimgesi l={s === 'l'} />{A(s === 'l' ? 'ha.ot-l' : 'ha.ot-dikd')}</button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="ha-ot-grup">
                <legend>{A('ha.ot-olculer')}</legend>
                <div className="ha-iki">
                  <Kutu b={b} alan="w" ad={A('ha.ot-w')} birim="m" />
                  <Kutu b={b} alan="b" ad={A('ha.ot-b')} birim="m" />
                  {d.sekil === 'l' ? (
                    <>
                      <Kutu b={b} alan="k1" ad={A(dik ? 'ha.ot-k2' : 'ha.ot-k1')} birim="m" />
                      <Kutu b={b} alan="k2" ad={A(dik ? 'ha.ot-k1' : 'ha.ot-k2')} birim="m" />
                    </>
                  ) : null}
                  <Kutu b={b} alan="h" ad={A('ha.ot-h')} birim="m" />
                  <Kutu b={b} alan="kolon" ad={A('ha.ot-kolon')} birim="m" not={A('ha.ot-kolon-not')} />
                </div>
                {asim ? <p className="ha-not"><a className="ha-ot-bag" href={jetHref}>{A('ha.ot-jet-araci')}</a></p> : null}
                <SelectField
                  baslik={A('ha.ot-rampa')} secili={d.rampa} onSec={(v) => { const r = RAMPALAR.find((x) => x === v); if (r !== undefined) yap({ t: 'rampa', rampa: r }) }}
                  secenekler={RAMPALAR.map((r) => ({ deger: r, ad: A(KOSE_ADI[dik ? DONUK_KOSE[r] : r]) }))}
                />
                <p className="ha-not">{A('ha.ot-cizim-ornek')}</p>
              </fieldset>
              <div className="ha-ot-grup">
                {okumalar.map(([k, v]) => <p key={k} className="ha-ot-oku"><span>{A(k)}</span><b>{olcuBozuk ? '–' : v}</b></p>)}
                <TextField
                  sayisal etiket={A('ha.ot-toplam')} birim="m²" deger={girdiYaz(d.toplam ?? String(katAlani(kat)), dil)} onDeger={(deger) => yap({ t: 'toplam', deger })}
                  aciklama={A('ha.ot-toplam-not') + ' ' + A('ha.ot-toplam-yalniz')} {...(toplamHata === undefined ? {} : { hata: toplamHata })}
                />
              </div>
            </section>

            {/* 2 · Çizim */}
            <section className="ha-sahne ha-ot-sahne" data-koyu="" aria-label={A('ha.arac-otopark')}>
              <div className="ha-ot-ust">
                <div className="ha-ot-kip" onKeyDown={kipTusu}>
                  <Segmented tur="kip" etiket={A('ha.ot-kip')} secili={d.kip} secenekler={KIPLER.map((k) => ({ id: k, ad: A('ha.ot-' + k) }))} onSec={(id) => yap({ t: 'kip', kip: id === 'yangin' ? 'yangin' : 'gunluk' })} />
                </div>
                <div className="ha-ot-akis">
                  <Segmented tur="anahtar" etiket={A('ha.ot-akis')} secili={d.akis ? 'acik' : 'kapali'} secenekler={[{ id: 'acik', ad: A('ha.ot-akis') }, { id: 'kapali', ad: A('ha.ot-akis') }]} onSec={() => yap({ t: 'akis' })} />
                  <Badge dil={dil} gorunum="cerceve" style={{ color: 'hsl(var(--text-on-dark-muted))', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark-muted))' }}>{A('ha.ot-on')}</Badge>
                </div>
              </div>
              <OtoparkPlani
                kapRef={olcu.ref} sw={olcu.sw} sh={olcu.sh} dur={olcu.dur} A={A} f={f} mob={mob} kat={kat} saft={saft} fanlar={fanlar} ar={ar} kap={kap} kip={d.kip} akis={d.akis}
                debi={durur ? null : { gunluk: debiYazi('gunluk'), yangin: debiYazi('yangin') }} hatali={durur} secim={secim} onSec={setSecim}
                onFanlar={(y) => yap({ t: 'fanlar', fanlar: y })} onSaft={(hangi, n) => yap({ t: 'saft', hangi, x: n.x, y: n.y })} onDondur={dondur} onSil={sil} onBitti={duyur}
              />
              <div className="ha-ot-lejant">
                {olcu.sw < 560 ? (
                  <>
                    <span><svg width="18" height="18" viewBox="-17 -17 34 34" aria-hidden="true"><TazeSimgesi /></svg>{A('ha.ot-taze')}</span>
                    <span><svg width="18" height="18" viewBox="-17 -17 34 34" aria-hidden="true"><EgzozSimgesi /></svg>{A('ha.ot-egzoz')}</span>
                  </>
                ) : null}
                <span><svg width="22" height="14" aria-hidden="true"><rect x="1" y="1" width="20" height="12" fill="hsl(var(--pq-ton-1) / .5)" stroke="hsl(var(--text-on-dark-muted))" strokeDasharray="4 3" /></svg>{A('ha.ot-etki')}</span>
                <span><svg width="22" height="14" aria-hidden="true"><rect width="22" height="14" fill="hsl(var(--action-terracotta))" /><path d="M-2 14L12 0M6 14L20 0M14 14L28 0" stroke="hsl(var(--surface-deep))" strokeWidth="1.5" /></svg>{A('ha.ot-havasiz')}</span>
                <Ikili
                  kip={d.kip} gunluk={<span><YolSimgesi renk="hsl(var(--text-on-dark-muted))" />{A('ha.ot-yol')}</span>}
                  yangin={<span><YolSimgesi renk="hsl(var(--action-terracotta))" />{A('ha.ot-yol-duman')}</span>}
                />
              </div>
              <div className="ha-ot-arac" role="group" aria-label={A('ha.ot-duzenle')}>
                <button type="button" id="ot-ekle" disabled={!sayiVar} onClick={ekle}>{A('ha.ot-ekle')}</button>
                <button type="button" disabled={secFan === null} onClick={() => { if (secFan !== null) dondur(secFan) }}>{A('ha.ot-dondur')}</button>
                <button type="button" disabled={secFan === null} onClick={() => { if (secFan !== null) sil(secFan) }}>{A('ha.ot-sil')}</button>
                <button type="button" disabled={d.elle === null} onClick={() => yerlesim('diz')}>{A('ha.ot-diz')}</button>
              </div>
              <div role="status" className="ha-ot-geri">
                {d.geri === null ? null : <p>{A('ha.ot-yeniden-dizildi')} <button type="button" onClick={() => yerlesim('geri')}>{A('ha.ot-geri')}</button></p>}
              </div>
              <p id="ot-yardim" className="ha-ot-yardim">{A('ha.ot-yardim')}</p>
            </section>

            {/* 3 · Sonuç */}
            <OtoparkSonucu b={b} listeHref={listeHref} teklifHref={teklifHref} />
          </div>
          {/* 4 · Modeller, 5 · Detaylı seçim */}
          <OtoparkModelleri b={b} />
          <OtoparkDetayi b={b} detayAc={detayAc} />
          <p className="ha-ot-so" aria-live="polite">{duyuru}</p>
        </div>
      </div>
    </main>
  )
}
