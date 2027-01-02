'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { Segmented } from '@/components/ds/form/Segmented'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import type { KarsilastirOlculeri, KarsilastirSatiri } from '@/lib/katalog/sayfa/karsilastir'
import { EgriBolumu, type EgriDurumu, type EgriIhtiyaci } from './karsilastir-egri-bolumu'
import type { KarsilastirTabloMetni } from './karsilastir-metin'
import { farkSayimi } from './karsilastir-olcu-yardim'
import { KarsilastirTablosu, type KarsilastirKolonu } from './karsilastir-tablo'
import { SeriSirada, type SeriSiradaProps } from './seri-sirada'

/**
 * Karşılaştır sayfası gövdesi (TSR-165, şartname KS-2…KS-17, KS-23; prototip `templates/karsilastir/Karsilastir.dc.html`, tam sayfa kipi).
 * SAF SUNUM: veri okuma, kıyas deposu, katalog sorgusu, adres ve rota bağlama çağıranın (ÜRÜN). Bu dosya yalnız düzen ve DS bileşeni çağrısı yapar.
 *
 * İstemci dosyasıdır (olay işleyicileri prop gelir): sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle sunucudan gelir.
 *
 * Durumlar: 0 model → bilgi kutusu + "Ürünlere git"; 1 model → bilgi kutusu + aynı seriden öneri düğmeleri + "Seriye dön" + "Ürünlere git";
 * 2+ model → kontrol satırı ("Seçimi temizle"), fark yok iletisi, harfli çizimli tablo (`KarsilastirTablosu`), eğri bölümü (`EgriBolumu`), sayfa sonu (URN-447).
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
  /** Tablo, ölçü bölümü ve eğri bölümü (`karsilastirTabloMetni`). */
  tablo: KarsilastirTabloMetni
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
  /** 2+ modelde tablo: kolonlar, satırlar ve ölçüler hazır gelir (özellik sözlüğü sırası, değer biçimleri çağıranın). */
  tablo?: { kolonlar: KarsilastirKolonu[]; satirlar: KarsilastirSatiri[]; olcu?: KarsilastirOlculeri }
  /** Seçilen modellerin tüm kayıtlı değerleri aynıysa true: tabloyla birlikte iletisi çizilir. */
  farkYok?: boolean
  /** "Seçimi temizle": listeyi boşaltır (KS-19, çağıranın). */
  onTemizle?: () => void
  /** Fan eğrileri (tablodan sonra, ayrı istekle gelir) ve kullanıcının debi/basınç girdisi; verilmezse eğri bölümü çizilmez. */
  egri?: { durum: EgriDurumu; onTekrar: () => void; ihtiyac: EgriIhtiyaci; onIhtiyac: (yeni: EgriIhtiyaci) => void }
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
  egri,
  sonraki,
  katman = false,
}: KarsilastirGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const tabloVar = modelSayisi >= 2 && tablo !== undefined
  // Fark seçicisi (KS-12): yalnız bazı satırlar farklıysa çizilir, varsayılan "yalnız farklar".
  const { fark: farkliSayi, toplam: toplamSatir } = farkSayimi(tablo?.satirlar ?? [], tablo?.olcu)
  const secici = farkliSayi > 0 && farkliSayi < toplamSatir
  const [tumSatirlar, setTumSatirlar] = React.useState(false)
  // KP-19: panelde telefonda "Seçimi temizle" yerine panelin alt çubuğundaki "Temizle" durur.
  const temizleGoster = onTemizle !== undefined && !(katman && mobil)
  const baglac = new Intl.ListFormat(dil === 'EN' ? 'en' : 'tr', { type: 'conjunction' })
  const listele = (liste: readonly string[]): string => baglac.format(liste)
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
              <KarsilastirTablosu
                kolonlar={tablo.kolonlar}
                satirlar={tablo.satirlar}
                olcu={tablo.olcu}
                metin={metin.tablo}
                mobil={mobil}
                dil={dil}
                yalnizFark={secici && !tumSatirlar}
                rozet={secici && tumSatirlar}
                listele={listele}
              />
              {egri === undefined ? null : (
                <EgriBolumu
                  dil={dil}
                  mobil={mobil}
                  metin={metin.tablo}
                  modeller={tablo.kolonlar}
                  egri={egri.durum}
                  onTekrar={egri.onTekrar}
                  ihtiyac={egri.ihtiyac}
                  onIhtiyac={egri.onIhtiyac}
                  listele={listele}
                />
              )}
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
