import { describe, expect, it } from 'vitest'

import { eylemAnahtari, gunlukZamani, kisaKimlik, turAnahtari } from './gunluk-gorunum'

/** İşlem günlüğü görünüm kuralları (STS-135 PR-B). Beklenen değerler elle yazılmıştır. */
describe('gunlukZamani', () => {
  it('prototip biçimi GG.AA.YYYY SS:DD, İstanbul saati (UTC+3)', () => {
    expect(gunlukZamani('2026-12-05T10:07:00Z')).toBe('05.12.2026 13:07')
  })
  it('gece yarısı sınırı: UTC 21:30 ertesi günün 00:30\'udur, saat 24 yazılmaz', () => {
    expect(gunlukZamani('2026-12-05T21:30:00Z')).toBe('06.12.2026 00:30')
  })
  it('geçersiz girdi "—"', () => {
    expect(gunlukZamani('yok')).toBe('—')
    expect(gunlukZamani('')).toBe('—')
  })
})

describe('eylemAnahtari', () => {
  it('bilinen beş eylem türü (büyük küçük harf fark etmez)', () => {
    expect(eylemAnahtari('INSERT')).toBe('ku.g-t-olustu')
    expect(eylemAnahtari('UPDATE')).toBe('ku.g-t-degisti')
    expect(eylemAnahtari('DELETE')).toBe('sy.ku-g-sildi')
    expect(eylemAnahtari('CUSTOM')).toBe('sy.ku-g-ozel')
    expect(eylemAnahtari('role_change_service_role')).toBe('sy.ku-g-rol-servis')
    expect(eylemAnahtari('update')).toBe('ku.g-t-degisti')
  })
  it('DB\'de gerçekten yazılan rol eylemleri etiketlidir', () => {
    expect(eylemAnahtari('role_change')).toBe('sy.ku-g-rol-degisti')
    expect(eylemAnahtari('role_insert')).toBe('sy.ku-g-rol-eklendi')
    expect(eylemAnahtari('role_delete')).toBe('sy.ku-g-rol-silindi')
    expect(eylemAnahtari('role_insert_service_role')).toBe('sy.ku-g-rol-eklendi-servis')
  })
  it('işlem türü: eylemden türetilir; türü belli olmayan null', () => {
    expect(turAnahtari('INSERT')).toBe('ku.g-t-olustu')
    expect(turAnahtari('role_insert_service_role')).toBe('ku.g-t-olustu')
    expect(turAnahtari('role_change')).toBe('ku.g-t-degisti')
    expect(turAnahtari('DELETE')).toBe('sy.ku-g-sildi')
    expect(turAnahtari('role_delete')).toBe('sy.ku-g-sildi')
    expect(turAnahtari('CUSTOM')).toBeNull()
    expect(turAnahtari('constructor')).toBeNull()
  })
  it('tanınmayan tür null (çağıran ham kodu yazar); prototip anahtarı gibi davranmaz', () => {
    expect(eylemAnahtari('TRUNCATE')).toBeNull()
    expect(eylemAnahtari('constructor')).toBeNull()
    expect(eylemAnahtari('')).toBeNull()
  })
})

describe('kisaKimlik', () => {
  it('uzun kimlik sekiz karakter ve üç nokta; kısa olduğu gibi', () => {
    expect(kisaKimlik('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).toBe('aaaaaaaa…')
    expect(kisaKimlik('kisa')).toBe('kisa')
  })
})
