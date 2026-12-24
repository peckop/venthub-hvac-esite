import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-YAYIN-IMAJI-ATLA-1 (ALT-332): eski sitenin imajı yalnız içeriği değişemeyecekken atlanır.
 * Atlanan klasör `.dockerignore`'da olmalı; karışık değişiklik, elle koşma ve ölçülemeyen her durum derler.
 */
const KOK = process.cwd()
const { ADAYLAR, dislananKlasorler, karar, sonBasariliSha } = createRequire(import.meta.url)(
  path.join(KOK, 'scripts', 'ci', 'imaj-gerekli-mi.cjs'),
)
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')
const klasorler: string[] = dislananKlasorler(oku('.dockerignore'))
const derle = (dosyalar: string[] | null, olay = 'push') => karar({ olay, dosyalar, klasorler }).derle

describe('INV-YAYIN-IMAJI-ATLA-1', () => {
  it('atlanacak liste .dockerignore ile bağlıdır', () => {
    expect(klasorler).toEqual(ADAYLAR)
    expect(dislananKlasorler('docs\n')).toEqual(['docs'])
    expect(dislananKlasorler('apps\ndocs\n!apps/site\n')).toEqual(['docs'])
  })

  it('yalnız apps ve docs: derlenmez', () => {
    expect(derle(['apps/site/app/page.tsx', 'docs/README.md'])).toBe(false)
  })

  it('karışık, benzer adlı ve kök dosyalar: derlenir', () => {
    const kokDosyalar = ['src/app/page.tsx', 'apps-eski/x.ts', 'docs.ts', 'pnpm-lock.yaml', '.dockerignore']
    for (const d of kokDosyalar) expect(derle(['apps/site/a.ts', d]), d).toBe(true)
  })

  it('elle koşma, PR ve boş ya da okunamayan liste: derlenir', () => {
    expect(derle(['docs/a.md'], 'workflow_dispatch')).toBe(true)
    expect(derle(['docs/a.md'], 'pull_request')).toBe(true)
    expect(derle([])).toBe(true)
    expect(derle(null)).toBe(true)
  })

  it('taban son BAŞARILI itme ya da elle koşmadır; okunamazsa hata verir (çağıran derler)', async () => {
    const yanit = (govde: unknown, status = 200) => async () => new Response(JSON.stringify(govde), { status })
    const kosular = { workflow_runs: [{ event: 'pull_request', head_sha: 'a' }, { event: 'push', head_sha: 'b' }] }
    let adres = ''
    const fetchFn = async (u: string) => {
      adres = u
      return yanit(kosular)()
    }
    expect(await sonBasariliSha({ repo: 'o/r', token: 't', fetchFn })).toBe('b')
    expect(adres).toContain('workflows/yayin-imaji.yml/runs?branch=master&status=success')
    await expect(sonBasariliSha({ repo: 'o/r', token: 't', fetchFn: yanit({}, 500) })).rejects.toThrow()
    await expect(sonBasariliSha({ repo: 'o/r', token: 't', fetchFn: yanit({ workflow_runs: [] }) })).rejects.toThrow()
  })

  it('iş akışı: karar adımı bağlı, sonraki her adım ona koşullu, elle koşma duruyor', () => {
    const yml = oku('.github/workflows/yayin-imaji.yml')
    expect(yml).toContain('  workflow_dispatch:')
    expect(yml).toContain('  actions: read')
    const parcalar = yml.split('        run: node scripts/ci/imaj-gerekli-mi.cjs')
    expect(parcalar.length).toBe(2)
    const sonraki = parcalar[1].split(/\n {6}(?:# [^\n]*\n {6})*- name: /).slice(1)
    // ALT-425: son adım atlanan koşuyu BAŞARISIZ bitiren kapanış adımıdır (derle kapısına bağlı değil; bekçi: imaj-yeni-kosu-atla.test.ts).
    const kapanis = sonraki.pop()!
    expect(kapanis.startsWith('Atlanan koşu başarılı bitmesin')).toBe(true)
    expect(sonraki.length).toBe(5)
    // ALT-425: derle kapısı AYNEN durur; önüne `atla != 'true'` eklenmiştir (atlanan koşuda `karar` hiç koşmaz, `derle` boş kalır ve `!= 'false'` doğru çıkardı).
    for (const adim of sonraki) expect(adim).toContain("if: ${{ steps.yeni.outputs.atla != 'true' && steps.karar.outputs.derle != 'false'")
    const itme = yml.slice(yml.indexOf('\n  push:'), yml.indexOf('\n  workflow_dispatch:'))
    expect(itme).not.toMatch(/paths/)
  })
})
