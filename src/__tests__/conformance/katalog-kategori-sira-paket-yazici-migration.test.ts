// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KTL154-SIRA-1 · KTL-154 migration'ının (paket kaynağı `katalog_kategori.sira` ve `katalog_marka.sira` yazabilsin; KTL-157 aynı migration'da) METİN değişmezleri.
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

/** [değiştirilen dize, ait olduğu satırın başı, sonraki satırın başı] */
const DIZELER = [
  ["kart_kolonlari,kaynak,durum'", "('katalog_kategori', 'kod'", "('katalog_kategori_baglanti'"],
  ["merkez,grup,web_url,kaynak,durum'", "('katalog_marka', 'kod'", "('katalog_ust_aile'"],
] as const
const sqlDizesi = (s: string): string => `'${s.replace(/'/g, "''")}'`

describe('INV-KTL154-SIRA-1 · migration ve geri alma', () => {
  it('damga tek; geri alma aynı damgayla var', () => {
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('değiştirilen iki dize kural gövdesinde birer kez geçer ve kendi tablosunun satırındadır', () => {
    const bas = KAYNAK.indexOf('create or replace function public.katalog_tablo_kurali(')
    const govde = KAYNAK.slice(KAYNAK.indexOf('$f$', bas) + 3, KAYNAK.indexOf('$f$', KAYNAK.indexOf('$f$', bas) + 3))
    for (const [dize, kendi, sonraki] of DIZELER) {
      expect(govde.split(dize)).toHaveLength(2)
      const yer = govde.indexOf(dize)
      expect(yer).toBeGreaterThan(govde.indexOf(kendi))
      expect(yer).toBeLessThan(govde.indexOf(sonraki))
    }
  })

  it('migration ve geri alma aynı iki dizeyi kullanır; ek yalnız `,sira`', () => {
    const dizi = `array[${DIZELER.map(([dize]) => sqlDizesi(dize)).join(', ')}]`
    expect(MIG).toContain(`foreach v_eski in array ${dizi} loop`)
    expect(GERI).toContain(`foreach v_yeni in array ${dizi} loop`)
    expect(MIG).toContain("v_yeni := left(v_eski, -1) || ',sira''';")
    expect(GERI).toContain("v_eski := left(v_yeni, -1) || ',sira''';")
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
