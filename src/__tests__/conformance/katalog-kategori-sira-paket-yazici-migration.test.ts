// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KTL154-SIRA-1 · KTL-154 migration'ının (paket kaynağı `katalog_kategori.sira` yazabilsin) METİN değişmezleri.
 * Davranış (uygulama, idempotentlik, geri alma) gölge Postgres'te ölçülür; bu dosya veritabanı gerektirmez.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261216120000'
const AD = `${DAMGA}_katalog_kategori_sira_paket_yazici`
const lf = (yol: string): string => fs.readFileSync(path.join(KOK, yol), 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(`supabase/migrations/${AD}.sql`)
const GERI = lf(`scripts/db/geri-alma/${AD}.geri-al.sql`)
// Değiştirilecek dizenin kaynağı: kural tablosunun gövdesini tam taşıyan son migration.
const KAYNAK = lf('supabase/migrations/20261215120000_katalog_durum_paket_yazici.sql')

const ESKI = "kart_kolonlari,kaynak,durum'"
const YENI = "kart_kolonlari,kaynak,durum,sira'"
const sqlDizesi = (s: string): string => `'${s.replace(/'/g, "''")}'`

describe('INV-KTL154-SIRA-1 · migration ve geri alma', () => {
  it('damga tek; geri alma aynı damgayla var', () => {
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('değiştirilen dize kural gövdesinde tam bir kez geçer ve katalog_kategori satırınındır', () => {
    const bas = KAYNAK.indexOf('create or replace function public.katalog_tablo_kurali(')
    const govde = KAYNAK.slice(KAYNAK.indexOf('$f$', bas) + 3, KAYNAK.indexOf('$f$', KAYNAK.indexOf('$f$', bas) + 3))
    expect(govde.split(ESKI)).toHaveLength(2)
    const once = govde.slice(0, govde.indexOf(ESKI))
    expect(once.lastIndexOf("('katalog_kategori', 'kod'")).toBeGreaterThan(-1)
    expect(once).not.toContain("('katalog_kategori_baglanti'")
  })

  it('migration ve geri alma aynı iki dizeyi ters yönde kullanır', () => {
    expect(MIG).toContain(`v_eski constant text := ${sqlDizesi(ESKI)};`)
    expect(MIG).toContain(`v_yeni constant text := ${sqlDizesi(YENI)};`)
    expect(GERI).toContain(`v_eski constant text := ${sqlDizesi(YENI)};`)
    expect(GERI).toContain(`v_yeni constant text := ${sqlDizesi(ESKI)};`)
  })

  it('zaman aşımı, tek işlem, veri yazımı ve GRANT yok, ACL kapalı', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(kod).not.toMatch(/\b(insert\s+into|delete\s+from|truncate|alter\s+table|drop\s+(table|column|function|schema))\b/i)
    expect(kod).not.toMatch(/\bgrant\b/i)
    expect(kod).not.toMatch(/set_config\(\s*'katalog\./)
    expect(kod).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })
})
