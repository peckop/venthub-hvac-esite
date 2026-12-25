'use client'

import React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ProductFinder } from '@/components/ds/navigation/ProductFinder'
import { ModelList, type FiltreGrubu, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bAdresiniOku, bAdresiniYaz, kosulSuz, type BAdresi } from '@/lib/katalog/sayfa/tur-bulucu'
import type { SeriModeli } from '@/lib/katalog/sayfa/seri-sayfasi'
import { useSeriIhtiyac } from './seri-ihtiyac'
import { MODELLER_AC_OLAYI } from './seri-olaylar'
import { secimOzeti } from './tur-bulucu'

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
  /** `turBulucuMetni`: "Seçiminiz" çubuğunun etiketleri (SR-102). Verilmezse çubuk ve bulucu süzmesi yoktur. */
  bulucuMetin?: Record<string, string>
  /** Ürünler kökü adresi ("← Seçiminize dön" hedefi); rota tablosunda yoksa `null` (geri gidilemezse seçim kaldırılır). */
  donAdresi?: string | null
}

type Secili = Record<string, Array<string | number>>

/** Süzgeçte "değeri belirtilmemiş" seçeneğinin değeri (`seri-sayfasi.ts` `SERI_BELIRTILMEMIS`; sunucu modülünü istemciye çekmemek için burada yinelenir). */
const BELIRTILMEMIS = '\u2014'

const seriAlani = (suzSeri: string | number | undefined, yedek: string | undefined): { seri?: string } => {
  const seri = typeof suzSeri === 'string' ? suzSeri : yedek
  return seri === undefined ? {} : { seri }
}


/** `b` adresini yazar (boşsa kaldırır); geçmişe kayıt eklenmez, paylaşılabilir adres kalır. */
function adreseBYaz(kod: string): void {
  try {
    const url = new URL(window.location.href)
    if (kod === '') url.searchParams.delete('b')
    else url.searchParams.set('b', kod)
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // Adres yazılamazsa süzme yine çalışır; yalnız paylaşılabilir adres güncellenmez.
  }
}

/**
 * Seçim durumu YALNIZ istemcide, adresteki `?b=` parçasından okunur (SR-102; prototip `isDurum`: sekme hafızası yok). Sayfa statik kalır: `useSearchParams`
 * yalnız bu uçta, kendi `Suspense` sınırında okunur (kural 5); sunucu yedeği süzülmemiş tam listedir (HTML'de her model vardır).
 */
export function SeriModelListesi(props: SeriModelListesiProps) {
  return (
    <React.Suspense fallback={<SeriModelListesiIc {...props} ilkB={null} />}>
      <SeriAdresOkuyucu {...props} />
    </React.Suspense>
  )
}

function SeriAdresOkuyucu(props: SeriModelListesiProps) {
  return <SeriModelListesiIc {...props} ilkB={useSearchParams().get('b')} />
}

function SeriModelListesiIc({ dil, baslik, modeller: tumModeller, sutunlar, suzgecler: tumSuzgecler, metin, seriAdi, bulucuMetin, donAdresi = null, ilkB }: SeriModelListesiProps & { ilkB: string | null }) {
  const mobil = React.useContext(OlcuBaglam)
  const router = useRouter()
  // Bulucu seçimi (SR-102; prototip Aile.dc.html:115-116, 200): seçime uyan modeller listeyi süzer; uyan model yoksa liste SÜZÜLMEZ (`suL`). Çubuk yalnız iş seçimi
  // (`b` ön parçası) ve sözlükte adı olan iş varken çizilir (`bulucuVar: !!bOzet`); uydurma yok.
  const [b, setB] = React.useState<BAdresi>(() => bAdresiniOku(ilkB))
  const secimVar = bulucuMetin !== undefined && (b.on !== '' || Object.values(b.kosul).some((v) => v !== undefined))
  const uyanlar = React.useMemo(() => (secimVar ? kosulSuz(tumModeller.map((m) => ({ ...m, bul: m.bul ?? {} })), b.kosul) : tumModeller), [secimVar, tumModeller, b.kosul])
  const suzulu = secimVar && uyanlar.length > 0 && uyanlar.length < tumModeller.length
  const modeller = suzulu ? uyanlar : tumModeller
  // Süzgeç seçenekleri süzülmüş kümeden sayılır (prototip `G` Ms'ten kurulur); değeri kalmayan seçenek düşer, ≥2 seçeneği kalmayan grup çizilmez.
  const suzgecler = React.useMemo(() => (suzulu ? tumSuzgecler.map((g) => ({ ...g, secenekler: g.secenekler.map((o) => ({ ...o, n: modeller.filter((m) => (o.deger === BELIRTILMEMIS ? m.suz[g.id] === undefined || m.suz[g.id] === '' : m.suz[g.id] === o.deger)).length })).filter((o) => o.n > 0) })).filter((g) => g.secenekler.length > 1) : tumSuzgecler), [suzulu, tumSuzgecler, modeller])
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
  // "✕ Seçimi kaldır": `b` adresten silinir (prototip `isYaz({})`), süzme ve çubuk kalkar.
  const temizle = (): void => {
    setB({ on: '', kosul: {}, ek: [] })
    setSayfa(1)
    adreseBYaz('')
  }
  // "← Seçiminize dön" (prototip `bDon`): aynı siteden gelindiyse bir geri; değilse Ürünler köküne seçimle (`?b=`). Hedef yoksa seçimi kaldırır.
  const don = (e: React.MouseEvent): void => {
    e.preventDefault()
    let ic = false
    try {
      ic = document.referrer !== '' && new URL(document.referrer).origin === window.location.origin && window.history.length > 1
    } catch {
      ic = false
    }
    if (ic) {
      router.back()
      return
    }
    if (donAdresi === null) {
      temizle()
      return
    }
    const kod = bAdresiniYaz(b.on, b.kosul, b.ek)
    router.push(kod === '' ? donAdresi : `${donAdresi}?b=${encodeURIComponent(kod)}`)
  }
  const ozet = bulucuMetin !== undefined && b.on !== '' ? secimOzeti(b.on, b.kosul, secimVar && uyanlar.length > 0 ? uyanlar.length : null, bulucuMetin, dil === 'tr' ? 'tr-TR' : 'en-GB') : null

  const urunler: ModelListUrun[] = modeller.map((m) => ({
    sku: m.sku,
    ad: m.ad,
    // Prototip ModelRow: alt satırda seri adı (seri sayfasında serinin kendisi, aile sayfasında modelin serisi).
    ...seriAlani(m.suz['seri'], seriAdi),
    degerler: m.degerler.map((d) => ({ v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }), ...(d.ek === undefined ? {} : { ek: d.ek }) })),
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
      {ozet === null || bulucuMetin === undefined ? null : (
        <ProductFinder
          kip="ozet"
          ozet={ozet}
          onDon={don}
          kosullar={[{ id: 'sil', ad: `\u2715 ${bulucuMetin['ds.bul-kaldir'] ?? ''}`, secili: false, onClick: temizle }]}
          metin={bulucuMetin}
          mobil={mobil}
        />
      )}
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
        {...(ihtiyac === undefined ? {} : { ihtiyac })} /* TSR-198: prototipin ihtiyaç çubuğunda yalnız "Hepsini göster" var; "Seçimi kaldır" (onIhtiyacTemizle) çizilmez */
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
