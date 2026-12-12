/**
 * INV-KANCA-PANO-TEMIZLIK-1 — ARC-327: yalnız üç önekli ve 14 günden eski dosya silinir; session-board açılışta çağırır.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const { temizle } = createRequire(import.meta.url)('../../../scripts/hijyen/pano-kayit-temizligi.cjs') as {
  temizle: (pano: string, simdi?: number) => number
}

describe('INV-KANCA-PANO-TEMIZLIK-1 · pano kayıt temizliği', () => {
  it('eski kayıt silinir; taze kayıt, yabancı önek ve dizin kalır', () => {
    const pano = fs.mkdtempSync(path.join(os.tmpdir(), 'pano-temizlik-'))
    const eski = new Date(Date.now() - 15 * 864e5)
    const yaz = (ad: string, zaman?: Date) => {
      fs.writeFileSync(path.join(pano, ad), '{}')
      if (zaman) fs.utimesSync(path.join(pano, ad), zaman, zaman)
    }
    const silinecek = ['.bir-kez.k.s.json', '.uyari-gosterildi.sage.s.json', '.sage-dersi-s-0.json', '.sage-dersi-nesil-s']
    const kalacak = ['events.s', '.bash-audit-1.json', 'x.bir-kez.json', '.bir-kez.taze.s.json']
    silinecek.forEach((a) => yaz(a, eski))
    kalacak.forEach((a) => yaz(a, a.includes('taze') ? undefined : eski))
    fs.mkdirSync(path.join(pano, '.sage-dersi-dizin'))

    expect(temizle(pano, Date.now())).toBe(silinecek.length)
    expect(fs.readdirSync(pano).sort()).toEqual([...kalacak, '.sage-dersi-dizin'].sort())
    fs.rmSync(pano, { recursive: true, force: true })
  })

  it('dizin yoksa sessizce 0', () => {
    expect(temizle(path.join(os.tmpdir(), 'yok-pano-arc327'))).toBe(0)
  })

  it('session-board açılışta çağırır', () => {
    const kanca = fs.readFileSync(path.resolve(__dirname, '../../../.claude/hooks/session-board.cjs'), 'utf8')
    expect(kanca).toMatch(/source === 'startup'[\s\S]{0,200}pano-kayit-temizligi\.cjs[\s\S]{0,120}temizlik\.temizle\(/)
  })
})
