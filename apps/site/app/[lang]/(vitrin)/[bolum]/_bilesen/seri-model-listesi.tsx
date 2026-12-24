'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { ModelList, type FiltreGrubu, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { SeriModeli } from '@/lib/katalog/sayfa/seri-sayfasi'
import { useSeriIhtiyac } from './seri-ihtiyac'
import { MODELLER_AC_OLAYI } from './seri-olaylar'

/**
 * Seri sayfasının "Modeller" listesi (TSR-150, SR-32..53; prototip `Aile.dc.html` model bölümü). İstemci ucu: açık/kapalı, süzgeç seçimi ve
 * sayfa numarası istemci durumudur (DS `ModelList` işlev prop'ları ister); veri sunucudan düz gelir. Bölüm AÇIK açılır (SR-32) ve kapalıyken
 * satırlar DOM'da kalır (SEO, DS kuralı). Süzgeç: kanal çapı ve koruma sınıfı (sunucuda hesaplanır, ≥2 seçenekli olanlar); debi, basınç ve ses
 * aralık girişleri ve sıralama başlıkları DS'nin kendi alanlarıdır. 24/sayfa; model sayısı eşiği aşmazsa sayfalama çizilmez.
 * Teklif düğmesi (SR-51) kabuktaki liste bağlamına yazar (`ListeBaglam.ekle`); kıyas (SR-52) DS satırında kabuk `KiyasBaglam`'dan gelir
 * (`onKarsilastir` verilmez).
 */

export interface SeriModelListesiProps {
  dil: 'tr' | 'en'
  baslik: string
  modeller: readonly SeriModeli[]
  /** Sütun başlıkları (`kol.<kod>` sözlük değerleri), `degerler` sırasıyla. */
  sutunlar: readonly string[]
  suzgecler: readonly FiltreGrubu[]
  metin: Record<string, string>
  /** Seri sayfasında serinin görünen adı: satır alt satırında kodun ve motorun yanında yazılır (SR-39…50, prototip `ModelRow` seri alanı). Aile sayfasında her modelin serisi `suz.seri`'den gelir. */
  seriAdi?: string
}

type Secili = Record<string, Array<string | number>>

const seriAlani = (suzSeri: string | number | undefined, yedek: string | undefined): { seri?: string } => {
  const seri = typeof suzSeri === 'string' ? suzSeri : yedek
  return seri === undefined ? {} : { seri }
}

export function SeriModelListesi({ dil, baslik, modeller, sutunlar, suzgecler, metin, seriAdi }: SeriModelListesiProps) {
  const mobil = React.useContext(OlcuBaglam)
  // Çalışma noktası (SR-37): "Fan performansı" bölümündeki debi ve basınç; sağlayıcı yoksa süzme yok.
  const baglam = useSeriIhtiyac()
  const ihtiyac = baglam?.ihtiyac
  const adayKaydet = baglam?.adayKaydet
  // Seri içi öneri adayları (URN-287; `cap`: SERI_SUZGEC.cap süzgeç değeri, sayfa modülünü istemciye çekmemek için anahtar adıyla okunur)
  // Bu liste eğrileri zaten taşır; "Fan performansı" bölümü aynı veriyi buradan okur (ikinci kopya yok).
  React.useEffect(() => {
    adayKaydet?.(modeller.filter((m) => m.egri.length > 0).map((m) => ({ sku: m.sku, ad: m.ad, kademeler: m.egri, ...(m.href === undefined ? {} : { href: m.href }), ...(typeof m.suz['cap'] === 'number' ? { cap: m.suz['cap'] } : {}) })))
  }, [modeller, adayKaydet])
  const ekle = React.useContext(ListeBaglam)?.ekle
  const onEkle = (sku: string, eylem: 'teklif' | 'sepet') => {
    if (eylem !== 'teklif' || ekle === undefined) return
    const m = modeller.find((x) => x.sku === sku)
    if (m === undefined) return
    ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.gorseller[0] === undefined ? {} : { foto: m.gorseller[0] }) })
  }
  // Satır tıklaması ve Enter modelin sayfasına gider (URN-360); adresi olmayan satırda hiçbir şey olmaz. Ctrl/Cmd/orta tık DS satırının gerçek bağlantısında kalır.
  const router = useRouter()
  const onAc = (sku: string) => {
    const href = modeller.find((x) => x.sku === sku)?.href
    if (href !== undefined && href !== '') router.push(href)
  }
  const [acik, setAcik] = React.useState(true)
  // SR-29 (prototip Aile.dc.html:194 `modelGor`): kapakta "Modeller ↓" liste kapalıysa önce açar, sonra iner.
  React.useEffect(() => {
    const ac = () => setAcik(true)
    window.addEventListener(MODELLER_AC_OLAYI, ac)
    return () => window.removeEventListener(MODELLER_AC_OLAYI, ac)
  }, [])
  const [secili, setSecili] = React.useState<Secili>({})
  const [sayfa, setSayfa] = React.useState(1)

  const urunler: ModelListUrun[] = modeller.map((m) => ({
    sku: m.sku,
    ad: m.ad,
    // Prototip ModelRow: alt satırda seri adı (seri sayfasında serinin kendisi, aile sayfasında modelin serisi).
    ...seriAlani(m.suz['seri'], seriAdi),
    degerler: m.degerler.map((d) => ({ v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }) })),
    suz: m.suz,
    ...(m.href === undefined ? {} : { href: m.href }),
    ...(m.kod === undefined ? {} : { kod: m.kod }),
    ...(m.motor === undefined ? {} : { motor: m.motor }),
    ...(m.gorseller.length === 0 ? {} : { gorseller: m.gorseller, ...(m.seriGorseli === true ? { seriGorseli: true } : {}) }),
    // Fan eğrisi (URN-278): ihtiyaç süzmesi her modeli kendi eğrisiyle değerlendirir; eğrisi olmayan modelde `kademeler` yoktur ve süzmede elenir.
    ...(m.egri.length === 0 ? {} : { kademeler: m.egri.map((k) => ({ ad: k.ad, pq: k.pq })) }),
  }))
  const gruplar: FiltreGrubu[] = suzgecler.map((g) => ({ id: g.id, baslik: g.baslik, secenekler: g.secenekler.map((o) => ({ deger: o.deger, ad: o.ad, n: o.n })) }))

  return (
    <section id="k-modeller" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
      <ModelList
        filtreDugmesi={mobil}
        acik={acik}
        onAcik={setAcik}
        baslik={baslik}
        modeller={urunler}
        gruplar={gruplar}
        sutunlar={[...sutunlar]}
        secili={secili}
        onSecili={(s) => {
          setSecili(s)
          setSayfa(1)
        }}
        sayfa={sayfa}
        onSayfa={setSayfa}
        sayfaBoyutu={24}
        kip="teklif"
        {...(ihtiyac === undefined ? {} : { ihtiyac, onIhtiyacTemizle: () => baglam?.koy({ debi: null, basinc: null }) })}
        seriGoster
        onAc={onAc}
        {...(ekle === undefined ? {} : { onEkle })}
        mobil={mobil}
        metin={metin}
        dil={dil === 'tr' ? 'TR' : 'EN'}
        yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
      />
    </section>
  )
}
