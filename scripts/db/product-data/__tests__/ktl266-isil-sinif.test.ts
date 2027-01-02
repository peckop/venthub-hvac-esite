// KTL-266 madde 4: ısıl sınıf paketi (15 model, yalnız boş alana "Class F"): manifest kuralları, özet bağı, onay kapısı, karar.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl266-isil-sinif-yaz.mjs'
import { BEKLENEN, HARIC, manifestIhlalleri, teknikKarari } from '../ktl266-isil-sinif-kurallar.mjs'

const YOL = join(__dirname, '..', 'ktl266-isil-sinif-manifest.json')
const manifest = () => JSON.parse(readFileSync(YOL, 'utf8'))

describe('manifest', () => {
  it('onaylı pakette ihlal yok, 15 model', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.model_teknik).toHaveLength(15)
    expect(Object.keys(BEKLENEN)).toHaveLength(15)
  })
  it('belirsiz ve G modelleri pakete girmez', () => {
    const skular = manifest().model_teknik.map((t: { sku: string }) => t.sku)
    for (const h of HARIC) expect(skular).not.toContain(h)
  })
  it('B değeri, yabancı kiracı, kaynaksız ve eksik satır reddedilir', () => {
    const m = manifest()
    m.model_teknik[0].deger = 'Class B'
    expect(manifestIhlalleri(m).join(' ')).toMatch(/değer/)
    const k = manifest(); k.kiraci = 'x'
    expect(manifestIhlalleri(k).join(' ')).toMatch(/kiracı/)
    const s = manifest(); s.model_teknik[1].kaynak = ''
    expect(manifestIhlalleri(s).join(' ')).toMatch(/kaynak/)
    const e = manifest(); e.model_teknik.pop()
    expect(manifestIhlalleri(e).join(' ')).toMatch(/manifestte yok/)
    const y = manifest(); y.model_teknik[0].sku = 'NIC-11909'
    expect(manifestIhlalleri(y).join(' ')).toMatch(/onaylı listede değil/)
  })
})

describe('yazma kararı', () => {
  const s = { sku: 'VRT-15260', alan: 'insulation_class', deger: 'Class F' }
  it('boş alana yazar, dolu farklıya dokunmaz (dur), aynıysa zaten', () => {
    expect(teknikKarari({}, s).durum).toBe('yazilacak')
    expect(teknikKarari({ insulation_class: 'Class B' }, s).durum).toBe('dolu-farkli')
    expect(teknikKarari({ insulation_class: 'Class F' }, s).durum).toBe('zaten-yeni')
  })
  it('öteki teknik alanlar korunur', () => {
    const k = teknikKarari({ voltage: '230' }, s) as { yeniTeknik: Record<string, unknown> }
    expect(k.yeniTeknik).toEqual({ voltage: '230', insulation_class: 'Class F' })
  })
})

describe('onay kapısı', () => {
  it('bayraksız çalıştırmada onay istemez; yazım özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('yanlış özet reddedilir; özet sabit 64 hane', () => {
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('başlıktaki özet diskteki manifestle aynı', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl266-isil-sinif-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
  })
})
