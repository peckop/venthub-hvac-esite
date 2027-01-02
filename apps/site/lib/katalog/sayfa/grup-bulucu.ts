import type { ProductFinderProps, ProductFinderSecim, ProductFinderSoru } from '@/components/ds/navigation/ProductFinder'
import { ALAN_ISE_YER_TUTUCU, AMAC_SIRASI, GRUP_CIP_DISI, HIZLI_DISI, type CipKimligi, type GrupBulucuVerisi, type OnSuzgec, type TurKosulu } from './grup-bulucu-veri'
import type { GrupIcerigi, GrupModeli } from './grup'

/**
 * Ürün grubu sayfası "Ürün bulucu" (URN-258, GR-31..41) ve "Hangi tür nerede kullanılır?" tablosunun kuralı. SAF ve istemci paketine
 * girer (sözlük, rota ve servis içe alınmaz); metin `metin` parametresiyle gelir. Kural prototip `katalog.js` bulucu v2 mantığıdır
 * (`isUyan`, `TQ` süzgeci, soru kuralları): bir soru ancak ≥2 seçenek ya da bir cevap varken sorulur, tek seçenek kalırsa kendiliğinden
 * dolar (`sabit`); sonuç sayısı seçilen işin, ihtiyacın ya da sorunun modelleri ile cevapların kesişimidir.
 */

export type TeknikSinif = 'EC' | 'AC'
export type KoruSinif = 'dis' | 'ic'

/** Bulucunun istemciye taşıdığı sıkı model kaydı (tam model satırı gitmez). */
export interface BulucuModeli {
  /** Tür kimliği (sayfadaki tür kartıyla eşleşir). */
  t: string
  /** Tür kodu (koşul tablosu anahtarı). */
  k: string
  /** Model kodu (SKU): kök bulucunun sonuç bölümü seçime uyan modelleri (ürün kartları) bununla bulur. */
  sk?: string
  a?: true
  r?: true
  /** Seri adres parçası; yalnız bir işin `seri:` süzgecinde geçen serilerin modelinde taşınır (istemci paketi şişmesin). */
  z?: string
  /** Serisinin bağlı olduğu uygulama alanı kodları; yalnız bir işin `alan:` süzgecinde geçen alanlar taşınır. */
  u?: string[]
  m?: TeknikSinif
  c?: number
  i?: KoruSinif
  /** Besleme fazı, ses sınıfı (a ≤40, b ≤50, c üstü dB(A)), sıcaklık (60 °C ve üstü: var), kontrol; alan modelde yoksa yoktur. */
  f?: '1' | '3'
  s?: 'a' | 'b' | 'c'
  h?: 'var' | 'yok'
  k2?: 'nem' | 'zaman' | 'sade'
  /** En yüksek debi (m³/h); "debi ≥ q" koşulu (Hesapla `?ihtD=` ve `~debi.q`) bununla ölçülür. */
  d?: number
}

export interface BulucuIsKaydi {
  id: string
  ad: string
  /** [tür kodu, ön süzgeç] (eşlenen işin hedefleri); süzülemeyen işte boştur. */
  hedef: readonly (readonly [string, OnSuzgec])[]
  foto?: string
  /** Süzülemeyen iş: sonucu süzmez, basınca gidilen adres (rota çözülemezse `adres` yoktur ve düğme bir şey yapmaz). */
  yonlendir?: { adres?: string }
}

export interface BulucuSorunKaydi {
  id: string
  ad: string
  isler: readonly string[]
}

export interface GrupBulucuPaketi {
  grupId: string
  /** Grubun kök kategori kodu (`ticari-fan`, `konut`, `igk`): gruba özgü çip kümesi için. */
  grupKod: string
  grupAd: string
  grupModelSayisi: number
  /** Erişilebilir ad anahtarı: ticari fanda "Fan ne iş yapacak?", diğerlerinde "Ne için arıyorsunuz?". */
  ustAnahtari: 'ds.bul-fan-b' | 'ds.bul-is-b'
  isler: BulucuIsKaydi[]
  sorunlar: BulucuSorunKaydi[]
  kosullar: Record<string, TurKosulu>
  modeller: BulucuModeli[]
}

const motorSinifi = (m: string | undefined): TeknikSinif | undefined => {
  if (m === undefined) return undefined
  const b = m.toLocaleUpperCase('en-US')
  return b.includes('EC') ? 'EC' : b.includes('AC') ? 'AC' : undefined
}

/** IP kodu: ilk iki hane ≥5 ise dış ortama dayanıklı (prototip `teknik.ip`). */
const korumaSinifi = (k: string | undefined): KoruSinif | undefined => {
  if (k === undefined) return undefined
  const e = /IP\s?(\d)(\d)/i.exec(k)
  if (e === null) return undefined
  return Number(e[1]) >= 5 && Number(e[2]) >= 5 ? 'dis' : 'ic'
}

/** İşin ön süzgeci bir modele uyar mı (prototip `isUyan`); tür sayfası da aynı kuralı kullanır (URN-317). */
export const onGecer = (on: OnSuzgec, m: Pick<BulucuModeli, 'a' | 'r' | 'z' | 'u'>): boolean => {
  if (on === null) return true
  if (on === 'atex') return m.a === true
  if (on === 'atex0') return m.a !== true
  if (on === 'radon') return m.r === true
  if (on === 'radon0') return m.r !== true
  if (on.startsWith('alan:')) return m.u?.includes(on.slice('alan:'.length)) === true
  return m.z === on.slice('seri:'.length)
}

const isModelleri = (is: BulucuIsKaydi, modeller: readonly BulucuModeli[]): BulucuModeli[] =>
  modeller.filter((m) => is.hedef.some(([kod, on]) => kod === m.k && onGecer(on, m)))

/**
 * Sunucu: sayfa içeriğinden bulucu paketi. Bulucu YOKTUR (`null`): veri yoksa, eşleşen iş 2'den azsa (prototip `bulucuVar`) ya da eşleşen tür 2'den azsa
 * (GR-31). Eşlenemeyen tür ve iş atılır, uydurulmaz.
 */
export function bulucuPaketi(
  g: GrupIcerigi,
  veri: GrupBulucuVerisi | null,
  dil: 'tr' | 'en',
  /** Süzülemeyen işin hedef adresi (sunucuda rota tablosundan); verilmezse hedef adressiz kalır. */
  adres: (tur: 'kategori' | 'uygulama' | 'aile', kimlik: string) => string | null = () => null,
): GrupBulucuPaketi | null {
  if (veri === null) return null
  const turKodlari = new Set(g.turler.map((t) => t.kod))
  const kosullar: Record<string, TurKosulu> = {}
  for (const t of g.turler) {
    const k = veri.kosullar[t.kod]
    if (k !== undefined) kosullar[t.kod] = k
  }
  const kodByTur = new Map(g.turler.map((t) => [t.id, t.kod]))
  const istenenAlanlar = new Set(veri.isler.flatMap((i) => i.hedef.flatMap(([, on]) => (on !== null && on.startsWith('alan:') ? [on.slice('alan:'.length)] : []))))
  const istenenSeriler = new Set(veri.isler.flatMap((i) => i.hedef.flatMap(([, on]) => (on !== null && on.startsWith('seri:') ? [on.slice('seri:'.length)] : []))))
  const modeller: BulucuModeli[] = g.modeller.flatMap((m: GrupModeli): BulucuModeli[] => {
    const k = kodByTur.get(m.tur)
    if (k === undefined) return []
    const kayit: BulucuModeli = { t: m.tur, k, sk: m.sku }
    if (m.atex === true) kayit.a = true
    if (m.radon === true) kayit.r = true
    if (m.seriKimlik !== undefined && istenenSeriler.has(m.seriKimlik)) kayit.z = m.seriKimlik
    const alanlar = (m.alanKodlari ?? []).filter((k) => istenenAlanlar.has(k))
    if (alanlar.length > 0) kayit.u = alanlar
    const motor = motorSinifi(m.motor)
    if (motor !== undefined) kayit.m = motor
    if (m.cap !== undefined) kayit.c = Math.round(m.cap)
    const koruma = korumaSinifi(m.koruma)
    if (koruma !== undefined) kayit.i = koruma
    if (m.faz !== undefined) kayit.f = m.faz === 1 ? '1' : '3'
    if (m.ses !== undefined) kayit.s = m.ses <= 40 ? 'a' : m.ses <= 50 ? 'b' : 'c'
    if (m.sicak !== undefined) kayit.h = m.sicak >= 60 ? 'var' : 'yok'
    if (m.kontrol !== undefined) kayit.k2 = m.kontrol
    if (m.debi !== undefined) kayit.d = m.debi
    return [kayit]
  })
  const fotoByKod = new Map(g.turler.flatMap((t) => (t.foto === undefined ? [] : [[t.kod, t.foto] as const])))
  const isler: BulucuIsKaydi[] = []
  for (const i of veri.isler) {
    // Hem hedefi hem yönlendirmesi olan iş (GR-41 Davlumbaz): hedefin modeli sayfada okunuyorsa süzer ve sayı taşır; okunmuyorsa
    // bugünkü yönlendirme davranışı kalır.
    const suzulur =
      i.yonlendir !== undefined &&
      i.hedef.length > 0 &&
      (() => {
        const h = i.hedef.filter(([kod]) => turKodlari.has(kod))
        return h.length > 0 && isModelleri({ id: i.id, ad: '', hedef: h }, modeller).length > 0
      })()
    if (i.yonlendir !== undefined && !suzulur) {
      // Süzülemeyen iş: ana türü sayfadaysa prototipteki yerinde çizilir; eşik sayımına (≥2 iş, ≥2 tür) girmez.
      if (!i.yonlendir.anaTurler.some((kod) => turKodlari.has(kod))) continue
      const a = adres(i.yonlendir.tur, i.yonlendir.kimlik)
      isler.push({ id: i.id, ad: dil === 'en' ? i.en : i.tr, hedef: [], yonlendir: a === null ? {} : { adres: a } })
      continue
    }
    const hedef = i.hedef.filter(([kod]) => turKodlari.has(kod))
    if (hedef.length === 0) continue
    const kayit: BulucuIsKaydi = { id: i.id, ad: dil === 'en' ? i.en : i.tr, hedef }
    if (isModelleri(kayit, modeller).length === 0) continue
    const foto = hedef.map(([kod]) => fotoByKod.get(kod)).find((f) => f !== undefined)
    if (foto !== undefined) kayit.foto = foto
    isler.push(kayit)
  }
  const gercekIsler = isler.filter((i) => i.yonlendir === undefined)
  if (gercekIsler.length < 2) return null
  const eslesenTurler = new Set(gercekIsler.flatMap((i) => isModelleri(i, modeller).map((m) => m.k)))
  if (eslesenTurler.size < 2) return null
  const isKimlik = new Set(isler.map((i) => i.id))
  const sorunlar: BulucuSorunKaydi[] = veri.sorunlar
    .map((s) => ({ id: s.id, ad: dil === 'en' ? s.en : s.tr, isler: s.isler.filter((x) => isKimlik.has(x)) }))
    .filter((s) => s.isler.length > 0)
  return {
    grupId: g.id,
    grupKod: g.kod,
    grupAd: g.ad,
    grupModelSayisi: g.modelSayisi,
    ustAnahtari: g.kod === 'ticari-fan' ? 'ds.bul-fan-b' : 'ds.bul-is-b',
    isler,
    sorunlar,
    kosullar,
    modeller,
  }
}

export interface TuruKosulSatiri {
  turId: string
  ad: string
  ne: string
  nerede: string
  nereye: string
}

/**
 * "Hangi tür nerede kullanılır?" satırları (GR-54..56): sayfadaki, koşulu bilinen türler; ≥2 satır yoksa tablo yoktur (`[]`). Hücreler
 * sözlükten ("egzoz için, taze hava için" / "binanın içine" / "kanal hattına"); sıra türlerin sayfadaki sırasıdır.
 */
export function kosulSatirlari(g: GrupIcerigi, paket: GrupBulucuPaketi | null, metin: Readonly<Record<string, string>>): TuruKosulSatiri[] {
  if (paket === null) return []
  const birles = (on: string, v: readonly string[]) => v.map((x) => metin[`${on}${x}`] ?? '').filter((s) => s !== '').join(', ')
  const satirlar = g.turler.flatMap((t): TuruKosulSatiri[] => {
    const k = paket.kosullar[t.kod]
    if (k === undefined) return []
    return [{ turId: t.id, ad: t.ad, ne: birles('ds.kosul-amac-', k.amac), nerede: birles('ds.kosul-ortam-', k.ortam), nereye: birles('ds.kosul-montaj-', k.montaj) }]
  })
  return satirlar.length >= 2 ? satirlar : []
}

type SoruKimligi = 'ortam' | 'montaj' | CipKimligi
interface SoruTanimi {
  id: SoruKimligi
  kat: 1 | 2
  f: (m: BulucuModeli, kosullar: Record<string, TurKosulu>) => string[]
}

const SORULAR: readonly SoruTanimi[] = [
  { id: 'ortam', kat: 1, f: (m, k) => [...(k[m.k]?.ortam ?? [])] },
  { id: 'montaj', kat: 1, f: (m, k) => [...(k[m.k]?.montaj ?? [])] },
  { id: 'faz', kat: 2, f: (m) => (m.f === undefined ? [] : [m.f]) },
  { id: 'motor', kat: 2, f: (m) => (m.m === undefined ? [] : [m.m]) },
  { id: 'cap', kat: 2, f: (m) => (m.c === undefined || m.c === 0 ? [] : [String(m.c)]) },
  { id: 'ses', kat: 2, f: (m) => (m.s === undefined ? [] : [m.s]) },
  { id: 'kontrol', kat: 2, f: (m) => (m.k2 === undefined ? [] : [m.k2]) },
  { id: 'atex', kat: 2, f: (m) => [m.a === true ? 'var' : 'yok'] },
  { id: 'kimya', kat: 2, f: (m) => [m.k === 'acid-resistant-fans' ? 'var' : 'yok'] },
  { id: 'sicak', kat: 2, f: (m) => (m.h === undefined ? [] : [m.h]) },
  { id: 'isitici', kat: 2, f: (m) => (m.k === 'electric-heated-air-curtains' ? ['var'] : m.k === 'unheated-air-curtains' ? ['yok'] : []) },
  { id: 'cihaz', kat: 2, f: (m) => (m.k === 'frequency-converters' ? ['frekans'] : m.k === 'speed-controllers' ? ['anahtar'] : []) },
  { id: 'ip', kat: 2, f: (m) => (m.i === undefined ? [] : [m.i]) },
]

/** `?b=` koşul kimlikleri: sorular ve debi koşulu. Tanınmayan anahtar (`~foo.bar`) hesaba girmez, hiçbir modeli ne eler ne de uydurur. */
export const BULUCU_KOSUL_KIMLIKLERI: readonly string[] = [...SORULAR.map((q) => q.id), 'debi']

export interface BulucuHesabi {
  /** `ProductFinder` (kip 'is') girdisi; `metin`, `mobil`, `onSecim` çağırandan eklenir. */
  props: Pick<ProductFinderProps, 'gruplar' | 'isler' | 'hizli' | 'ihtiyaclar' | 'sorunlar' | 'sorular' | 'sonuc' | 'adet' | 'secim' | 'ust'>
  /** Seçim varken tür kimliği → eşleşen model sayısı; seçim yoksa `null` (bütün türler olduğu gibi). */
  turSayilari: Record<string, number> | null
  /** Seçim varken seçime uyan modellerin kodları (bulucu sırasıyla); seçim yoksa `null`. */
  uyanlar: string[] | null
}

/** Bulucu durumunu `ProductFinder` girdisine çevirir (prototip `bulucuIs`). */
export function bulucuHesapla(p: GrupBulucuPaketi, secim: ProductFinderSecim, metin: Readonly<Record<string, string>>, yerel = 'tr-TR'): BulucuHesabi {
  const M = (a: string): string | undefined => metin[a]
  const isBy = new Map(p.isler.map((i) => [i.id, isModelleri(i, p.modeller)]))
  const sorunBy = new Map(p.sorunlar.map((s) => [s.id, [...new Set(s.isler.flatMap((x) => isBy.get(x) ?? []))]]))
  const ihtiyacBy = new Map(
    AMAC_SIRASI.map((a) => [a as string, p.modeller.filter((m) => (p.kosullar[m.k]?.amac ?? []).includes(a))] as const).filter(([, L]) => L.length > 0),
  )
  const gecerli =
    (secim.t === 'is' && isBy.has(secim.id ?? '')) || (secim.t === 'sorun' && sorunBy.has(secim.id ?? '')) || (secim.t === 'ihtiyac' && ihtiyacBy.has(secim.id ?? ''))
  const bilinenKosul = Object.fromEntries(Object.entries(secim.c ?? {}).filter(([k]) => BULUCU_KOSUL_KIMLIKLERI.includes(k)))
  const S: ProductFinderSecim = gecerli ? (secim.c === undefined ? secim : { ...secim, c: bilinenKosul }) : Object.keys(bilinenKosul).length === 0 ? {} : { c: bilinenKosul }
  const c = S.c ?? {}
  const kimlik = S.id ?? ''
  const aday: readonly BulucuModeli[] =
    S.t === 'is' ? (isBy.get(kimlik) ?? []) : S.t === 'sorun' ? (sorunBy.get(kimlik) ?? []) : S.t === 'ihtiyac' ? (ihtiyacBy.get(kimlik) ?? []) : p.modeller
  const uyan = (L: readonly BulucuModeli[], haric: string | null): BulucuModeli[] =>
    L.filter((m) => (c['debi'] == null || (m.d !== undefined && m.d >= Number(c['debi']))) && SORULAR.every((q) => q.id === haric || c[q.id] == null || q.f(m, p.kosullar).includes(c[q.id] ?? '')))
  const etiket = (q: SoruTanimi, v: string): string => (q.id === 'cap' ? `\u00D8${v} mm` : (q.kat === 1 ? M(`ds.kosul-${q.id}-${v}`) : M(`ds.bul-${q.id}-${v}`)) ?? v)

  const sorular: ProductFinderSoru[] = []
  const grupDisi: readonly string[] = GRUP_CIP_DISI[p.grupKod] ?? []
  for (const q of SORULAR) {
    if (grupDisi.includes(q.id) && c[q.id] == null) continue
    const sayim: Record<string, number> = {}
    for (const m of uyan(aday, q.id)) for (const v of q.f(m, p.kosullar)) sayim[v] = (sayim[v] ?? 0) + 1
    const kl = Object.keys(sayim)
    const ad = (q.kat === 1 ? M(`ds.kosul-bos-${q.id}`) : M(`ds.bul-q-${q.id}`)) ?? ''
    const son = q.id === 'montaj' ? (M('ds.bul-kurulacak') ?? '') : (M(`ds.bul-son-${q.id}`) ?? '')
    const cevap = c[q.id] ?? null
    if (kl.length >= 2 || cevap !== null) {
      const sirali = q.id === 'cap' ? kl.slice().sort((a, b) => Number(a) - Number(b)) : kl
      sorular.push({
        id: q.id,
        kat: q.kat,
        ad,
        son,
        deger: cevap,
        degerAd: cevap === null ? null : etiket(q, cevap),
        secenekler: sirali.map((v) => ({ id: v, ad: etiket(q, v), n: sayim[v] ?? 0 })),
      })
    } else if (kl.length === 1 && S.t !== undefined && q.kat === 1) {
      sorular.push({ id: q.id, kat: 1, ad, son, sabit: true, sabitAd: etiket(q, kl[0] ?? ''), secenekler: [] })
    } else if ((ALAN_ISE_YER_TUTUCU as readonly string[]).includes(q.id) && p.modeller.every((m) => q.f(m, p.kosullar).length === 0)) {
      // Veri alanı hiçbir modelde okunmuyor: çip prototipteki yerinde çizilir, seçenek ve sayım taşımaz, sonucu değiştirmez (`CIP_VERI_ALANLARI`).
      sorular.push({ id: q.id, kat: 2, ad, son, deger: null, degerAd: null, secenekler: [] })
    }
  }

  // Debi koşulu (prototip `debiUyar`: en yüksek debi ≥ q; alanı olmayan model karşılamaz): seçenekli soru değil, yalnız seçili çip ("debi ≥ 500 m³/h").
  if (c['debi'] != null) {
    const q = Number(c['debi'])
    sorular.push({ id: 'debi', kat: 2, ad: M('ds.bul-q-debi') ?? '', son: '', deger: c['debi'], degerAd: (M('ds.bul-debi-deger') ?? '{q}').split('{q}').join(q.toLocaleString(yerel)), secenekler: [] })
  }
  const secimVar = S.t !== undefined || Object.values(c).some((v) => v != null)
  const R = secimVar ? uyan(aday, null) : aday
  const turSayilari: Record<string, number> = {}
  for (const m of R) turSayilari[m.t] = (turSayilari[m.t] ?? 0) + 1

  // Süzülemeyen (yönlendiren) iş: sayı ölçülmez, "0 model" yazılmaz (n verilmez); hedef adres çözüldüyse kart bağlantıdır (URN-265, DS `href`).
  const isler = p.isler.map((i) => ({
    id: i.id,
    ad: i.ad,
    ...(i.yonlendir === undefined ? { n: isBy.get(i.id)?.length ?? 0 } : {}),
    grup: p.grupId,
    ...(M(`ds.bul-is-${i.id}-alt`) === undefined ? {} : { alt: M(`ds.bul-is-${i.id}-alt`) ?? '' }),
    foto: i.foto ?? null,
    ...(i.yonlendir?.adres === undefined ? {} : { href: i.yonlendir.adres }),
  }))
  const ihtiyaclar = [...ihtiyacBy.entries()].map(([id, L]) => ({ id, ad: M(`ds.bul-ihtiyac-${id}`) ?? id, n: L.length, ...(M(`ds.kosul-amac-${id}-alt`) === undefined ? {} : { alt: M(`ds.kosul-amac-${id}-alt`) ?? '' }) }))
  // Bu grupta hiçbir modele denk gelmeyen sorun çizilmez (prototip `.filter(x => x.L.length)`, GR-36: ticari fan 7 seçenek).
  const sorunlar = p.sorunlar
    .map((s) => ({ id: s.id, ad: s.ad, n: sorunBy.get(s.id)?.length ?? 0, ...(M(`ds.bul-sorun-${s.id}-alt`) === undefined ? {} : { alt: M(`ds.bul-sorun-${s.id}-alt`) ?? '' }) }))
    .filter((s) => s.n > 0)
  return {
    props: {
      gruplar: [{ id: p.grupId, ad: p.grupAd, n: p.grupModelSayisi }],
      isler,
      hizli: isler.filter((i) => !(HIZLI_DISI as readonly string[]).includes(i.id)),
      ihtiyaclar,
      sorunlar,
      sorular,
      sonuc: secimVar ? { n: R.length, turN: Object.keys(turSayilari).length } : null,
      adet: R.length,
      secim: S,
      ust: M(p.ustAnahtari) ?? '',
    },
    turSayilari: secimVar ? turSayilari : null,
    uyanlar: secimVar ? R.flatMap((m) => (m.sk === undefined ? [] : [m.sk])) : null,
  }
}
