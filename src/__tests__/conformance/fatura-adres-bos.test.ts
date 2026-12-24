// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-FATURA-ADRES-BOS-1 · ALT-400: user_invoice_profiles.address_line, district, city NOT NULL kalkar (fatura adresi ödeme adımında sorulur).
 * Migration, geri alma ve tip dosyasını METİN olarak okur. Korunanlar:
 *   - migration üç kolonda `drop not null` içerir (set not null ya da başka kolon yok);
 *   - geri alma dosyası var ve üç kolonu `set not null` yapar;
 *   - tip dosyasında user_invoice_profiles Row, Insert, Update üç kolonu null'a açık.
 * Sabotaj kolu: her denetim bozulmuş bir kopyada KIRMIZI vermelidir.
 */

const KOK = path.resolve(__dirname, '../../..')
const MIG_YOLU = 'supabase/migrations/20261224140000_fatura_adres_bos.sql'
const GERI_YOLU = 'scripts/db/geri-alma/20261224140000_fatura_adres_bos.geri-al.sql'
const KOLONLAR = ['address_line', 'district', 'city'] as const

const oku = (g: string): string => fs.readFileSync(path.join(KOK, g), 'utf8').replace(/\r\n/g, '\n')

function kod(s: string): string {
  return s
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

function migrationTamam(m: string): boolean {
  const k = kod(m)
  return KOLONLAR.every((c) => k.includes(`alter table public.user_invoice_profiles alter column ${c} drop not null`)) && !k.includes('set not null')
}

function geriTamam(g: string): boolean {
  const k = kod(g)
  return KOLONLAR.every((c) => k.includes(`alter table public.user_invoice_profiles alter column ${c} set not null`)) && !k.includes('drop not null')
}

/** Tip dosyasındaki user_invoice_profiles bloğundan Row, Insert, Update kısımları. */
function tipBolumleri(t: string): { Row: string; Insert: string; Update: string } {
  const i = t.indexOf('      user_invoice_profiles: {')
  const j = t.indexOf('        Relationships:', i)
  const blk = t.slice(i, j)
  const row = blk.indexOf('Row: {')
  const ins = blk.indexOf('Insert: {')
  const upd = blk.indexOf('Update: {')
  return { Row: blk.slice(row, ins), Insert: blk.slice(ins, upd), Update: blk.slice(upd) }
}

function tipTamam(t: string): boolean {
  const b = tipBolumleri(t)
  return (['Row', 'Insert', 'Update'] as const).every((bolum) =>
    KOLONLAR.every((c) => new RegExp(`\\b${c}\\??: string \\| null\\b`).test(b[bolum])),
  )
}

/** Yalnız user_invoice_profiles bloğunda ilk eşleşmeyi değiştirir (başka tablo yanlışlıkla sabote edilmesin). */
function blokta(t: string, desen: RegExp, yerine: string): string {
  const i = t.indexOf('      user_invoice_profiles: {')
  const j = t.indexOf('        Relationships:', i)
  return t.slice(0, i) + t.slice(i, j).replace(desen, yerine) + t.slice(j)
}

const MIG = oku(MIG_YOLU)
const GERI = oku(GERI_YOLU)
const TIP = oku('src/types/database.types.ts')

describe('INV-FATURA-ADRES-BOS-1 · fatura adresi kolonları null kabul eder', () => {
  it('migration üç kolonda drop not null içerir, set not null içermez', () => {
    expect(migrationTamam(MIG)).toBe(true)
  })

  it('geri alma dosyası var ve üç kolonu set not null yapar', () => {
    expect(fs.existsSync(path.join(KOK, GERI_YOLU))).toBe(true)
    expect(geriTamam(GERI)).toBe(true)
  })

  it('tip dosyası: Row, Insert, Update üç kolonu null a açık', () => {
    expect(tipTamam(TIP)).toBe(true)
  })

  it('sabotaj: bir kolon eksik ya da tip bozuk kopya KIRMIZI verir', () => {
    expect(migrationTamam(MIG.replace('alter column city drop not null', 'alter column city set not null'))).toBe(false)
    expect(migrationTamam(MIG.replace('alter column district drop not null;', ''))).toBe(false)
    expect(geriTamam(GERI.replace('alter column city set not null', 'alter column city drop not null'))).toBe(false)
    expect(tipTamam(blokta(TIP, /(\n\s+district: string) \| null/, '$1'))).toBe(false)
    expect(tipTamam(blokta(TIP, /(\n\s+city\?: string) \| null/, '$1'))).toBe(false)
  })
})
