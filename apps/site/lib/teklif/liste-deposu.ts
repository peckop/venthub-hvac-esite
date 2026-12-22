/**
 * Tarayıcıda tutulan teklif listesi (STS-40). Prototipteki `vh-liste` satırı `{sku, adet}`dir; burada ürün adı iki dilde
 * ve fotoğraf da yazılır, çünkü panel ürünü her sayfada gösterir ve dil değişince ad eski dilde kalmaz.
 * Gönderme yoktur (ayrı parça); bu modül ağa çıkmaz, fiyat tutmaz (quote-standard Q3/R5).
 */
import type { Dil } from '@/lib/dil'

import { depoHucresi, tarayiciDepolamasi, type Depolama } from './tarayici-deposu'

export const LISTE_ANAHTARI = 'vh-liste'
export const SAKLAMA_ANAHTARI = 'vh-sakla'
const EN_COK_ADET = 9999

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
      adet: adetKirp(adet),
      ad_tr: metinYaDaNull(ad_tr),
      ad_en: metinYaDaNull(ad_en),
      ...adresAlanlari(adres_tr, adres_en),
      ...fotoAlani(foto),
    })
  }
  return [...kalemler.values()]
}

export function listeDeposu(depolama: () => Depolama | null = tarayiciDepolamasi) {
  const hucre = depoHucresi(LISTE_ANAHTARI, depolama)
  const saklamaHucresi = depoHucresi(SAKLAMA_ANAHTARI, depolama)
  /* Paneldeki "Geri al" yalnız sku ve adet verir; silinen satırın adı ve fotoğrafı burada bekler. */
  const silinenler = new Map<string, ListeKalemi>()
  const al = (): ListeKalemi[] => coz(hucre.oku())
  const yaz = (kalemler: ListeKalemi[]) => hucre.yaz(JSON.stringify(kalemler))
  const saklananlar = (): ListeKalemi[] => coz(saklamaHucresi.oku())
  const saklamaYaz = (kalemler: ListeKalemi[]) => saklamaHucresi.yaz(JSON.stringify(kalemler))

  return {
    al,
    /** Liste ya da saklananlar değişince haber verir. */
    abone(dinleyen: () => void) {
      const birinci = hucre.abone(dinleyen)
      const ikinci = saklamaHucresi.abone(dinleyen)
      return () => {
        birinci()
        ikinci()
      }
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
      yaz(var_ ? kalemler.map((k) => (k.sku === sku ? { ...k, adet: adetKirp(k.adet + kalem.adet) } : k)) : [...kalemler, kalem])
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
      const yeni: ListeKalemi = {
        sku: urun.sku,
        adet: adetKirp((var_?.adet ?? 0) + 1),
        /* Kart bir dilde ad ya da yol vermediyse kayıtlı olan silinmez. */
        ad_tr: urun.adlar.tr ?? var_?.ad_tr ?? null,
        ad_en: urun.adlar.en ?? var_?.ad_en ?? null,
        ...adresAlanlari(urun.adresler?.tr ?? var_?.adres_tr, urun.adresler?.en ?? var_?.adres_en),
        ...(urun.foto ?? var_?.foto ? { foto: urun.foto ?? var_?.foto } : {}),
      }
      yaz(var_ ? kalemler.map((kalem) => (kalem.sku === urun.sku ? yeni : kalem)) : [...kalemler, yeni])
    },
    /**
     * Paylaşılan adresten gelen liste (STS-51, TL-20): listede olmayan kod eklenir, olanın adedi değişmez (prototip `iceAl`).
     * Ad ve fotoğraf adreste taşınmaz; kod bu yüzden ad yerine görünür, kayıt ürüne gidilince tamamlanır.
     */
    iceAl(ogeler: readonly { sku: string; adet: number }[]) {
      const kalemler = al()
      const yeniler = ogeler
        .filter((oge) => !kalemler.some((kalem) => kalem.sku === oge.sku))
        .map((oge): ListeKalemi => ({ sku: oge.sku, adet: adetKirp(oge.adet), ad_tr: null, ad_en: null }))
      if (yeniler.length) yaz([...kalemler, ...yeniler])
    },
    adetYaz(sku: string, adet: number) {
      yaz(al().map((kalem) => (kalem.sku === sku ? { ...kalem, adet: adetKirp(adet) } : kalem)))
    },
    sil(sku: string) {
      const kalemler = al()
      const giden = kalemler.find((kalem) => kalem.sku === sku)
      if (!giden) return
      silinenler.set(sku, giden)
      yaz(kalemler.filter((kalem) => kalem.sku !== sku))
    },
    geriKoy(sku: string, adet: number) {
      const kalemler = al()
      const eski = silinenler.get(sku)
      if (!eski || kalemler.some((kalem) => kalem.sku === sku)) return
      yaz([...kalemler, { ...eski, adet: adetKirp(adet) }])
    },
    temizle() {
      al().forEach((kalem) => silinenler.set(kalem.sku, kalem))
      yaz([])
    },
  }
}
