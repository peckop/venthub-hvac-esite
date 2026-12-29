import { slugUret } from '../slug'
import { SINIRLAR } from '../yazma-tipleri'
import { eslemeAnahtari } from './sayi'
import { alanlariOku } from './satir-dogrula'
import type { Fiyat, HamSatir, KdvKipi, SatirHatasi, Satis, TeknikAlanlar, Uyari, YazilmayanSutun } from './tipler'

/**
 * Önizleme hesabı (IA-7, IA-8, F8). Saf: hiçbir şey yazmaz, veritabanına gitmez; eşleşme bilgisi `OnizlemeBaglami` ile gelir.
 *  - Dosyadaki `model_kodu` sütunu ürünün SKU'suyla eşleşir (canlıda her modelin `model_kodu` alanı boştur; eşleşme anahtarı SKU'dur). Kod kiracıda
 *    (SKU olarak) VARSA güncel satır; yoksa yeni satır (ad, seri, tür gerekir).
 *  - Yazılacak hücre yazma sınırını aşarsa (`SINIRLAR`: kod 100, ad 200, teknik metin 500) satır `uzun` hatasıdır; sunucu zaten reddeder, önizleme önceden söyler.
 *  - Kaynağı `unopim` olan modelde yalnız durum, teklif modu ve KDV oranı değişir (D-3, F8): fiyat, stok, teslim, ad ve teknik değer
 *    yazılmaz; dosyada dolu gelen bu sütunlar `yoksayilan` listesinde görünür. Teklif modunun CSV sütunu yoktur (Dilim B belirler).
 *  - Seri eşleşmesi ad ya da kodla, büyük-küçük harf duyarsız; eşleşmezse yeni seri (anahtar `k-` + slug, tür satırdan).
 */

export interface MevcutModel {
  /** `unopim` ise sınırlı güncelleme; başka her değer (ya da `null`) kiracı ürünüdür. */
  readonly kaynak: string | null
  /** Önizleme anında okunan `updated_at` HAM metni (dönüştürülmez); okunamadıysa `null`. Yazma, kartın güncel damgası bundan farklıysa satırı `eski` sayar. */
  readonly guncelleme: string | null
}
export interface SeriKaydi {
  readonly id: string
  readonly ad: string
  readonly kod?: string
}
export interface TurKaydi {
  readonly id: string
  readonly adTr: string
  readonly adEn?: string
  readonly kod?: string
}
export interface OnizlemeBaglami {
  /** SKU → kiracıdaki kayıt (anahtar kırpılmış, harf duyarlı). Dosyadaki `model_kodu` sütunu SKU ile eşleşir; ürünün `model_kodu` alanı boş olsa da eşleşir. */
  readonly mevcut: ReadonlyMap<string, MevcutModel>
  readonly seriler: readonly SeriKaydi[]
  readonly turler: readonly TurKaydi[]
  readonly teknik: TeknikAlanlar
}

export interface YeniSeriTaslagi {
  /** `k-` + slug; aynı dosyadaki satırlar aynı taslağı paylaşır. */
  readonly anahtar: string
  readonly ad: string
  readonly turId: string
  readonly marka: string
}

export interface YeniSatir {
  readonly satirNo: number
  readonly kod: string
  readonly ad: string
  /** Var olan serinin kimliği; yeni seriyse `null` ve `yeniSeriAnahtari` dolu. */
  readonly seriId: string | null
  readonly yeniSeriAnahtari: string | null
  readonly fiyat: Fiyat | null
  readonly sitede: boolean | null
  readonly teknik: Readonly<Record<string, number | string>>
  readonly satis: Satis
}

export interface GuncelSatir {
  readonly satirNo: number
  readonly kod: string
  /** `true`: UnoPIM modeli, yalnız durum, teklif modu, KDV oranı değişir. */
  readonly sinirli: boolean
  readonly ad: string | null
  readonly fiyat: Fiyat | null
  readonly kdv: KdvKipi | null
  readonly sitede: boolean | null
  readonly teknik: Readonly<Record<string, number | string>>
  readonly satis: Satis
  /** Sınırlı güncellemede dosyada dolu olduğu hâlde YAZILMAYACAK sütunlar. */
  readonly yoksayilan: readonly string[]
  /** Önizlemenin okuduğu `updated_at` ham metni (`MevcutModel.guncelleme`); yazma bunu `p_beklenen_guncelleme` olarak kullanır. */
  readonly beklenen: string | null
}

export interface SatirHatasiKaydi {
  readonly satirNo: number
  readonly kod: string
  readonly hata: SatirHatasi
}

export interface OnizlemeOzeti {
  readonly toplam: number
  readonly yeni: number
  readonly guncel: number
  readonly sinirliGuncel: number
  readonly yeniSeri: number
  readonly hatali: number
  readonly uyari: number
}

export interface OnizlemeSonucu {
  readonly yeni: readonly YeniSatir[]
  readonly guncel: readonly GuncelSatir[]
  readonly hatalar: readonly SatirHatasiKaydi[]
  readonly yeniSeriler: readonly YeniSeriTaslagi[]
  readonly uyarilar: readonly Uyari[]
  readonly ozet: OnizlemeOzeti
  /** IA-11: en az bir yazılabilir satır varken "Uygula" anlamlıdır (Dilim A'da düğme yine kapalıdır). */
  readonly uygulanacakVar: boolean
}

/** Dilim A'da hiçbir yere yazılmayan CSV sütunları; dosyada dolu olması uyarı verir (OPS kararı). */
export const YAZILMAYAN_SUTUNLAR = ['fiyat', 'stok', 'para_birimi', 'kdv'] as const satisfies readonly YazilmayanSutun[]

/** UnoPIM modelinde yazılabilen alanlar (D-3; URN-409: teslim günü de firmaya aittir). */
export const UNOPIM_YAZILABILIR = ['durum', 'teklif_modu', 'kdv_orani', 'teslim_gun'] as const

/** Sınırlı güncellemede yazılmayacak, dosyada dolu gelmişse `yoksayilan`a düşen CSV sütunları. */
const SINIRLI_YOKSAYILAN = ['model_adi', 'fiyat', 'para_birimi', 'stok'] as const

export function onizlemeHesapla(satirlar: readonly HamSatir[], baglam: OnizlemeBaglami, dosyaUyarilari: readonly Uyari[] = []): OnizlemeSonucu {
  // Aynı ad ya da kod iki ayrı seriye düşerse anahtar BELİRSİZDİR: satır sessizce sonuncuya bağlanmaz.
  const seriBul = new Map<string, { id: string | null; anahtar: string | null }>()
  const belirsizSeri = new Set<string>()
  const seriKaydet = (anahtar: string, id: string): void => {
    const onceki = seriBul.get(anahtar)
    if (onceki !== undefined && onceki.id !== id) belirsizSeri.add(anahtar)
    else seriBul.set(anahtar, { id, anahtar: null })
  }
  for (const s of baglam.seriler) {
    seriKaydet(eslemeAnahtari(s.ad), s.id)
    if (s.kod !== undefined && s.kod !== '') seriKaydet(eslemeAnahtari(s.kod), s.id)
  }
  const turBul = new Map<string, string>()
  for (const t of baglam.turler) {
    turBul.set(eslemeAnahtari(t.adTr), t.id)
    if (t.adEn !== undefined) turBul.set(eslemeAnahtari(t.adEn), t.id)
    if (t.kod !== undefined && t.kod !== '') turBul.set(eslemeAnahtari(t.kod), t.id)
  }

  const yeni: YeniSatir[] = []
  const guncel: GuncelSatir[] = []
  const hatalar: SatirHatasiKaydi[] = []
  const yeniSeriler = new Map<string, YeniSeriTaslagi>()
  const uyarilar: Uyari[] = [...dosyaUyarilari]
  const gorulen = new Set<string>()

  for (const satir of satirlar) {
    const d = (anahtar: string): string => satir.deger[anahtar] ?? ''
    const kod = d('model_kodu')
    const hata = (h: SatirHatasi): void => {
      hatalar.push({ satirNo: satir.satirNo, kod, hata: h })
    }
    if (kod === '') {
      hata('kod-yok')
      continue
    }
    if (gorulen.has(kod)) {
      hata('kod-tekrar')
      continue
    }
    gorulen.add(kod)

    const alan = alanlariOku(satir, baglam.teknik)
    if (!alan.ok) {
      hata(alan.hata)
      continue
    }

    const mevcut = baglam.mevcut.get(kod)
    const sinirli = mevcut?.kaynak === 'unopim'
    // Sınırlı (UnoPIM) satırda ad ve teknik zaten yazılmaz: yalnız YAZILACAK hücreler sınırlanır (kod her durumda).
    const tekniktenUzun = Object.values(alan.teknik).some((v) => typeof v === 'string' && v.length > SINIRLAR.teknikMetin)
    if (kod.length > SINIRLAR.sku || (!sinirli && (d('model_adi').length > SINIRLAR.ad || tekniktenUzun))) {
      hata('uzun')
      continue
    }
    if (mevcut !== undefined) {
      // Sınırlı (UnoPIM) satırda teknik uyarıları anlamsızdır; teslim uyarısı kalır (teslim günü UnoPIM'de de yazılır).
      uyarilar.push(...(sinirli ? alan.uyarilar.filter((u) => u.tur === 'teslim-gun') : alan.uyarilar))
      guncel.push({
        satirNo: satir.satirNo,
        kod,
        sinirli,
        ad: sinirli || d('model_adi') === '' ? null : d('model_adi'),
        fiyat: sinirli ? null : alan.fiyat,
        kdv: alan.kdv,
        sitede: alan.sitede,
        teknik: sinirli ? {} : alan.teknik,
        // Sınırlı satırda stok yazılmaz; yalnız teslim günü geçer.
        satis: sinirli ? (alan.satis.teslim === undefined ? {} : { teslim: alan.satis.teslim }) : alan.satis,
        yoksayilan: sinirli ? yoksayilanlariBul(satir, baglam.teknik) : [],
        beklenen: mevcut.guncelleme,
      })
      continue
    }

    if (d('model_adi') === '') {
      hata('ad-yok')
      continue
    }
    const seriAdi = d('seri')
    if (seriAdi === '') {
      hata('seri-yok')
      continue
    }
    if (belirsizSeri.has(eslemeAnahtari(seriAdi))) {
      hata('seri-belirsiz')
      continue
    }
    let eslesen = seriBul.get(eslemeAnahtari(seriAdi))
    if (eslesen === undefined) {
      const turId = turBul.get(eslemeAnahtari(d('tur')))
      if (turId === undefined) {
        hata('tur')
        continue
      }
      const slug = slugUret(seriAdi)
      if (slug === '') {
        // adres üretilemeyen seri adı ("###"): adres uydurulmaz, seri girilmemiş sayılır
        hata('seri-yok')
        continue
      }
      const anahtar = `k-${slug}`
      if (!yeniSeriler.has(anahtar)) yeniSeriler.set(anahtar, { anahtar, ad: seriAdi, turId, marka: d('marka') })
      eslesen = { id: null, anahtar }
      seriBul.set(eslemeAnahtari(seriAdi), eslesen)
    }
    uyarilar.push(...alan.uyarilar)
    yeni.push({
      satirNo: satir.satirNo,
      kod,
      ad: d('model_adi'),
      seriId: eslesen.id,
      yeniSeriAnahtari: eslesen.anahtar,
      fiyat: alan.fiyat,
      sitede: alan.sitede,
      teknik: alan.teknik,
      satis: alan.satis,
    })
  }

  // bu sütunlar dosyada dolu ama henüz yazılmıyor: tek uyarı, sütun başına (satır geçerliliğini etkilemez)
  for (const ad of YAZILMAYAN_SUTUNLAR) {
    if (satirlar.some((s) => (s.deger[ad] ?? '') !== '')) uyarilar.push({ tur: 'yazilmayan-sutun', ad })
  }

  const sinirliGuncel = guncel.filter((g) => g.sinirli).length
  return {
    yeni,
    guncel,
    hatalar,
    yeniSeriler: [...yeniSeriler.values()],
    uyarilar,
    ozet: {
      toplam: satirlar.length,
      yeni: yeni.length,
      guncel: guncel.length,
      sinirliGuncel,
      yeniSeri: yeniSeriler.size,
      hatali: hatalar.length,
      uyari: uyarilar.length,
    },
    uygulanacakVar: yeni.length + guncel.length > 0,
  }
}

function yoksayilanlariBul(satir: HamSatir, teknik: TeknikAlanlar): string[] {
  const dolu = (anahtar: string): boolean => (satir.deger[anahtar] ?? '') !== ''
  return [...SINIRLI_YOKSAYILAN, ...Object.keys(teknik)].filter(dolu)
}
