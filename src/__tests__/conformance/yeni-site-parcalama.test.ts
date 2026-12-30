// @vitest-environment node
import { spawnSync } from 'node:child_process'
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

/** Toplayıcı adımının `run: |` gövdesi ve `needs.<iş>.result` ortam eşlemesi (değişken adı -> iş adı). */
function toplayiciBetigi(yaml: string): { betik: string; esleme: Record<string, string> } | null {
  const blok = isBlogu(yaml, 'yeni-site')
  const esleme: Record<string, string> = {}
  for (const m of blok.matchAll(/^ {10}(\w+): \$\{\{ needs\.([\w-]+)\.result \}\}$/gm)) esleme[m[1] as string] = m[2] as string
  const satirlar = blok.split('\n')
  const bas = satirlar.findIndex((s) => /^ {8}run: \|$/.test(s))
  if (bas < 0) return null
  const govde: string[] = []
  for (const s of satirlar.slice(bas + 1)) {
    if (s.trim() !== '' && !s.startsWith(' '.repeat(10))) break
    govde.push(s.slice(10))
  }
  return { betik: govde.join('\n'), esleme }
}

const SONUCLAR = ['success', 'failure', 'cancelled', 'skipped'] as const

/**
 * Toplayıcı betiğini GERÇEKTEN çalıştırır (bash, iş akışından çıkarılmış metin): iki parça sonucunun 16 birleşiminde yalnız (success, success) 0 ile bitmeli;
 * başka her birleşim sıfırdan farklı çıkmalı (kırmızı, iptal ve atlanan parça yeşil sayılamaz).
 */
function toplayiciDavranisSorunlari(yaml: string): string[] {
  const t = toplayiciBetigi(yaml)
  if (t === null) return ['toplayıcı `run: |` betiği çıkarılamadı']
  const degiskenler = Object.keys(t.esleme)
  if (degiskenler.length !== 2) return [`toplayıcı iki parça sonucu okumalı, bulunan: ${degiskenler.length}`]
  const s: string[] = []
  for (const a of SONUCLAR) {
    for (const b of SONUCLAR) {
      const ortam = { ...process.env, [degiskenler[0] as string]: a, [degiskenler[1] as string]: b }
      const sonuc = spawnSync('bash', ['-c', t.betik], { env: ortam, encoding: 'utf8' })
      const yesil = sonuc.status === 0
      const beklenen = a === 'success' && b === 'success'
      if (yesil !== beklenen) s.push(`${degiskenler[0]}=${a} ${degiskenler[1]}=${b}: çıkış ${String(sonuc.status)} (beklenen ${beklenen ? '0' : 'sıfırdan farklı'})`)
    }
  }
  return s
}

/** Parça işlerinde adım düzeyinde `if:` ya da `continue-on-error` olmamalı (örn. Vitest adımına `if: false` konarak testin sessizce atlanması). */
function adimAtlamaSorunlari(yaml: string): string[] {
  const s: string[] = []
  for (const ad of ['yeni-site-derleme', 'yeni-site-test']) {
    const blok = YORUMSUZ(isBlogu(yaml, ad))
    for (const m of blok.matchAll(/^ {8}(if|continue-on-error): .+$/gm)) s.push(`${ad}: adım düzeyinde ${m[1]} var: ${m[0].trim()}`)
    // Komut sonuna `|| true` / `|| :` / `; true`: çıkış kodu yutulur, adım yeşil biter.
    for (const m of blok.matchAll(/^.*(\|\|\s*(true|:|exit 0)\s*$|;\s*true\s*$).*$/gm)) s.push(`${ad}: komut hatası yutuluyor (hata yutuluyor): ${m[0].trim()}`)
  }
  return s
}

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
  s.push(...toplayiciDavranisSorunlari(yaml), ...adimAtlamaSorunlari(yaml))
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
    // Davranış sabotajları (ALT-493 takip): toplayıcı betiği iş akışından çıkarılıp 16 sonuç birleşiminde çalıştırılır.
    it('toplayıcıdaki `||` `&&` olursa kırmızı (yalnız iki parça BİRDEN düşünce kırmızı olurdu, tek parça düşünce yeşil)', () => {
      const bozuk = boz('[ "${SONUC_DERLEME}" != "success" ] || [ "${SONUC_TEST}" != "success" ]', '[ "${SONUC_DERLEME}" != "success" ] && [ "${SONUC_TEST}" != "success" ]')
      const sonuc = toplayiciDavranisSorunlari(bozuk)
      expect(sonuc.length).toBeGreaterThan(0)
      expect(sonuc.join('|')).toContain('SONUC_DERLEME=failure SONUC_TEST=success')
    })
    it('Vitest komutunun sonuna `|| true` eklenirse (hata yutulur, parça yeşil biter) kırmızı', () => {
      const bozuk = boz('vitest run --shard=${{ matrix.parca }}/${{ strategy.job-total }}', 'vitest run --shard=${{ matrix.parca }}/${{ strategy.job-total }} || true')
      expect(sorunlar(bozuk).join('|')).toContain('hata yutuluyor')
    })
    it('tip denetimi komutunun sonuna `|| true` eklenirse kırmızı', () => {
      const bozuk = boz('pnpm exec tsc -p apps/site/tsconfig.json --noEmit', 'pnpm exec tsc -p apps/site/tsconfig.json --noEmit || true')
      expect(sorunlar(bozuk).join('|')).toContain('hata yutuluyor')
    })
    it('toplayıcı betiğinin başına `exit 0` eklenirse (her şey yeşil) kırmızı', () => {
      const bozuk = boz('          echo "yeni-site-derleme: ${SONUC_DERLEME}"', '          exit 0\n          echo "yeni-site-derleme: ${SONUC_DERLEME}"')
      expect(toplayiciDavranisSorunlari(bozuk).length).toBeGreaterThan(0)
    })
    it('sağlam toplayıcı yalnız (success, success) birleşiminde yeşil: 16 birleşimin 15\'i kırmızı', () => {
      expect(toplayiciDavranisSorunlari(y())).toEqual([])
    })
    it('Vitest adımına `if: false` konursa kırmızı (test sessizce atlanır, parça yeşil biter)', () => {
      const bozuk = boz('      - name: Vitest (apps/site, parça ${{ matrix.parca }}/${{ strategy.job-total }})\n', '      - name: Vitest (apps/site, parça ${{ matrix.parca }}/${{ strategy.job-total }})\n        if: false\n')
      expect(sorunlar(bozuk).join('|')).toContain('adım düzeyinde if')
    })
    it('derleme adımına `continue-on-error` konursa kırmızı', () => {
      const bozuk = boz('      - name: Derleme (apps/site)\n', '      - name: Derleme (apps/site)\n        continue-on-error: true\n')
      expect(sorunlar(bozuk).join('|')).toContain('adım düzeyinde continue-on-error')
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
