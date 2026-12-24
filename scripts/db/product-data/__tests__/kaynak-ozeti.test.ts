// KTL-274: prototipten okuyan paketlerde kaynak dosya özeti kapısı (catalog-ingestion-standard.md §6.9).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dosyaOzeti, kaynakDosyaIhlalleri, kaynakDosyaKapisi } from '../_kaynak-ozeti.mjs'

const SHA = 'a'.repeat(64)

describe('KTL-274 kaynak dosya özeti kapısı', () => {
  it('özet tutarsa ihlal yok', () => {
    const d = mkdtempSync(join(tmpdir(), 'k274-'))
    const yol = join(d, 'k.json')
    writeFileSync(yol, '{"a":1}\n')
    expect(kaynakDosyaIhlalleri({ kaynak_dosyalar: [{ yol, sha256: dosyaOzeti(yol) }] })).toEqual([])
  })
  it('CRLF ile LF aynı özeti verir', () => {
    const d = mkdtempSync(join(tmpdir(), 'k274-'))
    writeFileSync(join(d, 'a.json'), '{\n"a":1\n}\n')
    writeFileSync(join(d, 'b.json'), '{\r\n"a":1\r\n}\r\n')
    expect(dosyaOzeti(join(d, 'a.json'))).toBe(dosyaOzeti(join(d, 'b.json')))
  })
  it('dosya değişmişse durur', () => {
    const d = mkdtempSync(join(tmpdir(), 'k274-'))
    const yol = join(d, 'k.json')
    writeFileSync(yol, '{"a":1}\n')
    const ozet = dosyaOzeti(yol)
    writeFileSync(yol, '{"a":2}\n')
    expect(kaynakDosyaIhlalleri({ kaynak_dosyalar: [{ yol, sha256: ozet }] }).join(' ')).toMatch(/kaynak dosya değişmiş/)
    expect(() => kaynakDosyaKapisi({ kaynak_dosyalar: [{ yol, sha256: ozet }] })).toThrow(/KAYNAK DOSYA KAPISI/)
  })
  it('dosya yoksa durur', () => {
    expect(kaynakDosyaIhlalleri({ kaynak_dosyalar: [{ yol: join(tmpdir(), 'yok-k274.json'), sha256: SHA }] }).join(' ')).toMatch(/kaynak dosya yok/)
  })
  it('bildirim eksikse ya da bozuksa durur', () => {
    expect(kaynakDosyaIhlalleri({}).join(' ')).toMatch(/kaynak_dosyalar yok/)
    expect(kaynakDosyaIhlalleri({ kaynak_dosyalar: [] }).join(' ')).toMatch(/kaynak_dosyalar yok/)
    expect(kaynakDosyaIhlalleri({ kaynak_dosyalar: [{ yol: 'x', sha256: 'kısa' }] }).join(' ')).toMatch(/64 haneli/)
  })
})
