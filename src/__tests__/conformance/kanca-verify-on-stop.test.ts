// @vitest-environment node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-VERIFY-STOP-1 — tur sonu test kolu kendi güvencesine ERİŞEBİLİR kalır.
 *
 * NİÇİN VAR (REC-345 Kova C, #1237 incelemesi 2026-09-17): kancaya `vitest related` kolu
 * eklendi ve "120 sn aşılırsa ÖLÇEMEDİM yazar" dendi. Ama kancanın DIŞ zaman aşımı da
 * `.claude/settings.json`'da 120 sn ve vitest'ten önce eslint + tsc koşuyor → vitest uzarsa
 * kanca dışarıdan öldürülür, "ÖLÇEMEDİM" satırı HİÇ basılmaz. Tasarımın kendi güvencesi
 * erişilemezdi; statik bakışta kod doğru görünüyordu.
 *
 * Üç kol:
 *   1. İç sabit dış zaman aşımına EŞİT (biri değişip öteki unutulursa kırmızı).
 *   2. vitest'e sabit süre değil KALAN bütçe verilir; bütçe yetmezse vitest başlatılmaz ve
 *      ÖLÇEMEDİM yazılır.
 *   3. Sayaç oturum başına ayrı dosya (ortak dosya oku-değiştir-yaz ile yarışlıydı).
 */
const KOK = process.cwd()
const KANCA = path.join(KOK, '.claude', 'hooks', 'verify-on-stop.cjs')
const AYAR = path.join(KOK, '.claude', 'settings.json')

const kanca = (): string => fs.readFileSync(KANCA, 'utf8')

type KancaGirdisi = { command?: string; timeout?: number }
type Ayar = { hooks?: Record<string, Array<{ hooks?: KancaGirdisi[] }>> }

describe('INV-VERIFY-STOP-1 · tur sonu test kolu', () => {
  it('ic zaman asimi sabiti settings.json Stop kancasinin timeout degerine ESIT', () => {
    const ayar = JSON.parse(fs.readFileSync(AYAR, 'utf8')) as Ayar
    const girdiler = (ayar.hooks?.Stop ?? []).flatMap((g) => g.hooks ?? [])
    const bu = girdiler.find((h) => (h.command ?? '').includes('verify-on-stop.cjs'))
    expect(bu, 'verify-on-stop Stop kancasi settings.json da bulunamadi — kol OLCEMEDI').toBeDefined()
    expect(typeof bu?.timeout, 'Stop kancasinin timeout alani yok').toBe('number')
    const m = kanca().match(/KANCA_DIS_ZAMAN_ASIMI_MS\s*=\s*([\d_]+)/)
    expect(m, 'KANCA_DIS_ZAMAN_ASIMI_MS sabiti yok').not.toBeNull()
    const ic = Number((m?.[1] ?? '').replace(/_/g, ''))
    expect(ic, 'ic sabit dis timeout ile ayristi — ÖLÇEMEDİM satiri yine erisilemez olur').toBe((bu?.timeout ?? 0) * 1000)
  })

  it('vitest sabit sureyle degil KALAN butceyle kosar, butce yetmezse hic baslamaz', () => {
    const s = kanca()
    const kol = s.slice(s.indexOf("'vitest', 'related'") - 400, s.indexOf("'vitest', 'related'") + 400)
    expect(kol, 'vitest kolu bulunamadi').toContain("'vitest', 'related'")
    expect(kol, 'vitest e kalan butce verilmiyor').toMatch(/timeout:\s*butce\b/)
    expect(kol, 'vitest e sabit sayi zaman asimi verilmis').not.toMatch(/timeout:\s*\d/)
    expect(kol, 'butce esigi yok — vitest her kosulda baslatiliyor').toMatch(/butce\s*>=\s*VITEST_ASGARI_BUTCE_MS/)
    expect(s, 'butce yokken OLCEMEDIM satiri yok').toMatch(/ÖLÇEMEDİM \(bütçe yok/)
    expect(s, 'basim payi dusulmuyor').toMatch(/-\s*BASIM_PAYI_MS/)
  })

  it('sayac oturum basina ayri dosya — ortak dosyaya oku-degistir-yaz YOK', () => {
    const s = kanca()
    expect(s, 'ortak sayac dosyasi geri gelmis').not.toMatch(/\.test-kosum-sayaci\.json/)
    expect(s, 'sayac dosya adi oturum kimligi tasimiyor').toMatch(/\.test-kosum-sayaci-\$\{guvenliSid\}\.json/)
    expect(s, 'oturum kimligi dosya adina temizlenmeden giriyor').toMatch(/guvenliSid\s*=\s*String\(sessionId\)\.replace/)
  })

  it('birden cok uyari TEK systemMessage da birlesir (§28 lambasi kaybolmaz)', () => {
    const s = kanca()
    expect(s).toMatch(/parcalar\.push\(konumUyarisi\)/)
    expect(s).toMatch(/parcalar\.push\(testOzeti\)/)
    expect(s).toMatch(/systemMessage:\s*parcalar\.join/)
  })
})

/**
 * INV-VERIFY-STOP-2 · ARC-343: bellek darken tam tsc atlanır, eslint kalır. Gerçek süreç; `pnpm` sahte (çağrıları günlüğe yazar).
 */
describe('INV-VERIFY-STOP-2 · bellek darken tsc atlanır', { timeout: 60_000 }, () => {
  function kostur(ob: Record<string, unknown>): { cikti: string; cagrilar: string } {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-bellek-'))
    const sid = 'vb-' + path.basename(kok)
    const gunluk = path.join(kok, 'pnpm.log')
    fs.writeFileSync(path.join(kok, 'pnpm.cmd'), '@echo %*>>"' + gunluk + '"\r\n')
    fs.writeFileSync(path.join(kok, 'pnpm'), '#!/bin/sh\necho "$@" >> "' + gunluk + '"\n', { mode: 0o755 })
    fs.writeFileSync(path.join(kok, 'x.cjs'), 'module.exports = 1\n')
    fs.writeFileSync(path.join(kok, 'bellek.json'), JSON.stringify(ob))
    const acc = path.join(os.tmpdir(), 'venthub-edited-' + sid + '.txt')
    fs.writeFileSync(acc, path.join(kok, 'x.cjs') + '\n')
    const yolAdi = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    const r = spawnSync(process.execPath, [KANCA], {
      cwd: kok,
      input: JSON.stringify({ session_id: sid }),
      encoding: 'utf8',
      env: { ...process.env, [yolAdi]: kok + path.delimiter + process.env[yolAdi], VENTHUB_BELLEK_ONBELLEK: path.join(kok, 'bellek.json'), VENTHUB_BOARD_DIR: kok },
    })
    const sonuc = { cikti: r.stdout, cagrilar: fs.existsSync(gunluk) ? fs.readFileSync(gunluk, 'utf8') : '' }
    fs.rmSync(kok, { recursive: true, force: true })
    return sonuc
  }

  it('boş bellek 2 GB altında: tsc çağrılmaz, satır basılır, eslint koşar', () => {
    const r = kostur({ ts: Date.now(), bosMb: 500, surecler: [] })
    expect(r.cagrilar).toContain('eslint')
    expect(r.cagrilar).not.toContain('tsc')
    expect(r.cikti).toContain('tsc atlandı: bellek')
  })

  it('bellek yeterli: tsc koşar, atlama satırı yok; bayat ölçüm de atlatmaz', () => {
    for (const ob of [{ ts: Date.now(), bosMb: 20000, surecler: [] }, { ts: Date.now() - 3 * 3600_000, bosMb: 500, surecler: [] }]) {
      const r = kostur(ob)
      expect(r.cagrilar).toContain('tsc')
      expect(r.cikti).not.toContain('tsc atlandı')
    }
  })
})
