/**
 * ARC-454: pr-birlesti-kart kancası PR AÇILIŞINDA kart işareti ve Şartname eksiğini tek satırla uyarır.
 * Karar işlevleri ritüelle (isaretKapisi) ve CI kapısıyla (pr-sartname-kapisi) aynıdır; burada yalnız kanca bağlantısı ve kapsamı ölçülür.
 */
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

  it('kanca ve vana: ana kanca açılış satırını çağırır, vana tanımlı', () => {
    const metin = fs.readFileSync(path.join(KOK, '.claude', 'hooks', 'pr-birlesti-kart.cjs'), 'utf8')
    expect(metin).toContain('acilisSatiri(girdi)')
    expect(metin).toContain('VENTHUB_PR_ACILIS_UYARI')
  })
})
