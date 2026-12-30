/**
 * Tarayıcıda tutulan teklif listesi (STS-40). Prototipteki `vh-liste` satırı `{sku, adet}`dir; burada ürün adı iki dilde
 * ve fotoğraf da yazılır, çünkü panel ürünü her sayfada gösterir ve dil değişince ad eski dilde kalmaz.
 * Gönderme yoktur (ayrı parça); bu modül ağa çıkmaz, fiyat tutmaz (quote-standard Q3/R5).
 */
import type { Dil } from '@/lib/dil'

import { depoHucresi, tarayiciDepolamasi, type Depolama } from './tarayici-deposu'

export const LISTE_ANAHTARI = 'vh-liste'
export const SAKLAMA_ANAHTARI = 'vh-sakla'
/** Proje klasörleri (TL-18/19, prototip Ada 10-27): `vh-projeler` = [{id, ad}], `vh-proje-aktif` = açık projenin kimliği ('' genel liste), proje listesi `vh-liste:<id>`. */
export const PROJELER_ANAHTARI = 'vh-projeler'
export const PROJE_AKTIF_ANAHTARI = 'vh-proje-aktif'
export interface Proje {
  id: string
  ad: string
}
/**
 * Bir kalemin yazılabilecek en büyük adedi: `satis-talep-guest` ucunun sınırıyla aynı (999; OPS kararı, uç değişmez; prototipte üst sınır yoktur,
 * yalnız `Math.max(1, n)`). YAZMA yolları bu sınıra kırpar.
 */
export const EN_COK_ADET = 999
/**
 * Eskiden (sınır 9999 iken) kaydedilmiş ya da paylaşım adresinden gelen adetler OKUNURKEN bu sınıra kadar KORUNUR: sessizce 999'a kesilmez,
 * `adetSiniriAsildi` ile görünür kılınır ve kullanıcı düşürene dek talep gitmez.
 */
export const ESKI_EN_COK_ADET = 9999

/** Adedi 999'u aşan (eski kayıt ya da paylaşım adresi) kalem var mı: form ve panel bunu görünür söyler, talep gönderilmez. */
export function adetSiniriAsildi(kalemler: readonly { adet: number }[]): boolean {
  return kalemler.some((kalem) => kalem.adet > EN_COK_ADET)
}

const okunanAdet = (adet: unknown): number =>
  typeof adet === 'number' && Number.isFinite(adet) ? Math.min(ESKI_EN_COK_ADET, Math.max(1, Math.floor(adet))) : 1

/**
 * İki adedin toplamı. Mevcut adet zaten 999'u aşıyorsa (eski kayıt) toplama onu ASLA düşürmez (5000 + 1 → 5001; üst sınır 9999); aksi hâlde
 * yazma sınırı (999) geçerlidir. Adet düşürmek yalnız `adetYaz` ile kullanıcının açık eylemidir.
 */
const adetTopla = (mevcut: number, ek: number): number => (mevcut > EN_COK_ADET ? Math.min(ESKI_EN_COK_ADET, Math.max(mevcut, mevcut + ek)) : Math.min(EN_COK_ADET, Math.max(1, Math.floor(mevcut + ek))))

export interface UrunAdlari {
  tr: string | null
  en: string | null
}

export interface ListeUrunu {
  sku: string
  adlar: UrunAdlari
  /** Ürün sayfasının yolu, her dilde. */
  adresler?: UrunAdlari
  foto?: string
}

/** Toplu eklemenin satırı: ürün bilgisi ve eklenecek adet. */
export type TopluOge = ListeUrunu & { adet: number }

/** `uzerineYaz` sonucu: ürün başına "eklendi" (listede yoktu) ya da "güncellendi" (adet üzerine yazıldı); ya da hata ve HİÇBİR satır yazılmaz. */
export interface UzerineSatir {
  sku: string
  sonuc: 'eklendi' | 'guncellendi'
  adet: number
}
export type UzerineHata = 'bos' | 'gecersiz' | 'adet-siniri' | 'tekrar' | 'depo-kapali'
export type UzerineSonuc = { tamam: true; satirlar: UzerineSatir[] } | { tamam: false; hata: UzerineHata; sku?: string }

export interface ListeKalemi {
  sku: string
  adet: number
  ad_tr: string | null
  ad_en: string | null
  adres_tr?: string
  adres_en?: string
  foto?: string
}

/** Yalnız site içi yol (`/…`): depodaki metin güvenilmez girdidir, başka siteye ya da şemaya götürmez. */
const siteIciYol = (deger: unknown): string | undefined =>
  typeof deger === 'string' && /^\/(?![\\/])/.test(deger) && !/[\u0000-\u001f]/.test(deger) ? deger : undefined

/**
 * Fotoğraf adresi de güvenilmez girdidir (`<img src>`'ye gider): site içi yol ya da https; `javascript:`, `data:`, `http:`,
 * protokol-göreli (`//`) ve denetim karakteri taşıyan değer atılır (katalog görselleri `son-gezilen.ts` ile aynı kuralı izler).
 */
const fotoAlani = (deger: unknown): { foto?: string } =>
  typeof deger === 'string' && (siteIciYol(deger) !== undefined || deger.startsWith('https://')) && !/[\u0000-\u001f]/.test(deger) ? { foto: deger } : {}

/** O dilin adresi; yoksa ürün yine açılabilsin diye diğer dilinki. */
export function kalemAdresi(kalem: Pick<ListeKalemi, 'adres_tr' | 'adres_en'>, dil: Dil): string | undefined {
  return dil === 'en' ? (kalem.adres_en ?? kalem.adres_tr) : (kalem.adres_tr ?? kalem.adres_en)
}

const adresAlanlari = (tr: unknown, en: unknown) => {
  const adres_tr = siteIciYol(tr)
  const adres_en = siteIciYol(en)
  return { ...(adres_tr ? { adres_tr } : {}), ...(adres_en ? { adres_en } : {}) }
}

/** O dilde ad yoksa diğer dilin adı ödünç alınmaz (kural 7): ürün kodu yazılır. */
export function kalemAdi(kalem: Pick<ListeKalemi, 'sku' | 'ad_tr' | 'ad_en'>, dil: Dil): string {
  return (dil === 'en' ? kalem.ad_en : kalem.ad_tr) ?? kalem.sku
}

const metinYaDaNull = (deger: unknown): string | null => (typeof deger === 'string' && deger.trim() ? deger : null)

const adetKirp = (adet: unknown): number =>
  typeof adet === 'number' && Number.isFinite(adet) ? Math.min(EN_COK_ADET, Math.max(1, Math.floor(adet))) : 1

/** Depodaki metin güvenilmez girdidir: biçimi bozuk satır atılır, tekrarlanan kod bir kez sayılır. */
function coz(ham: string | null): ListeKalemi[] {
  if (!ham) return []
  let veri: unknown
  try {
    veri = JSON.parse(ham)
  } catch {
    return []
  }
  if (!Array.isArray(veri)) return []
  const kalemler = new Map<string, ListeKalemi>()
  for (const satir of veri as unknown[]) {
    if (typeof satir !== 'object' || satir === null) continue
    const { sku, adet, ad_tr, ad_en, adres_tr, adres_en, foto } = satir as Record<string, unknown>
    if (typeof sku !== 'string' || !sku || kalemler.has(sku)) continue
    kalemler.set(sku, {
      sku,
      adet: okunanAdet(adet),
      ad_tr: metinYaDaNull(ad_tr),
      ad_en: metinYaDaNull(ad_en),
      ...adresAlanlari(adres_tr, adres_en),
      ...fotoAlani(foto),
    })
  }
  return [...kalemler.values()]
}

function projeleriCoz(ham: string | null): Proje[] {
  if (!ham) return []
  try {
    const veri: unknown = JSON.parse(ham)
    if (!Array.isArray(veri)) return []
    return veri.flatMap((p: unknown): Proje[] => {
      if (typeof p !== 'object' || p === null) return []
      const { id, ad } = p as Record<string, unknown>
      return typeof id === 'string' && id !== '' && typeof ad === 'string' && ad.trim() !== '' ? [{ id, ad: ad.trim() }] : []
    })
  } catch {
    return []
  }
}

/** Satıra `eklenecek` adet ekler (satır yoksa yeni kurar); kart bir dilde ad ya da yol vermediyse kayıtlı olan silinmez. */
function kalemKur(urun: ListeUrunu, var_: ListeKalemi | undefined, eklenecek: number): ListeKalemi {
  return {
    sku: urun.sku,
    adet: adetTopla(var_?.adet ?? 0, eklenecek),
    ad_tr: urun.adlar.tr ?? var_?.ad_tr ?? null,
    ad_en: urun.adlar.en ?? var_?.ad_en ?? null,
    ...adresAlanlari(urun.adresler?.tr ?? var_?.adres_tr, urun.adresler?.en ?? var_?.adres_en),
    ...(urun.foto ?? var_?.foto ? { foto: urun.foto ?? var_?.foto } : {}),
  }
}

export function listeDeposu(depolama: () => Depolama | null = tarayiciDepolamasi) {
  const projelerHucresi = depoHucresi(PROJELER_ANAHTARI, depolama)
  const aktifHucresi = depoHucresi(PROJE_AKTIF_ANAHTARI, depolama)
  const saklamaHucresi = depoHucresi(SAKLAMA_ANAHTARI, depolama)
  const dinleyenler = new Set<() => void>()
  const bildir = () => dinleyenler.forEach((d) => d())
  // Aktif projenin listesi kendi hücresindedir ('' = genel liste). Hücreler anahtar başına bir kez kurulur; hücre aboneliği (window "storage"
  // dinleyicisi) YALNIZ listede en az bir abone varken bağlıdır: ilk abone() bağlar, son abone ayrılınca bırakır (tekrar-gelen gibi her
  // çağrıda yeni depo kuran yerlerde dinleyici birikmez). Proje değişince eski hücreye yazılan abonelik yeni hücreyi kaçırmaz.
  const hucreler = new Map<string, ReturnType<typeof depoHucresi>>()
  const baglantilar = new Map<string, () => void>()
  const hucreBagla = (anahtar: string, h: ReturnType<typeof depoHucresi>) => {
    if (dinleyenler.size > 0 && !baglantilar.has(anahtar)) baglantilar.set(anahtar, h.abone(bildir))
  }
  const hucreAl = (anahtar: string) => {
    let h = hucreler.get(anahtar)
    if (h === undefined) {
      h = depoHucresi(anahtar, depolama)
      hucreler.set(anahtar, h)
    }
    hucreBagla(anahtar, h)
    return h
  }
  const sabitler: ReadonlyArray<readonly [string, ReturnType<typeof depoHucresi>]> = [
    [PROJELER_ANAHTARI, projelerHucresi],
    [PROJE_AKTIF_ANAHTARI, aktifHucresi],
    [SAKLAMA_ANAHTARI, saklamaHucresi],
  ]
  const bagla = () => {
    for (const [anahtar, h] of sabitler) hucreBagla(anahtar, h)
    for (const [anahtar, h] of hucreler) hucreBagla(anahtar, h)
  }
  const birak = () => {
    for (const ayril of baglantilar.values()) ayril()
    baglantilar.clear()
  }
  const projeler = (): Proje[] => projeleriCoz(projelerHucresi.oku())
  /** Silinmiş ya da bilinmeyen proje kimliği genel listeye düşer (liste kaybolmaz). */
  const aktifProje = (): string => {
    const id = aktifHucresi.oku() ?? ''
    return id !== '' && projeler().some((p) => p.id === id) ? id : ''
  }
  const projeAnahtari = (proje: string) => (proje === '' ? LISTE_ANAHTARI : `${LISTE_ANAHTARI}:${proje}`)
  const hucre = {
    oku: () => hucreAl(projeAnahtari(aktifProje())).oku(),
    yaz: (d: string | null) => hucreAl(projeAnahtari(aktifProje())).yaz(d),
    yazKati: (d: string) => hucreAl(projeAnahtari(aktifProje())).yazKati(d),
  }
  /* Paneldeki "Geri al" yalnız sku ve adet verir; silinen satırın adı, fotoğrafı ve HANGİ PROJEDEN silindiği burada bekler:
     "Geri al"a basmadan başka projeye geçilirse satır açık projeye değil, silindiği listeye döner (kayma yok). */
  const silinenler = new Map<string, { kalem: ListeKalemi; proje: string }>()
  const al = (): ListeKalemi[] => coz(hucre.oku())
  const yaz = (kalemler: ListeKalemi[]) => hucre.yaz(JSON.stringify(kalemler))
  const saklananlar = (): ListeKalemi[] => coz(saklamaHucresi.oku())
  const saklamaYaz = (kalemler: ListeKalemi[]) => saklamaHucresi.yaz(JSON.stringify(kalemler))

  return {
    al,
    /** Liste, saklananlar ya da proje değişince haber verir. */
    abone(dinleyen: () => void) {
      dinleyenler.add(dinleyen)
      bagla()
      return () => {
        dinleyenler.delete(dinleyen)
        if (dinleyenler.size === 0) birak()
      }
    },
    projeler,
    aktifProje,
    /** Proje seç ('' genel liste); bilinmeyen kimlik genel listeye düşer. */
    projeSec(id: string) {
      aktifHucresi.yaz(id)
    },
    /** Yeni proje ekler ve açar (prototip projeEkle: ad boşsa kimlik ad olur). Dönüş: yeni kimlik. */
    projeEkle(ad: string): string {
      const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
      projelerHucresi.yaz(JSON.stringify([...projeler(), { id, ad: ad.trim() || id }]))
      aktifHucresi.yaz(id)
      return id
    },
    /** "Sonraya saklananlar": listeden çıkarılıp hatırlanan satırlar (prototip `vh-sakla`). */
    saklananlar,
    /** Satır listeden saklananlara taşınır; adedi korunur. Listede olmayan kod yok sayılır. */
    sakla(skular: string | string[]) {
      const istenen = new Set(typeof skular === 'string' ? [skular] : skular)
      const kalemler = al()
      const giden = kalemler.filter((kalem) => istenen.has(kalem.sku))
      if (!giden.length) return
      const kalan = saklananlar().filter((kalem) => !istenen.has(kalem.sku))
      saklamaYaz([...kalan, ...giden])
      yaz(kalemler.filter((kalem) => !istenen.has(kalem.sku)))
    },
    /** "Listeye al": satır saklananlardan listeye döner; listede zaten varsa adetler toplanır. */
    saklaGeri(sku: string) {
      const bekleyen = saklananlar()
      const kalem = bekleyen.find((k) => k.sku === sku)
      if (!kalem) return
      const kalemler = al()
      const var_ = kalemler.find((k) => k.sku === sku)
      yaz(var_ ? kalemler.map((k) => (k.sku === sku ? { ...k, adet: adetTopla(k.adet, kalem.adet) } : k)) : [...kalemler, kalem])
      saklamaYaz(bekleyen.filter((k) => k.sku !== sku))
    },
    saklaSil(sku: string) {
      saklamaYaz(saklananlar().filter((kalem) => kalem.sku !== sku))
    },
    adet: (sku: string): number => al().find((kalem) => kalem.sku === sku)?.adet ?? 0,
    /** Listede varsa adedini bir artırır, yoksa 1 adetle ekler (prototip davranışı). */
    ekle(urun: ListeUrunu) {
      const kalemler = al()
      const var_ = kalemler.find((kalem) => kalem.sku === urun.sku)
      const yeni = kalemKur(urun, var_, 1)
      yaz(var_ ? kalemler.map((kalem) => (kalem.sku === urun.sku ? yeni : kalem)) : [...kalemler, yeni])
    },
    /**
     * Adetleri ÜZERİNE YAZAR, çok ürünlü ve ATOMİK (STS-168, HS3-185/186/188; yalnız otopark aracı): listede olanın adedi toplanmaz, verilen adet olur;
     * olmayan o adetle eklenir. Ya hepsi ya hiçbiri: tek depo yazımı, dinleyiciler bir kez haberdar olur. KIRPMAZ: adet 999'u aşarsa ya da
     * geçersizse (sayı değil, 1'den küçük, tam sayı değil), kod boşsa ya da tekrarlanıyorsa hata döner ve hiçbir satır yazılmaz. Depo yazılamıyorsa
     * (kapalı, kota) `depo-kapali` döner; liste ve bellek değişmez. Dönüş: ürün başına "eklendi" ya da "güncellendi" ve yazılan adet.
     * Kart, seri ve model sayfaları `ekle` ile +1 toplamaya devam eder.
     */
    uzerineYaz(ogeler: readonly TopluOge[]): UzerineSonuc {
      if (ogeler.length === 0) return { tamam: false, hata: 'bos' }
      const goruldu = new Set<string>()
      for (const oge of ogeler) {
        if (typeof oge.sku !== 'string' || oge.sku === '' || typeof oge.adet !== 'number' || !Number.isInteger(oge.adet) || oge.adet < 1) return { tamam: false, hata: 'gecersiz', sku: oge.sku }
        if (oge.adet > EN_COK_ADET) return { tamam: false, hata: 'adet-siniri', sku: oge.sku }
        if (goruldu.has(oge.sku)) return { tamam: false, hata: 'tekrar', sku: oge.sku }
        goruldu.add(oge.sku)
      }
      const sonuc = new Map(al().map((kalem) => [kalem.sku, kalem]))
      const satirlar: UzerineSatir[] = []
      for (const oge of ogeler) {
        const var_ = sonuc.get(oge.sku)
        sonuc.set(oge.sku, { ...kalemKur(oge, var_, 0), adet: oge.adet })
        satirlar.push({ sku: oge.sku, sonuc: var_ === undefined ? 'eklendi' : 'guncellendi', adet: oge.adet })
      }
      return hucre.yazKati(JSON.stringify([...sonuc.values()])) ? { tamam: true, satirlar } : { tamam: false, hata: 'depo-kapali' }
    },
    /**
     * Adetli toplu ekleme (ALT-400, prototip `KT.liste.topluEkle`, katalog.js: var olan satırın adedine EKLER; stok ya da satış kontrolü yoktur).
     * Tek yazımla biter (yarım liste kalmaz, dinleyiciler bir kez haberdar olur). Kodu boş öğe atlanır; aynı kod birden çok geçerse adetler toplanır.
     * Dönüş: yazılan satır (benzersiz kod) sayısı; hiçbiri geçerli değilse 0 ve depoya DOKUNULMAZ.
     */
    topluEkle(ogeler: readonly TopluOge[]): number {
      const toplanan = new Map<string, { urun: ListeUrunu; adet: number }>()
      for (const oge of ogeler) {
        if (typeof oge.sku !== 'string' || oge.sku === '') continue
        const onceki = toplanan.get(oge.sku)
        toplanan.set(oge.sku, { urun: onceki?.urun ?? oge, adet: (onceki?.adet ?? 0) + adetKirp(oge.adet) })
      }
      if (toplanan.size === 0) return 0
      const sonuc = new Map(al().map((kalem) => [kalem.sku, kalem]))
      for (const { urun, adet } of toplanan.values()) sonuc.set(urun.sku, kalemKur(urun, sonuc.get(urun.sku), adet))
      yaz([...sonuc.values()])
      return toplanan.size
    },
    /**
     * Paylaşılan adresten gelen liste (STS-51, TL-20): listede olmayan kod eklenir, olanın adedi değişmez (prototip `iceAl`).
     * Ad ve fotoğraf adreste taşınmaz; kod bu yüzden ad yerine görünür, kayıt ürüne gidilince tamamlanır.
     */
    iceAl(ogeler: readonly { sku: string; adet: number }[]) {
      const kalemler = al()
      const yeniler = ogeler
        .filter((oge) => !kalemler.some((kalem) => kalem.sku === oge.sku))
        .map((oge): ListeKalemi => ({ sku: oge.sku, adet: okunanAdet(oge.adet), ad_tr: null, ad_en: null }))
      if (yeniler.length) yaz([...kalemler, ...yeniler])
    },
    adetYaz(sku: string, adet: number) {
      yaz(al().map((kalem) => (kalem.sku === sku ? { ...kalem, adet: adetKirp(adet) } : kalem)))
    },
    sil(sku: string) {
      const kalemler = al()
      const giden = kalemler.find((kalem) => kalem.sku === sku)
      if (!giden) return
      silinenler.set(sku, { kalem: giden, proje: aktifProje() })
      yaz(kalemler.filter((kalem) => kalem.sku !== sku))
    },
    geriKoy(sku: string, adet: number) {
      const eski = silinenler.get(sku)
      if (!eski) return
      const hedef = hucreAl(projeAnahtari(eski.proje))
      const kalemler = coz(hedef.oku())
      if (kalemler.some((kalem) => kalem.sku === sku)) return
      // Silinen satırın adedi (eski kayıtta 999 üstü olabilir) geri koyarken KESİLMEZ: okuma sınırı geçerli.
      hedef.yaz(JSON.stringify([...kalemler, { ...eski.kalem, adet: okunanAdet(adet) }]))
    },
    /**
     * Belirli PROJENİN listesinden siler (açık projeden değil): gönderim sürerken kullanıcı projeyi değiştirse de gönderilen projenin
     * kalemleri düşer, öbür projenin aynı kodlu satırı kalır. Proje artık yoksa (silinmiş) hiçbir şeye dokunulmaz; "Geri al" aynı projeye döner.
     */
    silProjede(sku: string, proje: string) {
      if (proje !== '' && !projeler().some((p) => p.id === proje)) return
      const hedef = hucreAl(projeAnahtari(proje))
      const kalemler = coz(hedef.oku())
      const giden = kalemler.find((kalem) => kalem.sku === sku)
      if (!giden) return
      silinenler.set(sku, { kalem: giden, proje })
      hedef.yaz(JSON.stringify(kalemler.filter((kalem) => kalem.sku !== sku)))
    },
    temizle() {
      const proje = aktifProje()
      al().forEach((kalem) => silinenler.set(kalem.sku, { kalem, proje }))
      yaz([])
    },
  }
}
