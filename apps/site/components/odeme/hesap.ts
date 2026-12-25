import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'

/**
 * Ödeme ekranının SAF hesap ve doğrulama kuralları (URN-353, OD-8..OD-31; prototip `Odeme.dc.html` :74-:106). Ağ, depo, günlük ve saat YOKTUR:
 * girdi verilir, sonuç döner. Hiçbir değer saklanmaz ya da yazılmaz.
 */

export type TeslimYontemi = 'kargo' | 'magaza' | 'nakliye'
export type OdemeYolu = 'kart' | 'havale'
export type FaturaTuru = 'bireysel' | 'firma'

/** Mağaza ayarlarından (Mağaza › Satış) gelen, ödemeyi biçimleyen değerler. Bağlı değilken `VARSAYILAN_AYAR` (prototipin varsayılanları). */
export interface OdemeAyari {
  /** KDV oranı, yüzde (prototip varsayılanı 20). */
  kdv: number
  /** Sunulan teslim şekilleri; boşsa yalnız kargo. */
  teslimatlar: readonly TeslimYontemi[]
  /** Sunulan ödeme yolları. */
  odemeler: readonly OdemeYolu[]
  /** Kargo ücreti ve ücretsiz eşiği (KDV dahil ara tutar); ikisi de 0/yoksa kargo satırı çizilmez. */
  kargoUcret?: number
  kargoUcretsizEsik?: number
  /** "Mağazadan teslim" için teslim yeri. */
  magazaAdresi?: string
  /** Kartta en çok taksit; 1 ve altı çizilmez. */
  taksit?: number
  /** Havale alıcısı ve IBAN; yoksa havale seçilince değerler "—" çizilir ve gönderim açılmaz (alıcı ve IBAN uydurulmaz). */
  havale?: { alici: string; iban: string }
}

export const VARSAYILAN_AYAR: OdemeAyari = { kdv: 20, teslimatlar: ['kargo'], odemeler: ['kart', 'havale'] }

export interface TeslimatAdresi {
  ad: string
  tel: string
  il: string
  ilce: string
  adres: string
}

export interface FaturaBilgisi {
  tur: FaturaTuru
  /** Bireysel: `null` (dokunulmadı) ya da boşsa teslimat adındaki ad kullanılır. */
  ad: string | null
  tckn: string
  unvan: string
  vkn: string
  vd: string
  /** "Fatura adresi teslimat adresiyle aynı" (varsayılan işaretli). */
  adresAyni: boolean
  adres: string
}

export interface SiparisDurumu {
  eposta: string
  yontem: TeslimYontemi | null
  teslimat: TeslimatAdresi
  fatura: FaturaBilgisi
  odeme: OdemeYolu | null
  /** Onaylar: ön bilgilendirme ve mesafeli satış sözleşmesi. */
  onBilgi: boolean
  mesafeli: boolean
}

export const BOS_DURUM: SiparisDurumu = {
  eposta: '',
  yontem: null,
  teslimat: { ad: '', tel: '', il: '', ilce: '', adres: '' },
  fatura: { tur: 'bireysel', ad: null, tckn: '', unvan: '', vkn: '', vd: '', adresAyni: true, adres: '' },
  odeme: null,
  onBilgi: false,
  mesafeli: false,
}

const t = (x: string): string => x.trim()

/** E-posta: tek `@`, boşluksuz, alan adında en az iki harfli uzantı (prototip yedek kuralı; DS `TextField` aynısını satır içi denetler). */
export function epostaGecerli(e: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t(e))
}

/** T.C. kimlik no (OD-13): 11 hane ve ilk hane 1-9. */
export function tcknGecerli(v: string): boolean {
  return /^[1-9]\d{10}$/.test(t(v))
}

/** Vergi no (prototip yedek kuralı): 10 hane. */
export function vknGecerli(v: string): boolean {
  return /^\d{10}$/.test(t(v))
}

/** Teslim şekli yalnız TEK seçenek sunuluyorsa kendiliğinden seçilir (prototip :89). */
export function etkinYontem(durum: SiparisDurumu, ayar: OdemeAyari): TeslimYontemi | null {
  const sunulan = sunulanTeslimatlar(ayar)
  return durum.yontem ?? (sunulan.length === 1 ? (sunulan[0] ?? null) : null)
}

export function sunulanTeslimatlar(ayar: OdemeAyari): readonly TeslimYontemi[] {
  return ayar.teslimatlar.length > 0 ? ayar.teslimatlar : ['kargo']
}

/** Mağazadan teslimde teslimat adresi istenmez. */
export function adresGerekli(yontem: TeslimYontemi | null): boolean {
  return yontem !== 'magaza'
}

/**
 * Adımın eksik sözlük anahtarları (prototip :100-:103). Boş dizi = adım geçilir. Fatura adı bireyselde teslimat adından düşer.
 * Dönen anahtarlar doğrudan `ck.h-*` / `hf.h-*` ekran metnidir.
 */
export function eksikler(adim: 1 | 2 | 3 | 4, durum: SiparisDurumu, ayar: OdemeAyari): string[] {
  const yontem = etkinYontem(durum, ayar)
  const adresGerek = adresGerekli(yontem)
  const E: string[] = []
  if (adim === 1) {
    if (!epostaGecerli(durum.eposta)) E.push('ck.h-eposta')
    if (yontem === null) E.push('ck.h-yontem')
    const a = durum.teslimat
    if (adresGerek && !(t(a.ad) && t(a.tel) && t(a.il) && t(a.adres))) E.push('ck.h-adres')
  }
  if (adim === 2) {
    const f = durum.fatura
    if (f.tur === 'firma') {
      if (!t(f.unvan) || !vknGecerli(f.vkn) || !t(f.vd)) E.push('hf.h-firma')
    } else {
      if (!t(f.ad || durum.teslimat.ad)) E.push('hf.h-ad')
      // (`||`: boş yazı da teslimat adına düşer, prototip :101)
      if (t(f.tckn) && !tcknGecerli(f.tckn)) E.push('hf.h-tckn')
    }
    if ((!f.adresAyni || !adresGerek) && !t(f.adres)) E.push('ck.h-fadres')
  }
  if (adim === 3 && durum.odeme === null) E.push('ck.h-odeme')
  if (adim === 4 && !(durum.onBilgi && durum.mesafeli)) E.push('ck.h-onay')
  return E
}

/**
 * Gönderimden önce dört adımın TÜMÜ denetlenir (ret kartından 3. adıma dönüş 1-2. adımı atlatmasın). Eksiği olan ilk adım ve eksikleri döner;
 * hepsi tamamsa `null`.
 */
export function ilkEksikAdim(durum: SiparisDurumu, ayar: OdemeAyari): { adim: 1 | 2 | 3 | 4; eksik: string[] } | null {
  for (const adim of [1, 2, 3, 4] as const) {
    const eksik = eksikler(adim, durum, ayar)
    if (eksik.length > 0) return { adim, eksik }
  }
  return null
}

export interface OzetSatiri {
  sku: string
  ad: string
  foto?: string
  kod: string
  adet: number
  /** Birim fiyat (KDV hariç); yoksa null (fiyatsız). */
  net: number | null
  /** Satır tutarı (kuruşa yuvarlı); fiyatsızda null. */
  tutar: number | null
}

export interface Ozet {
  satirlar: OzetSatiri[]
  /** Ara toplam (KDV hariç), yalnız fiyatlı satırlardan. */
  ara: number
  kdvOrani: number
  kdv: number
  /** Kargo ücreti; kargo satırı çizilmeyecekse null, ücretsizse 0. */
  kargo: number | null
  genel: number
  fiyatsizSayi: number
}

const kurus = (x: number): number => Math.round(x * 100) / 100

/** Sepetten sipariş özeti (prototip :78-:82): KDV ve kargo yalnız fiyatlı satırlardan; fiyatsız satır toplam dışıdır (OD-26, TASARIM kararı). */
export function ozetHesapla(urunler: readonly QuotePanelUrun[], ayar: OdemeAyari, yontem: TeslimYontemi | null): Ozet {
  const satirlar: OzetSatiri[] = urunler.map((u) => {
    const adet = u.adet > 0 ? u.adet : 1
    // Ödenebilir fiyat: sonlu ve 0'dan büyük (`lib/odeme/odeme-istegi.ts` `odenebilirFiyatMi` ile aynı ölçüt; 0 "fiyat yok"un maskesidir).
    const net = typeof u.fiyat === 'number' && Number.isFinite(u.fiyat) && u.fiyat > 0 ? u.fiyat : null
    return { sku: u.sku, ad: u.ad, ...(u.foto === undefined ? {} : { foto: u.foto }), kod: u.kod ?? u.sku, adet, net, tutar: net === null ? null : kurus(net * adet) }
  })
  const ara = kurus(satirlar.reduce((a, s) => a + (s.tutar ?? 0), 0))
  const kdv = kurus((ara * ayar.kdv) / 100)
  const ucret = ayar.kargoUcret ?? 0
  const esik = ayar.kargoUcretsizEsik ?? 0
  const kargoVar = yontem !== 'magaza' && (ucret > 0 || esik > 0)
  const kargo = !kargoVar ? null : esik > 0 && ara + kdv >= esik ? 0 : ucret
  return { satirlar, ara, kdvOrani: ayar.kdv, kdv, kargo, genel: kurus(ara + kdv + (kargo ?? 0)), fiyatsizSayi: satirlar.filter((s) => s.net === null).length }
}
