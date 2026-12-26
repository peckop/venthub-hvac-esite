import { describe, expect, it } from 'vitest'

import { type GunlukCsvMetni, gunlukCsv } from './gunluk-csv'
import { gunluguCoz } from './gunluk-okuma'

/** İşlem günlüğü CSV'si (STS-138): sütunlar, kişisel veri sınırı, değer kümesi ve formül koruması. Ağ yok; canlı veritabanı ölçülmedi. */
const AKTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const SATIR = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ROL_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const TAM_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

const ISLEM: Readonly<Record<string, string>> = { insert: 'Oluşturdu', update: 'Değiştirdi', delete: 'Sildi', custom: 'Özel işlem', role_insert: 'Rol eklendi' }
const TUR: Readonly<Record<string, string>> = { insert: 'Oluşturdu', role_insert: 'Oluşturdu', update: 'Değiştirdi', delete: 'Sildi' }
const TABLO: Readonly<Record<string, string>> = { user_profiles: 'Kullanıcılar', role_permissions: 'Yetki matrisi', admin_audit_log: 'İşlem günlüğü' }
const METIN: GunlukCsvMetni = {
  tarih: 'Tarih',
  kim: 'Kim',
  kayit: 'Kayıt',
  islem: 'İşlem',
  degisim: 'Eski → yeni',
  bilinmiyor: 'Bilinmiyor',
  gizlendi: 'gizlendi',
  islemAdi: (e) => (e === null ? '—' : (ISLEM[e.toLowerCase()] ?? 'Diğer')),
  tabloAdi: (t) => (t === null ? '—' : (TABLO[t] ?? t)),
  turAdi: (e, islem) => {
    const t = e === null ? undefined : TUR[e.toLowerCase()]
    return t === undefined || t === islem ? null : t
  },
  rolAdi: (k) => (k === 'sales' ? 'Satış' : k),
  alanAdi: (a) => (a === 'siparis' ? 'Sipariş' : a),
}

const HAM = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id: `g${n}`, at: '2026-12-05T10:07:00Z', actor: AKTOR, table_name: 'user_profiles', row_pk: SATIR, action: 'UPDATE', ...ek })
const coz = (satirlar: Record<string, unknown>[]) => {
  const k = gunluguCoz(satirlar)
  if (k === null) throw new Error('bozuk örnek')
  return k
}
/** BOM'suz satırlar → hücreler (her hücre tırnaklı, ayraç `;`, CRLF). */
const hucreler = (csv: string): string[][] =>
  csv
    .replace(/^\uFEFF/, '')
    .split('\r\n')
    .filter((s) => s !== '')
    .map((s) => s.slice(1, -1).split('";"'))

describe('gunlukCsv: biçim', () => {
  it('BOM, ; ayracı, CRLF; sütun sırası Tarih, Kim, Kayıt, İşlem, Eski → yeni', () => {
    const csv = gunlukCsv(coz([HAM(1, { e_role: 'viewer', y_role: 'sales' })]), METIN, 'tr')
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(csv.replace(/^\uFEFF/, '').split('\r\n')).toEqual(['"Tarih";"Kim";"Kayıt";"İşlem";"Eski → yeni"', '"05.12.2026 13:07";"aaaaaaaa…";"Kullanıcılar · bbbbbbbb…";"Değiştirdi";"role: viewer → Satış"', ''])
  })

  it('kayıt sırası korunur (en yeni önce okumanın sırası); boş liste yalnız başlık verir', () => {
    const csv = gunlukCsv(coz([HAM(1, { at: '2026-12-06T10:00:00Z' }), HAM(2, { at: '2026-12-05T10:00:00Z' })]), METIN, 'tr')
    expect(hucreler(csv).map((h) => h[0])).toEqual(['Tarih', '06.12.2026 13:00', '05.12.2026 13:00'])
    expect(hucreler(gunlukCsv([], METIN, 'tr'))).toHaveLength(1)
  })

  it('Kim: aktör yoksa "Bilinmiyor"; aktör UUID değilse serbest metin hücreye GİRMEZ', () => {
    const csv = gunlukCsv(coz([HAM(1, { actor: null }), HAM(2, { actor: 'Ayşe Yılmaz' }), HAM(3, { actor: '' })]), METIN, 'tr')
    expect(hucreler(csv).map((h) => h[1])).toEqual(['Kim', 'Bilinmiyor', 'Bilinmiyor', 'Bilinmiyor'])
    expect(csv).not.toContain('Ayşe')
  })

  it('Kayıt: okunur tablo adı; satır kimliği varsa kısaltılmış, UUID değilse ya da yoksa yalnız tablo adı', () => {
    const csv = gunlukCsv(coz([HAM(1), HAM(2, { row_pk: null }), HAM(3, { row_pk: 'serbest metin' }), HAM(4, { table_name: 'user profiles!' })]), METIN, 'tr')
    expect(hucreler(csv).map((h) => h[2])).toEqual(['Kayıt', 'Kullanıcılar · bbbbbbbb…', 'Kullanıcılar', 'Kullanıcılar', '— · bbbbbbbb…'])
  })

  it('İşlem: tanınan eylem okunur ad, tanınmayan "Diğer", teknik ada uymayan "—"', () => {
    const csv = gunlukCsv(coz([HAM(1, { action: 'CUSTOM' }), HAM(2, { action: 'MAKE_COFFEE' }), HAM(3, { action: 'a b' })]), METIN, 'tr')
    expect(hucreler(csv).map((h) => h[3])).toEqual(['İşlem', 'Özel işlem', 'Diğer', '—'])
  })
})

describe('gunlukCsv: Eski → yeni yalnız yetki tablolarında ve izinli değer kümesinde', () => {
  it('yetki tablosunda alan: eski → yeni; bayraklar ve bölüm adı okunur; rol_id kısaltılır (tam UUID yok)', () => {
    const csv = gunlukCsv(
      coz([HAM(1, { table_name: 'role_permissions', action: 'UPDATE', e_alan: 'siparis', y_alan: 'fiyat', e_g: 'true', y_g: 'false', e_rol_id: null, y_rol_id: ROL_ID })]),
      METIN,
      'tr',
    )
    const h = hucreler(csv)[1]
    expect(h?.[4]).toBe('rol_id: — → cccccccc… · alan: Sipariş → fiyat · g: true → false')
    expect(csv).not.toMatch(TAM_UUID)
  })

  it('kümeye girmeyen değer "gizlendi" olur ve ham değer dosyaya hiçbir yerde girmez', () => {
    const csv = gunlukCsv(coz([HAM(1, { table_name: 'role_permissions', e_alan: 'ali@example.com', y_alan: '+905551112233', e_g: 'belki', y_g: 'false', e_role: 'Ali Veli', y_role: '198.51.100.9' })]), METIN, 'tr')
    expect(hucreler(csv)[1]?.[4]).toBe('role: gizlendi → gizlendi · alan: gizlendi → gizlendi · g: gizlendi → false')
    for (const sir of ['ali@example.com', '905551112233', 'belki', 'Ali Veli', '198.51.100.9']) expect(csv).not.toContain(sir)
  })

  it('yetki tablosu DIŞINDA değer yazılmaz: yalnız işlem türü (işlemle aynıysa boş)', () => {
    const csv = gunlukCsv(
      coz([
        HAM(1, { table_name: 'orders', action: 'UPDATE', e_role: 'viewer', y_role: 'sales' }),
        HAM(2, { table_name: 'orders', action: 'ROLE_INSERT', e_role: 'sales' }),
        HAM(3, { table_name: 'admin_audit_log', action: 'CUSTOM' }),
      ]),
      METIN,
      'tr',
    )
    expect(hucreler(csv).map((h) => h[4])).toEqual(['Eski → yeni', '', 'Oluşturdu', ''])
    expect(csv).not.toContain('viewer')
    expect(csv).not.toContain('Satış')
  })

  it('dışa aktarma izinin kendi satırı okunur tablo adı alır (ham admin_audit_log yazılmaz)', () => {
    const csv = gunlukCsv(coz([HAM(1, { table_name: 'admin_audit_log', action: 'CUSTOM', row_pk: null })]), METIN, 'tr')
    expect(hucreler(csv)[1]?.[2]).toBe('İşlem günlüğü')
    expect(csv).not.toContain('admin_audit_log')
  })
})

describe('gunlukCsv: KİŞİSEL VERİ', () => {
  it('ham yanıtta e-posta, ad, telefon, IP ve ham değer sızsa bile dosyada YOK; tam UUID yok', () => {
    const csv = gunlukCsv(
      coz([
        HAM(1, { e_email: 'gizli@example.com', y_full_name: 'Gizli Kisi', y_phone: '+905551112233', y_ip: '198.51.100.9', e_role: 'ali@example.com', y_role: 'sales' }),
        HAM(2, { table_name: 'role_permissions', y_name: 'Veli', e_address: 'Sokak 1', y_rol_id: ROL_ID }),
      ]),
      METIN,
      'tr',
    )
    for (const sir of ['gizli@example.com', 'Gizli', 'Kisi', '905551112233', '198.51.100.9', 'ali@example.com', 'Veli', 'Sokak']) expect(csv).not.toContain(sir)
    expect(csv).not.toMatch(TAM_UUID)
    expect(csv).not.toContain('@')
    // Her gövde satırı tam beş hücredir: fazladan sütun açılamaz.
    expect(hucreler(csv).every((h) => h.length === 5)).toBe(true)
  })
})

describe('gunlukCsv: formül enjeksiyonu (= + - @) her sütunda', () => {
  const dusman: GunlukCsvMetni = {
    ...METIN,
    tarih: '=1+1',
    kim: '+kim',
    kayit: '-kayit',
    islem: '@islem',
    degisim: '=degisim',
    islemAdi: () => '=cmd|calc',
    tabloAdi: () => '+HYPERLINK("x")',
    turAdi: () => '-2+3',
    bilinmiyor: '@bilinmiyor',
  }

  it('başlık ve gövde hücreleri tırnak önekiyle başlar; hiçbir hücre tetikleyiciyle başlamaz', () => {
    const csv = gunlukCsv(coz([HAM(1, { actor: null, table_name: 'orders', row_pk: null })]), dusman, 'tr')
    const satirlar = hucreler(csv)
    expect(satirlar).toHaveLength(2)
    for (const h of satirlar.flat()) expect(h, h).not.toMatch(/^[\s\u0000-\u001F]*[=+\-@]/)
    expect(satirlar[0]).toEqual(["'=1+1", "'+kim", "'-kayit", "'@islem", "'=degisim"])
    expect(satirlar[1]?.slice(1)).toEqual(["'@bilinmiyor", `'+HYPERLINK(""x"")`, "'=cmd|calc", "'-2+3"])
  })
})
