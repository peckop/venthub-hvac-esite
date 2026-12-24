/**
 * OPS-881 katalog modu görsel yükleme betiği: liste biçimi, bayt ve sha256 eşliği, adres/anahtar kuralları, özet (CRLF/LF), yazım onayı. Ağa çıkmaz.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LISTE_YOLU, listeOku, listeOzeti, planKur, yazimOnayi } from '../katalog-modu-gorsel-r2-yukle.mjs'

const metin = readFileSync(LISTE_YOLU, 'utf8')
const satirlar = listeOku(metin)
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

describe('katalog modu görsel listesi', () => {
  it('470 benzersiz adres, 42 katalog, hepsi medya tabanında katalog/<ad>/z<no>.jpg', () => {
    expect(satirlar).toHaveLength(470)
    expect(new Set(satirlar.map((s: { adres: string }) => s.adres)).size).toBe(470)
    expect(new Set(satirlar.map((s: { katalog: string }) => s.katalog)).size).toBe(42)
    for (const s of satirlar) expect(s.adres).toBe(`https://medya.venthub.com.tr/katalog/${s.katalog}/z${s.sayfa}.jpg`)
  })
  it('liste özeti satır sonundan (CRLF/LF) bağımsız', () => {
    expect(listeOzeti(metin.replace(/\n/g, '\r\n'))).toBe(listeOzeti(metin))
  })
  it('bozuk liste reddedilir: başlık, çakışma, adres-sayfa uyuşmazlığı, sha256 biçimi', () => {
    expect(() => listeOku('x\ty')).toThrow(/başlığı/)
    const [b, ilk] = metin.split('\n')
    expect(() => listeOku([b, ilk, ilk].join('\n'))).toThrow(/çakışan/)
    expect(() => listeOku([b, ilk.replace('\t3\t', '\t4\t')].join('\n'))).toThrow(/eşleşmiyor/)
    expect(() => listeOku([b, ilk.replace(/[0-9a-f]{64}$/, 'zz')].join('\n'))).toThrow(/sha256/)
  })
})

describe('yükleme planı', () => {
  const icerik = (y: unknown) => Buffer.from(`icerik-${String(y).replace(/\\/g, '/')}`)
  it('bayt ve sha256 listeyle eşitse sorun yok; yerel yol <kaynak>/<katalog>/z<no>.jpg', () => {
    const l = satirlar.map((s: { bayt: number; sha256: string; katalog: string; sayfa: number }) => {
      const b = icerik(join('k', s.katalog, `z${s.sayfa}.jpg`))
      return { ...s, bayt: b.length, sha256: sha(b) }
    })
    const { plan, sorun } = planKur(l, 'k', () => true, icerik)
    expect(sorun).toEqual([])
    expect(plan).toHaveLength(470)
    expect(plan[0].anahtar).toBe('katalog/air-door/z3.jpg')
    expect(plan[0].yerel.replace(/\\/g, '/')).toBe('k/air-door/z3.jpg')
  })
  it('değişmiş içerik, yanlış bayt ve eksik dosya sorun olarak döner', () => {
    const { sorun } = planKur(satirlar, 'k', (y: unknown) => !String(y).replace(/\\/g, '/').endsWith('air-door/z4.jpg'), () => Buffer.from('bozuk'))
    const s = sorun.join('\n')
    expect(s).toMatch(/air-door\/z3\.jpg: bayt/)
    expect(s).toMatch(/air-door\/z3\.jpg: sha256/)
    expect(s).toMatch(/air-door\/z4\.jpg: yerel dosya yok/)
  })
})

describe('yazım onayı ve başlık', () => {
  it('--yaz özetsiz ya da yanlış özetle reddedilir; kuru koşu onay istemez', () => {
    const o = listeOzeti(metin)
    expect(yazimOnayi(false, null, o)).toBeNull()
    expect(yazimOnayi(true, null, o)).toMatch(/zorunlu/)
    expect(yazimOnayi(true, 'a'.repeat(64), o)).toMatch(/eşleşmiyor/)
    expect(yazimOnayi(true, o, o)).toBeNull()
  })
  it('betik başlığında onay numarası 881 yazılı', () => {
    expect(/OPS-ONAY-NO: 881\b/.test(readFileSync(join(__dirname, '..', 'katalog-modu-gorsel-r2-yukle.mjs'), 'utf8'))).toBe(true)
  })
})
