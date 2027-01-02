/**
 * OPS-858 zemin yükleme betiği: liste ile yerel dosya eşliği (bayt, sha256), anahtar biçimi, yayındaki dosyanın yüklenecekte olmaması. Ağa çıkmaz.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LISTE_YOLU, anahtarOnek, planKur } from '../katalog-modu-zemin-r2-yukle.mjs'

const liste = JSON.parse(readFileSync(LISTE_YOLU, 'utf8'))
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

describe('zemin yükleme planı', () => {
  it('liste: 16 dosya, z12 yayında ve yüklenecekte yok, anahtar öneki katalog/lineo/', () => {
    expect(liste.yuklenecek).toHaveLength(16)
    expect(liste.yayinda_olan).toEqual(['z12.jpg'])
    expect(liste.yuklenecek.map((g: { dosya: string }) => g.dosya)).not.toContain('z12.jpg')
    expect(anahtarOnek(liste)).toBe('katalog/lineo/')
  })
  it('bayt ve sha256 listeyle eşitse sorun yok; adresler zNN.jpg ile eşleşir', () => {
    const icerik = (d: string) => Buffer.from(`icerik-${d}`)
    const l = JSON.parse(JSON.stringify(liste))
    for (const g of l.yuklenecek) { const b = icerik(g.dosya); g.bayt = b.length; g.sha256 = sha(b) }
    const { plan, sorun } = planKur(l, 'x', () => true, (y: unknown) => icerik(String(y).split(/[\\/]/).pop() as string))
    expect(sorun).toEqual([])
    expect(plan).toHaveLength(16)
    expect(plan[0].adres).toBe('https://medya.venthub.com.tr/katalog/lineo/z13.jpg')
    expect(plan[0].anahtar).toBe('katalog/lineo/z13.jpg')
  })
  it('değişmiş içerik, yanlış bayt ve eksik dosya sorun olarak döner (yükleme yapılmaz)', () => {
    const { sorun } = planKur(liste, 'x', (y: unknown) => !String(y).endsWith('z14.jpg'), () => Buffer.from('bozuk'))
    const s = sorun.join('\n')
    expect(s).toMatch(/z13\.jpg: bayt/)
    expect(s).toMatch(/z13\.jpg: sha256/)
    expect(s).toMatch(/z14\.jpg: yerel dosya yok/)
  })
  it('yayındaki dosya yüklenecek listesine girerse ya da taban adres yanlışsa hata', () => {
    const a = JSON.parse(JSON.stringify(liste))
    a.yayinda_olan = ['z13.jpg']
    expect(() => planKur(a, 'x', () => true, () => Buffer.from(''))).toThrow(/hem yayında/)
    const b = JSON.parse(JSON.stringify(liste))
    b.taban_adres = 'https://baska.example/katalog/lineo/'
    expect(() => anahtarOnek(b)).toThrow(/ile başlamıyor/)
  })
  it('betik başlığında onay numarası 858 yazılı', () => {
    expect(/OPS-ONAY-NO: 858\b/.test(readFileSync(join(__dirname, '..', 'katalog-modu-zemin-r2-yukle.mjs'), 'utf8'))).toBe(true)
  })
})
