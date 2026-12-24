import type { ReactNode } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { bosBolumGizleAcik } from './bos-bolum-gizle'

/**
 * Prototipteki bölümün yerinde ve başlığıyla duran bölüm kabı (URN-260). Veri varsa `children` çizilir; verisi olmayan bölümde gövde yer
 * tutucudur: "—" ve prototipin kendi boş-durum metni (`ds.veri-yok`). Yer tutucu sahte sayı ya da metin taşımaz, bölüm sonucunu, süzgeci ya da
 * teklifi etkilemez. SUNUCU bileşenidir (başlık DS `SectionHeading`, istemci ucu).
 */

export interface BolumYerTutucuProps {
  /** Bölüm kimliği (bölüm şeridi ve "↓" düğmeleri bunu hedefler). */
  id: string
  baslik: string
  /** Başlığın üstündeki küçük etiket (prototipte "Ses"). */
  etiket?: string
  alt?: ReactNode
  /** Verisi olmayan bölümde gösterilen kısa metin (sözlükten: `ds.veri-yok`). */
  veriYok: string
  /** Veri varsa gövde; `null`/verilmezse yer tutucu çizilir. */
  children?: ReactNode
  /**
   * Dolu gövdenin kendi başlığı varsa (prototip `Aile.dc.html:27,37`: bölüm kabı yalnız `CutawayView` ya da `FAQ` taşır, başlığı bileşenin
   * kendisidir) kabın başlığı dolu hâlde çizilmez: aynı bölümde iki `h2` olmaz (SR-83). Yer tutucu hâlde başlık yine çizilir.
   */
  baslikGovdede?: boolean
  /** Verisiz bölüm hiç çizilmesin (URN-313). Verilmezse tek şalterden okunur (`bosBolumGizleAcik`); test ve çağıran kapatıp açabilir. */
  bosGizle?: boolean
}

/** Boş değer işareti: ölçülmemiş değere "0" ya da uydurma sayı yazılmaz. */
export const BOS_DEGER = '\u2014'

export function BolumYerTutucu({ id, baslik, etiket, alt, veriYok, children, baslikGovdede = false, bosGizle = bosBolumGizleAcik() }: BolumYerTutucuProps) {
  const dolu = children !== undefined && children !== null && children !== false
  // URN-313: canlıda (tek şalter VENTHUB_YAYIN=canli) verisiz bölüm çizilmez; önizlemede yer tutucu kalır.
  if (!dolu && bosGizle) return null
  return (
    <section
      id={id}
      data-bolum=""
      {...(dolu ? {} : { 'data-yer-tutucu': '' })}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)', scrollMarginTop: 'var(--capa-pay)' }}
    >
      {dolu && baslikGovdede ? null : <SectionHeading baslik={baslik} {...(etiket === undefined ? {} : { etiket })} {...(alt === undefined ? {} : { alt })} />}
      {dolu ? (
        children
      ) : (
        <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>
          <span aria-hidden="true">{BOS_DEGER}</span> {veriYok}
        </p>
      )}
    </section>
  )
}
