'use client'

import { type ReactNode, useState, useSyncExternalStore } from 'react'

import { InfoBox, type InfoCard } from '@/components/ds/erp/InfoBox'
import { Segmented } from '@/components/ds/form/Segmented'
import { paraBicimle } from '@/lib/panel/teklifler/belge-taslagi'
import type { CariOzeti } from '@/lib/panel/teklifler/musteri-okuma'

import type { Metinler } from './yeni-teklif-tipler'

/**
 * Yeni teklif belge ekranı › sağ bilgi sütunu ve alt durum şeridi (şartname STS-130 TB-4/TB-5 ölçülen kısım; prototip `kutu` = DS `InfoBox`): Bilgi / Akış sekmeleri; Bilgi'de
 * Sıradaki adım ("n eksik": Müşteri seçilmedi · Belgede satır yok), Müşteri özeti ve (YALNIZ maliyet yetkisi olana) Kâr özeti; altında "Yeni kayıt · kaydedilmedi".
 * Veri tarafı: Müşteri özeti (risk kullanımı, açık teklif, vadesi geçen) ve Kâr özeti (alış, kâr, marj) için okuma yolu YOK; değerler "–" yazılır (rapor: veri tarafı eksik),
 * hiçbir sayı uydurulmaz. Kâr özeti yetkisiz rolde HİÇ çizilmez (istemciye prop olarak bile gelmez: sayfa `maliyetYetkisi`ni sunucuda belirler).
 * `InfoBox` ve `Timeline` `document` okuyarak çizildiği için yalnız istemcide (bağlandıktan sonra) çizilir: sunucu/istemci uyuşmazlığı olmaz.
 */
const sunucuda = (): boolean => false
const istemcide = (): boolean => true
const abonelik = (): (() => void) => () => undefined

/** Bağlanma sonrası çizim: sunucuda ve ilk istemci çiziminde `bos`, sonra `children`. */
export function IstemciSonra({ children, bos = null }: { children: ReactNode; bos?: ReactNode }): ReactNode {
  const baglandi = useSyncExternalStore(abonelik, istemcide, sunucuda)
  return baglandi ? children : bos
}

export interface KutuProps {
  readonly metin: Metinler
  readonly cari: CariOzeti | null
  readonly kalemSayisi: number
  readonly maliyetYetkisi: boolean
  readonly onCariGit: () => void
  readonly onKalemGit: () => void
}

export function YeniTeklifKutusu(p: KutuProps): ReactNode {
  const M = (a: string): string => p.metin[a] ?? ''
  const [sekme, setSekme] = useState<'bilgi' | 'akis'>('bilgi')
  const eksikler: { ad: string; onClick: () => void }[] = []
  if (p.cari === null) eksikler.push({ ad: M('bl.taraf-yok').split('{t}').join(M('bl.taraf-musteri')), onClick: p.onCariGit })
  if (p.kalemSayisi === 0) eksikler.push({ ad: M('tk.kt-satir'), onClick: p.onKalemGit })
  const yok = '–'
  const kartlar: InfoCard[] = [
    {
      id: 'siradaki',
      baslik: M('tk.kk-baslik'),
      ...(eksikler.length === 0 ? { metin: M('tk.ad-once-kaydet') } : { sag: M('tk.kk-eksik').split('{n}').join(String(eksikler.length)), uyari: true, satirlar: eksikler.map((e) => ({ ad: e.ad, onClick: e.onClick })) }),
    },
    {
      id: 'musteri',
      baslik: M('tk.km-baslik'),
      ...(p.cari?.uyari ? { metin: p.cari.uyari } : {}),
      satirlar: [
        { ad: M('tk.km-risk'), deger: yok },
        { ad: M('tk.km-acik'), deger: yok },
        { ad: M('tk.km-gecen'), deger: yok },
      ],
    },
    ...(p.maliyetYetkisi
      ? [
          {
            id: 'kar',
            baslik: M('tk.k-baslik'),
            satirlar: [
              { ad: M('tk.k-alis'), deger: yok },
              { ad: M('tk.k-kar'), deger: yok },
              { ad: M('tk.k-oran'), deger: yok },
            ],
          },
        ]
      : []),
  ]
  return (
    <aside data-yeni-kutu="" aria-label={M('tk.kutu')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
      <Segmented tur="sekme" esit kutulu etiket={M('tk.kutu')} secili={sekme} onSec={(id) => setSekme(id === 'akis' ? 'akis' : 'bilgi')} secenekler={[{ id: 'bilgi', ad: M('pn.kutu') }, { id: 'akis', ad: M('ak.baslik') }]} />
      {sekme === 'bilgi' ? (
        <>
          <IstemciSonra>
            <InfoBox kartlar={kartlar} etiket={M('tk.kutu')} katlanir="yeni-teklif" />
          </IstemciSonra>
          <p data-yeni-kayit-durumu="" style={{ margin: 0, textAlign: 'center', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
            {M('tk.yeni-durum')}
          </p>
        </>
      ) : (
        <p role="status" data-yeni-akis-bos="" style={{ margin: 0, padding: 'var(--bosluk-12)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
          {M('yen.akis-bos')}
        </p>
      )}
    </aside>
  )
}

/** Alt durum şeridi (prototip `durumSatir`): sağda "KDV: ₺0,00 · Genel toplam: ₺0,00". */
export function YeniTeklifAltSerit({ metin, kdv, genel, para, yerel }: { metin: Metinler; kdv: number; genel: number; para: string; yerel: string }): ReactNode {
  const M = (a: string): string => metin[a] ?? ''
  return (
    <div data-yeni-alt-serit="" role="status" style={{ position: 'sticky', bottom: 0, zIndex: 2, display: 'flex', justifyContent: 'flex-end', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-8) var(--bosluk-16)', background: 'hsl(var(--surface-card))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
      <span>
        {M('tk.ds-kdv')}: <b>{paraBicimle(kdv, para, yerel)}</b>
      </span>
      <span>
        {M('tk.ds-genel')}: <b>{paraBicimle(genel, para, yerel)}</b>
      </span>
    </div>
  )
}
