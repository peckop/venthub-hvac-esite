'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { CompareTable, type CompareTableKolon, type CompareTableSatir } from '@/components/ds/data/CompareTable'
import { Segmented } from '@/components/ds/form/Segmented'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { EGRI_TUVAL, egriGeometrisi, type EgriGirdisi } from './karsilastir-egri'
import { SeriSirada, type SeriSiradaProps } from './seri-sirada'

/**
 * Karşılaştır sayfası gövdesi (TSR-165, şartname KS-2…KS-17, KS-23; prototip `templates/karsilastir/Karsilastir.dc.html`, tam sayfa kipi).
 * SAF SUNUM: veri okuma, kıyas deposu, katalog sorgusu, adres ve rota bağlama çağıranın (ÜRÜN). Bu dosya yalnız düzen ve DS bileşeni çağrısı yapar.
 *
 * İstemci dosyasıdır (olay işleyicileri prop gelir): sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle sunucudan gelir.
 *
 * Durumlar: 0 model → bilgi kutusu + "Ürünlere git"; 1 model → bilgi kutusu + aynı seriden öneri düğmeleri + "Seriye dön" + "Ürünlere git";
 * 2+ model → kontrol satırı ("Seçimi temizle"), fark yok iletisi, CompareTable (kart içi), eğri bölümü (kayıtlı eğri 2+ ise), sayfa sonu.
 * "Yalnız farklar (n) / Tüm satırlar (n)" seçicisi (KS-12; prototip `farkTikVar = fark>0 && fark<top`): yalnız bazı satırlar farklıysa çizilir ve
 * varsayılan "yalnız farklar"dır; hepsi farklı ya da hiçbiri farklı değilse seçici yoktur, tüm satırlar görünür. Katman kipi (KS-22, KS-24) çizilmez.
 */

export interface KarsilastirMetin {
  /** `ds.kars-n-model`: "{n} model karşılaştırılıyor". */
  baslikN: string
  /** `t.karsilastirma`: model sayısı 2'den azken başlık ve konumun son öğesi. */
  baslik: string
  /** `t.en-cok-4-model-ayni-kategoriden`. */
  alt: string
  /** `t.geri-don`. */
  geriDon: string
  /** `t.secimi-temizle`. */
  secimiTemizle: string
  /** `ds.kars-yalniz-fark`: "Yalnız farklar ({n})". */
  yalnizFark: string
  /** `ds.kars-tum-satir`: "Tüm satırlar ({n})". */
  tumSatir: string
  /** `t.secilen-modellerin-kayitli-degerleri-ayni`. */
  farkYok: string
  /** `t.bir-model-daha-secin` (1 model). */
  birModelDahaSecin: string
  /** `t.karsilastirilacak-model-secilmedi` (0 model). */
  modelSecilmedi: string
  /** `t.model-satirlarindaki-kutuyu-isaretleyin-en-cok-4`. */
  bosMetin: string
  /** `t.debi-basinc-egrileri`. */
  egriBaslik: string
  /** `t.egriler-uretici-verisidir-yalniz-kayitli-egrisi-`. */
  egriNot: string
  /** `t.debi-m-h-2` (x ekseni adı). */
  egriXAd: string
  /** `t.basinc-pa` (y ekseni adı). */
  egriYAd: string
  /** `tx.e_anasayfa`: konum satırının ilk öğesi. */
  anasayfa: string
  /** SectionRail sözcükleri (`tx.e_konumN`, `ds.konum-gizli-seviyeler`, `ds.bolumler`, `ds.diger-n`). */
  serit: Record<string, string>
}

export interface KarsilastirOneri {
  /** Düğme yazısı: "+ ad · ilk iki değer". */
  etiket: string
  onClick: () => void
}

export interface KarsilastirGovdesiProps {
  dil: 'TR' | 'EN'
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  /** Kıyaslanan model sayısı (en çok 4). 2+ iken `tablo` çizilir. */
  modelSayisi: number
  /** Konum satırı: Ana sayfa › grup › Karşılaştırma. Grup yoksa (ilk model grubu bilinmiyorsa) atlanır. */
  anasayfaHref: string
  grup?: { ad: string; href: string }
  metin: KarsilastirMetin
  /** "Geri dön" düğmesi (başlığın sağında). */
  onGeri: () => void
  /** "Ürünlere git" bağlantısı (`t.urun-gruplarina-goz-atin` + " →"; ok çağıranın metninde). */
  urunlereGit: { etiket: string; href: string }
  /** Yalnız 1 modelde: "Seriye dön" (etiket çağıranın metni, "← " dahil). Verilmezse çizilmez. */
  seriyeDon?: { etiket: string; href: string }
  /** Yalnız 1 modelde: aynı seriden en çok 6 öneri. Boş ya da yoksa bölüm çizilmez. */
  oneri?: { baslik: string; secenekler: KarsilastirOneri[] }
  /** 2+ modelde tablo: kolonlar ve satırlar hazır gelir (özellik sözlüğü sırası, değer biçimleri çağıranın). */
  tablo?: { kolonlar: CompareTableKolon[]; satirlar: CompareTableSatir[] }
  /** Seçilen modellerin tüm kayıtlı değerleri aynıysa true: tabloyla birlikte iletisi çizilir. */
  farkYok?: boolean
  /** "Seçimi temizle": listeyi boşaltır (KS-19, çağıranın). */
  onTemizle?: () => void
  /** Kayıtlı debi–basınç eğrileri; 2+ model ve 2+ nokta yoksa bölüm çizilmez. */
  egriler?: EgriGirdisi[]
  /** Sayfa sonu "Sırada ne var" bandı (yoksa çizilmez). */
  sonraki?: SeriSiradaProps
  /**
   * URN-327 KP-8…KP-14: kabuğun sağdan açılan kıyas paneli (`Panel`) içinde çizilir. Aynı gövde, ikinci kopya yok: `<main>`, konum şeridi, sayfa başlığı ve
   * "Geri dön" çizilmez (başlık, alt yazı ve kapatma `Panel`in üst satırında; prototip `katman` kipi). "Seçimi temizle" yalnız masaüstünde burada durur,
   * telefonda panelin alt çubuğundaki "Temizle"dir (KP-19).
   */
  katman?: boolean
}

/** `liste-bolumleri.tsx` sözlüğe ulaştığı için (INV-YENI-SITE-SOZLUK-3) sayfa kabı sınıfı burada yinelenir; değeri `SAYFA_KABI_SINIFI` ile aynı. */
// KS-5 (kabul tablosu, 1366): prototipte sayfa kabı alttan 40 px (md) + içerik sütunu 44 px; yeni 30 px'ti, sayfa 56 px kısa kalıyordu.
const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page md:pb-bosluk-40'
const KAP_STILI:React.CSSProperties = { width: '100%', maxWidth: 1200, minWidth: 0, margin: '0 auto' }
const EGRI_RENKLERI = ['--primary-navy', '--action-terracotta-deep'] as const

/** Satırın değerleri birbirinden farklı mı (boş değer de bir değerdir; `karsilastir.ts` farkYok kuralıyla aynı). */
export function satirFarkliMi(s: CompareTableSatir): boolean {
  return s.degerler.some((d) => d !== s.degerler[0])
}

export function KarsilastirGovdesi({
  dil,
  mobil: mobilProp,
  modelSayisi,
  anasayfaHref,
  grup,
  metin,
  onGeri,
  urunlereGit,
  seriyeDon,
  oneri,
  tablo,
  farkYok = false,
  onTemizle,
  egriler,
  sonraki,
  katman = false,
}: KarsilastirGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const tabloVar = modelSayisi >= 2 && tablo !== undefined
  // Fark seçicisi (KS-12): yalnız bazı satırlar farklıysa çizilir, varsayılan "yalnız farklar".
  const farkliSayi = tablo === undefined ? 0 : tablo.satirlar.filter(satirFarkliMi).length
  const toplamSatir = tablo === undefined ? 0 : tablo.satirlar.length
  const secici = farkliSayi > 0 && farkliSayi < toplamSatir
  const [tumSatirlar, setTumSatirlar] = React.useState(false)
  // KP-19: panelde telefonda "Seçimi temizle" yerine panelin alt çubuğundaki "Temizle" durur.
  const temizleGoster = onTemizle !== undefined && !(katman && mobil)
  const gorunenSatirlar = tablo === undefined ? [] : secici && !tumSatirlar ? tablo.satirlar.filter(satirFarkliMi) : tablo.satirlar
  const baslik = modelSayisi >= 2 ? metin.baslikN.split('{n}').join(String(modelSayisi)) : metin.baslik
  const konum = [
    { ad: metin.anasayfa, href: anasayfaHref },
    ...(grup === undefined ? [] : [{ ad: grup.ad, href: grup.href }]),
    { ad: metin.baslik },
  ]
  const govde = (
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-22)', ...(katman ? {} : { paddingBottom: mobil ? 'var(--bosluk-26)' : 'var(--bosluk-44)' }) }}>
        {/* 375'te +9 px üst boşluk (kabul turu A): telefonda şerit bölümsüz ve geri bağlantısız çizilmez (null), ama bu sarmalayıcı yine sütun
            boşluğunu (20 px) tüketiyordu; prototipte sayfa kapağı doğrudan içerik üstünde başlar. Telefonda sarmalayıcı hiç çizilmez. */}
        {mobil || katman ? null : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--bosluk-22))' }}>
            <SectionRail mobil={mobil} metin={metin.serit} konum={konum} bolumler={[]} />
          </div>
        )}
        <section data-screen-label="Karşılaştır" aria-label={baslik} className="flex flex-col" style={{ ...(katman ? { width: '100%', minWidth: 0 } : KAP_STILI), gap: 'var(--bosluk-20)', color: 'hsl(var(--text-strong))' }}>
          {katman ? null : (
            <PageTitle mobil={mobil} baslik={baslik} alt={metin.alt} style={{ width: '100%' }}>
              <Button tur="cerceveli" onClick={onGeri}>
                {metin.geriDon}
              </Button>
            </PageTitle>
          )}
          {modelSayisi < 2 ? (
            <BosDurum
              dil={dil}
              modelSayisi={modelSayisi}
              metin={metin}
              urunlereGit={urunlereGit}
              {...(seriyeDon === undefined ? {} : { seriyeDon })}
              {...(oneri === undefined ? {} : { oneri })}
            />
          ) : null}
          {tabloVar ? (
            <div className="flex flex-col" style={{ gap: 'var(--bosluk-20)' }}>
              {!temizleGoster && !secici ? null : (
                <div className="flex flex-wrap items-center" style={{ gap: 'var(--bosluk-10) var(--bosluk-14)' }}>
                  {secici ? (
                    <Segmented
                      tur="kip"
                      etiket={metin.yalnizFark.split('{n}').join(String(farkliSayi))}
                      secenekler={[
                        { id: 'fark', ad: metin.yalnizFark.split('{n}').join(String(farkliSayi)) },
                        { id: 'tum', ad: metin.tumSatir.split('{n}').join(String(toplamSatir)) },
                      ]}
                      secili={tumSatirlar ? 'tum' : 'fark'}
                      onSec={(id) => setTumSatirlar(id === 'tum')}
                    />
                  ) : null}
                  {!temizleGoster || onTemizle === undefined ? null : (
                    <Button tur="cerceveli" onClick={onTemizle}>
                      {metin.secimiTemizle}
                    </Button>
                  )}
                </div>
              )}
              {farkYok ? (
                <span role="status" style={{ fontSize: 'var(--size-body-small)' }}>
                  {metin.farkYok}
                </span>
              ) : null}
              <CompareTable kolonlar={tablo.kolonlar} satirlar={gorunenSatirlar} kartIci mobil={mobil} dil={dil} />
              <EgriBolumu dil={dil} metin={metin} egriler={egriler} />
            </div>
          ) : null}
        </section>
        {sonraki === undefined ? null : (
          // KS-17 (kabul turu A): prototipte "Sırada ne var?" kabuktan gelir, 1200 sütununa girmez; sayfa içeriği kadar tam genişliktedir (x=40, 1286 px).
          <div style={{ width: '100%', minWidth: 0 }}>
            <SeriSirada {...sonraki} />
          </div>
        )}
      </div>
  )
  return katman ? (
    <div data-tur="karsilastir" data-katman="">
      {govde}
    </div>
  ) : (
    <main id="icerik" data-tur="karsilastir" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      {/* URN-410: 1604'te kök 1440 ortalı (prototip içerik kutusu `--icerik-max`; sayfa kabının iç kabı `SAYFA_ICI_SINIFI` ile aynı genişlik kuralı, boşluksuz). */}
      <div className="mx-auto w-full max-w-icerik">{govde}</div>
    </main>
  )
}

function BosDurum({
  dil,
  modelSayisi,
  metin,
  urunlereGit,
  seriyeDon,
  oneri,
}: {
  dil: 'TR' | 'EN'
  modelSayisi: number
  metin: KarsilastirMetin
  urunlereGit: { etiket: string; href: string }
  seriyeDon?: { etiket: string; href: string }
  oneri?: { baslik: string; secenekler: KarsilastirOneri[] }
}) {
  const tek = modelSayisi === 1
  const oneriVar = tek && oneri !== undefined && oneri.secenekler.length > 0
  return (
    <div className="flex flex-col" style={{ gap: 'var(--bosluk-12)', maxWidth: 560 }}>
      <VerdictBox hal="bilgi" etiket={tek ? metin.birModelDahaSecin : metin.modelSecilmedi} dil={dil}>
        {metin.bosMetin}
      </VerdictBox>
      {oneriVar ? (
        <div className="flex flex-col" style={{ gap: 'var(--bosluk-8)' }}>
          <span style={{ fontWeight: 'var(--weight-baslik)', fontSize: 'var(--size-body)' }}>{oneri.baslik}</span>
          <div className="flex flex-wrap" style={{ gap: 'var(--bosluk-8)' }}>
            {oneri.secenekler.map((o) => (
              <Button key={o.etiket} tur="cerceveli" onClick={o.onClick}>
                {o.etiket}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--bosluk-8) var(--bosluk-24)', minHeight: 'var(--hedef-min)' }}>
        {tek && seriyeDon !== undefined ? (
          <Button tur="cerceveli" href={seriyeDon.href}>
            {seriyeDon.etiket}
          </Button>
        ) : null}
        {/* URN-396 (1): prototip Karsilastir.dc.html:19 `Button tur="baglanti"` ve DS Button (bundle.js:136-150) `minHeight: var(--hedef-min)`: bağlantı kutusu 44 px (dokunma hedefi). */}
        <Button tur="baglanti" href={urunlereGit.href}>
          {urunlereGit.etiket}
        </Button>
      </div>
    </div>
  )
}

function EgriBolumu({ dil, metin, egriler }: { dil: 'TR' | 'EN'; metin: KarsilastirMetin; egriler: EgriGirdisi[] | undefined }) {
  const bicim = React.useMemo(() => new Intl.NumberFormat(dil === 'EN' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 0 }), [dil])
  const g = egriler === undefined ? null : egriGeometrisi(egriler, (n) => bicim.format(n))
  if (g === null) return null
  const yazi = { fill: 'hsl(var(--text-body))' } as const
  return (
    <div className="flex flex-col" style={{ gap: 'var(--bosluk-12)', paddingTop: 'var(--bosluk-8)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }} data-karsilastir="egri">
      <SectionHeading baslik={metin.egriBaslik} />
      <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', maxWidth: '66ch' }}>{metin.egriNot}</span>
      <div style={{ width: '100%', maxWidth: 640 }}>
        <svg
          viewBox={`0 0 ${EGRI_TUVAL.genislik} ${EGRI_TUVAL.yukseklik}`}
          role="img"
          aria-label={metin.egriBaslik}
          style={{ display: 'block', width: '100%', height: 'auto', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}
        >
          {g.yIsaretleri.map((t) => (
            <React.Fragment key={`y${t.y}`}>
              <line x1={EGRI_TUVAL.solX} x2={EGRI_TUVAL.sagX} y1={t.y} y2={t.y} strokeWidth={1} style={{ stroke: 'hsl(var(--border-control))' }} />
              <text x={EGRI_TUVAL.etiketX} y={t.yaziY} textAnchor="end" fontSize={12} style={yazi}>
                {t.yazi}
              </text>
            </React.Fragment>
          ))}
          {g.xIsaretleri.map((t) => (
            <text key={`x${t.x}`} x={t.x} y={EGRI_TUVAL.xIsaretY} textAnchor="middle" fontSize={12} style={yazi}>
              {t.yazi}
            </text>
          ))}
          <text x={EGRI_TUVAL.xAdX} y={EGRI_TUVAL.xAdY} textAnchor="middle" fontSize={12} style={yazi}>
            {metin.egriXAd}
          </text>
          <text x={EGRI_TUVAL.solX} y={14} fontSize={12} style={yazi} /* URN-422 (16): y=10'da 12 px yazının üst kenarı svg'den 1 px taşıyordu */>
            {metin.egriYAd}
          </text>
          {g.seriler.map((z, i) => (
            <polyline
              key={z.ad}
              points={z.nokta}
              fill="none"
              strokeWidth={z.cizgi}
              {...(z.kesik === undefined ? {} : { strokeDasharray: z.kesik })}
              style={{ stroke: `hsl(var(${EGRI_RENKLERI[i % 2]}))` }}
            />
          ))}
        </svg>
        <div className="flex flex-wrap" style={{ gap: 'var(--bosluk-8) var(--bosluk-20)', marginTop: 'var(--bosluk-8)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
          {g.seriler.map((z, i) => (
            <span key={z.ad} className="inline-flex items-center" style={{ gap: 'var(--bosluk-8)' }}>
              <svg width={28} height={10} aria-hidden="true">
                <line
                  x1={0}
                  x2={28}
                  y1={5}
                  y2={5}
                  strokeWidth={z.cizgi}
                  {...(z.kesik === undefined ? {} : { strokeDasharray: z.kesik })}
                  style={{ stroke: `hsl(var(${EGRI_RENKLERI[i % 2]}))` }}
                />
              </svg>
              {z.ad}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
