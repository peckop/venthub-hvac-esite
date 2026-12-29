import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import type { KatalogAile, KatalogKategoriSss, KatalogMarka, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { markaylaBaslar, modelListeAdlari } from './marka-on-eki'
import { modelListeKodu } from './model-kodu'
import { markasizAd, modelSatirAdi } from './grup-istemci'
import { MEKAN_SERI_SIRASI, SIRA_YOK, siraNo } from '@/lib/katalog/prototip-sira'
import { seriSatiri } from '@/lib/katalog/tur-sozcukleri'
import { dilAdi, modelBaglantilari, seriKartlari, urunlerAdresi, type SeriKarti } from './icerik'
import { kasaSerisiMi } from './kasa-iliskisi'
import { turModelleriniSirala } from './model-sirasi'
import { kartDegerleri, type KartDegeri, type SutunKodu } from './kart-ozellikleri'
import { SES_ANAHTARLARI } from './ses-alani'
import { bulucuDegerleri, type BulucuDegerleri } from './tur-bulucu'
import { BELIRTILMEMIS, SUZGEC } from './tur-sayfasi-suz'

/**
 * Ürün türü sayfası içeriği (alt kategori; TR şartnamesi TR-1…TR-109, URN-220/TSR-150). SAF: DB satırlarını alır, sayfanın
 * düz (serileştirilebilir) verisini kurar; okuma `tur-sayfasi-yukle.ts`te, çizim `_bilesen/tur-govdesi.tsx`te.
 *
 * Tek sayım kaynağı: başlıktaki, seri kartındaki, fark tablosundaki ve süzgeçteki "n model" aynı listeden (`modeller`) gelir. Prototipte
 * başlık katalog toplamını (203), liste ve seri sayıları kendi veri kümesini (193) yazıyordu; fark, DB'de olup prototip verisinde
 * olmayan 19. seridir (AVenS QE-B Kasa, 10 model; 21 Aralık sorgusu). Burada ikisi de DB'den, aynı satırlardan.
 */

/** Modelin teknik alanlarından süzgeç ve sıralama değerleri; kart sütunlarındaki anahtarlarla (`kart-ozellikleri.ts`) aynı ailedendir. */
const TEKNIK = {
  motor: ['motor_type'],
  cap: ['diameter_mm'],
  koruma: ['ip_rating'],
  debi: ['max_delivery_m3h', 'nominal_delivery_m3h'],
  basinc: ['max_static_pressure_pa', 'nominal_static_pressure_pa', 'max_pressure_pa'],
  ses: SES_ANAHTARLARI,
} as const satisfies Record<string, readonly string[]>

function teknikNesnesi(teknik: Json): Record<string, Json | undefined> | null {
  return teknik !== null && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : null
}

/** İlk dolu sayı (anahtar önceliğiyle). Sayı olmayan ya da sonlu olmayan değer yok sayılır. */
export function teknikSayi(teknik: Json, anahtarlar: readonly string[]): number | null {
  const t = teknikNesnesi(teknik)
  if (t === null) return null
  for (const a of anahtarlar) {
    const v = t[a]
    if (typeof v === 'number' && Number.isFinite(v)) return v
  }
  return null
}

function teknikMetni(teknik: Json, anahtarlar: readonly string[]): string | null {
  const t = teknikNesnesi(teknik)
  if (t === null) return null
  for (const a of anahtarlar) {
    const v = t[a]
    if (typeof v === 'string' && v.trim() !== '') return v.trim()
  }
  return null
}

/** Galeri satırı: model fotoğrafı seçimi için gereken iki alan. */
type Galeri = Pick<KatalogModelGorsel, 'foto_turu' | 'yol'>

const dolu = (yol: string | null | undefined): yol is string => typeof yol === 'string' && yol.trim() !== ''

/** Dosya adı (uzantısız, küçük harf): `https://.../VRT-30134.webp` -> `vrt-30134`. */
function dosyaAdi(yol: string): string {
  const son = yol.trim().split(/[?#]/)[0]?.split('/').pop() ?? ''
  const nokta = son.lastIndexOf('.')
  return (nokta > 0 ? son.slice(0, nokta) : son).toLowerCase()
}

/**
 * Model kartı/satırı fotoğrafı (TR-78, TR-91). Sıra: modelin kendi fotoğrafı (`foto_turu = model`), SKU adlı seri fotoğrafı (aktarım modele
 * özel fotoğrafı `seri` yazar ve dosyayı SKU ile adlandırır; prototip bunu modelin fotoğrafı sayar), serinin başka fotoğrafı ya da
 * kapağı ("Seri görseli" etiketli). Hiçbiri yoksa boş: kart kayıtlı kararla boş fotoğraf alanı çizer.
 */
export function modelFotosu(
  sku: string,
  galeri: readonly Galeri[],
  seriYollari: readonly string[],
  seriKapagi: string | null,
): { gorseller: string[]; seriGorseli: boolean } {
  const kendi = galeri.find((g) => g.foto_turu === 'model' && dolu(g.yol))
  if (kendi !== undefined) return { gorseller: [kendi.yol.trim()], seriGorseli: false }
  const skuAdli = seriYollari.find((y) => dosyaAdi(y) === sku.toLowerCase())
  if (skuAdli !== undefined) return { gorseller: [skuAdli.trim()], seriGorseli: false }
  const seri = seriYollari.find(dolu) ?? (dolu(seriKapagi) ? seriKapagi.trim() : undefined)
  return seri === undefined ? { gorseller: [], seriGorseli: false } : { gorseller: [seri.trim()], seriGorseli: true }
}

/** Liste ve kart satırı (DS `ModelListUrun` ve `ProductCardUrun` ortak alanları). */
export interface TurModeli {
  sku: string
  ad: string
  href?: string
  marka?: string
  kod?: string
  motor?: string
  /** Seri adı (kısa ad varsa o). */
  seri: string
  seriHref?: string
  /** İki dilin adı ve adresi: "Teklif listesine ekle" kabuğun liste deposuna iki dilde yazar (dil değişince liste çevrilir). */
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  /** Liste sütunları, `TurSayfasi.sutunlar` sırasıyla; değeri olmayan sütun `{ v: null }`. */
  degerler: Array<{ v: string | null; birim?: string }>
  /** Kart satırları (yalnız değeri olan sütunlar). */
  kartDegerleri: KartDegeri[]
  gorseller: string[]
  seriGorseli?: boolean
  suz: Record<string, string | number>
  /** "Seçiminiz" paneli değerleri (motor, çap, ses, kontrol…; `tur-bulucu.ts`). */
  bul: BulucuDegerleri
  /** Varsayılan sıralama anahtarı (debi). */
  debi: number | null
  /** Fark tablosu ve kapak özeti için sayısal ölçüler. */
  olcu: { debi: number | null; basinc: number | null; ses: number | null; cap: number | null }
  seriSlug: string
}

export interface TurSerisi extends SeriKarti {
  /** Bu seri kartında listelenen model sayısı (sayfadaki liste ile aynı kaynak). */
  modelSayisi: number
  /** Tür sayfasındaki sıra (KTL-225 `tur_sira`; 0 = sıra verilmemiş, sonda). Üst aile kartının sırasını üyelerinin en küçüğü belirler (URN-339). */
  turSira?: number
  /** Serinin kendi sırası (`katalog_aile.sira`): üst aile kartı içindeki üye sırası. */
  sira?: number
  /** Okuma sırası (`kategoriSerileri`: `tur_sira` > 0 önce, 0 sonda; prototip `d.aile` sırası). Telefon kartları bu sırayla dizilir (`turKartlari`). */
  giris?: number
  /** Telefon kartının adı (prototip `konumAd`): marka + KISA ad (kısa ad yoksa tam ad); ad markayla başlıyorsa marka ikinci kez yazılmaz. */
  konumAd?: string
}

export interface TurFarkSatiri {
  /** Sözlük anahtarı (etiket); sayfa çizerken çözer. */
  tur: 'seri' | 'model' | 'debi' | 'basinc' | 'ses' | 'cap'
  degerler: string[]
}

/**
 * Seri kartı ve fark tablosu sütunu (TR-52/53, TR-63; prototip `SG`): aynı üst ailenin (Punto, Vario: `katalog_ust_aile`) bu türdeki ikiden çok
 * serisi TEK kartta toplanır (ad marka + üst aile, bağlantı üst aile sayfası, model sayısı toplamı, "n ürün" çipi); üst ailesi olmayan ya da
 * türde tek serisi olan seri kendi kartıdır (bağlantı seri sayfası). Seri süzgeci ve başlıktaki ürün sayısı seri düzeyinde kalır.
 */
export interface TurSeriGrubu {
  /** Üst aile kimliği (toplu kart) ya da seri adresi parçası (tek seri); React anahtarı ve kart kimliği. */
  anahtar: string
  /** Kartın adı: toplu kartta "Vortice Punto", tek seride serinin adı. */
  ad: string
  /** Fark tablosu sütun başlığı: toplu kartta üst aile adı ("Punto"), tek seride serinin kısa adı. */
  kisaAd: string
  href?: string
  foto?: string
  /** Gruptaki serilerin model sayıları toplamı. */
  modelSayisi: number
  /** Gruptaki seri sayısı (tek seri 1; "n ürün" çipi yalnız 1'den çokken çizilir, "Ürünler" satırı bu sayıdır). */
  seriSayisi: number
  /** Gruptaki serilerin adres parçaları (`TurModeli.seriSlug`). */
  seriSluglari: string[]
}

/** Üst aile satırından kart için gereken alanlar (`KatalogUstAile`); marka adı çağıranda çözülür. */
export interface TurUstAilesi {
  ad: string
  marka?: string
  slug_tr: string | null
  slug_en: string | null
}

export interface TurSayfasi {
  ad: string
  adres: string
  /** Başlık, süzgeç sayacı ve seri sayılarının tek kaynağı. */
  modelSayisi: number
  seriler: TurSerisi[]
  /** Seri kartları ve fark tablosu sütunları: üst aile toplulaştırması uygulanmış hâli (TR-52/53). */
  seriGruplari: TurSeriGrubu[]
  modeller: TurModeli[]
  /** Liste sütun kodları (`kol.<kod>`). */
  sutunlar: readonly SutunKodu[]
  fark: { kolonlar: Array<{ kisa: string; tam: string; href?: string }>; satirlar: TurFarkSatiri[] } | null
  /** Telefon kapağının özet hücreleri (değer yazısı hazır; etiket çizen tarafta sözlükten). */
  ozet: { cap: string | null; debi: string | null; basinc: string | null; motor: string | null }
  kapakFoto: string | null
  sss: Array<{ soru: string; cevap: string }>
  /**
   * URN-317 (prototip `UrunTuru.dc.html:87-98`): iş kimliği → bu türde o işe uyan model SKU'ları. Yalnız bu türü hedefleyen işler yazılır; adreste (`?b=is.<iş>`) başka
   * bir iş varsa sayfa yalnız teknik tercihleri süzer (iş bu türde yok sayılır). Alan yoksa iş süzmesi yoktur.
   */
  isSkular?: Record<string, string[]>
}

const yerelKodu = (dil: Dil): string => (dil === 'tr' ? 'tr-TR' : 'en-GB')

function sayiYazisi(n: number, dil: Dil): string {
  return new Intl.NumberFormat(yerelKodu(dil), { maximumFractionDigits: 1 }).format(n)
}

/** "65–335" ya da tek değer; sayı yoksa "–" (prototip `rg2`, boş değer çizgi). */
export function aralikYazisi(degerler: readonly number[], dil: Dil): string {
  if (degerler.length === 0) return '–'
  const alt = Math.min(...degerler)
  const ust = Math.max(...degerler)
  return alt === ust ? sayiYazisi(alt, dil) : `${sayiYazisi(alt, dil)}–${sayiYazisi(ust, dil)}`
}

/** Model satırı (SAF). `markaAdi` modelin serisinin markası; yoksa alan yazılmaz. */
export function turModeli(
  model: KatalogModelOzet,
  seri: { slug: string; ad: string; href?: string; kod?: string },
  sutunlar: readonly SutunKodu[],
  dil: Dil,
  markaAdi: string | undefined,
  foto: { gorseller: string[]; seriGorseli: boolean },
): TurModeli | null {
  const ad = dilAdi(model.ad_tr, model.ad_en, dil)
  if (ad === null) return null
  const href = modelBaglantilari([model], dil)[0]?.href
  const degerler = kartDegerleri(model.teknik, sutunlar, dil)
  const motor = teknikMetni(model.teknik, TEKNIK.motor)
  const cap = teknikSayi(model.teknik, TEKNIK.cap)
  const koruma = teknikMetni(model.teknik, TEKNIK.koruma)
  const suz: Record<string, string | number> = { [SUZGEC.seri]: seri.slug }
  if (markaAdi !== undefined) suz[SUZGEC.marka] = markaAdi
  if (motor !== null) suz[SUZGEC.motor] = motor
  if (cap !== null) suz[SUZGEC.cap] = cap
  if (koruma !== null) suz[SUZGEC.koruma] = koruma
  const satirAdi = modelSatirAdi(ad, markaAdi) // prototip tür listesi satırı markasız (katalog.js:423 r[0])
  const satir: TurModeli = {
    sku: model.sku,
    ad: satirAdi,
    // Seri satırı yalnız kısa seri adı (URN-426, OPS 29 Aralık: prototip "kod · akım türü · kısa seri adı", tür eki yok; URN-403 hükmü geri alındı): marka ayrı alanda, seri adına girmez.
    seri: seriSatiri({ seriAdi: seri.ad, urunAdi: satirAdi, markaAdi, markaAyri: true, dil }) ?? seri.ad,
    adlar: modelListeAdlari(model, markaAdi, seri.kod ?? ''),
    adresler: { tr: modelBaglantilari([model], 'tr')[0]?.href ?? null, en: modelBaglantilari([model], 'en')[0]?.href ?? null },
    degerler: sutunlar.map((k) => {
      const d = degerler.find((x) => x.k === k)
      return d === undefined ? { v: null } : d.birim === undefined ? { v: d.v } : { v: d.v, birim: d.birim }
    }),
    kartDegerleri: degerler,
    gorseller: foto.gorseller,
    suz,
    bul: bulucuDegerleri(model.teknik),
    debi: teknikSayi(model.teknik, TEKNIK.debi),
    olcu: { debi: teknikSayi(model.teknik, TEKNIK.debi), basinc: teknikSayi(model.teknik, TEKNIK.basinc), ses: teknikSayi(model.teknik, TEKNIK.ses), cap },
    seriSlug: seri.slug,
  }
  if (href !== undefined) satir.href = href
  if (markaAdi !== undefined) satir.marka = markaAdi
  // URN-426 (3): prototip satırın kodu stok kodudur (katalog.js modeller `kod: r[1]`); model kodu boşken (canlıda hepsi) stok kodu yazılır.
  satir.kod = modelListeKodu(model)
  if (motor !== null) satir.motor = motor
  if (seri.href !== undefined) satir.seriHref = seri.href
  if (foto.seriGorseli) satir.seriGorseli = true
  return satir
}

/**
 * Varsayılan sıra (prototip `katalog.js` `modeller()`, Recep 10-27; URN-417): sütun değeri çok olan model önce, eksik değerliler sona; eşitlikte serinin prototip
 * (mekân) sırası (`seriKodlari`: seri adres parçası -> seri kodu; listede olmayan seri sonda, ilk görüldüğü sırada), sonra girdinin kendi sırası. Girdinin seri içi
 * sırası seri sayfasıyla aynıdır (yükleyici `seriModelSirala` ile verir); SKU eşitlik bozucusu YOK. Arama ve marka sayfası aynı kuralı `model-sirasi.ts`ten alır.
 * Kullanıcı bir sütunu sıralayınca bu sıra yerini ona bırakır (DS liste).
 */
export function turSirala(modeller: readonly TurModeli[], seriKodlari: ReadonlyMap<string, string> = new Map()): TurModeli[] {
  return turModelleriniSirala(modeller, (m) => ({ seri: m.seriSlug, kod: seriKodlari.get(m.seriSlug), dolu: m.degerler.filter((d) => d.v !== null).length }))
}

/** DS `FiltreGrubu` ile aynı biçim (`n` DS'de listeden yeniden sayılır; burada sabit sayı yazılmaz). */
export interface TurSuzgecGrubu {
  id: string
  baslik: string
  secenekler: Array<{ deger: string | number; ad: string; n: number }>
}

export interface SuzgecEtiketleri {
  seri: string
  marka: string
  motor: string
  cap: string
  koruma: string
  belirtilmemis: string
}

/**
 * Süzgeç grupları (prototip `turSuzgec`): Ürün (seri), Marka, Motor, Kanal çapı, Koruma sınıfı. Seçeneği 2'den az olan grup çizilmez.
 * Çap sayıdır: en çok modeli olan 10 değer, değere göre sıralı (boş değer seçeneği yok). Metin gruplarında değeri olmayan modeller
 * "Belirtilmedi" seçeneğine düşer (prototip OPS dış göz 27: sayılar toplamda tutar). Serbest metin 8'den çok seçenekliyse grup yok.
 */
export function suzgecGruplari(
  modeller: readonly TurModeli[],
  seriler: ReadonlyArray<{ slug: string; ad: string }>,
  etiket: SuzgecEtiketleri,
): TurSuzgecGrubu[] {
  const say = (grup: string): Map<string | number, number> => {
    const harita = new Map<string | number, number>()
    for (const m of modeller) {
      const v = m.suz[grup]
      if (v === undefined || v === '') continue
      harita.set(v, (harita.get(v) ?? 0) + 1)
    }
    return harita
  }
  const metinGrubu = (id: string, baslik: string): TurSuzgecGrubu => {
    const harita = say(id)
    let secenekler = [...harita.entries()]
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'tr'))
      .map(([deger, n]) => ({ deger, ad: String(deger), n }))
    if (secenekler.length > 8) secenekler = []
    const bos = modeller.length - secenekler.reduce((t, o) => t + o.n, 0)
    if (secenekler.length > 1 && bos > 0) secenekler.push({ deger: BELIRTILMEMIS, ad: etiket.belirtilmemis, n: bos })
    return { id, baslik, secenekler }
  }
  const seriSayilari = say(SUZGEC.seri)
  const seriGrubu: TurSuzgecGrubu = {
    id: SUZGEC.seri,
    baslik: etiket.seri,
    // Sıra prototip `KT.secenek(modeller, 'seri')`: süzgeç değerine (seri adres parçası) göre `localeCompare(…, 'tr')`, görünen ada ya da model sayısına göre değil
    // (Banyo fanları: Ariett, K, Notus, Punto…; URN-410 ölçümü: site model sayısı sırasıyla çiziyordu).
    secenekler: seriler
      .map((s) => ({ deger: s.slug, ad: s.ad, n: seriSayilari.get(s.slug) ?? 0 }))
      .filter((o) => o.n > 0)
      .sort((a, b) => a.deger.localeCompare(b.deger, 'tr')),
  }
  const capHarita = say(SUZGEC.cap)
  const capGrubu: TurSuzgecGrubu = {
    id: SUZGEC.cap,
    baslik: etiket.cap,
    secenekler: [...capHarita.entries()]
      .sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))
      .slice(0, 10)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([deger, n]) => ({ deger, ad: String(deger), n })),
  }
  return [seriGrubu, metinGrubu(SUZGEC.marka, etiket.marka), metinGrubu(SUZGEC.motor, etiket.motor), capGrubu, metinGrubu(SUZGEC.koruma, etiket.koruma)].filter(
    (g) => g.secenekler.length > 1,
  )
}

/**
 * Üst aile toplulaştırması (TR-52/53). `ustAileOf`: seri adres parçası → üst aile kimliği; `ustAileler`: kimlik → okunan üst aile. Bu türde ikiden çok
 * serisi olan ve adı dolu üst aile tek gruptur (marka adı başa gelir, üst ailenin adı markayla başlıyorsa tekrarlanmaz); öteki seriler kendi
 * grubudur. Sıra: grubun model sayısı toplamı çoktan aza (prototip `SG.sort`), eşitlikte grubun `tur_sira`sı, sonra `seriler` içindeki sıra. Üst aile okunamadıysa (`ustAileler`te yok) seri tek başınadır.
 */
export function turSeriGruplari(
  seriler: readonly TurSerisi[],
  ustAileOf: ReadonlyMap<string, string>,
  ustAileler: ReadonlyMap<string, TurUstAilesi>,
  dil: Dil,
): TurSeriGrubu[] {
  const ustUye = new Map<string, TurSerisi[]>()
  for (const s of seriler) {
    const ustId = ustAileOf.get(s.slug)
    if (ustId === undefined || (ustAileler.get(ustId)?.ad.trim() ?? '') === '') continue
    ustUye.set(ustId, [...(ustUye.get(ustId) ?? []), s])
  }
  const gruplar: TurSeriGrubu[] = []
  /** Grubun `tur_sira` değeri (üyelerin en küçüğü, sırasız üye sayılmaz): grup toplamı eşitken ikincil anahtar. */
  const grupSirasi = new Map<string, number>()
  const goruldu = new Set<string>()
  for (const s of seriler) {
    const ustId = ustAileOf.get(s.slug)
    const uyeler = ustId === undefined ? undefined : ustUye.get(ustId)
    const ust = ustId === undefined ? undefined : ustAileler.get(ustId)
    if (ustId !== undefined && uyeler !== undefined && uyeler.length > 1 && ust !== undefined) {
      if (goruldu.has(ustId)) continue
      goruldu.add(ustId)
      // Kart içindeki üye sırası serinin kendi `sira` değeridir; kartın tür sayfasındaki yeri en altta toplam model sayısına göre belirlenir.
      grupSirasi.set(ustId, Math.min(...uyeler.map((u) => turSiraAnahtari(u.turSira))))
      const uyeSirali = [...uyeler].sort((a, b) => (a.sira ?? 0) - (b.sira ?? 0))
      const ustAd = ust.ad.trim()
      const marka = ust.marka?.trim() ?? ''
      const grup: TurSeriGrubu = {
        anahtar: ustId,
        ad: marka === '' ? ustAd : `${marka} ${markasizAd(ustAd, marka)}`,
        kisaAd: ustAd,
        modelSayisi: uyeSirali.reduce((t, u) => t + u.modelSayisi, 0),
        seriSayisi: uyeSirali.length,
        seriSluglari: uyeSirali.map((u) => u.slug),
      }
      const href = urunlerAdresi(dil, dil === 'tr' ? ust.slug_tr : ust.slug_en, ['aileSayfa'])
      if (href !== undefined) grup.href = href
      const foto = uyeSirali.find((u) => u.foto !== undefined)?.foto
      if (foto !== undefined) grup.foto = foto
      gruplar.push(grup)
      continue
    }
    const grup: TurSeriGrubu = { anahtar: s.slug, ad: s.ad, kisaAd: s.kisaAd ?? s.ad, modelSayisi: s.modelSayisi, seriSayisi: 1, seriSluglari: [s.slug] }
    if (s.href !== undefined) grup.href = s.href
    if (s.foto !== undefined) grup.foto = s.foto
    grupSirasi.set(s.slug, turSiraAnahtari(s.turSira))
    gruplar.push(grup)
  }
  // Prototip `SG.sort((a,b)=>b.n-a.n)` (UrunTuru.dc.html:139-142): kartın değeri üyelerinin model sayısı TOPLAMIdır, çoktan aza; eşitlikte
  // `tur_sira` (küçük önce, sırasızlar sonda), sonra giriş sırası (`Array.prototype.sort` kararlıdır).
  return gruplar.sort((a, b) => b.modelSayisi - a.modelSayisi || turSiraKarsilastir(grupSirasi.get(a.anahtar), grupSirasi.get(b.anahtar)))
}

/** Grup başına fark tablosu (TR-60…TR-68): ürün (seri) sayısı, model, debi, basınç, ses, çap aralıkları. Tek grup varsa tablo yok. */
export function farkTablosu(gruplar: readonly TurSeriGrubu[], modeller: readonly TurModeli[], dil: Dil): TurSayfasi['fark'] {
  if (gruplar.length < 2) return null
  const sayilar = (g: TurSeriGrubu, olcu: keyof TurModeli['olcu']): number[] =>
    modeller.flatMap((m) => {
      if (!g.seriSluglari.includes(m.seriSlug)) return []
      const n = m.olcu[olcu]
      return n === null ? [] : [n]
    })
  const satir = (tur: 'debi' | 'basinc' | 'ses' | 'cap'): TurFarkSatiri => ({ tur, degerler: gruplar.map((g) => aralikYazisi(sayilar(g, tur), dil)) })
  return {
    kolonlar: gruplar.map((g) => ({ kisa: g.kisaAd, tam: g.ad, ...(g.href === undefined ? {} : { href: g.href }) })),
    satirlar: [
      { tur: 'seri', degerler: gruplar.map((g) => String(g.seriSayisi)) },
      { tur: 'model', degerler: gruplar.map((g) => String(g.modelSayisi)) },
      satir('debi'),
      satir('basinc'),
      satir('ses'),
      satir('cap'),
    ],
  }
}

/** Telefon kapağı özeti (prototip `ozet`): çap Ø, debi, basınç aralıkları, motor tipleri. Değeri olmayan hücre `null` (çizilmez). */
export function turOzeti(modeller: readonly TurModeli[], dil: Dil): TurSayfasi['ozet'] {
  const aralik = (olcu: keyof TurModeli['olcu'], onek = ''): string | null => {
    const v = modeller.flatMap((m) => {
      const n = m.olcu[olcu]
      return n === null ? [] : [n]
    })
    return v.length === 0 ? null : `${onek}${aralikYazisi(v, dil)}`
  }
  const motorlar = [...new Set(modeller.flatMap((m) => (m.motor === undefined ? [] : [m.motor])))].sort((a, b) => a.localeCompare(b, 'tr'))
  return { cap: aralik('cap', 'Ø'), debi: aralik('debi'), basinc: aralik('basinc'), motor: motorlar.length === 0 ? null : motorlar.join(' · ') }
}

/** SSS satırları (kategori SSS tablosu): bu dilde soru ve cevabı dolu olan satır; cevabı olmayan soru çizilmez (DS FAQ K7). */
export function turSss(satirlar: readonly KatalogKategoriSss[], dil: Dil): Array<{ soru: string; cevap: string }> {
  return [...satirlar]
    .sort((a, b) => a.sira - b.sira)
    .flatMap((s) => {
      const soru = dilAdi(s.soru_tr, s.soru_en, dil)
      const cevap = dilAdi(s.cevap_tr, s.cevap_en, dil)
      return soru === null || cevap === null ? [] : [{ soru, cevap }]
    })
}

/** `tur_sira` anahtarı: 0, boş ya da geçersiz (sıra verilmemiş) sonda. */
const turSiraAnahtari = (n: number | undefined): number => (n !== undefined && n > 0 ? n : Number.POSITIVE_INFINITY)

/** İki `tur_sira` değerinin karşılaştırması (küçük önce, 0/boş sonda; ikisi de sırasızsa eşit). */
function turSiraKarsilastir(a: number | undefined, b: number | undefined): number {
  const x = turSiraAnahtari(a)
  const y = turSiraAnahtari(b)
  return x === y ? 0 : x < y ? -1 : 1
}

/**
 * Seri kartları: modeli bu dilde listelenen seriler. Birincil sıra model sayısı çoktan aza (prototip `UrunTuru.dc.html:139-142`
 * `SG.sort((a,b)=>b.n-a.n)`; üst aile kartı için toplam `turSeriGruplari`da yeniden sıralanır); eşitlikte `tur_sira` (KTL-225: > 0 önce, 0 sonda),
 * sonra prototip sırası (`prototip-sira.json` mekanSeriSirasi), listede olmayan seri sonda ada göre, son olarak giriş sırası.
 */
export function turSerileri(aileler: readonly KatalogAile[], sayilar: ReadonlyMap<string, number>, dil: Dil, markalar: readonly KatalogMarka[] = []): TurSerisi[] {
  const sirali: { s: TurSerisi; kod: string }[] = []
  let giris = 0
  for (const aile of aileler) {
    // Kasa serisi kart olarak çizilmez (prototip `kart:false`, katalog.js:127); modelleri `modeller` listesinde ve sayılarda kalır.
    if (kasaSerisiMi(aile.kod)) continue
    const n = sayilar.get(aile.id) ?? 0
    const kart = seriKartlari([aile], dil, sayilar)[0]
    if (kart !== undefined && n > 0) {
      const turSira = 'tur_sira' in aile && typeof aile.tur_sira === 'number' ? aile.tur_sira : 0
      const konumAd = seriKonumAdi(kart.kisaAd ?? kart.ad, markaAdi(markalar, aile.marka_id))
      sirali.push({ s: { ...kart, modelSayisi: n, turSira, sira: aile.sira, giris: giris++, konumAd }, kod: aile.kod })
    }
  }
  return sirali
    .map((x, i) => ({ ...x, i, yer: siraNo(MEKAN_SERI_SIRASI, x.kod) }))
    .sort(
      (p, q) =>
        q.s.modelSayisi - p.s.modelSayisi ||
        turSiraKarsilastir(p.s.turSira, q.s.turSira) ||
        p.yer - q.yer ||
        (p.yer === SIRA_YOK ? p.s.ad.localeCompare(q.s.ad, dil) : 0) ||
        p.i - q.i,
    )
    .map((x) => x.s)
}

/** Marka adı: marka satırı kırpılmış ad; yoksa `undefined`. */
export function markaAdi(markalar: readonly KatalogMarka[], markaId: string | null): string | undefined {
  if (markaId === null) return undefined // KTL-391: markasız seri
  const ad = markalar.find((m) => m.id === markaId)?.ad.trim()
  return ad === undefined || ad === '' ? undefined : ad
}

/**
 * Seri kartının konum adı (prototip `katalog.js:125` `konumAd = markaOn(marka, kısa) + kısa`): marka ön eki yalnız ad markayla BAŞLAMIYORSA eklenir ("SEAT SEAT" olmaz),
 * tür adı eklenmez (kısa ad zaten "Punto Evo / Flexo"; tam ad "… Banyo Fanları" kartta yazılmaz). Marka bilinmiyorsa ad aynen.
 */
export function seriKonumAdi(ad: string, marka: string | undefined): string {
  return marka === undefined || markaylaBaslar(ad, marka) ? ad : `${marka} ${ad}`
}

/**
 * Tür sayfasının seri kartları, TEK işlev (iki genişlik de buradan; prototip `UrunTuru.dc.html`):
 * - masaüstü (satır 138-143): üst aile toplulaştırması ve model sayısı toplamı çoktan aza (`turSeriGruplari` çıktısı aynen);
 * - telefon (satır 125-128): toplulaştırma yok, her seri AYRI kart, sıra veri sırası (`d.aile` = `tur_sira` küçük önce, sırasızlar sonda, eşitte okuma sırası `giris`; model sayısına göre DEĞİL), ad `konumAd`.
 */
export function turKartlari(veri: { seriler: readonly TurSerisi[]; seriGruplari: readonly TurSeriGrubu[] }, mobil: boolean): TurSeriGrubu[] {
  if (!mobil) return [...veri.seriGruplari]
  return veri.seriler
    .map((s, i) => ({ s, i }))
    .sort((a, b) => turSiraKarsilastir(a.s.turSira, b.s.turSira) || (a.s.giris ?? a.i) - (b.s.giris ?? b.i) || a.i - b.i)
    .map(({ s }) => {
      const kart: TurSeriGrubu = { anahtar: s.slug, ad: s.konumAd ?? s.ad, kisaAd: s.kisaAd ?? s.ad, modelSayisi: s.modelSayisi, seriSayisi: 1, seriSluglari: [s.slug] }
      if (s.href !== undefined) kart.href = s.href
      if (s.foto !== undefined) kart.foto = s.foto
      return kart
    })
}
