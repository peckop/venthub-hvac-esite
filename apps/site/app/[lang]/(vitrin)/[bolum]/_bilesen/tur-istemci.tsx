'use client'

import { Suspense, useContext, useMemo, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { FilterChips, ModelList, type FiltreGrubu } from '@/components/ds/listing/ModelList'
import { Pagination } from '@/components/ds/listing/Pagination'
import { ProductCard } from '@/components/ds/listing/ProductCard'
import { ViewToggle } from '@/components/ds/listing/ViewToggle'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import { Card } from '@/components/ds/surface/Card'
import { Chip } from '@/components/ds/surface/Chip'
import type { TurModeli } from '@/lib/katalog/sayfa/tur-sayfasi'
import { bAdresiniOku, bAdresiniYaz, kosulSuz, type BulucuKosulu } from '@/lib/katalog/sayfa/tur-bulucu'
import { markaSecimi } from '@/lib/katalog/sayfa/marka-adres'
import { SUZGEC, tekSeri, turSuz, type TurSecili } from '@/lib/katalog/sayfa/tur-sayfasi-suz'
import { TurBulucuPaneli } from './tur-bulucu'
import { SeriSirada } from './seri-sirada'

/**
 * Ürün türü sayfasının etkileşimli uçları (TR-47…TR-93; prototip `UrunTuru.dc.html`). İSTEMCİ bileşenidir ve YALNIZ düz veri alır: tam sözlük,
 * rota tablosu ve servis katmanı buraya girmez (kural 4); süzgeç kuralı `tur-sayfasi-suz.ts`, saf ve hafiftir.
 *
 * Durum: seçili süzgeçler (Ürün, Marka, Motor, Kanal çapı, Koruma sınıfı), sayfa, görünüm (Liste/Kart; cihazda saklı `vh-model-gorunum`,
 * varsayılan masaüstü Kart, telefon Liste) ve Modeller bölümünün açık/kapalı hâli. Liste ve Kart AYNI süzülmüş kümeyi çizer (turSuz).
 * Seri seçimi adrese `?seri=<slug>` yazılır (geçmişe kayıt eklenmez; paylaşılabilir, TR-94). `useSearchParams` yalnız bu uçta, kendi `Suspense`
 * sınırında (kural 5): sınırın yedeği aynı gövdedir, sunucu HTML'i tam gelir.
 */

const SAYFA_BOYU = 24
const GORUNUM_ANAHTARI = 'vh-model-gorunum'
type Gorunum = 'liste' | 'kart'

const gorunumAboneleri = new Set<() => void>()
function gorunumAbonesi(cb: () => void): () => void {
  gorunumAboneleri.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    gorunumAboneleri.delete(cb)
    window.removeEventListener('storage', cb)
  }
}
function gorunumOku(): Gorunum | null {
  try {
    const v = window.localStorage.getItem(GORUNUM_ANAHTARI)
    return v === 'kart' || v === 'liste' ? v : null
  } catch {
    return null
  }
}
function gorunumYaz(v: Gorunum): void {
  try {
    window.localStorage.setItem(GORUNUM_ANAHTARI, v)
  } catch {
    // Depo dolu ya da yasak: seçim yine bu açılışta geçerli kalır (abonelere bildirilir), yalnız sonraki ziyarete taşınmaz.
  }
  gorunumAboneleri.forEach((f) => f())
}

const TELEFON = '(max-width: 767.98px)'
function hashAbonesi(cb: () => void): () => void {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
function telefonAbonesi(cb: () => void): () => void {
  const q = window.matchMedia(TELEFON)
  q.addEventListener('change', cb)
  return () => q.removeEventListener('change', cb)
}

export interface TurEtiketleri {
  modeller: string
  /** "{n}" yer tutuculu: "203 model". */
  nModel: string
  nModelTek: string
  seriGrubu: string
  tumu: string
  seriSayfasi: string
}

export interface TurIstemciSeri {
  slug: string
  /** Süzgeçte ve şeritte görünen tam ad. */
  ad: string
  kisaAd: string
  href?: string
  foto?: string
  modelSayisi: number
}

export interface TurEtkilesimProps {
  modeller: TurModeli[]
  /** URN-317: iş kimliği → bu türde işe uyan SKU'lar (`?b=is.<iş>` adreste varsa liste ve seri sayıları buna göre süzülür). */
  isSkular?: Record<string, string[]>
  seriler: TurIstemciSeri[]
  gruplar: FiltreGrubu[]
  sutunlar: string[]
  metin: Record<string, string>
  /** "Seçiminiz" paneli sözlük parçası (`turBulucuMetni`). */
  bulucuMetin: Record<string, string>
  /** Ürünler kökü adresi ("← Seçiminize dön" hedefi; rota tablosundan, sunucuda hesaplanır). */
  donAdresi: string | null
  etiket: TurEtiketleri
  dil: 'TR' | 'EN'
  yerel: string
  toplam: number
  /** Seriler ve Seriler arasındaki fark bölümleri (sunucuda çizilir); yalnız varsayılan görünümde (seri/süzgeç yok) gösterilir. */
  ustBolumler: ReactNode
}

const doldur = (sablon: string, n: number, yerel: string): string => sablon.split('{n}').join(n.toLocaleString(yerel))

function sayiYazisi(p: TurEtkilesimProps, n: number): string {
  return doldur(n === 1 ? p.etiket.nModelTek : p.etiket.nModel, n, p.yerel)
}

/** Sunucu yedeği ve gerçek uç: ikisi aynı bileşendir; `?seri=` yalnız ilk durumu verir. */
export function TurEtkilesim(props: TurEtkilesimProps) {
  return (
    <Suspense fallback={<TurIc {...props} ilkSeri={null} ilkAcik={false} ilkB={null} />}>
      <TurAdresOkuyucu {...props} />
    </Suspense>
  )
}

function TurAdresOkuyucu(props: TurEtkilesimProps) {
  const sp = useSearchParams()
  const seri = sp.get('seri')
  return (
    <TurIc
      {...props}
      ilkSeri={seri !== null && props.seriler.some((s) => s.slug === seri) ? seri : null}
      ilkAcik={sp.get('modeller') === 'ac'}
      ilkB={sp.get('b')}
    />
  )
}

function adreseSeriYaz(seri: string | null): void {
  try {
    const url = new URL(window.location.href)
    if (seri === null) url.searchParams.delete('seri')
    else url.searchParams.set('seri', seri)
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // Adres yazılamazsa süzgeç yine çalışır; yalnız paylaşılabilir adres oluşmaz.
  }
}

/** `b` değerini adrese yazar (boşsa kaldırır); geçmişe kayıt eklenmez, paylaşılabilir adres kalır. */
function adreseBYaz(kod: string): void {
  try {
    const url = new URL(window.location.href)
    if (kod === '') url.searchParams.delete('b')
    else url.searchParams.set('b', kod)
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // Adres yazılamazsa süzgeç yine çalışır; yalnız paylaşılabilir adres oluşmaz.
  }
}

function TurIc({ ilkSeri, ilkAcik, ilkB, ...p }: TurEtkilesimProps & { ilkSeri: string | null; ilkAcik: boolean; ilkB: string | null }) {
  // K3: kökten gelen `#marka=` parçası marka süzgecini seçili açar (adres parçası sunucuya gitmez; sunucu HTML'i süzmesizdir). Kullanıcı süzgeci değiştirince onun seçimi geçerlidir.
  const hashParca = useSyncExternalStore(
    hashAbonesi,
    () => window.location.hash,
    () => '',
  )
  const hashMarka = useMemo(() => markaSecimi(hashParca, p.modeller.map((m) => m.marka ?? '')), [hashParca, p.modeller])
  const [kullaniciSecimi, setSecili] = useState<TurSecili | null>(null)
  const secili: TurSecili = kullaniciSecimi ?? { ...(ilkSeri === null ? {} : { [SUZGEC.seri]: [ilkSeri] }), ...(hashMarka.length === 0 ? {} : { [SUZGEC.marka]: hashMarka }) }
  // "Seçiminiz" paneli: seçili teknik tercihler adreste `?b=~motor.AC` olarak durur (TR-35); iş ön parçası ve tanınmayan parçalar korunur.
  const [b, setB] = useState(() => bAdresiniOku(ilkB))
  const router = useRouter()
  const [sayfa, setSayfa] = useState(1)
  const [acikAyar, setAcikAyar] = useState<boolean | null>(null)
  const mobil = useSyncExternalStore(
    telefonAbonesi,
    () => window.matchMedia(TELEFON).matches,
    () => false,
  )
  const kayitli = useSyncExternalStore(gorunumAbonesi, gorunumOku, () => null)
  const gorunum: Gorunum = kayitli ?? (mobil ? 'liste' : 'kart')

  // Teklif düğmesi kabuğun liste deposuna yazar (GR-68 ile aynı bağlam); kabuk yoksa düğme çizilmez, tıklama çökmez.
  const ekle = useContext(ListeBaglam)?.ekle
  const onEkle = (sku: string, eylem: 'teklif' | 'sepet') => {
    if (eylem !== 'teklif' || ekle === undefined) return
    const m = p.modeller.find((x) => x.sku === sku)
    if (m === undefined) return
    ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.gorseller[0] === undefined ? {} : { foto: m.gorseller[0] }) })
  }
  // Satır tıklaması ve Enter modelin sayfasına gider (URN-360); adresi olmayan satırda hiçbir şey olmaz.
  const onAc = (sku: string) => {
    const href = p.modeller.find((x) => x.sku === sku)?.href
    if (href !== undefined && href !== '') router.push(href)
  }
  // Sayfa değişince Modeller başına dönülür (TR-84): uzun liste altında kalan kullanıcı yeni sayfanın başını görür.
  const sayfaGit = (n: number) => {
    setSayfa(n)
    document.getElementById('k-modeller')?.scrollIntoView({ block: 'start' })
  }

  const seri = tekSeri(secili)
  const seciliSeri = p.seriler.find((s) => s.slug === seri) ?? null
  // Varsayılan görünüm (seri seçili değil): Seriler ve fark bölümleri görünür, Modeller katlı kapalı (prototip `turGor`).
  // Prototip `turGor = !seri && !bS.t` (UrunTuru.dc.html:138): iş seçiliyken (`?b=is.<iş>`) varsayılan görünüm kapanır; seri kartları ve fark tablosu çizilmez,
  // Modeller açık gelir, seri çipleri çıkar. Yalnız iş kimliği tetikler (tek başına teknik tercih değil); "Seçimi kaldır" iş ön parçasını da siler.
  const varsayilan = seri === null && b.on === ''
  const acik = mobil || !varsayilan || (acikAyar ?? (ilkAcik || (kullaniciSecimi === null && hashMarka.length > 0)))

  const degistir = (yeni: TurSecili) => {
    setSecili(yeni)
    setSayfa(1)
    adreseSeriYaz(tekSeri(yeni))
  }
  const seriSec = (slug: string | null) => degistir({ ...secili, [SUZGEC.seri]: slug === null ? [] : [slug] })
  // "Seçimi kaldır" / "← Seçiminize dön": `b` adresini tümüyle temizler (iş ön parçası dahil).
  const bTemizle = () => {
    setB({ on: '', kosul: {}, ek: [] })
    setSayfa(1)
    adreseBYaz('')
  }
  // Prototip `don`: aynı siteden gelindiyse bir geri; değilse Ürünler köküne seçimle (`?b=`) git. Hedef yoksa seçimi kaldırır.
  const don = () => {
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
    if (p.donAdresi === null) {
      bTemizle()
      return
    }
    const kod = bAdresiniYaz(b.on, b.kosul, b.ek)
    router.push(kod === '' ? p.donAdresi : `${p.donAdresi}?b=${encodeURIComponent(kod)}`)
  }
  const kosulDegistir = (kosul: BulucuKosulu) => {
    setB({ ...b, kosul })
    setSayfa(1)
    adreseBYaz(bAdresiniYaz(b.on, kosul, b.ek))
  }

  const isKimligi = b.on.startsWith('is.') ? b.on.slice(3) : b.on
  const isKumesi = isKimligi === '' ? undefined : p.isSkular?.[isKimligi]
  const isSuzulmus = isKumesi === undefined ? p.modeller : p.modeller.filter((m) => isKumesi.includes(m.sku))
  const bulucuModeller = kosulSuz(isSuzulmus, b.kosul)
  const uyan = turSuz(bulucuModeller, secili)
  const seriSayisi = (slug: string): number => bulucuModeller.filter((m) => m.seriSlug === slug).length
  const sonSayfa = Math.max(1, Math.ceil(uyan.length / SAYFA_BOYU))
  const gecerli = Math.min(sayfa, sonSayfa)
  const gorunen = uyan.slice((gecerli - 1) * SAYFA_BOYU, gecerli * SAYFA_BOYU)
  const sayi = acik ? uyan.length : p.toplam

  const cipler =
    !mobil && p.seriler.length > 1 && !varsayilan ? (
      <div role="group" aria-label={p.etiket.seriGrubu} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        <Chip secili={false} onClick={() => seriSec(null)}>
          {p.etiket.tumu}
        </Chip>
        {p.seriler
          .filter((s) => seri === s.slug || seriSayisi(s.slug) > 0)
          .map((s) => (
            <Chip key={s.slug} secili={seri === s.slug} onClick={() => seriSec(seri === s.slug ? null : s.slug)}>
              {`${s.kisaAd} · ${seriSayisi(s.slug)}`}
            </Chip>
          ))}
      </div>
    ) : null

  const serit =
    seciliSeri === null || mobil ? null : (
      <Card dolgu="var(--bosluk-14) var(--bosluk-16)">
        <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto', gap: 'var(--bosluk-16)', alignItems: 'center' }}>
          <PhotoStage src={seciliSeri.foto ?? null} bos alt={seciliSeri.ad} boy="satir" genislik="72px" yukseklik={56} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', minWidth: 0 }}>
            <b style={{ fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))' }}>{seciliSeri.ad}</b>
            <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{sayiYazisi(p, seriSayisi(seciliSeri.slug))}</span>
          </span>
          {seciliSeri.href === undefined ? null : (
            <Button tur="cerceveli" href={seciliSeri.href}>
              {`${p.etiket.seriSayfasi} →`}
            </Button>
          )}
        </div>
      </Card>
    )

  const suzgecCipleri = (
    <FilterChips gruplar={p.gruplar} secili={secili as Record<string, Array<string | number>>} onDegis={(s) => degistir(s)} modeller={bulucuModeller} dil={p.dil} metin={p.metin} />
  )
  const gorunumAnahtari = (
    <ViewToggle deger={gorunum} onDegisim={gorunumYaz} metin={p.metin} mobil={mobil} />
  )

  const kartlar = (
    <>
      <div
        data-vh-izgara=""
        style={{
          display: 'grid',
          gridTemplateColumns: mobil ? 'repeat(2, minmax(0, 1fr))' : 'var(--izgara-urun-karti)',
          gap: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-16)',
        }}
      >
        {gorunen.map((m) => (
          <ProductCard
            key={m.sku}
            urun={{
              sku: m.sku,
              ad: m.ad,
              seri: m.seri,
              adlar: m.adlar,
              adresler: m.adresler,
              ...(m.marka === undefined ? {} : { marka: m.marka }),
              ...(m.seriHref === undefined ? {} : { seriHref: m.seriHref }),
              gorseller: m.gorseller,
              ...(m.seriGorseli === true ? { seriGorseli: true } : {}),
              degerler: m.kartDegerleri,
            }}
            ayrinti
            {...(m.href === undefined ? {} : { href: m.href })}
            metin={p.metin}
            yerel={p.yerel}
          />
        ))}
      </div>
      {gorunen.length === 0 ? <p role="status" style={{ margin: 0, color: 'hsl(var(--text-body))' }}>{p.metin['ds.secimle-model-yok']}</p> : null}
      <Pagination toplam={uyan.length} boyut={SAYFA_BOYU} sayfa={gecerli} onSayfa={sayfaGit} kisa={mobil} metin={p.metin} />
    </>
  )

  const liste = (
    <ModelList
      ciplerDisarida
      baslik=""
      modeller={bulucuModeller}
      gruplar={p.gruplar}
      sutunlar={p.sutunlar}
      serit={SUZGEC.seri}
      secili={secili as Record<string, Array<string | number>>}
      onSecili={(s) => degistir(s)}
      sayfa={sayfa}
      onSayfa={sayfaGit}
      sayfaBoyutu={SAYFA_BOYU}
      kip="teklif"
      {...(ekle === undefined ? {} : { onEkle })}
      seriGoster
      onAc={onAc}
      mobil={mobil}
      filtreDugmesi={mobil}
      metin={p.metin}
      dil={p.dil}
      yerel={p.yerel}
    />
  )

  return (
    <>
      <TurBulucuPaneli modeller={isSuzulmus} kosul={b.kosul} onKosul={kosulDegistir} onTemizle={bTemizle} onDon={don} isVar={b.on !== ''} on={b.on} uygun={bulucuModeller.length} metin={p.bulucuMetin} yerel={p.yerel} mobil={mobil} />
      {varsayilan ? p.ustBolumler : null}
      {cipler}
      {serit}
      <section id="k-modeller" data-bolum="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', scrollMarginTop: 'var(--capa-pay)' }}>
        {mobil ? null : (
          <SectionHeading
            baslik={p.etiket.modeller}
            sag={sayiYazisi(p, sayi)}
            {...(varsayilan ? { katli: { acik, onDegisim: (v: boolean) => setAcikAyar(v) } } : {})}
          />
        )}
        <div
          // Kapalıyken satırlar DOM'da kalır (SEO; DS ModelList katlı kalıbıyla aynı), etkileşime kapalıdır.
          // URN-410: telefonda görünüm düğmesi ile liste arası 12 (prototip UrunTuru.dc satır 32 telefon dalı: gap bosluk-12); masaüstünde başlık-gövde 16 (satır 25).
          style={{ display: acik ? 'flex' : 'none', flexDirection: 'column', gap: mobil ? 'var(--bosluk-12)' : 'var(--bosluk-16)' }}
          inert={!acik}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: mobil ? 'flex-end' : 'space-between', gap: 'var(--bosluk-12)' }}>
            {mobil ? null : suzgecCipleri}
            {gorunumAnahtari}
          </div>
          {gorunum === 'kart' ? kartlar : liste}
        </div>
      </section>
    </>
  )
}

export interface TurFarkProps {
  kolonlar: Array<{ kisa: string; tam: string; href?: string }>
  satirlar: Array<{ ad: string; birim?: string; degerler: string[] }>
  dil: 'TR' | 'EN'
}

/** Seriler arasındaki fark tablosu (TR-60…TR-68): sütun başlığı seri sayfasına gider (CompareTable başlığı düğmedir, işlev ister). */
export function TurFark({ kolonlar, satirlar, dil }: TurFarkProps) {
  const router = useRouter()
  return (
    <CompareTable
      dil={dil}
      kolonlar={kolonlar.map((k) => ({
        kisa: k.kisa,
        tam: k.tam,
        ...(k.href === undefined
          ? {}
          : {
              onAc: (e: MouseEvent) => {
                e.preventDefault()
                if (k.href !== undefined) router.push(k.href)
              },
            }),
      }))}
      satirlar={satirlar}
    />
  )
}

export interface TurSiradaProps {
  baslik: string
  durum: string
  basaDon: string
  satirBaslik: string
  satirlar: Array<{ ad: string; alt: string; href: string }>
  eylemler: Array<{ ad: string; alt?: string; href: string }>
  /** "Teklif listesine git ({n} ürün)" kartı (TR-101): kabuktaki liste panelini açar; sayı listedeki ADET toplamıdır, liste boşken parantezli kısım atılır. */
  liste: { ad: string; alt: string; bosGizle?: boolean }
}

/** "Sırada ne var?" (TR-99…TR-103): kartlar düğmedir (DS), bağlantı sayfa geçişiyle açılır; liste kartı grup kartından önce gelir (TR-101, TR-102). */
export function TurSirada({ baslik, durum, basaDon, satirBaslik, satirlar, eylemler, liste }: TurSiradaProps) {
  return <SeriSirada baslik={baslik} durum={durum} basaDon={basaDon} satirBaslik={satirBaslik} satirlar={satirlar} eylemler={eylemler} liste={{ ...liste, ilk: true }} />
}
