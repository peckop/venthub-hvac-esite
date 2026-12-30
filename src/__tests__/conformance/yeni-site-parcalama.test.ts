// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-PARCA-1 (ALT-493): yeni site kapısı (`.github/workflows/yeni-site.yml`) tek iş iken 15 dakikalık sınırda kesiliyordu (Vitest 600 sn tek başına). Üç parçaya bölündü
 * ve ZORUNLU KONTROL ADI `yeni-site` toplayıcı olarak kaldı. Bu bekçi şunları ölçer:
 *  1. Toplayıcı `yeni-site` iki parça işine `needs` ile bağlı, `if: always()` (öncül düşünce atlanıp yeşil sayılamaz) ve her parçanın sonucunu `success` ile kıyaslar.
 *  2. Vitest parçası `--shard=<n>/<strategy.job-total>`: matris ile toplam sayı arasında uyuşmazlık olamaz (dosya sessizce düşmez); `fail-fast: false`.
 *  3. Tip, lint ve derleme `yeni-site-derleme` işinde; Vitest komutu başka yerde YOK (sınav silinmedi, aynı komut parçalara bölündü).
 *  4. Hiçbir iş süre sınırını 15 dakikanın üstüne çıkarmadı (çözüm sınırı yükseltmek değildir) ve işlere `continue-on-error` konmadı.
 * Sabotaj kolları AYNI ayrıştırıcıyı bozulmuş metne uygular.
 */
const KOK = process.cwd()
const oku = (yol: string) => fs.readFileSync(path.join(KOK, yol), 'utf8').replace(/\r\n/g, '\n')

/** `  <ad>:` işinin metni (bir sonraki iş ya da dosya sonuna dek); yoksa boş. */
function isBlogu(yaml: string, ad: string): string {
  const bas = yaml.search(new RegExp(`^ {2}${ad}:\\n`, 'm'))
  if (bas < 0) return ''
  const kalan = yaml.slice(bas + 1)
  const son = kalan.slice(kalan.indexOf('\n') + 1).search(/^ {2}[a-z][a-z0-9-]*:\n/m)
  return son < 0 ? kalan : kalan.slice(0, kalan.indexOf('\n') + 1 + son)
}

const YORUMSUZ = (m: string) =>
  m
    .split('\n')
    .filter((s) => !s.trimStart().startsWith('#'))
    .join('\n')

function sorunlar(yaml: string): string[] {
  const s: string[] = []
  const govde = YORUMSUZ(yaml)
  const toplayici = YORUMSUZ(isBlogu(yaml, 'yeni-site'))
  const derleme = YORUMSUZ(isBlogu(yaml, 'yeni-site-derleme'))
  const test = YORUMSUZ(isBlogu(yaml, 'yeni-site-test'))
  if (toplayici === '') return ['toplayıcı `yeni-site` işi yok (zorunlu kontrol adı)']
  if (derleme === '') s.push('`yeni-site-derleme` işi yok')
  if (test === '') s.push('`yeni-site-test` işi yok')
  if (!/^ {4}needs: \[yeni-site-derleme, yeni-site-test\]$/m.test(toplayici)) s.push('toplayıcı iki parça işine bağlı değil')
  if (!/^ {4}if: \$\{\{ always\(\) \}\}$/m.test(toplayici)) s.push('toplayıcı `always()` değil (öncül düşünce atlanır, atlanan kontrol yeşil sayılır)')
  if (/needs\.yeni-site-derleme\.result \}\}/.test(toplayici) === false || /needs\.yeni-site-test\.result \}\}/.test(toplayici) === false) s.push('toplayıcı iki parçanın sonucunu okumuyor')
  if (!/"\$\{SONUC_DERLEME\}" != "success"/.test(toplayici) || !/"\$\{SONUC_TEST\}" != "success"/.test(toplayici)) s.push('toplayıcı her parçanın `success` olduğunu kıyaslamıyor')
  if (!/exit 1/.test(toplayici)) s.push('toplayıcı kırmızı bitmiyor')
  if (!/--shard=\$\{\{ matrix\.parca \}\}\/\$\{\{ strategy\.job-total \}\}/.test(test)) s.push('Vitest parçası `--shard=<n>/strategy.job-total` değil')
  if (!/fail-fast: false/.test(test)) s.push('matris fail-fast: false değil')
  const parcalar = /parca: \[([^\]]*)\]/.exec(test)?.[1]?.split(',').map((x) => x.trim()) ?? []
  if (parcalar.join(',') !== '1,2,3') s.push(`matris parçaları 1,2,3 değil: ${parcalar.join(',')}`)
  if (!/name: yeni-site-test \(\$\{\{ matrix\.parca \}\}\/3\)/.test(test)) s.push('parça adı toplam 3 ile uyuşmuyor')
  if (!/pnpm exec tsc -p apps\/site\/tsconfig\.json --noEmit/.test(derleme)) s.push('tip denetimi yeni-site-derleme işinde değil')
  if (!/pnpm exec eslint --config apps\/site\/eslint\.config\.mjs --max-warnings 0 apps\/site/.test(derleme)) s.push('lint yeni-site-derleme işinde değil')
  if (!/pnpm --filter @venthub\/site build/.test(derleme)) s.push('derleme yeni-site-derleme işinde değil')
  if (/vitest/.test(derleme) || /vitest/.test(toplayici)) s.push('Vitest parça işi dışında koşuyor (yinelenir ya da parçalanmaz)')
  if ((govde.match(/vitest run/g) ?? []).length !== 1) s.push('Vitest komutu tam bir yerde olmalı')
  for (const [ad, blok] of [['yeni-site-derleme', derleme], ['yeni-site-test', test], ['yeni-site', toplayici]] as const) {
    const sinir = Number(/timeout-minutes: (\d+)/.exec(blok)?.[1] ?? '999')
    if (sinir > 15) s.push(`${ad}: süre sınırı 15 dakikanın üstünde (${sinir}); çözüm sınırı yükseltmek değildir`)
    if (/continue-on-error/.test(blok)) s.push(`${ad}: continue-on-error var (kırmızı parça yeşil görünür)`)
  }
  return s
}

describe('INV-YENI-SITE-PARCA-1: yeni site kapısı parçalara bölünmüş, toplayıcı yeni-site', () => {
  const yol = '.github/workflows/yeni-site.yml'
  const y = () => oku(yol)

  it('bugünkü iş akışı sorunsuz', () => {
    expect(sorunlar(y())).toEqual([])
  })

  it('`paths:` yok (yol süzgeci bilinçli yok, zorunlu kontrol atlanmasın)', () => {
    expect(YORUMSUZ(y())).not.toMatch(/^ {2}paths:|^ {6}paths:/m)
  })

  describe('sabotaj', () => {
    const boz = (bul: string, yerine: string): string => {
      const m = y()
      expect(m, `bozulacak metin bulunamadı: ${bul}`).toContain(bul)
      return m.replace(bul, yerine)
    }

    it('toplayıcıdaki `always()` kalkarsa kırmızı (düşen parça atlanıp yeşil sayılırdı)', () => {
      const bozuk = boz('    if: ${{ always() }}\n', '')
      expect(sorunlar(bozuk).join('|')).toContain('always()')
    })
    it('toplayıcı yalnız tek parçaya bağlanırsa kırmızı', () => {
      const bozuk = boz('    needs: [yeni-site-derleme, yeni-site-test]', '    needs: [yeni-site-derleme]')
      expect(sorunlar(bozuk).join('|')).toContain('bağlı değil')
    })
    it('toplayıcı `success` yerine `failure` kıyaslarsa kırmızı (iptal/atlanan geçerdi)', () => {
      const bozuk = boz('[ "${SONUC_TEST}" != "success" ]', '[ "${SONUC_TEST}" = "failure" ]')
      expect(sorunlar(bozuk).join('|')).toContain('`success` olduğunu')
    })
    it('toplayıcının `exit 1`i silinirse kırmızı', () => {
      const bozuk = boz('            exit 1\n          fi', '            true\n          fi')
      expect(sorunlar(bozuk).join('|')).toContain('kırmızı bitmiyor')
    })
    it('parça sayısı matriste 3 iken komutta sabit yazılırsa kırmızı (uyuşmazlık: dosya düşer)', () => {
      const bozuk = boz('--shard=${{ matrix.parca }}/${{ strategy.job-total }}', '--shard=${{ matrix.parca }}/4')
      expect(sorunlar(bozuk).join('|')).toContain('job-total')
    })
    it('matristen bir parça silinirse kırmızı', () => {
      const bozuk = boz('parca: [1, 2, 3]', 'parca: [1, 2]')
      expect(sorunlar(bozuk).join('|')).toContain('1,2,3 değil')
    })
    it('fail-fast açılırsa kırmızı', () => {
      const bozuk = boz('      fail-fast: false\n', '')
      expect(sorunlar(bozuk).join('|')).toContain('fail-fast')
    })
    it('süre sınırı 15 dakikanın üstüne çıkarılırsa kırmızı', () => {
      const m = y()
      const i = m.indexOf('  yeni-site-test:')
      const bozuk = m.slice(0, i) + m.slice(i).replace('timeout-minutes: 15', 'timeout-minutes: 30')
      expect(sorunlar(bozuk).join('|')).toContain('süre sınırı')
    })
    it('parça işine continue-on-error konursa kırmızı', () => {
      const bozuk = boz('    name: yeni-site-test (${{ matrix.parca }}/3)\n', '    name: yeni-site-test (${{ matrix.parca }}/3)\n    continue-on-error: true\n')
      expect(sorunlar(bozuk).join('|')).toContain('continue-on-error')
    })
    it('Vitest ikinci yerde de koşarsa (yinelenir) kırmızı', () => {
      const bozuk = boz('      - name: Install dependencies\n        run: pnpm install --frozen-lockfile --prefer-offline --ignore-scripts\n\n      - name: Tip denetimi', '      - name: Install dependencies\n        run: pnpm install --frozen-lockfile --prefer-offline --ignore-scripts\n\n      - name: Vitest ikinci\n        run: pnpm --filter @venthub/site exec vitest run\n\n      - name: Tip denetimi')
      expect(sorunlar(bozuk).join('|')).toMatch(/yinelenir|tam bir yerde/)
    })
    it('toplayıcı işi silinirse kırmızı (zorunlu kontrol adı yok olur)', () => {
      const m = y()
      const i = m.indexOf('  yeni-site:\n')
      const j = m.indexOf('  # ═', i)
      expect(i).toBeGreaterThan(0)
      expect(sorunlar(m.slice(0, i) + m.slice(j)).join('|')).toContain('toplayıcı `yeni-site` işi yok')
    })
  })
})
