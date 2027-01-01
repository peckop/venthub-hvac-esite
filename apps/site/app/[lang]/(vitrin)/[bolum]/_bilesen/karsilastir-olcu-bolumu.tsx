'use client'

import { useId, useState, type PointerEvent, type ReactNode } from 'react'
import type { KarsilastirOlcuBolumu, KarsilastirOlculeri, KarsilastirOlcuSatiri } from '@/lib/katalog/sayfa/karsilastir'
import { BuyukCizim, HarfliCizim } from './karsilastir-cizim'
import { doldur, type KarsilastirTabloMetni } from './karsilastir-metin'
import { degerlerFarkli, gorunenOlculer, harfYerSayisi, olcuNotlari, olcuOzeti } from './karsilastir-olcu-yardim'

/**
 * Karşılaştırma tablosunun açılır "Ölçüler" bölümü (URN-447; şartname OPS-967/1017 örneği `olcuHtml`). `<table>` içinde `<tbody>` olarak çizilir:
 * - Tek çizim: çizim üstte, altında harf harf satırlar modellerin sütununda; çizimi olmayan modelin sütununda bunu söyleyen tek hücre.
 * - Birden çok çizim: her çizim kendi panosunda, yan yana (telefonda alt alta), ölçüleri kendi altında.
 * Kapalı açılır; çizim görselleri ancak bölüm açılınca istenir.
 */

export interface OlcuModeli {
  ad: string
  kisa: string
  /** Fan eğrisi yok (numara yuvarlağı gri). */
  egrisiz: boolean
}

export function ModelNo({ i, egrisiz }: { i: number; egrisiz: boolean }) {
  return (
    <span className="kars-no" data-c={egrisiz ? 'yok' : String(i % 2)} aria-hidden="true">
      {i + 1}
    </span>
  )
}

export function FarkRozeti({ metin }: { metin: KarsilastirTabloMetni }) {
  return (
    <span className="kars-fark">
      <span aria-hidden="true">≠</span> {metin.fark}
      <span className="kars-gizli">: {metin.farkAciklama}</span>
    </span>
  )
}

export function Deger({ d, metin }: { d: ReactNode; metin: KarsilastirTabloMetni }) {
  if (d !== null && d !== undefined && d !== '') return <>{d}</>
  return (
    <span className="kars-yok">
      <span aria-hidden="true">—</span>
      <span className="kars-gizli">{metin.degerYok}</span>
    </span>
  )
}

interface Secim {
  b: number
  harf: string
}

interface Props {
  olcu: KarsilastirOlculeri
  modeller: readonly OlcuModeli[]
  metin: KarsilastirTabloMetni
  mobil: boolean
  /** "Yalnız farklar" görünümü. */
  yalnizFark: boolean
  /** Fark rozeti yazılır ("Tüm satırlar" görünümü). */
  rozet: boolean
  listele: (liste: readonly string[]) => string
}

export function OlcuBolumu({ olcu, modeller, metin, mobil, yalnizFark, rozet, listele }: Props) {
  const kimlik = useId()
  const [acik, setAcik] = useState(false)
  const [secili, setSecili] = useState<Secim | null>(null)
  const [ustune, setUstune] = useState<Secim | null>(null)
  const [buyuk, setBuyuk] = useState<{ b: number; c: number } | null>(null)
  const [darlar, setDarlar] = useState<Readonly<Record<string, boolean>>>({})

  const { bolumler, cizimsiz } = olcu
  const ilk = bolumler[0]
  if (ilk === undefined) return null
  const n = modeller.length
  const cok = bolumler.length > 1
  const adlar = modeller.map((m) => m.kisa)
  const uyeAdi = (b: KarsilastirOlcuBolumu): string => listele([...new Set(b.uye.map((i) => adlar[i] ?? ''))])
  const etkin = ustune ?? secili
  const etkinHarf = (b: number): string | null => (etkin !== null && etkin.b === b ? etkin.harf : null)
  const seciliHarf = (b: number): string | null => (secili !== null && secili.b === b ? secili.harf : null)
  const sec = (b: number, harf: string) => setSecili((s) => (s !== null && s.b === b && s.harf === harf ? null : { b, harf }))
  const ustuneGel = (b: number, harf: string | null) => setUstune(harf === null ? null : { b, harf })
  const satirIzle = (b: number, harf: string) => ({
    onPointerEnter: (e: PointerEvent) => (e.pointerType === 'touch' ? undefined : ustuneGel(b, harf)),
    onPointerLeave: (e: PointerEvent) => (e.pointerType === 'touch' ? undefined : ustuneGel(b, null)),
  })
  const seciliMetin = (b: KarsilastirOlcuBolumu, bi: number): string => {
    const harf = etkinHarf(bi)
    // Model kaldırılınca bölümler yeniden kurulur: eski seçimin harfi yeni bölümde yoksa seçim yok sayılır.
    if (harf === null || !b.satirlar.some((s) => s.harf === harf)) return metin.harfSec
    const yer = harfYerSayisi(b, harf)
    return doldur(yer === 0 ? metin.seciliYok : yer === 1 ? metin.seciliHarf : metin.seciliYerler, { harf, n: String(yer) })
  }
  const cizimAnahtarlari = bolumler.flatMap((b, bi) => b.cizimler.map((_, ci) => `${bi}.${ci}`))
  const hepsiDar = cizimAnahtarlari.every((k) => darlar[k] === true)
  const ipucu = hepsiDar ? metin.ipucuDar : metin.ipucu
  const ozet = cok ? `${bolumler.map((b) => `${uyeAdi(b)} ${olcuOzeti(b, metin)}`).join('; ')} (${ilk.birim})` : `${olcuOzeti(ilk, metin)} · ${ilk.birim}`

  const cizimler = (b: KarsilastirOlcuBolumu, bi: number): ReactNode =>
    b.cizimler.map((c, ci) => (
      <HarfliCizim
        key={c.src}
        cizim={c}
        harfler={b.satirlar.map((s) => s.harf)}
        alt={doldur(metin.cizimAlt, { ad: b.seriAdi })}
        metin={metin}
        tekil={b.uye.length < 2}
        secili={seciliHarf(bi)}
        etkin={etkinHarf(bi)}
        onSec={(h) => sec(bi, h)}
        onUstune={(h) => ustuneGel(bi, h)}
        onDar={(dar) => setDarlar((d) => (d[`${bi}.${ci}`] === dar ? d : { ...d, [`${bi}.${ci}`]: dar }))}
        onBuyut={() => setBuyuk({ b: bi, c: ci })}
      />
    ))
  const harfDugmesi = (b: KarsilastirOlcuBolumu, bi: number, s: KarsilastirOlcuSatiri, uzun = false): ReactNode => {
    const gorunur = harfYerSayisi(b, s.harf) > 0
    return (
      <span className="kars-hsat">
        <button type="button" className="kars-harf" aria-pressed={seciliHarf(bi) === s.harf} aria-label={doldur(gorunur ? metin.harfGoster : metin.harfGosterilmiyor, { harf: s.harf })} onClick={() => sec(bi, s.harf)}>
          <b>{s.harf}</b>
          {uzun && s.cizimdeYok === true ? <i>{metin.cizimdeYok}</i> : null}
        </button>
        {rozet && b.uye.length > 1 && degerlerFarkli(s.degerler) ? <FarkRozeti metin={metin} /> : null}
      </span>
    )
  }
  const notlar = (b: KarsilastirOlcuBolumu, gorunen: number): ReactNode => olcuNotlari(b, adlar, gorunen, metin, listele).map((x) => <p key={x}>{x}</p>)
  /** Çizimi kayıtlı olmayan modelin sütunu/panosu: ölçüsü kayıtlıysa harfleriyle yine yazılır. */
  const cizimsizMetin = (c: KarsilastirOlculeri['cizimsiz'][number]): string =>
    `${metin.cizimKayitsiz}${c.olculer.length === 0 ? '' : ` ${c.olculer.map((o) => `${o.harf} ${o.deger}`).join(' · ')} ${c.birim}`}`
  const cizimsizParagraflar: ReactNode = cizimsiz.map((c) => (
    <p key={c.uye}>
      <b>{adlar[c.uye]}</b>: {cizimsizMetin(c)}
    </p>
  ))
  const liste = (b: KarsilastirOlcuBolumu, bi: number, satirlar: readonly KarsilastirOlcuSatiri[]): ReactNode =>
    satirlar.length === 0 ? null : (
      <table className="kars-mtab" aria-label={`${metin.olculer}: ${uyeAdi(b)}`}>
        <colgroup>
          <col style={{ width: rozet && b.uye.length > 1 ? 104 : 48 }} />
          {b.uye.map((i) => (
            <col key={i} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">
              <span className="kars-gizli">{metin.harf}</span>
            </th>
            {b.uye.map((i) => (
              <th key={i} scope="col">
                <ModelNo i={i} egrisiz={modeller[i]?.egrisiz ?? false} />
                <span className="kars-gizli">{modeller[i]?.ad}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {satirlar.map((s) => (
            <tr key={s.harf} className="kars-osat" data-harf={s.harf} data-on={etkinHarf(bi) === s.harf ? '' : undefined} {...satirIzle(bi, s.harf)}>
              <th scope="row">{harfDugmesi(b, bi, s)}</th>
              {s.degerler.map((d, k) => (
                <td key={b.uye[k]}>
                  <Deger d={d} metin={metin} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )

  const baslik = (
    <button type="button" aria-expanded={acik} aria-controls={acik ? `${kimlik}-olcu` : undefined} onClick={() => setAcik((a) => !a)}>
      <span className="kars-oad">
        <b>{cok ? doldur(metin.olcuCok, { n: String(bolumler.length) }) : metin.olculer}</b>
        <span>{ozet}</span>
      </span>
      <span className="kars-ok" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 5l4 4 4-4" />
        </svg>
      </span>
    </button>
  )
  const acikCizim = buyuk === null ? undefined : bolumler[buyuk.b]?.cizimler[buyuk.c]
  const acikBolum = buyuk === null ? undefined : bolumler[buyuk.b]
  const pencere =
    buyuk === null || acikCizim === undefined || acikBolum === undefined ? null : (
      <BuyukCizim
        baslik={doldur(metin.buyukBaslik, { ad: uyeAdi(acikBolum) })}
        seciliMetin={seciliMetin(acikBolum, buyuk.b)}
        onKapat={() => setBuyuk(null)}
        cizim={acikCizim}
        harfler={acikBolum.satirlar.map((s) => s.harf)}
        alt={doldur(metin.cizimAlt, { ad: acikBolum.seriAdi })}
        metin={metin}
        secili={seciliHarf(buyuk.b)}
        etkin={etkinHarf(buyuk.b)}
        onSec={(h) => sec(buyuk.b, h)}
        onUstune={(h) => ustuneGel(buyuk.b, h)}
      />
    )

  /* ——— Birden çok çizim: panolar ——— */
  const panolar = (): ReactNode => {
    const sirali = [...bolumler.map((b, bi) => ({ ilk: b.uye[0] ?? 0, b, bi })), ...cizimsiz.map((c) => ({ ilk: c.uye, c }))].sort((x, y) => x.ilk - y.ilk)
    return (
      <div className="kars-panolar" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {sirali.map((z) => {
          if ('c' in z) {
            return (
              <section key={`c${z.c.uye}`} className="kars-pano" aria-label={`${metin.olculer}: ${modeller[z.c.uye]?.ad ?? ''}`}>
                <div className="kars-pbas">
                  <div>
                    <ModelNo i={z.c.uye} egrisiz={modeller[z.c.uye]?.egrisiz ?? false} />
                    <span>{adlar[z.c.uye]}</span>
                  </div>
                </div>
                <p className="kars-cbil">{cizimsizMetin(z.c)}</p>
              </section>
            )
          }
          const { b, bi } = z
          const satirlar = gorunenOlculer(b, yalnizFark)
          return (
            <section key={b.cizimler[0]?.src ?? bi} className="kars-pano" style={{ gridColumn: `span ${b.uye.length}` }} aria-label={`${metin.olculer}: ${listele(b.uye.map((i) => modeller[i]?.ad ?? ''))}`}>
              <div className="kars-pbas">
                {b.uye.map((i) => (
                  <div key={i}>
                    <ModelNo i={i} egrisiz={modeller[i]?.egrisiz ?? false} />
                    <span>{b.uye.length > 1 ? modeller[i]?.ad : adlar[i]}</span>
                  </div>
                ))}
                <small>
                  {olcuOzeti(b, metin)}
                  {b.uye.length > 1 ? `, ${metin.cizimOrtak}` : ''}
                </small>
              </div>
              <div>{cizimler(b, bi)}</div>
              <div className="kars-cbil">
                <p className="kars-sec" role="status">
                  {seciliMetin(b, bi)}
                </p>
                {liste(b, bi, satirlar)}
                {notlar(b, satirlar.length)}
              </div>
            </section>
          )
        })}
      </div>
    )
  }

  /* ——— Tek çizim ——— */
  const tekSatirlar = gorunenOlculer(ilk, yalnizFark)
  const tekCizim = (
    <div className="kars-ocizic">
      <div>{cizimler(ilk, 0)}</div>
      <div className="kars-cbil">
        <p className="kars-sec" role="status">
          {seciliMetin(ilk, 0)}
        </p>
        <p>{ipucu}</p>
        {notlar(ilk, tekSatirlar.length)}
        {mobil || tekSatirlar.length === 0 ? cizimsizParagraflar : null}
      </div>
    </div>
  )

  if (mobil) {
    return (
      <tbody>
        <tr>
          <td colSpan={n} className="kars-omob">
            <div className="kars-obas">{baslik}</div>
            {!acik ? null : (
              <div id={`${kimlik}-olcu`} className="kars-mol">
                {cok ? (
                  <>
                    <p className="kars-cbil">
                      {metin.cizimFarkli} {ipucu}
                    </p>
                    {panolar()}
                  </>
                ) : (
                  <>
                    {tekCizim}
                    {liste(ilk, 0, tekSatirlar)}
                  </>
                )}
                {pencere}
              </div>
            )}
          </td>
        </tr>
      </tbody>
    )
  }
  return (
    <tbody id={`${kimlik}-olcu`}>
      <tr>
        <th className="kars-obas" scope="rowgroup" colSpan={n + 1}>
          {baslik}
        </th>
      </tr>
      {!acik ? null : cok ? (
        <tr>
          <th className="kars-yanad" scope="row">
            <p>{metin.cizimFarkli}</p>
            <p>{ipucu}</p>
          </th>
          <td className="kars-yan" colSpan={n}>
            {panolar()}
            {pencere}
          </td>
        </tr>
      ) : (
        <>
          <tr>
            <td className="kars-ociz" colSpan={n + 1}>
              {tekCizim}
              {pencere}
            </td>
          </tr>
          {tekSatirlar.map((s, k) => (
            <tr key={s.harf} className="kars-sat kars-osat" data-harf={s.harf} data-on={etkinHarf(0) === s.harf ? '' : undefined} {...satirIzle(0, s.harf)}>
              <th scope="row">{harfDugmesi(ilk, 0, s, true)}</th>
              {modeller.map((m, i) => {
                const uye = ilk.uye.indexOf(i)
                if (uye >= 0) {
                  return (
                    <td key={`${m.ad}${i}`}>
                      <Deger d={s.degerler[uye]} metin={metin} />
                    </td>
                  )
                }
                const c = cizimsiz.find((x) => x.uye === i)
                return k > 0 || c === undefined ? null : (
                  <td key={`${m.ad}${i}`} className="kars-ayri" rowSpan={tekSatirlar.length}>
                    {cizimsizMetin(c)}
                  </td>
                )
              })}
            </tr>
          ))}
        </>
      )}
    </tbody>
  )
}
