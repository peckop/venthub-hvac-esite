/**
 * INV-KANCA-IF-1 (ARC-354): kanca kayıtlarındaki `if` koşulları.
 *
 * `if` tutmazsa kanca süreci hiç başlamaz ve hata vermez; yanlış ya da eksik koşul kancayı SESSİZCE kapatır.
 * Kanarya (6 Aralık, 2.1.335): `Edit(src/**)` yalnız Edit aracında tutar, Write için ayrı `Write(src/**)` kaydı gerekir.
 * Güvenlik ve engel kapıları (PreToolUse) koşulsuz koşar: orada `if` YASAK.
 */
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

type Kanca = { command?: string; if?: string }
type Grup = { matcher?: string; hooks?: Kanca[] }
const ayar = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', '..', '..', '.claude', 'settings.json'), 'utf8')) as {
  hooks: Record<string, Grup[]>
}

/** Olaydaki her kancanın betik adına göre `if` değerleri (koşulsuz kayıt '(yok)'). */
function kosullar(olay: string): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const g of ayar.hooks[olay] ?? []) {
    for (const k of g.hooks ?? []) {
      const ad = /hooks\/([\w-]+)\.cjs/.exec(k.command ?? '')?.[1]
      if (!ad) continue
      m.set(ad, [...(m.get(ad) ?? []), k.if ?? '(yok)'].sort())
    }
  }
  return m
}

describe('INV-KANCA-IF-1 · kanca if koşulları', () => {
  const post = kosullar('PostToolUse')

  it.each([
    ['eylem-defteri', ['Bash(*)']],
    ['duzenleme-ani-lint', ['Edit(src/**)', 'Write(src/**)']],
    ['merge-sonrasi-ileri-sar', ['Bash(gh pr *)']],
    ['pr-birlesti-kart', ['Bash(gh pr *)']],
    ['ci-uyandirici', ['Bash(gh pr create*)', 'Bash(git push*)']],
  ])('%s koşul kümesi birebir (eksik kayıt kancayı sessizce kapatır)', (ad, beklenen) => {
    expect(post.get(ad)).toEqual([...beklenen].sort())
  })

  it('PreToolUse kapılarında if YOK (güvenlik ve engel kapısı her çağrıda koşar)', () => {
    const kosullu = [...kosullar('PreToolUse')].filter(([, v]) => v.some((x) => x !== '(yok)')).map(([ad]) => ad)
    expect(kosullu).toEqual([])
  })
})
