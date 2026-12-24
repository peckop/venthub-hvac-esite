// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-CANLI-DB-SIRA-1 (OPS-780 / ALT-332, ALT-340 ve ALT-380 ile yeniden yazıldı): canlı veritabanını okuyan üç iş master push'ta İKİ grupta koşar.
 *  - admin-smoke: kendi grubu, `cancel-in-progress: false` + `queue: max` (ALT-344).
 *  - Yayın İmajı ve Yeni site imajı: ORTAK iş düzeyi grup `canli-db-imaj`, `cancel-in-progress: false` + `queue: max` (ALT-380, OPS-846):
 *    iki `next build` canlı veritabanını aynı anda okumaz (23 Aralık zaman aşımı kümeleri). `queue: max` ŞART: varsayılan grup 1 çalışan + 1 BEKLEYEN
 *    tutar ve sonradan gelen öteki akışın işi bekleyeni düşürür (o commit'in imajı hiç üretilmez ve kıyas tabanı ilerlemezdi; yayın bu sırada başka bir commit'ten çıkar, "hiç çıkmaz" değil). İş akışı düzeyinde yalnız PR iptal edilir (`cancel-in-progress: pull_request`):
 *    master push'ta çalışan derleme yarıda kesilmez (sık birleşmede hiç tamamlanmaz, kıyas tabanı ilerlemez, her itme tüm ağacı derlerdi). PR ve elle koşumda grup koşuya özel (run_id).
 * Bedel: imajlar sıralı (toplam süre uzar), en çok 2 canlı okuma eşzamanlı (smoke + bir imaj); eskiden 3.
 *
 * Kapsam: yalnız canlıyı okuyan işler. `ci.yml` ve `yeni-site.yml` sahte ya da 127.0.0.1 adres kullanır, bu kümede DEĞİLDİR.
 */
const KOK = process.cwd()
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')

const IS_AKISLARI = [
  { dosya: '.github/workflows/e2e-smoke.yml', is: 'admin-smoke', grup: 'canli-db-okuma-master-smoke', cancel: 'false', queue: 'max' },
  { dosya: '.github/workflows/yayin-imaji.yml', is: 'imaj', grup: 'canli-db-imaj', cancel: 'false', queue: 'max' },
  { dosya: '.github/workflows/yeni-site-imaj.yml', is: 'imaj', grup: 'canli-db-imaj', cancel: 'false', queue: 'max' },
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
      expect(c!.queue, 'ortak imaj grubu `queue: max` ister (yoksa bekleyeni sonradan gelen öteki akış düşürür)').toBe(queue)
      expect(c!.group).toContain(`github.event_name == 'push' && '${grup}'`)
      // PR/elle koşum: koşuya özel grup (run_id) — başka koşuyu bekletmez ya da iptal etmez.
      expect(c!.group).toContain('github.run_id')
    })
  }

  it('ALT-425: admin-smoke PR koşuları iki şeritte FIFO (en çok 2 eşzamanlı canlı derleme), bekleyen düşmez', () => {
    const c = isConcurrency(oku('.github/workflows/e2e-smoke.yml'), 'admin-smoke')
    expect(c).not.toBeNull()
    expect(c!.group).toContain("github.event_name == 'pull_request' && format('canli-db-okuma-pr-serit-{0}'")
    expect(c!.group).toContain('github.run_number')
    expect(c!.cancel).toBe('false')
    expect(c!.queue).toBe('max')
    // Şerit ifadesini JS'te DEĞERLENDİR (metin parçası aramak yetmez: fazladan hane, startsWith, run_id ya da öncelik hatası göremez).
    const ifade = c!.group
    const parcalar = [...ifade.matchAll(/(\w+)\(format\('\{0\}', (github\.\w+)\), '(\d)'\)/g)]
    expect(parcalar.length, 'tam 5 endsWith parçası').toBe(5)
    for (const [, fn, alan] of parcalar) {
      expect(fn).toBe('endsWith')
      expect(alan).toBe('github.run_number')
    }
    expect(ifade.match(/endsWith\(/g)?.length, 'endsWith dışında çağrı yok').toBe(5)
    expect(ifade).toMatch(/\) && 'cift' \|\| 'tek'\)/)
    const ciftHaneler = parcalar.map((p) => p[3]).sort().join('')
    expect(ciftHaneler).toBe('02468')
    // 0-9 her son hane için: çift → 'cift', tek → 'tek' (GitHub ifadesinin JS karşılığı).
    for (let n = 0; n < 10; n++) {
      const sonuc = parcalar.some((p) => String(100 + n).endsWith(p[3])) && 'cift' || 'tek'
      expect(sonuc, `run_number ...${n}`).toBe(n % 2 === 0 ? 'cift' : 'tek')
    }
    // PR kolu yalnız bu şerit adını verir; run_id'ye bağlı eski PR grubu (sınırsız eşzamanlılık) yalnız son yedek kolda (schedule/dispatch).
    expect(ifade).toContain("|| format('canli-db-okuma-{0}-{1}', github.workflow, github.run_id) }}".replace(' }}', ''))
    expect(ifade.indexOf('canli-db-okuma-pr-serit-')).toBeLessThan(ifade.indexOf('github.run_id'))
  })

  it('iki imaj işi AYNI grupta, admin-smoke ayrı grupta (ALT-380)', () => {
    const adlar = IS_AKISLARI.map(({ dosya, is }) => /&& '([^']+)'/.exec(isConcurrency(oku(dosya), is)?.group ?? '')?.[1])
    expect(adlar.every(Boolean)).toBe(true)
    expect(adlar[1]).toBe(adlar[2])
    expect(adlar[0]).not.toBe(adlar[1])
    expect(new Set(adlar).size).toBe(2)
  })

  it('iş akışı düzeyinde yalnız PR iptal edilir, master push çalışan imajı kesmez (ALT-380)', () => {
    expect(oku('.github/workflows/e2e-smoke.yml')).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}")
    expect(oku('.github/workflows/yayin-imaji.yml')).toMatch(/^concurrency:\n {2}group: yayin-imaji-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}$/m)
    expect(oku('.github/workflows/yeni-site-imaj.yml')).toMatch(/^concurrency:\n {2}group: yeni-site-imaj-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}$/m)
  })

  it('sabotaj: queue kalkarsa, imaj iptalli olursa ya da smoke ortak gruba dönerse bekçi kırmızı verir', () => {
    const imaj = oku('.github/workflows/yayin-imaji.yml')
    const queuesiz = imaj.replace('      queue: max\n', '')
    expect(isConcurrency(queuesiz, 'imaj')?.queue).toBe('')
    const iptalli = imaj.replace('      cancel-in-progress: false\n', '      cancel-in-progress: true\n')
    expect(isConcurrency(iptalli, 'imaj')?.cancel).toBe('true')
    const smoke = oku('.github/workflows/e2e-smoke.yml')
    const ortak = smoke.replace('canli-db-okuma-master-smoke', 'canli-db-imaj')
    expect(isConcurrency(ortak, 'admin-smoke')?.group).not.toContain("'canli-db-okuma-master-smoke'")
    expect(isConcurrency(smoke.replace('    concurrency:\n', '    # kaldirildi\n'), 'admin-smoke')).toBeNull()
  })
})
