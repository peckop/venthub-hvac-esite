'use client'

import { Fragment, useState, type ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { AdMetni } from '@/components/ds/data/AdMetni'
import { olcuHucresiBagla } from '@/components/ds/data/olcu'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import type { KarsilastirOlculeri, KarsilastirSatiri } from '@/lib/katalog/sayfa/karsilastir'
import { doldur, type KarsilastirTabloMetni } from './karsilastir-metin'
import { Deger, FarkRozeti, ModelNo, OlcuBolumu } from './karsilastir-olcu-bolumu'
import { degerlerFarkli } from './karsilastir-olcu-yardim'

/**
 * Karşılaştırma tablosu (URN-447; şartname OPS-967/1017 örneği `tabloHtml`). Ölçüler tek tablodadır: model başlığı, grup satırları ve açılır ölçü bölümü aynı sütunlara oturur.
 * DS `CompareTable` satırların ARASINA içerik (çizim, açılır bölüm) almadığı için bu tablo burada kurulur; ölçü ve renkler onunla aynı jetonlardır.
 * Telefonda ad sütunu yoktur: satır adı üstte, değerler altında modellerin hizasında.
 */

export interface KarsilastirKolonu {
  sku: string
  ad: string
  /** İlk " · " öncesi: telefonda ve çizim başlıklarında. */
  kisa: string
  marka?: string
  foto?: string
  /** Ürün sayfasını açar; adres çözülemediyse verilmez, ad düz yazıdır. */
  onAc?: () => void
  /** Fan eğrisi kayıtlı değil: numara gri. Eğriler gelene dek `false`. */
  egrisiz: boolean
  /** Teklif listesi eylemi; kabuğun listesi yoksa verilmez. */
  liste?: { ad: string; listede: boolean; onClick: () => void }
  onKaldir: () => void
}

interface Props {
  kolonlar: readonly KarsilastirKolonu[]
  satirlar: readonly KarsilastirSatiri[]
  olcu: KarsilastirOlculeri | undefined
  metin: KarsilastirTabloMetni
  mobil: boolean
  dil: 'TR' | 'EN'
  yalnizFark: boolean
  rozet: boolean
  listele: (liste: readonly string[]) => string
}

function Foto({ src }: { src: string | undefined }) {
  const [hatali, setHatali] = useState<string | null>(null)
  if (src === undefined || hatali === src) return <span className="kars-foto" data-bos="" aria-hidden="true" />
  return <MedyaImg className="kars-foto" src={src} alt="" loading="lazy" onError={() => setHatali(src)} />
}

function ModelBasligi({ k, i, metin, mobil }: { k: KarsilastirKolonu; i: number; metin: KarsilastirTabloMetni; mobil: boolean }) {
  const ad = mobil ? <AdMetni ad={k.kisa} /> : k.ad
  const kaldir = doldur(metin.kaldirAd, { ad: k.ad })
  return (
    <th className="kars-ust" scope="col" title={mobil ? k.ad : `${k.ad} · ${k.sku}`}>
      <Button tur="kapat" aria-label={kaldir} title={kaldir} onClick={k.onKaldir} style={mobil ? { display: 'flex', margin: 'calc(-1 * var(--bosluk-6)) calc(-1 * var(--bosluk-6)) calc(-1 * var(--bosluk-4)) auto' } : { position: 'absolute', top: 'var(--bosluk-4)', right: 'var(--bosluk-4)' }}>
        ✕
      </Button>
      {mobil ? <ModelNo i={i} egrisiz={k.egrisiz} /> : <Foto src={k.foto} />}
      {k.marka === undefined ? null : (
        <span className="kars-marka" lang="en">
          {k.marka}
        </span>
      )}
      <span className="kars-madi">
        {mobil ? null : (
          <>
            <ModelNo i={i} egrisiz={k.egrisiz} />{' '}
          </>
        )}
        {k.onAc === undefined ? (
          ad
        ) : (
          <button type="button" className="kars-ac" onClick={k.onAc}>
            {ad}
          </button>
        )}
      </span>
      {mobil ? null : <span className="kars-mkod">{k.sku}</span>}
      {mobil || k.liste === undefined ? null : (
        <Button tur="sade" onClick={k.liste.onClick} style={{ margin: 'var(--bosluk-8) 0 0 calc(-1 * var(--bosluk-4))' }}>
          {k.liste.listede ? <span aria-hidden="true">✓ </span> : null}
          {k.liste.ad}
        </Button>
      )}
    </th>
  )
}

export function KarsilastirTablosu({ kolonlar, satirlar, olcu, metin, mobil, dil, yalnizFark, rozet, listele }: Props) {
  const n = kolonlar.length
  const kolonSayisi = mobil ? n : n + 1
  const bolumVar = olcu !== undefined && olcu.bolumler.length > 0
  const gorunen = yalnizFark ? satirlar.filter((s) => degerlerFarkli(s.degerler)) : satirlar
  // Grup sırası bütün satırlardan: ölçü bölümünün grubunda başka satır yoksa (ya da hepsi gizliyse) başlığı yine yerinde çizilir.
  const gruplar = [...new Set(satirlar.map((s) => s.grup))]
  if (bolumVar && !gruplar.includes(olcu.grup)) gruplar.splice(olcu.sira, 0, olcu.grup)

  const satir = (s: KarsilastirSatiri): ReactNode => {
    const fark = rozet && degerlerFarkli(s.degerler) ? <FarkRozeti metin={metin} /> : null
    const hucreler = s.degerler.map((d, i) => (
      <td key={kolonlar[i]?.sku ?? i}>
        <Deger d={d === null ? null : olcuHucresiBagla(d)} metin={metin} />
      </td>
    ))
    if (mobil) {
      return (
        <Fragment key={s.ad}>
          <tr className="kars-msat-ad">
            <th scope="row" colSpan={n}>
              {s.ad}
              {s.birim === undefined ? '' : ` · ${s.birim}`} {fark}
            </th>
          </tr>
          <tr className="kars-msat">{hucreler}</tr>
        </Fragment>
      )
    }
    return (
      <tr key={s.ad} className="kars-sat">
        <th scope="row">
          {s.ad}
          {s.birim === undefined && fark === null ? null : (
            <div className="kars-altsat">
              {s.birim === undefined ? null : <span>{s.birim}</span>}
              {fark}
            </div>
          )}
        </th>
        {hucreler}
      </tr>
    )
  }

  return (
    <div className="kars-kart" data-mobil={mobil ? '' : undefined}>
      <table className="kars-tablo">
        {mobil ? null : (
          <colgroup>
            <col style={{ width: 160 }} />
            {kolonlar.map((k) => (
              <col key={k.sku} />
            ))}
          </colgroup>
        )}
        <thead>
          <tr>
            {mobil ? null : (
              <th className="kars-ust" scope="col">
                <span className="kars-gizli">{metin.ozellik}</span>
              </th>
            )}
            {kolonlar.map((k, i) => (
              <ModelBasligi key={k.sku} k={k} i={i} metin={metin} mobil={mobil} />
            ))}
          </tr>
        </thead>
        {gruplar.map((ad) => {
          const buGrup = gorunen.filter((s) => s.grup === ad)
          const olcuGrubu = olcu !== undefined && olcu.grup === ad
          if (buGrup.length === 0 && !(olcuGrubu && bolumVar)) return null
          const sonra = olcuGrubu ? buGrup.filter((s) => s.olcudenSonra === true) : []
          const once = olcuGrubu ? buGrup.filter((s) => s.olcudenSonra !== true) : buGrup
          return (
            <Fragment key={ad}>
              <tbody>
                <tr>
                  <th className="kars-grup" scope="rowgroup" colSpan={kolonSayisi} lang={dil === 'EN' ? 'en' : 'tr'}>
                    {ad}
                  </th>
                </tr>
                {once.map(satir)}
                {olcuGrubu && olcu.cizimYok !== undefined ? (
                  <tr>
                    <td className="kars-onot" colSpan={kolonSayisi}>
                      <p>{olcu.cizimYok === 'seri' ? metin.seriCizimYok : metin.modellerCizimYok}</p>
                    </td>
                  </tr>
                ) : null}
              </tbody>
              {olcuGrubu && bolumVar ? <OlcuBolumu olcu={olcu} modeller={kolonlar} metin={metin} mobil={mobil} yalnizFark={yalnizFark} rozet={rozet} listele={listele} /> : null}
              {sonra.length === 0 ? null : <tbody>{sonra.map(satir)}</tbody>}
            </Fragment>
          )
        })}
      </table>
    </div>
  )
}
