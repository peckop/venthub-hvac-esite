/** Akan belgelerin ortak gövde parçaları (bilgi şeridi, taraflar, kalem tablosu, toplam, koşullar, imza). */
import React from 'react'
import type { ToplamSatiri } from './hesap'
import type { Kosul } from './tipler'

export interface Hucre {
  ad: string
  deger: React.ReactNode
  sinif?: 'mono' | 'kalin' | 'orta'
}

export function BilgiSeridi({ hucreler, sutun }: { hucreler: Hucre[]; sutun?: 3 }) {
  return (
    <div className={'vh-bc-serit' + (sutun ? ' vh-bc-serit-3' : '')}>
      {hucreler.map((h) => (
        <div key={h.ad} className="vh-bc-sutun">
          <div className="vh-bc-et">{h.ad}</div>
          <div className={'vh-bc-deger' + (h.sinif ? ' vh-bc-' + h.sinif : '')}>{h.deger}</div>
        </div>
      ))}
    </div>
  )
}

/** Etiketli blok; boş çocuklar (`undefined`, `''`) satır üretmez. */
export function Blok({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <div className="vh-bc-blok">
      <div className="vh-bc-et">{baslik}</div>
      <div className="vh-bc-blok-govde">{children}</div>
    </div>
  )
}

export function BolumBasligi({ baslik, sag }: { baslik: string; sag?: string }) {
  return (
    <div className="vh-bc-bolum">
      <h2>{baslik}</h2>
      {sag ? <div className="vh-bc-bolum-sag">{sag}</div> : null}
    </div>
  )
}

export interface Kolon {
  ad: string
  genislik?: string
  sag?: boolean
  sinif?: string
}

export interface TabloSatiri {
  anahtar: string
  /** Kalemlerden önce basılan grup başlığı. */
  grup?: string
  hucreler: React.ReactNode[]
}

/** Başlık her basılı sayfada tekrarlanır, satır sayfaya bölünmez (belge-cikti.css). */
export function KalemTablosu({ kolonlar, satirlar, ustBaslik, sik, bosSatir }: { kolonlar: Kolon[]; satirlar: TabloSatiri[]; ustBaslik?: string; sik?: boolean; bosSatir?: boolean }) {
  return (
    <table className={'vh-bc-kalemler' + (sik ? ' vh-bc-sik' : '') + (bosSatir ? ' vh-bc-doldurulacak' : '')}>
      <thead>
        {ustBaslik ? (
          <tr className="vh-bc-ust-baslik">
            <th colSpan={kolonlar.length} scope="colgroup">
              {ustBaslik}
            </th>
          </tr>
        ) : null}
        <tr>
          {kolonlar.map((k) => (
            <th key={k.ad} scope="col" className={k.sag ? 'vh-bc-sag' : undefined} style={k.genislik ? { width: k.genislik } : undefined}>
              {k.ad}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {satirlar.map((s) => (
          <React.Fragment key={s.anahtar}>
            {s.grup ? (
              <tr className="vh-bc-grup">
                <td colSpan={kolonlar.length}>{s.grup}</td>
              </tr>
            ) : null}
            <tr>
              {s.hucreler.map((h, i) => {
                const k = kolonlar[i]
                return (
                  <td key={k?.ad ?? i} className={[k?.sag ? 'vh-bc-sag' : '', k?.sinif ?? ''].filter(Boolean).join(' ') || undefined}>
                    {h}
                  </td>
                )
              })}
            </tr>
          </React.Fragment>
        ))}
      </tbody>
    </table>
  )
}

export function ToplamBlogu({ satirlar, genelAd, genel, yerel, not, genis, sol }: { satirlar: ToplamSatiri[]; genelAd: string; genel: string; yerel?: ToplamSatiri; not?: string; genis?: boolean; sol?: React.ReactNode }) {
  return (
    <div className={'vh-bc-toplam' + (sol ? ' vh-bc-toplam-iki' : '')}>
      {sol ? <div className="vh-bc-toplam-sol">{sol}</div> : null}
      <div className={'vh-bc-toplam-kutu' + (genis ? ' vh-bc-toplam-genis' : '')}>
        {satirlar.map((t) => (
          <div key={t.ad} className="vh-bc-toplam-satir">
            <div className="vh-bc-soluk">{t.ad}</div>
            <div>{t.tutar}</div>
          </div>
        ))}
        <div className="vh-bc-toplam-genel">
          <div>{genelAd}</div>
          <div>{genel}</div>
        </div>
        {yerel ? (
          <div className="vh-bc-toplam-satir">
            <div className="vh-bc-soluk">{yerel.ad}</div>
            <div>{yerel.tutar}</div>
          </div>
        ) : null}
        {not ? <div className="vh-bc-toplam-not">{not}</div> : null}
      </div>
    </div>
  )
}

export function KosulListesi({ baslik, satirlar }: { baslik: string; satirlar: Kosul[] }) {
  if (!satirlar.length) return null
  return (
    <div className="vh-bc-kosullar">
      <h2>{baslik}</h2>
      <div className="vh-bc-kosul-izgara">
        {satirlar.map((k, i) => (
          <React.Fragment key={k.ad + i}>
            <div className="vh-bc-et">{k.ad}</div>
            <div>{k.metin}</div>
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}

export function ImzaCizgisi({ metin }: { metin: string }) {
  return <div className="vh-bc-imza-cizgi">{metin}</div>
}

export interface ImzaKutusu {
  baslik: React.ReactNode
  aciklama?: React.ReactNode
  cizgi: string
}

/** Satınalma belgelerinde etiket ve değer ızgarası; boş değerli satır basılmaz. */
export function SatirIzgara({ satirlar }: { satirlar: ReadonlyArray<readonly [string, React.ReactNode]> }) {
  return (
    <div className="vh-bc-satir">
      {satirlar
        .filter(([, d]) => d !== undefined && d !== '')
        .map(([ad, d]) => (
          <React.Fragment key={ad}>
            <div>{ad}</div>
            <div>{d}</div>
          </React.Fragment>
        ))}
    </div>
  )
}

/** Yan yana iki imza kartı (makbuz, mutabakat, fiş belgeleri). */
export function ImzaKutulari({ kutular }: { kutular: readonly ImzaKutusu[] }) {
  return (
    <div className="vh-bc-imza-ikili">
      {kutular.map((k, i) => (
        <div key={i} className="vh-bc-imza-kart vh-bc-imza-esit">
          <div className="vh-bc-et">{k.baslik}</div>
          {k.aciklama ? <div className="vh-bc-soluk">{k.aciklama}</div> : null}
          <div className="vh-bc-esnek" />
          <ImzaCizgisi metin={k.cizgi} />
        </div>
      ))}
    </div>
  )
}
