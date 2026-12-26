import { YETKI_ALANLARI, type IzinKaydi, type RolKaydi, type RolVerisi } from './roller-okuma'

/**
 * Panel › Kullanıcılar › Roller ve yetki matrisi saf görünüm kuralları (STS-135 PR-B). Veri okuma `roller-okuma.ts`'te; burada yalnız biçim ve sayım.
 * Hiçbir kural yetki kararı DEĞİLDİR: karar veritabanındadır (`erp_yetki_ic`); bu dosya okunan veriyi özetler.
 */

/** Matris satırı. `acik: false` olanlar prototipte vardır ama veritabanında karşılığı yoktur (`alan_ck` 14 değer): çizilir, "Henüz açık değil" görünür. */
export interface MatrisSatiri {
  alan: string
  acik: boolean
}

/** Prototip 17 satır: 14 veritabanı alanı + içerik, kullanıcı, denetim (henüz veride yok). Sıra prototipin sırasıdır. */
export const KAPALI_ALANLAR = ['icerik', 'kullanici', 'denetim'] as const
export const MATRIS_SATIRLARI: readonly MatrisSatiri[] = [...YETKI_ALANLARI.map((alan) => ({ alan, acik: true })), ...KAPALI_ALANLAR.map((alan) => ({ alan, acik: false }))]

export type Bayrak = 'g' | 'e' | 'd' | 's'
const BAYRAKLAR: readonly Bayrak[] = ['g', 'e', 'd', 's']

type MatrisHucresi = { tur: 'yok' } | { tur: 'okur' } | { tur: 'yazar' } | { tur: 'ozel'; bayraklar: readonly Bayrak[] }

/** Satır yok ya da hiç bayrak yok → `yok`; yalnız g → `okur`; dördü → `yazar`; geri kalanı açık bayrak listesiyle (veri gizlenmez). */
export function matrisHucresi(izin: IzinKaydi | undefined): MatrisHucresi {
  if (izin === undefined) return { tur: 'yok' }
  const acik = BAYRAKLAR.filter((b) => izin[b])
  if (acik.length === 0) return { tur: 'yok' }
  if (acik.length === 4) return { tur: 'yazar' }
  if (acik.length === 1 && acik[0] === 'g') return { tur: 'okur' }
  return { tur: 'ozel', bayraklar: acik }
}

/** Matris sütunları: yalnız FİRMA rolleri (`role_permissions` yalnız onların satırını taşır), ada göre. */
export function firmaRolleri(roller: readonly RolKaydi[]): readonly RolKaydi[] {
  return roller.filter((r) => !r.sistem).sort((a, b) => a.ad.localeCompare(b.ad, 'tr') || (a.id < b.id ? -1 : 1))
}

/** `rolId → alan → satır`; aynı (rol, alan) iki kez gelirse sonuncusu (anahtar zaten tekildir). */
export function izinHaritasi(izinler: readonly IzinKaydi[]): ReadonlyMap<string, ReadonlyMap<string, IzinKaydi>> {
  const harita = new Map<string, Map<string, IzinKaydi>>()
  for (const i of izinler) {
    const alt = harita.get(i.rolId) ?? new Map<string, IzinKaydi>()
    alt.set(i.alan, i)
    harita.set(i.rolId, alt)
  }
  return harita
}

/** Firma rolünün kapsam özeti: yazan alanlar (e, d ya da s açık) ve yalnız okuyan alanlar. Bilinmeyen alan kodu atılır (matris satırı yok). */
export function firmaKapsami(rolId: string, izinler: readonly IzinKaydi[]): { okur: readonly string[]; yazar: readonly string[] } {
  const bilinen: readonly string[] = YETKI_ALANLARI
  const kendi = izinler.filter((i) => i.rolId === rolId && bilinen.includes(i.alan))
  const sirali = (liste: readonly IzinKaydi[]): string[] => liste.map((i) => i.alan).sort((a, b) => bilinen.indexOf(a) - bilinen.indexOf(b))
  return {
    yazar: sirali(kendi.filter((i) => i.e || i.d || i.s)),
    okur: sirali(kendi.filter((i) => i.g && !(i.e || i.d || i.s))),
  }
}

/**
 * Kullanıcının GEÇERLİ rolü (`erp_yetki_ic` ile aynı çözüm): atanmış rol varsa o, yoksa profil rolü kodlu sistem rolü. Çözülemezse `null`.
 * Atama okunamadıysa (`atamalar` boş gelir) çağıran bu işlevi KULLANMAZ: sayı "okunamadı" gösterilir.
 */
export function gecerliRol(kullanici: { id: string; rol: string }, roller: readonly RolKaydi[], atamalar: ReadonlyMap<string, string>): RolKaydi | null {
  const atanan = atamalar.get(kullanici.id)
  if (atanan !== undefined) return roller.find((r) => r.id === atanan) ?? null
  return roller.find((r) => r.sistem && r.kod === kullanici.rol) ?? null
}

/**
 * Rol kimliği → kişi sayısı (listelenen personel). Haritada olmayan rol (müşteri rolü `user`) sayılmaz; hiç kimsesi olmayan rol 0 ile yer alır.
 * Atamalar okunamadıysa HİÇ sayı verilmez: her rol `null` ("okunamadı"; yarım sayı gösterilmez).
 */
export function rolSayilari(roller: readonly RolKaydi[], kullanicilar: readonly { id: string; rol: string }[], atamalar: ReadonlyMap<string, string>, atamaOkunamadi: boolean): ReadonlyMap<string, number | null> {
  const sayi = new Map<string, number | null>()
  for (const r of roller) if (!(r.sistem && r.kod === 'user')) sayi.set(r.id, atamaOkunamadi ? null : 0)
  if (atamaOkunamadi) return sayi
  for (const k of kullanicilar) {
    const r = gecerliRol(k, roller, atamalar)
    if (r !== null && sayi.has(r.id)) sayi.set(r.id, (sayi.get(r.id) ?? 0) + 1)
  }
  return sayi
}

/**
 * "Maliyet gören" özet kartı (OPS kararı): YALNIZ yetki verisi (`role_permissions`) okunmuşsa ve en az bir satır varsa hesaplanır; yoksa `null`
 * ("Henüz açık değil"). Sayı: geçerli rolünün `eylemler` listesinde `maliyet` bulunan listelenen personel (`erp_yetki_ic` onayla/maliyet/ayar kolu).
 */
export function maliyetGorenSayisi(veri: Extract<RolVerisi, { durum: 'tamam' }>, kullanicilar: readonly { id: string; rol: string }[]): number | null {
  if (veri.izinOkunamadi || veri.atamaOkunamadi || veri.izinler.length === 0) return null
  return kullanicilar.filter((k) => gecerliRol(k, veri.roller, veri.atamalar)?.eylemler.includes('maliyet') === true).length
}
