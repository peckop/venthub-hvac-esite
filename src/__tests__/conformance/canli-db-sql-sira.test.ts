// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-CANLI-DB-SQL-SIRA-1 (ALT-342): canlıya postgres kullanıcısıyla doğrudan SQL atan arama kapısı (catalog-integrity işi,
 * arama-davranisi.mjs, fts_search_products(…, 500)) iki sınırla çalışır:
 *  (1) sorgu başına `statement_timeout` (≤ 10 sn): postgres rolünün kendi sınırı YOKTUR; 21 Aralık 13:29-13:36Z'de tek oturum
 *      11-84 sn'lik sorgularla PostgREST'i 504/500'e düşürdü;
 *  (2) tüm koşular (PR + master) tek sırada: `queue: max` + `cancel-in-progress: false`. `queue: max` bilerek: varsayılan tek
 *      bekleyen yenisiyle değişir ve başka PR'ın ZORUNLU kapısı "cancelled" kalıp birleşmeyi kilitlerdi.
 * Kardeş bekçi: INV-CANLI-DB-SIRA-1 (imaj ve smoke işleri, `canli-db-sira.test.ts`).
 */
const KOK = process.cwd()
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')

const YAML = '.github/workflows/db-advisor.yml'
const BETIK = 'scripts/db/checks/arama-davranisi.mjs'

/** `  <is>:` işinin `    concurrency:` bloğu (group, cancel-in-progress, queue); yoksa null. */
export function isConcurrency(yaml: string, is: string): { group: string; cancel: string; queue: string } | null {
  const lines = yaml.split('\n')
  const bas = lines.findIndex((l) => l === `  ${is}:`)
  if (bas < 0) return null
  for (let i = bas + 1; i < lines.length; i++) {
    if (/^ {2}\S/.test(lines[i])) break // sonraki iş başladı
    if (lines[i] === '    concurrency:') {
      const blok = lines.slice(i + 1, i + 4)
      const al = (k: string) => blok.find((l) => l.startsWith(`      ${k}:`))?.slice(`      ${k}:`.length).trim() ?? ''
      return { group: al('group'), cancel: al('cancel-in-progress'), queue: al('queue') }
    }
  }
  return null
}

/** Betikteki `STATEMENT_TIMEOUT_MS` değeri ve `pg.Client` seçeneğinde kullanımı. */
export function timeoutDurumu(kaynak: string): { ms: number | null; istemciyeVerildi: boolean; setVeOlcum: boolean } {
  const m = /const STATEMENT_TIMEOUT_MS = (\d+)/.exec(kaynak)
  // Supavisor başlangıç parametresini atabilir (supavisor#1272): bağlantıdan sonra `set` + `show` ölçümü ve uygulanmadıysa düşme şart.
  const setVeOlcum =
    kaynak.includes('client.query(`set statement_timeout = ${STATEMENT_TIMEOUT_MS}`)') &&
    kaynak.includes('show statement_timeout') &&
    kaynak.includes('statement_timeout uygulanmadi')
  return { ms: m ? Number(m[1]) : null, setVeOlcum, istemciyeVerildi: /new pg\.Client\(\{[^}]*statement_timeout: STATEMENT_TIMEOUT_MS/.test(kaynak) }
}

describe('INV-CANLI-DB-SQL-SIRA-1', () => {
  it('catalog-integrity: tek ortak iptalsiz sıra (queue: max, cancel false)', () => {
    const c = isConcurrency(oku(YAML), 'catalog-integrity')
    expect(c, 'catalog-integrity işinde concurrency yok').not.toBeNull()
    expect(c!.group).toBe('canli-db-sql-arama')
    expect(c!.cancel).toBe('false')
    expect(c!.queue).toBe('max')
  })

  it('arama-davranisi.mjs: sorgu başına statement_timeout ≤ 10 sn ve istemciye verilmiş', () => {
    const d = timeoutDurumu(oku(BETIK))
    expect(d.ms, 'STATEMENT_TIMEOUT_MS tanımı yok').not.toBeNull()
    expect(d.ms!).toBeGreaterThan(0)
    expect(d.ms!).toBeLessThanOrEqual(10_000)
    expect(d.istemciyeVerildi, 'pg.Client seçeneğine statement_timeout verilmemiş').toBe(true)
    expect(d.setVeOlcum, 'bağlantıdan sonra set + show ölçümü yok: Supavisor başlangıç parametresini atabilir').toBe(true)
  })

  it('sabotaj: sıra ya da sınır bozulursa bekçi kırmızı verir', () => {
    const y = oku(YAML)
    expect(isConcurrency(y.replace('      queue: max\n', ''), 'catalog-integrity')?.queue).toBe('')
    expect(isConcurrency(y.replace('canli-db-sql-arama', 'canli-db-sql-arama-${{ github.run_id }}'), 'catalog-integrity')?.group).not.toBe('canli-db-sql-arama')
    expect(isConcurrency(y.replace('    concurrency:\n      group: canli-db-sql-arama\n', '    concurrency:\n      group: x\n'), 'catalog-integrity')?.group).toBe('x')
    const b = oku(BETIK)
    expect(timeoutDurumu(b.replace('    statement_timeout: STATEMENT_TIMEOUT_MS,\n', '')).istemciyeVerildi).toBe(false)
    expect(timeoutDurumu(b.replace('show statement_timeout', 'show x')).setVeOlcum).toBe(false)
    expect(timeoutDurumu(b.replace('statement_timeout uygulanmadi', 'x')).setVeOlcum).toBe(false)
    expect(timeoutDurumu(b.replace('STATEMENT_TIMEOUT_MS = 8000', 'STATEMENT_TIMEOUT_MS = 80000')).ms).toBe(80000)
    expect(timeoutDurumu(b.replace(/const STATEMENT_TIMEOUT_MS = \d+\n/, '')).ms).toBeNull()
  })
})
