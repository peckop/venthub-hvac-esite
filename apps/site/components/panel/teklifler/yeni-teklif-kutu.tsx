'use client'

import { type CSSProperties, type ReactNode, useState, useSyncExternalStore } from 'react'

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
  /** Prototip: dolu müşteri kartında "Cari kartı →" bağlantısı; hedef cari sayfası iskelet olsa da çizilir (STS-169 F6). */
  readonly onCariKarti?: () => void
  /** false: yalnız bilgi kartları (telefon düzeni, sekmesiz ve kayıt durumu satırsız). Varsayılan true. */
  readonly sekmeli?: boolean
  /** Kayıt durumu satırının metni (yeni kayıt / kaydedildi / kaydedilmemiş değişiklik); verilmezse "Yeni kayıt · kaydedilmedi". */
  readonly durumYazisi?: string
}

export function YeniTeklifKutusu(p: KutuProps): ReactNode {
  const M = (a: string): string => p.metin[a] ?? ''
  const [sekme, setSekme] = useState<'bilgi' | 'akis'>('bilgi')
  const eksikler: { ad: string; onClick: (() => void) | undefined }[] = []
  // Masaüstü prototip ölçümü (STS-169 kabul F5): "Sıradaki adım" satırları düz metindir, düğme değildir. Telefon düzeni (sekmeli=false) satırı düğme tutar.
  const satirDugme = p.sekmeli === false
  if (p.cari === null) eksikler.push({ ad: M('bl.taraf-yok').split('{t}').join(M('bl.taraf-musteri')), onClick: satirDugme ? p.onCariGit : undefined })
  if (p.kalemSayisi === 0) eksikler.push({ ad: M('tk.kt-satir'), onClick: satirDugme ? p.onKalemGit : undefined })
  const yok = '–'
  const kartlar: InfoCard[] = [
    {
      id: 'siradaki',
      baslik: M('tk.kk-baslik'),
      ...(eksikler.length === 0 ? { metin: M('tk.ad-once-kaydet') } : { sag: M('tk.kk-eksik').split('{n}').join(String(eksikler.length)), uyari: true, satirlar: eksikler.map((e) => (e.onClick === undefined ? { ad: e.ad } : { ad: e.ad, onClick: e.onClick })) }),
    },
    {
      id: 'musteri',
      // Prototip: kayıtlı cari seçiliyse kart başlığı firma adıdır; seçilmemişse "Müşteri özeti" (STS-169 kabul F6).
      baslik: p.cari === null ? M('tk.km-baslik') : p.cari.unvan,
      ...(p.cari?.uyari ? { metin: p.cari.uyari } : {}),
      ...(p.cari !== null && p.onCariKarti !== undefined ? { eylem: { ad: M('tk.g-cari'), onClick: p.onCariKarti } } : {}),
      // Prototip (çalışan, kabul ölçümü 3): cari seçiliyse YALNIZ Risk kullanımı ve Açık teklif (Kazanma oranı ve Vadesi geçen çizilmez); cari seçilmemişken kaynak yer tutucu üç satırdır (Risk · Açık teklif · Vadesi geçen).
      satirlar: [
        { ad: M('tk.km-risk'), deger: yok },
        { ad: M('tk.km-acik'), deger: yok },
        ...(p.cari === null ? [{ ad: M('tk.km-gecen'), deger: yok }] : []),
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
            // Prototip kâr kartı marj çubuğunu çizer; okuma yolu yok → oran 0 (sayı uydurulmaz, çubuk boş).
            cubuk: { oran: 0, etiket: M('tk.k-oran') },
          },
        ]
      : []),
  ]
  // Prototip ölçümü: Bilgi satırı 36,8 px (kalıp 32 + dolgu 4 + çizgi; prototipte kutu modeli içerik-kutusu). DS satırı `--kontrol-32` min yüksekliğini sınır-kutusu sayar:
  // değişken yalnız bu sarmalayıcıda yükseltilir (DS dosyasına dokunulmaz). Satır aralığı sarmalayıcıdan VERİLMEZ (kabul ölçümü 3: InfoBox başlığı iki yanda 18; sarmalayıcı lineHeight'ı "Cari kartı →" düğmesine sızıp 63 px veriyordu, prototip 61,12);
  const satirYuksekligi = { ['--kontrol-32']: 'calc(var(--bosluk-32) + var(--bosluk-4) + var(--cizgi-ince))' } as CSSProperties
  const bilgi = (
    <IstemciSonra>
      <div data-yeni-bilgi="" style={satirYuksekligi}>
        <InfoBox kartlar={kartlar} etiket={M('tk.kutu')} katlanir="yeni-teklif" />
      </div>
    </IstemciSonra>
  )
  // 375: prototip akışta yalnız üç akordeonu çizer (sekme satırı ve kayıt durumu satırı yok).
  if (p.sekmeli === false) return bilgi
  return (
    <aside data-yeni-kutu="" aria-label={M('tk.kutu')} style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', gap: 'var(--bosluk-8)', minWidth: 0 }}>
      {/* Prototip: sekmeler kendi kartında (yan dolgu 12, kart zemini, ince kenar halkası); Bilgi/Akış 116 + 116. */}
      <div data-yeni-kutu-sekmeler="" style={{ padding: '0 var(--bosluk-12)', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', boxShadow: '0 0 0 var(--cizgi-ince) hsl(var(--border-hairline))' }}>
        <Segmented tur="sekme" esit kutulu etiket={M('tk.kutu')} secili={sekme} onSec={(id) => setSekme(id === 'akis' ? 'akis' : 'bilgi')} secenekler={[{ id: 'bilgi', ad: M('pn.kutu') }, { id: 'akis', ad: M('ak.baslik') }]} />
      </div>
      {sekme === 'bilgi' ? (
        <>
          {/* Kayıt durumu satırı içeriğin hemen altındadır, alta yapışmaz (kabul ölçümü 3 F24: geniş pencerede prototip içerik bitince satırı koyar); bu yüzden sarmalayıcı büyümez. */}
          <div style={{ flex: '0 0 auto', minWidth: 0 }}>{bilgi}</div>
          <span data-yeni-kayit-durumu="" style={{ flex: '0 0 auto', alignSelf: 'center', whiteSpace: 'nowrap', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {p.durumYazisi ?? M('tk.yeni-durum')}
          </span>
        </>
      ) : (
        <p role="status" data-yeni-akis-bos="" style={{ margin: 0, padding: 'var(--bosluk-12)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
          {M('yen.akis-bos')}
        </p>
      )}
    </aside>
  )
}

/** Alt durum şeridi (prototip `durumSatir`, 1366 ölçümü): tam genişlik (ana alanın yan dolgusunu aşar), 32 px, dipte yapışık; sağda "KDV: ₺0,00 · Genel toplam: ₺0,00". */
export function YeniTeklifAltSerit({ metin, kdv, genel, para, yerel }: { metin: Metinler; kdv: number; genel: number; para: string; yerel: string }): ReactNode {
  const M = (a: string): string => metin[a] ?? ''
  return (
    <div data-yeni-alt-serit="" role="status" style={{ position: 'sticky', bottom: 0, zIndex: 2, marginTop: 'auto', marginLeft: 'calc(var(--bosluk-10) * -1)', marginRight: 'calc(var(--bosluk-10) * -1)', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--bosluk-16)', minHeight: 'var(--kontrol-32)', padding: '0 var(--bosluk-10)', background: 'hsl(var(--surface-card))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>
      <span>
        {M('tk.ds-kdv')}: <b>{paraBicimle(kdv, para, yerel)}</b>
      </span>
      <span>
        {M('tk.ds-genel')}: <b>{paraBicimle(genel, para, yerel)}</b>
      </span>
    </div>
  )
}
