/**
 * Teklif iste formunun taslağı (STS-45; şartname TK-33): yarım kalan form tarayıcıda saklanır, sayfa yeniden açılınca geri gelir.
 *
 * KAYNAK: prototip `_kart/form-kural.js` taslak bölümü (S2, 11-11). Aynı kurallar:
 * - Anahtar `vh-form-taslak:teklif`, ömrü 30 gün; süresi dolmuş taslak silinip yok sayılır.
 * - KVKK onayı ve dosyalar SAKLANMAZ (her gönderimde yeniden); yalnız form değerleri ve yol saklanır.
 * - Hiçbir şey doldurulmamışsa kayıt tutulmaz (varsa silinir).
 * - Depolama kapalı, bozuk ya da kota doluysa sessizce bellekte çalışır; taslak kaybı sayfayı bozmaz.
 * Kişisel veri (ad, e-posta, telefon) yalnız kullanıcının kendi tarayıcısında kalır, sunucuya ve loga gitmez.
 */
import { BOS_FORM, type FormDegerleri } from './form-durumu'
import { ILLER, SEKTORLER } from './veri'

export const TASLAK_ANAHTARI = 'vh-form-taslak:teklif'
export const TASLAK_OMRU_MS = 30 * 24 * 60 * 60 * 1000

/** Tarayıcı depolamasının kullandığımız dar yüzü (testte sahte, çalışmada `localStorage`). */
export interface TaslakDepolama {
  getItem(anahtar: string): string | null
  setItem(anahtar: string, deger: string): void
  removeItem(anahtar: string): void
}

function nesneMi(x: unknown): x is Record<string, unknown> {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

function metin(x: unknown): string {
  return typeof x === 'string' ? x : ''
}

function secenek<T extends string>(x: unknown, izinli: readonly T[]): T | null {
  return typeof x === 'string' && (izinli as readonly string[]).includes(x) ? (x as T) : null
}

/**
 * Saklanmış ham değeri form değerlerine çevirir. Tanınmayan alan ve geçersiz seçenek atılır (eski ya da elle bozulmuş taslak
 * formu bozmaz); metinler olduğu gibi kalır. Şehir `ILLER`, sektör `SEKTORLER` listesine karşı süzülür (elle bozulmuş taslak zorunlu alan denetimini geçemez).
 */
export function taslagiCoz(ham: unknown): FormDegerleri | null {
  if (!nesneMi(ham)) return null
  const dizi = (x: unknown): string[] => (Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string') : [])
  const notlar: Record<string, string> = {}
  if (nesneMi(ham.satirNotlari)) {
    for (const [sku, deger] of Object.entries(ham.satirNotlari)) if (typeof deger === 'string' && deger !== '') notlar[sku] = deger
  }
  return {
    yol: secenek(ham.yol, ['a', 'b'] as const),
    sektor: dizi(ham.sektor).filter((k) => SEKTORLER.some((x) => x.id === k)),
    uygulama: metin(ham.uygulama),
    prj: secenek(ham.prj, ['var', 'degisiklik', 'yok'] as const),
    teknik: secenek(ham.teknik, ['evet', 'hayir'] as const),
    debi: metin(ham.debi),
    basinc: metin(ham.basinc),
    ses: secenek(ham.ses, ['cok-sessiz', 'normal', 'onemsiz', 'bilmiyorum'] as const),
    sehir: typeof ham.sehir === 'string' && (ILLER as readonly string[]).includes(ham.sehir) ? ham.sehir : null,
    zaman: secenek(ham.zaman, ['hemen', '1ay', '3ay', 'belirsiz'] as const),
    projeAd: metin(ham.projeAd),
    not: metin(ham.not),
    montaj: secenek(ham.montaj, ['evet', 'hayir'] as const),
    muadil: secenek(ham.muadil, ['evet', 'hayir'] as const),
    siklik: secenek(ham.siklik, ['tek', 'duzenli'] as const),
    ad: metin(ham.ad),
    firma: metin(ham.firma),
    eposta: metin(ham.eposta),
    tel: metin(ham.tel),
    rol: secenek(ham.rol, ['yapi-sahibi-son-kullanici', 'mekanik-muteahhit', 'proje-danismanlik-firmasi', 'bayi-satici', 'tesis-bina-yonetimi', 'diger'] as const),
    kanal: dizi(ham.kanal).filter((k): k is 'eposta' | 'telefon' | 'whatsapp' => k === 'eposta' || k === 'telefon' || k === 'whatsapp'),
    satirNotlari: notlar,
  }
}

/** Form hiçbir şey içermiyorsa (varsayılanla aynı) taslak tutulmaz. */
export function formBosMu(form: FormDegerleri): boolean {
  return JSON.stringify(form) === JSON.stringify(BOS_FORM)
}

function varsayilanDepolama(): TaslakDepolama | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** Taslağı okur; yok, süresi dolmuş, bozuk ya da depolama kapalıysa null. Süresi dolan kayıt silinir. */
export function taslakOku(simdi: number, depolama: TaslakDepolama | null = varsayilanDepolama()): FormDegerleri | null {
  if (depolama === null) return null
  try {
    const ham = depolama.getItem(TASLAK_ANAHTARI)
    if (ham === null) return null
    const kayit: unknown = JSON.parse(ham)
    if (!nesneMi(kayit) || typeof kayit.t !== 'number' || !Number.isFinite(kayit.t) || kayit.t > simdi) {
      depolama.removeItem(TASLAK_ANAHTARI)
      return null
    }
    if (simdi - kayit.t > TASLAK_OMRU_MS) {
      depolama.removeItem(TASLAK_ANAHTARI)
      return null
    }
    const form = taslagiCoz(kayit.v)
    return form !== null && !formBosMu(form) ? form : null
  } catch {
    return null
  }
}

/** Taslağı yazar; boş formda varsa siler. Yazılamazsa (kota, kapalı depolama) sessizce vazgeçer. */
export function taslakYaz(form: FormDegerleri, simdi: number, depolama: TaslakDepolama | null = varsayilanDepolama()): void {
  if (depolama === null) return
  try {
    if (formBosMu(form)) {
      depolama.removeItem(TASLAK_ANAHTARI)
      return
    }
    depolama.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: simdi, v: form }))
  } catch {
    // Taslak en iyi çabadır; yazılamaması formu etkilemez.
  }
}

/** "Baştan başla" ve başarılı gönderimden sonra taslağı siler. */
export function taslakSil(depolama: TaslakDepolama | null = varsayilanDepolama()): void {
  if (depolama === null) return
  try {
    depolama.removeItem(TASLAK_ANAHTARI)
  } catch {
    // Silinemezse bir sonraki açılışta süresi dolunca temizlenir.
  }
}
