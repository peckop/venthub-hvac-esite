// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-CANLI-DB-SIRA-1 (OPS-780 / ALT-332, ALT-340 ile yeniden yazıldı): canlı veritabanını okuyan üç iş master push'ta
 * üç AYRI grupta koşar; hiçbiri öbürünün sırasını uzatmaz.
 *
 * Niçin ayrı: ortak iptalsiz sıra (`queue: max`) her master birleşmesinin admin-smoke koşusunu da biriktirdi; 21 Aralık'ta
 * yedi eski smoke, Yeni site imajını ~25 dk bekletti. Şimdi:
 *  - admin-smoke: kendi grubu, `cancel-in-progress: false` + `queue: max` (ALT-344: atlanan itme, canlıyı ilgilendiren önceki commit'in smoke'unu iptal etmesin; atlanan koşu saniyeler sürer);
 *  - Yayın İmajı ve Yeni site imajı: her biri kendi iş düzeyi grubu, `cancel-in-progress: false`, `queue: max` YOK (varsayılan
 *    1 çalışan + 1 bekleyen). Not: iş akışı düzeyindeki koşulsuz `cancel-in-progress: true` (ref başına) yeni master push'unda
 *    çalışan imajı da iptal eder; telafi sonraki koşunun tüm ağacı derlemesidir (aşağıdaki "PR iptali" testi bunu kilitler).
 * PR ve elle koşumda grup koşuya özel olmalı (run_id): yoksa bir PR başka koşuyu bekletir ya da iptal eder.
 * Bedel: en çok 3 canlı okuma eşzamanlı (smoke + iki imaj); eskiden 1.
 *
 * Kapsam: yalnız canlıyı okuyan işler. `ci.yml` ve `yeni-site.yml` sahte ya da 127.0.0.1 adres kullanır, bu kümede DEĞİLDİR.
 */
const KOK = process.cwd()
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')

const IS_AKISLARI = [
  { dosya: '.github/workflows/e2e-smoke.yml', is: 'admin-smoke', grup: 'canli-db-okuma-master-smoke', cancel: 'false', queue: 'max' },
  { dosya: '.github/workflows/yayin-imaji.yml', is: 'imaj', grup: 'canli-db-imaj-yayin', cancel: 'false', queue: '' },
  { dosya: '.github/workflows/yeni-site-imaj.yml', is: 'imaj', grup: 'canli-db-imaj-yeni-site', cancel: 'false', queue: '' },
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
  for (const { dosya, is, grup, cancel, queue } of IS_AKISLARI) {
    it(`${dosya} › ${is}: master push kendi grubunda (${grup}), cancel=${cancel}, queue=${queue || "yok"}`, () => {
      const c = isConcurrency(oku(dosya), is)
      expect(c, 'iş düzeyi concurrency yok').not.toBeNull()
      expect(c!.cancel).toBe(cancel)
      expect(c!.queue, 'imajda `queue: max` olmamalı; smoke yalnız kendi grubunda sıralanır').toBe(queue)
      expect(c!.group).toContain(`github.event_name == 'push' && '${grup}'`)
      // PR/elle koşum: koşuya özel grup (run_id) — başka koşuyu bekletmez ya da iptal etmez.
      expect(c!.group).toContain('github.run_id')
    })
  }

  it('üç iş FARKLI grup adı kullanır (ortak sıra yok)', () => {
    const adlar = IS_AKISLARI.map(({ dosya, is }) => /&& '([^']+)'/.exec(isConcurrency(oku(dosya), is)?.group ?? '')?.[1])
    expect(adlar.every(Boolean)).toBe(true)
    expect(new Set(adlar).size).toBe(3)
  })

  it('iş akışı düzeyindeki PR iptali bozulmadı (PR davranışı aynı)', () => {
    expect(oku('.github/workflows/e2e-smoke.yml')).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}")
    expect(oku('.github/workflows/yayin-imaji.yml')).toMatch(/^concurrency:\n {2}group: yayin-imaji-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: true$/m)
    expect(oku('.github/workflows/yeni-site-imaj.yml')).toMatch(/^concurrency:\n {2}group: yeni-site-imaj-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: true$/m)
  })

  it('sabotaj: queue geri gelirse, imaj iptalli olursa ya da smoke ortak gruba dönerse bekçi kırmızı verir', () => {
    const imaj = oku('.github/workflows/yayin-imaji.yml')
    const queueli = imaj.replace('      cancel-in-progress: false\n', '      cancel-in-progress: false\n      queue: max\n')
    expect(isConcurrency(queueli, 'imaj')?.queue).toBe('max')
    const iptalli = imaj.replace('      cancel-in-progress: false\n', '      cancel-in-progress: true\n')
    expect(isConcurrency(iptalli, 'imaj')?.cancel).toBe('true')
    const smoke = oku('.github/workflows/e2e-smoke.yml')
    const ortak = smoke.replace('canli-db-okuma-master-smoke', 'canli-db-imaj-yayin')
    expect(isConcurrency(ortak, 'admin-smoke')?.group).not.toContain("'canli-db-okuma-master-smoke'")
    expect(isConcurrency(smoke.replace('    concurrency:\n', '    # kaldirildi\n'), 'admin-smoke')).toBeNull()
  })
})
