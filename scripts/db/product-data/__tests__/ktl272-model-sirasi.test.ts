// KTL-272 (OPS-888, seçim B): seri içi model sırası paketi (katalog_model.sira, 104 tam seri, 1301 model): manifest kuralları, yazma/geri alma kararı, özet bağı, onay kapısı.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl272-model-sirasi-yaz.mjs'
import { BEKLENEN_MODEL, BEKLENEN_SERI, manifestIhlalleri, siraGeriAl, siraKarari } from '../ktl272-model-sirasi-kurallar.mjs'

const YOL = join(__dirname, '..', 'ktl272-model-sirasi-manifest.json')
const manifest = () => JSON.parse(readFileSync(YOL, 'utf8'))
type Satir = { sku: string; seri: string; sira: number }

describe('manifest', () => {
  it('onaylı pakette ihlal yok: 104 seri, 1301 model, her seride sıra 1..n ardışık', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(new Set(m.model_siralari.map((s: Satir) => s.seri)).size).toBe(BEKLENEN_SERI)
    expect(m.model_siralari).toHaveLength(BEKLENEN_MODEL)
  })
  it('örnek: Lineo Quiet prototip sırası (VRT-17160 61 62 64 65 66 63 90..94)', () => {
    const l = (manifest().model_siralari as Satir[]).filter((s) => s.seri === 'vortice-lineo-quiet').sort((a, b) => a.sira - b.sira).map((s) => s.sku)
    expect(l).toEqual(['VRT-17160', 'VRT-17161', 'VRT-17162', 'VRT-17164', 'VRT-17165', 'VRT-17166', 'VRT-17163', 'VRT-17190', 'VRT-17191', 'VRT-17192', 'VRT-17193', 'VRT-17194'])
  })
  it('güncel prototip kopyasında eski kopyada kısmi olan 9 seri artık tam ve pakette', () => {
    const seriler = new Set((manifest().model_siralari as Satir[]).map((s) => s.seri))
    for (const k of ['nicotra-gebhardt-dd', 'seat-serisi', 'jet-serisi', 'vortice-heatmaster-f400', 'avens-nimus', 'avens-nimax', 'vortice-lineo', 'nicotra-gebhardt-at', 'vortice-hri-flat', 'vortice-ca-we-d']) expect(seriler.has(k)).toBe(true)
  })
  it('sabotaj: boşluklu sıra, sıfır sıra, çift model, kiracı ve eksik model reddedilir', () => {
    const bosluk = manifest(); bosluk.model_siralari[0].sira = 99
    expect(manifestIhlalleri(bosluk).join(' ')).toMatch(/ardışık değil/)
    const sifir = manifest(); sifir.model_siralari[1].sira = 0
    expect(manifestIhlalleri(sifir).join(' ')).toMatch(/pozitif tam sayı/)
    const cift = manifest(); cift.model_siralari.push({ ...cift.model_siralari[0] })
    expect(manifestIhlalleri(cift).join(' ')).toMatch(/iki kez/)
    const k = manifest(); k.kiraci = 'x'
    expect(manifestIhlalleri(k).join(' ')).toMatch(/kiracı/)
    const e = manifest(); e.model_siralari.pop()
    expect(manifestIhlalleri(e).join(' ')).toMatch(/model sayısı|ardışık/)
  })
})

describe('yazma kararı (katalog_model.sira)', () => {
  it('boş (null ya da 0) hücreye yazar, dolu farklıya dokunmaz (dur), aynıysa zaten', () => {
    expect(siraKarari(null, 3)).toEqual({ durum: 'yazilacak', onceki: null })
    expect(siraKarari(undefined, 3)).toEqual({ durum: 'yazilacak', onceki: null })
    expect(siraKarari(0, 3)).toEqual({ durum: 'yazilacak', onceki: 0 })
    expect(siraKarari(5, 3).durum).toBe('dolu-farkli')
    expect(siraKarari(3, 3).durum).toBe('zaten-yeni')
  })
  it('geri alma yalnız yazılan sıra yerindeyse önceki değere (null ya da 0) döner', () => {
    expect(siraGeriAl(3, 3, null)).toEqual({ durum: 'geri', yeniSira: null })
    expect(siraGeriAl(3, 3, 0)).toEqual({ durum: 'geri', yeniSira: 0 })
    expect(siraGeriAl(7, 3, null).durum).toBe('atla')
  })
})

describe('onay kapısı', () => {
  it('bayraksız çalıştırmada onay istemez; yazım özetsiz ve yanlış özetle reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('başlıktaki özet diskteki manifestle aynı; onay numarası 888', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl272-model-sirasi-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/^\s*\*\s*OPS-ONAY-NO:\s*(\d+)\s*$/m.exec(baslik)?.[1]).toBe('888')
  })
})
