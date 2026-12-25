import type { AlanHatasi } from '../yazma-ortak/yazma-tipleri'

/**
 * Kupon formu girdisinin SAF doğrulaması (STS-115). Hem istemci (alan hatası göstermek için) hem sunucu çekirdeği (`yazma.ts`) aynı kuralı kullanır:
 * sunucu istemciye güvenmez, aynı doğrulamayı yeniden koşar. Kurallar migration 20261225140000_panel_kupon_yazma.sql ve şartname KM-1, KM-2'dendir.
 */

export const KUPON_TURLERI = ['percentage', 'fixed_amount'] as const
export type KuponTuru = (typeof KUPON_TURLERI)[number]
export const kuponTuruMu = (x: unknown): x is KuponTuru => typeof x === 'string' && (KUPON_TURLERI as readonly string[]).includes(x)

export const KOD_EN_AZ = 3
export const KOD_EN_FAZLA = 50

/** Formun ham (metin) değerleri. Tarih alanları `YYYY-AA-GG` (tarih seçici), sayılar yazıldığı gibi (virgül ya da nokta). */
export interface KuponFormu {
  kod: string
  tur: string
  deger: string
  baslangic: string
  bitis: string
  sinir: string
  enaz: string
}

export type KuponAlani = keyof KuponFormu
export type KuponAlanHatalari = Partial<Record<KuponAlani, AlanHatasi>>

/** Kod büyük harfe çevrilir (şartname KM-1). `toUpperCase` bilerek yereli yok sayar: kayıtlı kod `INDIRIM` biçimindedir (Türkçe `İ` değil). NOT: müşteri tarafı (apply-coupon) girilen kodu birebir arar; küçük harf girişin büyük harfe çevrilmesi o uçta AYRI iştir, burada yapılmaz. */
export const kodTemizle = (ham: string): string => ham.trim().toUpperCase()

/** Üst sınırı olan tam sayı (1..999999999); aksi `null`. */
function tamSayi(ham: string): number | null {
  const s = ham.trim()
  return /^\d{1,9}$/.test(s) ? Number(s) : null
}

/** En çok iki ondalıklı, 10 haneye kadar sayı; virgül ondalık ayracı sayılır. Aksi `null`. */
export function tutarCoz(ham: string): number | null {
  const s = ham.trim().replace(',', '.')
  // decimal(10,2): en çok 8 tam hane + 2 ondalık.
  return /^\d{1,8}(\.\d{1,2})?$/.test(s) ? Number(s) : null
}

/** `YYYY-AA-GG` ve takvimde gerçekten var olan gün. */
export function tarihMi(ham: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ham)) return false
  const t = new Date(`${ham}T00:00:00Z`)
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === ham
}

/** Başlangıç günün başı, bitiş günün sonu (İstanbul, UTC+3 sabit): bitiş günü dahildir. */
export const baslangicDamgasi = (gun: string): string => `${gun}T00:00:00+03:00`
export const bitisDamgasi = (gun: string): string => `${gun}T23:59:59+03:00`

const kodGecerliMi = (kod: string): boolean => {
  const uzunluk = Array.from(kod).length
  return uzunluk >= KOD_EN_AZ && uzunluk <= KOD_EN_FAZLA && !/[\s\p{Cc}]/u.test(kod)
}

export interface KuponOlusturVerisi {
  kod: string
  tur: KuponTuru
  deger: number
  baslangic: string | null
  bitis: string | null
  sinir: number | null
  enaz: number
}

export type KuponOlusturSonucu = { ok: true; veri: KuponOlusturVerisi } | { ok: false; alanlar: KuponAlanHatalari }

/** Yeni kupon: zorunlu kod, tür, değer; isteğe bağlı başlangıç, bitiş, sınır, en az tutar. Hatalı alanlar adlarıyla döner (şartname KM-2). */
export function kuponOlusturDogrula(f: KuponFormu): KuponOlusturSonucu {
  const alanlar: KuponAlanHatalari = {}
  const kod = kodTemizle(f.kod)
  if (kod === '') alanlar.kod = 'zorunlu'
  else if (!kodGecerliMi(kod)) alanlar.kod = 'gecersiz'

  if (!kuponTuruMu(f.tur)) alanlar.tur = 'gecersiz'

  const deger = tutarCoz(f.deger)
  if (f.deger.trim() === '') alanlar.deger = 'zorunlu'
  else if (deger === null || deger < 0.01 || (f.tur === 'percentage' && deger > 100)) alanlar.deger = 'gecersiz'

  const baslangic = f.baslangic.trim()
  const bitis = f.bitis.trim()
  if (baslangic !== '' && !tarihMi(baslangic)) alanlar.baslangic = 'gecersiz'
  if (bitis !== '' && !tarihMi(bitis)) alanlar.bitis = 'gecersiz'
  if (alanlar.baslangic === undefined && alanlar.bitis === undefined && baslangic !== '' && bitis !== '' && bitis < baslangic) alanlar.bitis = 'gecersiz'

  let sinir: number | null = null
  if (f.sinir.trim() !== '') {
    sinir = tamSayi(f.sinir)
    if (sinir === null || sinir < 1) alanlar.sinir = 'gecersiz'
  }

  let enaz = 0
  if (f.enaz.trim() !== '') {
    const t = tutarCoz(f.enaz)
    if (t === null) alanlar.enaz = 'gecersiz'
    else enaz = t
  }

  if (Object.keys(alanlar).length > 0 || !kuponTuruMu(f.tur) || deger === null) return { ok: false, alanlar }
  return { ok: true, veri: { kod, tur: f.tur, deger, baslangic: baslangic === '' ? null : baslangic, bitis: bitis === '' ? null : bitis, sinir, enaz } }
}

/** Düzenlenebilir alanlar (işlev: valid_from, valid_until, usage_limit, minimum_order_amount). Kod, tür ve değer DEĞİŞMEZ. */
export const KUPON_DUZENLENEBILIR = ['baslangic', 'bitis', 'sinir', 'enaz'] as const
export type KuponDuzenAlani = (typeof KUPON_DUZENLENEBILIR)[number]
export type KuponDuzenDegerleri = Partial<Record<KuponDuzenAlani, string>>

/** İşlevin `p_alanlar` nesnesi: yalnız izinli anahtarlar. */
export type KuponAlanlariJson = Partial<{ valid_from: string; valid_until: string | null; usage_limit: number | null; minimum_order_amount: number }>

export type KuponGuncelleSonucu = { ok: true; alanlar: KuponAlanlariJson } | { ok: false; alanlar: KuponAlanHatalari }

/**
 * Değişen alanlar (yalnız GÖNDERİLEN anahtarlar). `kullanilan` verilirse (istemci ön denetimi) sınır kullanılan adedin altına inemez; veritabanı aynı kuralı ayrıca uygular.
 * Başlangıç dolu bir kuponda BOŞALTILAMAZ (işlev başlangıcı boş bırakmayı belgelemiyor): boş gönderilirse `zorunlu`.
 */
export function kuponGuncelleDogrula(degerler: Readonly<Record<string, unknown>>, kullanilan: number | null = null): KuponGuncelleSonucu {
  const alanlar: KuponAlanHatalari = {}
  const json: KuponAlanlariJson = {}
  let sayi = 0
  for (const anahtar of Object.keys(degerler)) {
    if (!(KUPON_DUZENLENEBILIR as readonly string[]).includes(anahtar)) return { ok: false, alanlar: { kod: 'gecersiz' } }
  }
  const ham = (a: KuponDuzenAlani): string | undefined => {
    const d = degerler[a]
    return typeof d === 'string' ? d.trim() : undefined
  }
  for (const a of KUPON_DUZENLENEBILIR) {
    if (Object.hasOwn(degerler, a) && ham(a) === undefined) alanlar[a] = 'gecersiz'
  }
  const b = ham('baslangic')
  const e = ham('bitis')
  const s = ham('sinir')
  const t = ham('enaz')
  if (b !== undefined) {
    sayi += 1
    if (b === '') alanlar.baslangic = 'zorunlu'
    else if (!tarihMi(b)) alanlar.baslangic = 'gecersiz'
    else json.valid_from = baslangicDamgasi(b)
  }
  if (e !== undefined) {
    sayi += 1
    if (e === '') json.valid_until = null
    else if (!tarihMi(e)) alanlar.bitis = 'gecersiz'
    else json.valid_until = bitisDamgasi(e)
  }
  if (s !== undefined) {
    sayi += 1
    if (s === '') json.usage_limit = null
    else {
      const n = tamSayi(s)
      if (n === null || n < 1 || (kullanilan !== null && n < kullanilan)) alanlar.sinir = 'gecersiz'
      else json.usage_limit = n
    }
  }
  if (t !== undefined) {
    sayi += 1
    if (t === '') json.minimum_order_amount = 0
    else {
      const n = tutarCoz(t)
      if (n === null) alanlar.enaz = 'gecersiz'
      else json.minimum_order_amount = n
    }
  }
  if (sayi === 0) return { ok: false, alanlar }
  if (b !== undefined && e !== undefined && tarihMi(b) && tarihMi(e) && e < b) alanlar.bitis = 'gecersiz'
  return Object.keys(alanlar).length > 0 ? { ok: false, alanlar } : { ok: true, alanlar: json }
}

/** `timestamptz` ham metninden İstanbul takvim günü (`YYYY-AA-GG`); okunamazsa boş. Düzenleme formunun ilk değeri ve "değişti mi" karşılaştırması bununla yapılır. */
export function istanbulGunu(iso: string | null): string {
  if (iso === null) return ''
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t)
}
