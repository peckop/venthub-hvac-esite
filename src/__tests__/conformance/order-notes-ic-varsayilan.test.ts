// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ORDER-NOTES-IC-1 · STS-109: order_notes.is_internal varsayılanı true (alanı göndermeyen yazım iç nottur).
 * Migration ve geri alma dosyasını METİN olarak okur. Korunanlar:
 *   - migration tek kolonun varsayılanını true yapar, başka kolona/tabloya, politikaya ya da veriye dokunmaz;
 *   - geri alma dosyası var ve varsayılanı false yapar;
 *   - order_notes'a yazan Edge dosyası alanı AÇIKÇA gönderir (varsayılana güvenmez).
 * Sabotaj kolu: her denetim bozulmuş bir kopyada KIRMIZI vermelidir.
 */

const KOK = path.resolve(__dirname, '../../..')
const MIG_YOLU = 'supabase/migrations/20261225080000_order_notes_ic_varsayilan.sql'
const GERI_YOLU = 'scripts/db/geri-alma/20261225080000_order_notes_ic_varsayilan.geri-al.sql'
const EDGE_YOLU = 'supabase/functions/release-expired-reservations/index.ts'

const oku = (g: string): string => fs.readFileSync(path.join(KOK, g), 'utf8').replace(/\r\n/g, '\n')

function kod(s: string): string {
  return s
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

/** Deyim listesi (boş olmayanlar, küçük harf, tek boşluk). Beklenenden FAZLA ya da FARKLI deyim varsa dosya geçersizdir. */
function deyimler(s: string): string[] {
  return kod(s)
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d.length > 0)
}

const TABLOLAR = ['order_notes', 'order_attachments']
const ayar = (d: boolean): string[] => TABLOLAR.map((t) => `alter table public.${t} alter column is_internal set default ${d}`)

function migrationTamam(m: string): boolean {
  const d = deyimler(m)
  const veri = d.filter((x) => !/^(set |begin$|commit$)/.test(x))
  return JSON.stringify(veri) === JSON.stringify(ayar(true))
}

function geriTamam(g: string): boolean {
  const d = deyimler(g)
  const veri = d.filter((x) => !/^(set |set local |begin$|commit$)/.test(x))
  return JSON.stringify(veri) === JSON.stringify(ayar(false))
}

/** Edge'deki her order_notes yazımı is_internal alanını açıkça verir. */
function edgeAcik(e: string): boolean {
  const yazimlar = [...e.matchAll(/from\('order_notes'\)\s*\.insert\(\{([\s\S]*?)\}\)/g)]
  return yazimlar.length > 0 && yazimlar.every((y) => /is_internal\s*:/.test(y[1] ?? ''))
}

const MIG = oku(MIG_YOLU)
const GERI = oku(GERI_YOLU)
const EDGE = oku(EDGE_YOLU)

describe('INV-ORDER-NOTES-IC-1 · sipariş notu varsayılanı iç not', () => {
  it('migration yalnız is_internal varsayılanını true yapar', () => {
    expect(migrationTamam(MIG)).toBe(true)
  })

  it('geri alma dosyası var ve varsayılanı false yapar', () => {
    expect(fs.existsSync(path.join(KOK, GERI_YOLU))).toBe(true)
    expect(geriTamam(GERI)).toBe(true)
  })

  it('Edge yazımı is_internal alanını açıkça gönderir', () => {
    expect(edgeAcik(EDGE)).toBe(true)
  })

  it('sabotaj: bozulmuş kopyalar KIRMIZI verir', () => {
    expect(migrationTamam(MIG.replace('set default true', 'set default false'))).toBe(false)
    expect(migrationTamam(MIG.replace('commit;', 'update public.order_notes set note = note;\ncommit;'))).toBe(false)
    expect(migrationTamam(MIG.replace('commit;', 'truncate public.order_notes;\ncommit;'))).toBe(false)
    expect(migrationTamam(MIG.replace(/alter table public\.order_attachments[^;]*;/, ''))).toBe(false)
    expect(geriTamam(GERI.replace('set default false', 'set default true'))).toBe(false)
    expect(edgeAcik(EDGE.replace(/is_internal\s*:\s*true/, 'x: 1'))).toBe(false)
  })
})
