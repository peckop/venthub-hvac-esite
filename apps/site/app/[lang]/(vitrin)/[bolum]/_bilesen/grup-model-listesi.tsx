'use client'

import { useSearchParams } from 'next/navigation'
import React from 'react'
import { ModelList, type FiltreGrubu, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupModeli } from '@/lib/katalog/sayfa/grup'
import { ekSuzgecGruplari, ihtiyacOku, suzDegerleri } from '@/lib/katalog/sayfa/grup-istemci'

/**
 * Ürün grubu sayfasının "Tüm modeller" listesi (TSR-150, GR-60..70; prototip `UrunGrubu.dc.html` satır 30 ve `liste` değerleri). İstemci
 * ucu: açık/kapalı, süzgeç seçimi ve sayfa numarası istemci durumudur (DS `ModelList` işlev prop'ları ister); veri sunucudan düz gelir.
 *
 * Açılışta kapalıdır (GR-60), kapalıyken satırlar DOM'da kalır (SEO, DS kuralı). Süzgeç: ürün türü ve marka (≥2 seçenekli olanlar çizilir,
 * tek seçenekli grup çizilmez). Teknik süzgeçler (`KT.turSuzgec`: faz, motor, kanal çapı, koruma sınıfı) ve debi/basınç/ses aralıkları için
 * hangi teknik anahtarın hangi grupta süzgeç olacağı eşlemesi (prototip `KT.turSuzgec`) kararı yoktur; aralık girişleri DS'nin kendi alanlarıdır.
 * Teklif düğmesi (GR-68) kabuktaki liste bağlamına yazar (`ListeBaglam.ekle`, Satış STS-43 bilgisi); kıyas (GR-69) DS satırında kabuk
 * `KiyasBaglam`'dan gelir (`onKarsilastir` verilmez).
 */

export interface GrupModelListesiProps {
  dil: 'tr' | 'en'
  baslik: string
  modeller: readonly GrupModeli[]
  /** Sütun başlıkları (`kol.<kod>` sözlük değerleri), `degerler` sırasıyla. */
  sutunlar: readonly string[]
  /** Tür kimliği → görünen ad. */
  turAdlari: Readonly<Record<string, string>>
  /** Süzgeç grup başlıkları. */
  turBasligi: string
  markaBasligi: string
  metin: Record<string, string>
}

type Secili = Record<string, Array<string | number>>

function secenekler(degerler: readonly string[], adOf: (d: string) => string): FiltreGrubu['secenekler'] {
  const sayac = new Map<string, number>()
  for (const d of degerler) if (d !== '') sayac.set(d, (sayac.get(d) ?? 0) + 1)
  return [...sayac].map(([deger, n]) => ({ deger, ad: adOf(deger), n }))
}

/**
 * `?marka=<ad>` (markalar sayfasındaki grup çipinin hedefi, MK-10): yalnız bu uçta okunur (`useSearchParams` kendi `Suspense`'inde; yedek
 * aynı listeyi isteksiz çizer, sunucu HTML'i tam gelir). Liste açılır ve marka süzgeci seçili başlar; listede olmayan marka yok sayılır.
 *
 * `?ihtD=<debi>&ihtP=<basınç>` (Hesapla düğmeleri, HS-143): geçerli debi varsa liste açılır ve DS ihtiyaç süzmesi her modelin kendi fan eğrisiyle
 * (`egri`) çalışır: yetmeyen ve eğrisi olmayan model gizlenir, "Hepsini göster" geri getirir. Basınç yoksa süzme çalışmaz, liste olduğu gibi kalır.
 */
function MarkaIstegiOku(props: GrupModelListesiProps) {
  const arama = useSearchParams()
  return <GrupModelListesiIc {...props} markaIstegi={arama?.get('marka') ?? null} ihtiyacIstegi={ihtiyacOku(arama?.get('ihtD') ?? null, arama?.get('ihtP') ?? null)} />
}

export function GrupModelListesi(props: GrupModelListesiProps) {
  return (
    <React.Suspense fallback={<GrupModelListesiIc {...props} markaIstegi={null} ihtiyacIstegi={null} />}>
      <MarkaIstegiOku {...props} />
    </React.Suspense>
  )
}

function GrupModelListesiIc({ dil, baslik, modeller, sutunlar, turAdlari, turBasligi, markaBasligi, metin, markaIstegi, ihtiyacIstegi }: GrupModelListesiProps & { markaIstegi: string | null; ihtiyacIstegi: { debi: number; basinc: number | null } | null }) {
  const mobil = React.useContext(OlcuBaglam)
  const ekle = React.useContext(ListeBaglam)?.ekle
  const onEkle = (sku: string, eylem: 'teklif' | 'sepet') => {
    if (eylem !== 'teklif' || ekle === undefined) return
    const m = modeller.find((x) => x.sku === sku)
    if (m === undefined) return
    ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.gorsel === undefined ? {} : { foto: m.gorsel }) })
  }
  const gecerliMarka = markaIstegi !== null && markaIstegi !== '' && modeller.some((m) => m.marka_suz === markaIstegi) ? markaIstegi : null
  const [acik, setAcik] = React.useState(gecerliMarka !== null || ihtiyacIstegi !== null)
  const [secili, setSecili] = React.useState<Secili>(gecerliMarka === null ? {} : { marka: [gecerliMarka] })
  const [sayfa, setSayfa] = React.useState(1)
  // Telefonda liste açık başlar (GR-61: çip şeridi ve Filtrele katlı bölümün içindedir); kullanıcı kapatabilir. Masaüstü kapalı başlar (GR-60).
  const [telefondaKapali, setTelefondaKapali] = React.useState(false)

  const urunler: ModelListUrun[] = modeller.map((m) => ({
    sku: m.sku,
    ad: m.ad,
    seri: m.seri,
    degerler: m.degerler.map((d) => ({ v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }) })),
    suz: suzDegerleri(m),
    ...(m.motor === undefined ? {} : { motor: m.motor }),
    ...(m.href === undefined ? {} : { href: m.href }),
    ...(m.marka === undefined ? {} : { marka: m.marka }),
    ...(m.kod === undefined ? {} : { kod: m.kod }),
    ...(m.egri === undefined ? {} : { kademeler: [{ ad: metin['ds.en-yuksek'] ?? '', pq: m.egri }] }),
    ...(m.gorsel === undefined ? {} : { gorseller: [m.gorsel], seriGorseli: true }),
  }))
  const gruplar: FiltreGrubu[] = [
    { id: 'tur', baslik: turBasligi, secenekler: secenekler(modeller.map((m) => m.tur), (d) => turAdlari[d] ?? d) },
    { id: 'marka', baslik: markaBasligi, secenekler: secenekler(modeller.map((m) => m.marka_suz), (d) => d) },
    // Teknik süzgeçler (GR-61): motor, kanal çapı, koruma sınıfı; faz için modelin teknik alanında anahtar bilinmiyor.
    ...ekSuzgecGruplari(modeller, { motor: metin['t.motor-3'] ?? '', cap: metin['ds.kanal-capi'] ?? '', koruma: metin['js.Koruma sınıfı'] ?? '', belirtilmedi: metin['eb.tur-yok'] ?? '' }),
  ].filter((g) => g.secenekler.length > 1)

  return (
    <section id="k-modeller" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
      <ModelList
        filtreYan={!mobil}
        filtreDugmesi={mobil}
        acik={mobil ? !telefondaKapali : acik}
        onAcik={mobil ? (v: boolean) => setTelefondaKapali(!v) : setAcik}
        baslik={baslik}
        modeller={urunler}
        gruplar={gruplar}
        sutunlar={[...sutunlar]}
        serit="tur"
        secili={secili}
        onSecili={(s) => {
          setSecili(s)
          setSayfa(1)
        }}
        sayfa={sayfa}
        onSayfa={setSayfa}
        sayfaBoyutu={24}
        kip="teklif"
        {...(ihtiyacIstegi === null ? {} : { ihtiyac: ihtiyacIstegi })}
        {...(ekle === undefined ? {} : { onEkle })}
        seriGoster
        mobil={mobil}
        metin={metin}
        dil={dil === 'tr' ? 'TR' : 'EN'}
        yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
      />
    </section>
  )
}
