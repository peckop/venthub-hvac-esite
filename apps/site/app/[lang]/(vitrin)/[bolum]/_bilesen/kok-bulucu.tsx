'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { Chip } from '@/components/ds/surface/Chip'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import { ProductCard } from '@/components/ds/listing/ProductCard'
import { ProductFinder, type ProductFinderSecim } from '@/components/ds/navigation/ProductFinder'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { BULUCU_KOSUL_KIMLIKLERI, bulucuHesapla } from '@/lib/katalog/sayfa/grup-bulucu'
import { kokBulucuProps } from '@/lib/katalog/sayfa/kok-bulucu'
import { markaAnahtari, markalariOku } from '@/lib/katalog/sayfa/marka-adres'
import { agirAbone, agirAnlik, agirYukle } from './kok-bulucu-yukle'
import type { KokBulucuAgirVeri, KokBulucuSayfaVerisi, KokUrunu } from './kok-bulucu-veri'
import { BULUCU_STILI } from './grup-bulucu'
import { useKokSayimYay } from './kok-sayim'

/**
 * Ürünler kökü "Ürün bulucu" ve sonuç bölümleri (URN-314, UK-9..11, 18, 21; prototip `Urunler.dc.html:20-24`, `katalog.js` `bulucu.kurIs`). Grup
 * sayfasındaki bulucunun (URN-258) kuralı aynen çalışır (`bulucuHesapla`), kökte bütün grupların türleri ve modelleriyle. Seçim yokken sunucudan gelen
 * grup kartları ("Ne arıyorsunuz?", `varsayilan`) görünür; seçimle aşağıdaki üç durumdan biri çizilir:
 * · seçime uyan model sayısı en çok 24 ya da yalnız tek türdeyse: her tür için bölüm (başlık, "Tümü" bağlantısı, ürün kartı ızgarası);
 * · çoksa: "Seçiminize uyan türler" tür kartı ızgarası (kart bağlantısı seçimi `?b=` ile türün sayfasına taşır);
 * · debi girilmiş ve hiçbir model karşılamıyorsa: "İhtiyacı karşılayan model yok" + "Debi süzgecini kaldır".
 * Seçim adreste `?b=` ile durur (`b=is.banyo~cap.160`): her değişiklik geçmişe yazılır, geri düğmesiyle döner, sekme hafızası yok (UK-21).
 */

const URUN_SINIRI = 24

const SECIM_TURLERI = ['is', 'sorun', 'ihtiyac'] as const

/** `?b=` değeri ← seçim: `<tür>.<kimlik>` ve her teknik cevap için `~<soru>.<değer>`; seçim boşsa `null`. */
export function secimiKodla(s: ProductFinderSecim): string | null {
  const ana = s.t !== undefined && s.id !== undefined ? [`${s.t}.${s.id}`] : []
  const cevaplar = Object.entries(s.c ?? {}).flatMap(([soru, deger]) => (deger === null || deger === '' ? [] : [`${soru}.${deger}`]))
  // İş seçili değilse baştaki boş parça yine yazılır (`~motor.EC`): prototip `isKod` ve tür sayfasının `bAdresiniOku`su ilk parçayı iş sayar.
  const kod = cevaplar.length === 0 ? (ana[0] ?? '') : [ana[0] ?? '', ...cevaplar].join('~')
  return kod === '' ? null : kod
}

/** `?b=` değerini seçime çevirir; bozuk parça atılır (hiçbir zaman hata fırlatmaz). */
export function secimiCoz(kod: string | null): ProductFinderSecim {
  if (kod === null || kod === '') return {}
  const sonuc: ProductFinderSecim = {}
  const cevaplar: Record<string, string | null> = {}
  kod.split('~').forEach((parca, i) => {
    const nokta = parca.indexOf('.')
    if (nokta <= 0 || nokta === parca.length - 1) return
    const anahtar = parca.slice(0, nokta)
    const deger = parca.slice(nokta + 1)
    const tur = SECIM_TURLERI.find((x) => x === anahtar)
    if (i === 0 && tur !== undefined) {
      sonuc.t = tur
      sonuc.id = deger
    } else cevaplar[anahtar] = deger
  })
  return Object.keys(cevaplar).length > 0 ? { ...sonuc, c: cevaplar } : sonuc
}

/** Marka süzgeci (UK-26/27): adres parçası `#marka=vortice,seat`; küçük harf, boşluk tire. Marka kodu ya da adı eşleşir. */
export { markalariOku }
const hashParcasi = (anlik: string): string => (anlik.includes('#') ? anlik.slice(anlik.indexOf('#')) : '')

const adresDinleyicileri = new Set<() => void>()
const adresDegisti = (): void => adresDinleyicileri.forEach((d) => d())
function adresAbone(d: () => void): () => void {
  adresDinleyicileri.add(d)
  window.addEventListener('popstate', d)
  window.addEventListener('hashchange', d)
  return () => {
    adresDinleyicileri.delete(d)
    window.removeEventListener('popstate', d)
    window.removeEventListener('hashchange', d)
  }
}
const adresAnlik = (): string => `${window.location.search}${window.location.hash}`
const adresSunucu = (): string => ''

/** Hesapla'nın "Bu debiyle ürün bul" bağlantısı (`?ihtD=`, prototip `isDurum`): yuvarlanmış pozitif sayı debi koşulu olur. */
export function ihtDOku(anlik: string): string | null {
  const d = Math.round(Number(new URLSearchParams(anlik.split('#')[0]).get('ihtD')))
  return Number.isFinite(d) && d > 0 ? String(d) : null
}

const bOku = (anlik: string): string | null => new URLSearchParams(anlik.split('#')[0]).get('b')

/** Adresin `b` değerini yazar; diğer sorgu ve parça korunur. */
function adreseYaz(kod: string | null): void {
  const url = new URL(window.location.href)
  if (kod === null) url.searchParams.delete('b')
  else url.searchParams.set('b', kod)
  // Hesapla'nın `ihtD` değeri artık seçimin (debi koşulunun) içinde yazılıdır; kalırsa debi süzgeci kaldırılamaz.
  url.searchParams.delete('ihtD')
  window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`)
  adresDegisti()
}

const turAdresi = (href: string | undefined, kod: string | null): string | undefined => (href === undefined ? undefined : kod === null ? href : `${href}${href.includes('?') ? '&' : '?'}b=${encodeURIComponent(kod)}`)

export interface KokBulucuProps {
  /** Sayfaya gömülen hafif parça (model listesi yok); ağır veri `veri.agirUc` ucundan gelir. */
  veri: KokBulucuSayfaVerisi
  /** Bulucu sözlük parçası (`bulucuMetni`). */
  bulucuMetin: Record<string, string>
  /** Kart sözlük parçası (CategoryCard, ProductCard). */
  kartMetin: Record<string, string>
  yerel: string
  /** Marka süzgeci çipi metni (`ds.marka-suz`, `ds.marka-suz-kaldir`). */
  markaMetin: Record<string, string>
  /** Ağır veri yüklenirken ve düşünce görünen metinler (`yukleniyor`, `hata`, `yeniden`). */
  durumMetin: { yukleniyor: string; hata: string; yeniden: string }
  /** Seçim yokken görünen bölüm ("Ne arıyorsunuz?" grup kartları, sunucudan). */
  varsayilan: React.ReactNode
}

const BOS_AGIR: KokBulucuAgirVeri = { modeller: [], urunler: [], turler: [], gruplar: [] }

export function KokBulucu({ veri, bulucuMetin, kartMetin, yerel, markaMetin, durumMetin, varsayilan }: KokBulucuProps) {
  const mobil = React.useContext(OlcuBaglam)
  // Seçim ve marka süzgeci adresten okunur (sunucu HTML'i seçimsizdir, hidrasyonda sunucu anlığı ''); geri/ileri düğmesi ve parça değişimi de aynı yoldan.
  const adres = React.useSyncExternalStore(adresAbone, adresAnlik, adresSunucu)
  const secim = React.useMemo(() => {
    const s = secimiCoz(bOku(adres))
    const ihtD = ihtDOku(adres)
    return ihtD === null || s.c?.['debi'] != null ? s : { ...s, c: { ...(s.c ?? {}), debi: ihtD } }
  }, [adres])
  const markalar = React.useMemo(() => markalariOku(hashParcasi(adres)), [adres])
  const markaVar = markalar.length > 0
  // İstek: seçim ya da marka süzgeci var; ağır veri ancak o zaman gerekir (kök sayfa her ziyarette model listesini taşımaz).
  const istek = secim.t !== undefined || Object.entries(secim.c ?? {}).some(([k, v]) => v != null && BULUCU_KOSUL_KIMLIKLERI.includes(k)) || markaVar
  const paket = veri.bulucu.paket
  const agirUc = veri.agirUc
  const agir = React.useSyncExternalStore(
    agirAbone,
    () => agirAnlik(agirUc),
    () => undefined,
  )
  React.useEffect(() => {
    if (istek) agirYukle(agirUc)
  }, [istek, agirUc])
  const hazir = agir?.durum === 'hazir'
  const agirVeri = agir?.durum === 'hazir' ? agir.veri : BOS_AGIR
  const sec = React.useCallback(
    (yeni: ProductFinderSecim) => {
      // Süzülemeyen iş (hızlı seçimde prototipteki yerinde): sonucu süzmez, hedef adrese gider; adres çözülemediyse bir şey yapmaz.
      const yon = yeni.t === 'is' ? paket.isler.find((i) => i.id === yeni.id)?.yonlendir : undefined
      if (yon !== undefined) {
        if (yon.adres !== undefined) window.location.assign(yon.adres)
        return
      }
      agirYukle(agirUc)
      adreseYaz(secimiKodla(yeni))
    },
    [paket, agirUc],
  )
  const tamPaket = React.useMemo(() => ({ ...paket, modeller: agirVeri.modeller }), [paket, agirVeri.modeller])
  const hesap = React.useMemo(() => (hazir ? bulucuHesapla(tamPaket, secim, bulucuMetin, yerel) : null), [hazir, tamPaket, secim, bulucuMetin, yerel])
  // İşin grubu (prototip `kurIs`): iş kartları gruba göre; veri gelene dek sunucunun seçimsiz ilk girdisi (seçili iş işaretli) çizilir.
  const props = React.useMemo(() => (hesap === null ? { ...veri.ilk, secim } : kokBulucuProps(veri.bulucu, hesap.props)), [hesap, veri.ilk, veri.bulucu, secim])
  const kod = secimiKodla(secim)
  const urunBy = React.useMemo(() => new Map(agirVeri.urunler.map((u) => [u.sku, u])), [agirVeri.urunler])
  // Marka KODU ya da adı eşleşir (`#marka=vortice` adres anahtarı kod/slug, kartta görünen ad ayrıdır).
  const markaUyar = (u: KokUrunu | undefined): boolean =>
    u !== undefined && (!markaVar || (u.marka !== undefined && markalar.includes(markaAnahtari(u.marka))) || (u.markaKodlari ?? []).some((k) => markalar.includes(k)))
  // Marka süzgeci tek başına da sonuç üretir (seçim yoksa tüm ürünler markaya göre); seçim varsa seçimin sonucu markaya göre süzülür.
  const ham = hesap === null ? null : (hesap.uyanlar ?? (markaVar ? agirVeri.urunler.map((u) => u.sku) : null))
  const uyanlar = ham === null ? [] : markaVar ? ham.filter((sku) => markaUyar(urunBy.get(sku))) : ham
  const secimVar = ham !== null
  const sayilar: Record<string, number> = markaVar
    ? uyanlar.reduce<Record<string, number>>((s, sku) => {
        const tur = urunBy.get(sku)?.tur
        return tur === undefined ? s : { ...s, [tur]: (s[tur] ?? 0) + 1 }
      }, {})
    : (hesap?.turSayilari ?? {})
  const turSirasi = Object.keys(sayilar).sort((a, b) => (sayilar[b] ?? 0) - (sayilar[a] ?? 0))
  // Yalnız marka süzgeci varken (seçim yok) grup kartları markaya göre süzülür (prototip UK-26): sayılar ve türler yalnız o markanın modellerinden.
  const yalnizMarka = markaVar && secim.t === undefined && !Object.entries(secim.c ?? {}).some(([k, v]) => v != null && BULUCU_KOSUL_KIMLIKLERI.includes(k))
  const urunGoster = !yalnizMarka && secimVar && uyanlar.length > 0 && (uyanlar.length <= URUN_SINIRI || turSirasi.length === 1)
  const debiVar = secim.c?.['debi'] != null
  const bos = secimVar && uyanlar.length === 0
  const turBy = React.useMemo(() => new Map(agirVeri.turler.map((t) => [t.id, t])), [agirVeri.turler])
  // Başlık altı "N grup · M model" satırı (URN-317, prototip Urunler.dc.html:55-57): yalnız marka süzgeci varken grup ve model sayısı süzülmüş modellerden yeniden hesaplanır; boş grup sayılmaz.
  useKokSayimYay(yalnizMarka && hazir ? markaSayimi(agirVeri.gruplar, agirVeri.turler, sayilar) : null)
  const doldur = (sablon: string | undefined, d: Record<string, string>): string => Object.entries(d).reduce((m, [a, v]) => m.split(`{${a}}`).join(v), sablon ?? '')
  const markaKaldir = () => {
    const url = new URL(window.location.href)
    window.history.replaceState(null, '', `${url.pathname}${url.search}`)
    adresDegisti()
  }
  // Seçimi ve marka süzgecini birlikte kaldırır (boş sonuçtan çıkış).
  const secimiKaldir = () => {
    sec({})
    if (markaVar) markaKaldir()
  }
  const debiKaldir = () => sec({ ...secim, c: { ...(secim.c ?? {}), debi: null } })
  // K5: çipte ham kod değil marka adı yazılır; anahtar adla ya da marka kodu/slug'ıyla eşleşir (`#marka=vortice` ve kodla gelen adres aynı adı verir).
  const markaAdi = (anahtar: string): string => agirVeri.urunler.find((u) => u.marka !== undefined && (markaAnahtari(u.marka) === anahtar || (u.markaKodlari ?? []).includes(anahtar)))?.marka ?? anahtar

  return (
    <>
      {markaVar ? (
        <div data-marka-suz="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Chip secili aria-label={markaMetin['ds.marka-suz-kaldir'] ?? ''} onClick={markaKaldir} style={{ minWidth: 160 }}>
            {(markaMetin['ds.marka-suz'] ?? '').split('{m}').join(markalar.map(markaAdi).join(', '))} ✕
          </Chip>
        </div>
      ) : null}
      <ProductFinder kip="is" mobil={mobil} metin={bulucuMetin} onSecim={sec} style={BULUCU_STILI} {...props} />
      {/* E1: tanınmayan kimlikte (?b=is.yokboyle) seçim yok sayılır; veri gelince grup kartları geri gelir. */}
      {!istek || (hazir && !secimVar) ? varsayilan : null}
      {istek && agir?.durum === 'hata' ? (
        <section data-kok-sonuc="hata" role="alert" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-14)' }}>
          <SectionHeading baslik={durumMetin.hata} mobil={mobil} />
          <Button tur="cerceveli" onClick={() => agirYukle(agirUc, true)}>
            {durumMetin.yeniden}
          </Button>
        </section>
      ) : null}
      {istek && !hazir && agir?.durum !== 'hata' ? (
        <p data-kok-sonuc="yukleniyor" role="status" style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>
          {durumMetin.yukleniyor}
        </p>
      ) : null}
      {urunGoster ? (
        <div data-kok-sonuc="urun" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)' }}>
          {turSirasi.flatMap((turId) => {
            const t = turBy.get(turId)
            if (t === undefined) return []
            const urunler = uyanlar.flatMap((sku) => {
              const u = urunBy.get(sku)
              return u !== undefined && u.tur === turId ? [u] : []
            })
            const tumu = turAdresi(t.href, kod)
            return [
              <section key={turId} data-screen-label="Seçime uyan ürünler" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12)', flexWrap: 'wrap' }}>
                  <SectionHeading baslik={t.ad} alt={doldur(bulucuMetin['ds.bul-n-model'], { n: String(sayilar[turId] ?? urunler.length) })} mobil={mobil} />
                  {tumu === undefined ? null : (
                    <a href={tumu} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                      {doldur(bulucuMetin['ds.bul-tur-git'], { t: t.ad })}
                    </a>
                  )}
                </div>
                <div data-vh-izgara="" style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-urun-karti)', gap: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-16)' }}>
                  {urunler.slice(0, URUN_SINIRI).map((u) => (
                    <UrunKarti key={u.sku} u={u} kartMetin={kartMetin} yerel={yerel} />
                  ))}
                </div>
              </section>,
            ]
          })}
        </div>
      ) : null}
      {yalnizMarka && !bos && hazir ? <MarkaGrupKartlari gruplar={agirVeri.gruplar} turler={agirVeri.turler} sayilar={sayilar} markalar={markalar} baslik={bulucuMetin['ds.bul-uyan-b'] ?? ''} mobil={mobil} kartMetin={kartMetin} yerel={yerel} /> : null}
      {secimVar && !urunGoster && !yalnizMarka && !bos ? (
        <section data-kok-sonuc="tur" data-screen-label="Ürünler · seçime uyan türler" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
          <SectionHeading baslik={bulucuMetin['ds.bul-uyan-b'] ?? ''} mobil={mobil} />
          <div data-vh-izgara="" style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-kategori)', gap: 'var(--bosluk-16)', alignItems: 'stretch' }}>
            {turSirasi.flatMap((turId) => {
              const t = turBy.get(turId)
              if (t === undefined) return []
              const href = turAdresi(t.href, kod)
              return [
                <CategoryCard
                  key={turId}
                  kategori={{ slug: t.id, ad: t.ad, foto: t.foto ?? null, modelSayisi: sayilar[turId] ?? 0 }}
                  {...(href === undefined ? {} : { href })}
                  metin={kartMetin}
                  yerel={yerel}
                />,
              ]
            })}
          </div>
        </section>
      ) : null}
      {bos ? (
        <section data-kok-sonuc="bos" role="status" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-14)' }}>
          <SectionHeading baslik={bulucuMetin['ds.bul-debi-yok-b'] ?? ''} mobil={mobil} />
          {debiVar ? (
            <p style={{ margin: 0, maxWidth: '60ch', fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>
              {doldur(bulucuMetin['ds.bul-debi-yok'], { q: `${Number(secim.c?.['debi']).toLocaleString(yerel)} m³/h` })}
            </p>
          ) : null}
          <Button tur="cerceveli" onClick={debiVar ? debiKaldir : secimiKaldir}>
            {(debiVar ? bulucuMetin['ds.bul-debi-kaldir'] : bulucuMetin['ds.bul-kaldir']) ?? ''}
          </Button>
        </section>
      ) : null}
    </>
  )
}

/** Marka süzgeci varken grup kartları: yalnız o markanın modeli olan gruplar, sayılar süzülmüş; tür bağlantıları `#marka=` taşır (UK-26). */
/** Marka süzgecindeki grup ve model sayısı: modeli olan türleri olan gruplar (`MarkaGrupKartlari` ile aynı kural). */
export function markaSayimi(gruplar: KokBulucuAgirVeri['gruplar'], turler: KokBulucuAgirVeri['turler'], sayilar: Record<string, number>): { grup: number; model: number } {
  let grup = 0
  let model = 0
  for (const g of gruplar) {
    const n = turler.reduce((s, t) => (t.grupId === g.id ? s + (sayilar[t.id] ?? 0) : s), 0)
    if (n > 0) {
      grup += 1
      model += n
    }
  }
  return { grup, model }
}

function MarkaGrupKartlari({ gruplar, turler, sayilar, markalar, baslik, mobil, kartMetin, yerel }: { gruplar: KokBulucuAgirVeri['gruplar']; turler: KokBulucuAgirVeri['turler']; sayilar: Record<string, number>; markalar: string[]; baslik: string; mobil: boolean; kartMetin: Record<string, string>; yerel: string }) {
  const parca = `#marka=${markalar.map(encodeURIComponent).join(',')}`
  const markali = (href: string | undefined): string | undefined => (href === undefined ? undefined : `${href.split('#')[0] ?? href}${parca}`)
  const kartlar = gruplar.flatMap((g) => {
    const dolu = turler.flatMap((t) => (t.grupId === g.id && (sayilar[t.id] ?? 0) > 0 ? [{ t, n: sayilar[t.id] ?? 0 }] : []))
    const toplam = dolu.reduce((s, d) => s + d.n, 0)
    if (toplam === 0) return []
    const tek = dolu.length === 1 ? dolu[0] : undefined
    const href = markali(tek === undefined ? g.href : tek.t.href)
    const altlar = dolu.length > 1 ? dolu.map((d) => ({ ad: d.t.ad, n: d.n, ...(d.t.foto === undefined ? {} : { foto: d.t.foto }), ...(markali(d.t.href) === undefined ? {} : { href: markali(d.t.href) }) })) : undefined
    return [
      <CategoryCard
        key={g.id}
        kategori={{ slug: g.id, ad: g.ad, foto: g.foto ?? null, modelSayisi: toplam }}
        {...(altlar === undefined ? {} : { altlar })}
        {...(href === undefined ? {} : { href })}
        metin={kartMetin}
        yerel={yerel}
      />,
    ]
  })
  return (
    <section data-kok-sonuc="grup" data-screen-label="Ürünler · markaya göre gruplar" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
      <SectionHeading baslik={baslik} mobil={mobil} />
      <div data-vh-izgara="" style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-kategori)', gap: 'var(--bosluk-16)', alignItems: 'stretch' }}>
        {kartlar}
      </div>
    </section>
  )
}

function UrunKarti({ u, kartMetin, yerel }: { u: KokUrunu; kartMetin: Record<string, string>; yerel: string }) {
  return (
    <ProductCard
      urun={{
        sku: u.sku,
        ad: u.ad,
        seri: u.seri,
        adlar: u.adlar,
        adresler: u.adresler,
        ...(u.marka === undefined ? {} : { marka: u.marka }),
        gorseller: u.gorsel === undefined ? [] : [u.gorsel],
        degerler: u.degerler,
      }}
      ayrinti
      {...(u.href === undefined ? {} : { href: u.href })}
      metin={kartMetin}
      yerel={yerel}
    />
  )
}
