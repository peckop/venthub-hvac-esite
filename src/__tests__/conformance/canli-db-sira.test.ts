// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-CANLI-DB-SIRA-1 (OPS-780 / ALT-332): canlı veritabanını okuyan üç iş master push'ta AYNI ANDA en çok bir koşar,
 * fazlası İPTAL EDİLMEZ, sıraya girer.
 *
 * Niçin bu üç özellik birlikte: GitHub concurrency grubu başına 1 çalışan + 1 bekleyen tutar; `queue: max` olmadan
 * üçüncü koşu bekleyeni iptal eder (master yayını düşer, zorunlu kontrol kaybolur). `queue: max` ise
 * `cancel-in-progress: true` ile geçersizdir. PR ve elle koşumda grup koşuya özel olmalı: yoksa bir PR başka PR'ın
 * (ya da başka iş akışının) çalışan koşusunu bekletir/iptal eder.
 *
 * Kapsam: yalnız canlıyı okuyan işler (admin-smoke, Yayın İmajı, Yeni site imajı). `ci.yml` ve `yeni-site.yml` sahte ya da
 * 127.0.0.1 adres kullanır, bu kümede DEĞİLDİR.
 */
const KOK = process.cwd()
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')

const IS_AKISLARI = [
  { dosya: '.github/workflows/e2e-smoke.yml', is: 'admin-smoke' },
  { dosya: '.github/workflows/yayin-imaji.yml', is: 'imaj' },
  { dosya: '.github/workflows/yeni-site-imaj.yml', is: 'imaj' },
]

/** `  <is>:` başlığından sonraki iş düzeyi `    concurrency:` bloğunu (üç anahtar satır) döndürür; yoksa null. */
export function isConcurrency(yaml: string, is: string): { group: string; cancel: string; queue: string } | null {
  const lines = yaml.split('\n')
  const bas = lines.findIndex((l) => l === `  ${is}:`)
  if (bas < 0) return null
  let i = bas + 1
  while (i < lines.length && (lines[i].startsWith('    ') || lines[i].trim() === '')) {
    if (lines[i] === '    concurrency:') {
      const blok = lines.slice(i + 1, i + 4)
      const al = (anahtar: string) => blok.find((l) => l.startsWith(`      ${anahtar}:`))?.slice(`      ${anahtar}:`.length).trim() ?? ''
      return { group: al('group'), cancel: al('cancel-in-progress'), queue: al('queue') }
    }
    if (lines[i].startsWith('    steps:')) break
    i++
  }
  return null
}

describe('INV-CANLI-DB-SIRA-1', () => {
  for (const { dosya, is } of IS_AKISLARI) {
    it(`${dosya} › ${is}: master push ortak grupta, iptalsiz sırada`, () => {
      const c = isConcurrency(oku(dosya), is)
      expect(c, 'iş düzeyi concurrency yok').not.toBeNull()
      expect(c!.cancel).toBe('false')
      expect(c!.queue).toBe('max')
      expect(c!.group).toContain("github.event_name == 'push' && 'canli-db-okuma-master'")
      // PR/elle koşum: koşuya özel grup (run_id) — başka koşuyu bekletmez ya da iptal etmez.
      expect(c!.group).toContain('github.run_id')
    })
  }

  it('üç iş AYNI ortak grup adını kullanır', () => {
    const adlar = IS_AKISLARI.map(({ dosya, is }) => /'(canli-db-okuma-master)'/.exec(isConcurrency(oku(dosya), is)?.group ?? '')?.[1])
    expect(adlar).toEqual(['canli-db-okuma-master', 'canli-db-okuma-master', 'canli-db-okuma-master'])
  })

  it('iş akışı düzeyindeki PR iptali bozulmadı (PR davranışı aynı)', () => {
    expect(oku('.github/workflows/e2e-smoke.yml')).toContain("cancel-in-progress: ${{ github.event_name != 'push' }}")
    expect(oku('.github/workflows/yayin-imaji.yml')).toMatch(/^concurrency:\n {2}group: yayin-imaji-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: true$/m)
    expect(oku('.github/workflows/yeni-site-imaj.yml')).toMatch(/^concurrency:\n {2}group: yeni-site-imaj-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: true$/m)
  })

  it('sabotaj: queue satırı silinirse ya da cancel true olursa bekçi kırmızı verir', () => {
    const iyi = oku('.github/workflows/e2e-smoke.yml')
    const queuesiz = iyi.replace('      queue: max\n', '')
    expect(isConcurrency(queuesiz, 'admin-smoke')?.queue).toBe('')
    const iptalli = iyi.replace('      cancel-in-progress: false\n      queue: max', '      cancel-in-progress: true\n      queue: max')
    expect(isConcurrency(iptalli, 'admin-smoke')?.cancel).toBe('true')
    expect(isConcurrency(iyi.replace('    concurrency:\n', '    # kaldirildi\n'), 'admin-smoke')).toBeNull()
  })
})
