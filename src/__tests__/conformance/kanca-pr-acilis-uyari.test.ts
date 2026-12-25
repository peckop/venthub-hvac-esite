/**
 * ARC-454: pr-birlesti-kart kancası PR AÇILIŞINDA kart işareti ve Şartname eksiğini tek satırla uyarır.
 * Karar işlevleri ritüelle (isaretKapisi) ve CI kapısıyla (pr-sartname-kapisi) aynıdır; burada yalnız kanca bağlantısı ve kapsamı ölçülür.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')
const kanca = require_(path.join(KOK, '.claude', 'hooks', 'pr-birlesti-kart.cjs')) as {
  acilisPrNumarasi: (g: unknown) => string | null
  acilisSatiri: (g: unknown, oku?: (pr: string) => unknown) => string | null
  acilisEksikleri: (p: unknown) => string[]
}

const URL_CIKTI = 'https://github.com/peckop/venthub-hvac-esite/pull/4001\n'
const olustur = { tool_input: { command: 'gh pr create --title x --body-file b.md' }, tool_response: { stdout: URL_CIKTI } }
const pr = (body: string, files: string[] = ['scripts/board/x.cjs'], yazar = 'peckop', dal = 'arac/x') => ({
  body,
  author: { login: yazar },
  headRefName: dal,
  files: files.map((path) => ({ path })),
})

describe('ARC-454 açılış uyarısı', () => {
  it('PR numarası: create çıktısındaki URL ve edit --body; başka komut ve başka depo null', () => {
    expect(kanca.acilisPrNumarasi(olustur)).toBe('4001')
    expect(kanca.acilisPrNumarasi({ tool_input: { command: 'gh pr edit 4002 --body-file b.md' } })).toBe('4002')
    expect(kanca.acilisPrNumarasi({ tool_input: { command: 'gh pr view 4002' } })).toBeNull()
    expect(kanca.acilisPrNumarasi({ tool_input: { command: 'gh pr create' }, tool_response: { stdout: 'https://github.com/baska/depo/pull/9' } })).toBeNull()
  })

  it('işaretsiz tek kartlı PR uyarılır; (sürüyor) ve (kapatır) uyarılmaz; kartsız ve çok kartlı sessiz', () => {
    const uyar = kanca.acilisSatiri(olustur, () => pr('Özet\n\nKanban: ARC-454'))
    expect(uyar).toContain('PR #4001 AÇILIŞ UYARISI')
    expect(uyar).toContain('ARC-454')
    expect(uyar).toContain('gh api -X PATCH repos/peckop/venthub-hvac-esite/pulls/4001')
    expect((uyar ?? '').length).toBeLessThanOrEqual(600)
    expect(kanca.acilisSatiri(olustur, () => pr('Kanban: ARC-454 (sürüyor)'))).toBeNull()
    expect(kanca.acilisSatiri(olustur, () => pr('Kanban: ARC-454 (kapatır)'))).toBeNull()
    expect(kanca.acilisSatiri(olustur, () => pr('Kartsız PR'))).toBeNull()
    expect(kanca.acilisSatiri(olustur, () => pr('Kanban: ARC-1 (sürüyor)\nKanban: ARC-2 (sürüyor)'))).toBeNull()
  })

  it('apps/site sayfa kodunda Şartname yoksa uyarır; satır varsa, test/belge ya da kapsam dışı dosyada susar', () => {
    const sayfa = ['apps/site/app/[lang]/(vitrin)/urunler/page.tsx']
    const e1 = kanca.acilisEksikleri(pr('Kanban: URN-1 (sürüyor)', sayfa))
    expect(e1.join(' ')).toContain('Şartname')
    expect(kanca.acilisEksikleri(pr('Kanban: URN-1 (sürüyor)\nŞartname: TSR-149 · satırlar: 1-40', sayfa))).toEqual([])
    expect(kanca.acilisEksikleri(pr('Kanban: URN-1 (sürüyor)', ['apps/site/app/[lang]/(vitrin)/urunler/page.test.tsx']))).toEqual([])
    expect(kanca.acilisEksikleri(pr('Kanban: URN-1 (sürüyor)', ['scripts/board/x.cjs']))).toEqual([])
  })

  it('fail-open: okuma null ya da dosya listesi yok; dependabot sessiz', () => {
    expect(kanca.acilisSatiri(olustur, () => null)).toBeNull()
    expect(kanca.acilisEksikleri({ body: 'Kanban: ARC-454 (sürüyor)', author: { login: 'peckop' }, headRefName: 'a' })).toEqual([])
    expect(kanca.acilisSatiri(olustur, () => pr('Kanban: ARC-454', [], 'dependabot[bot]', 'dependabot/npm/x'))).toBeNull()
  })

  it('uyarı metni ritüele özel parçaları taşımaz ve cümleler ayraçlıdır (denetçi: replace regex sessiz bozulmasın)', () => {
    const uyar = kanca.acilisSatiri(olustur, () => pr('Kanban: URN-1', ['apps/site/app/[lang]/(vitrin)/a/page.tsx'])) ?? ''
    expect(uyar).toContain('AÇILIŞ UYARISI')
    expect(uyar).not.toContain('ritüeli')
    expect(uyar).not.toContain('<depo>')
    expect(uyar).toContain('Şartname')
    expect(uyar).toMatch(/yaz\. Gövdede/)
    expect(uyar.length).toBeLessThanOrEqual(600)
  })

  // Süreç düzeyi: gerçek stdin → stdout/çıkış kodu. gh çağrısı yok: PR numarası çıkmayan komutlar ve bozuk girdi.
  const kos = (girdi: string, env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [path.join(KOK, '.claude', 'hooks', 'pr-birlesti-kart.cjs')], { input: girdi, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 20000 })

  it('süreç: bozuk girdi, ilgisiz komut ve PR numarasız create çıktısı çıkış 0 ve sessiz', () => {
    for (const g of ['', '{bozuk', JSON.stringify({ tool_input: { command: 'ls' } }), JSON.stringify({ tool_input: { command: 'gh pr create' }, tool_response: { stdout: 'hata' } })]) {
      const r = kos(g)
      expect(r.status).toBe(0)
      expect(r.stdout).toBe('')
    }
  })

  it('süreç: vana VENTHUB_PR_ACILIS_UYARI=0 açılış kolunu kapatır (gh bile çağrılmaz)', () => {
    const g = JSON.stringify({ tool_input: { command: 'gh pr create' }, tool_response: { stdout: URL_CIKTI } })
    // PATH boş: açılış kolu çalışırsa gh bulunamaz (fail-open sessiz); vana kapalıyken de sessiz. Ayrım: vana kaynağı + çıkış 0.
    const r = kos(g, { VENTHUB_PR_ACILIS_UYARI: '0', PATH: '' })
    expect(r.status).toBe(0)
    expect(r.stdout).toBe('')
    const metin = fs.readFileSync(path.join(KOK, '.claude', 'hooks', 'pr-birlesti-kart.cjs'), 'utf8')
    expect(metin).toMatch(/VENTHUB_PR_ACILIS_UYARI === '0' \? null : acilisSatiri\(girdi\)/)
  })

  it('edit --body olmadan (örn. --add-label) açılış kolu çalışmaz; satir() önceliği korunur', () => {
    expect(kanca.acilisPrNumarasi({ tool_input: { command: 'gh pr edit 4002 --add-label x' } })).toBeNull()
    const metin = fs.readFileSync(path.join(KOK, '.claude', 'hooks', 'pr-birlesti-kart.cjs'), 'utf8')
    expect(metin).toMatch(/satir\(girdi\) \|\| \(/)
    expect(metin).toContain("'--repo', 'peckop/venthub-hvac-esite'")
  })
})
