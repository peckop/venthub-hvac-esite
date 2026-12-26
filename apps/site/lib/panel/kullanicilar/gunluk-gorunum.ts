/**
 * Panel › Kullanıcılar › İşlem günlüğü saf görünüm kuralları (STS-135 PR-B): zaman, eylem türü, kimlik kısaltma. Veri `gunluk-okuma.ts`'te.
 * Sözlük bilmez: eylem türü bir ANAHTAR olarak döner, metni çağıran sözlükten çözer.
 */

const ZAMAN_DILIMI = 'Europe/Istanbul'
const bicimleyici = new Intl.DateTimeFormat('en-GB', { timeZone: ZAMAN_DILIMI, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Prototip biçimi `GG.AA.YYYY SS:DD` (işletme saat dilimi; sunucu ve istemci aynı metni üretir). Geçersiz girdi boş metin verir. */
export function gunlukZamani(iso: string): string {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  const p = Object.fromEntries(bicimleyici.formatToParts(t).map((x) => [x.type, x.value]))
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`
}

/** Bilinen eylem türleri → sözlük anahtarı (üretilmiş sözlük: oluşturdu, değiştirdi; site-ek: sildi, özel işlem, sistem rol değişimi). */
const EYLEM_ANAHTARI = {
  insert: 'ku.g-t-olustu',
  update: 'ku.g-t-degisti',
  delete: 'sy.ku-g-sildi',
  custom: 'sy.ku-g-ozel',
  role_change: 'sy.ku-g-rol-degisti',
  role_insert: 'sy.ku-g-rol-eklendi',
  role_delete: 'sy.ku-g-rol-silindi',
  role_change_service_role: 'sy.ku-g-rol-servis',
  role_insert_service_role: 'sy.ku-g-rol-eklendi-servis',
} as const

/** İşlemin türü (Değişiklik sütunu, yetki tablosu dışı satırlarda): eylemden türetilir, başka veri okunmaz. Türü belli olmayan eylem `null`. */
const TUR_ANAHTARI = {
  insert: 'ku.g-t-olustu',
  role_insert: 'ku.g-t-olustu',
  role_insert_service_role: 'ku.g-t-olustu',
  update: 'ku.g-t-degisti',
  role_change: 'ku.g-t-degisti',
  role_change_service_role: 'ku.g-t-degisti',
  delete: 'sy.ku-g-sildi',
  role_delete: 'sy.ku-g-sildi',
} as const

export function turAnahtari(eylem: string): (typeof TUR_ANAHTARI)[keyof typeof TUR_ANAHTARI] | null {
  const k = eylem.toLowerCase()
  return Object.hasOwn(TUR_ANAHTARI, k) ? TUR_ANAHTARI[k as keyof typeof TUR_ANAHTARI] : null
}

type EylemAnahtari = (typeof EYLEM_ANAHTARI)[keyof typeof EYLEM_ANAHTARI]

/** Tanınmayan eylem türü `null` (çağıran ham kodu yazar; teknik bir enum'dur, kişisel veri taşımaz). */
export function eylemAnahtari(eylem: string): EylemAnahtari | null {
  const k = eylem.toLowerCase()
  return Object.hasOwn(EYLEM_ANAHTARI, k) ? EYLEM_ANAHTARI[k as keyof typeof EYLEM_ANAHTARI] : null
}

/** Ham kimliği ekrana basmayız: ilk sekiz karakter ve üç nokta. */
export function kisaKimlik(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id
}
