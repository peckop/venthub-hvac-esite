// KTL-271 (OPS-885): seri görünen adı paketi (katalog_aile.kisa_ad_tr 50, kisa_ad_en 49; yalnız boş hücre): manifest kuralları, özet bağı, onay kapısı, karar, geri alma.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl271-seri-adi-yaz.mjs'
import { BEKLENEN_AILE, BEKLENEN_SAYIM, aileGeriAl, aileKarari, manifestIhlalleri } from '../ktl271-seri-adi-kurallar.mjs'

const YOL = join(__dirname, '..', 'ktl271-seri-adi-manifest.json')
const manifest = () => JSON.parse(readFileSync(YOL, 'utf8'))
type Satir = { kod: string; alan: string; onceki: unknown; deger: string; kaynak: string; alinti: string }

describe('manifest', () => {
  it('onaylı pakette ihlal yok: 99 değer, 50 aile, alan başına onaylı sayım', () => {
    const m = manifest()
    expect(manifestIhlalleri(m)).toEqual([])
    expect(m.satirlar).toHaveLength(99)
    expect(new Set(m.satirlar.map((s: Satir) => s.kod)).size).toBe(BEKLENEN_AILE)
    for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) expect(m.satirlar.filter((s: Satir) => s.alan === alan)).toHaveLength(n)
  })
  it('örnek adlar prototip yazımında (Ariett, Punto Evo ES, Vort HRI DH, VORT öneki düşenler)', () => {
    const tr = new Map<string, string>(manifest().satirlar.filter((s: Satir) => s.alan === 'kisa_ad_tr').map((s: Satir) => [s.kod, s.deger]))
    expect(tr.get('vortice-ariett')).toBe('Ariett')
    expect(tr.get('vortice-punto-evo-es')).toBe('Punto Evo ES')
    expect(tr.get('vortice-hri-dh')).toBe('Vort HRI DH')
    for (const [kod, ad] of [['vortice-platt', 'Platt'], ['vortice-penta', 'Penta'], ['vortice-notus', 'Notus'], ['vortice-sanikit', 'Sanikit'], ['vortice-phantom', 'Phantom']]) expect(tr.get(kod)).toBe(ad)
  })
  it('sabotaj: dolu önceki, boşluklu/boş/uzun ad, yabancı alan, kiracı, kaynaksız, çift ve eksik satır reddedilir', () => {
    const o = manifest(); o.satirlar[0].onceki = 'X'
    expect(manifestIhlalleri(o).join(' ')).toMatch(/onceki null/)
    const b = manifest(); b.satirlar[0].deger = ' Ariett'
    expect(manifestIhlalleri(b).join(' ')).toMatch(/değer geçersiz/)
    const u = manifest(); u.satirlar[0].deger = 'x'.repeat(41)
    expect(manifestIhlalleri(u).join(' ')).toMatch(/değer geçersiz/)
    const y = manifest(); y.satirlar[0].alan = 'ad_tr'
    expect(manifestIhlalleri(y).join(' ')).toMatch(/yalnız kisa_ad_tr/)
    const k = manifest(); k.kiraci = 'x'
    expect(manifestIhlalleri(k).join(' ')).toMatch(/kiracı/)
    const s = manifest(); s.satirlar[1].kaynak = ''
    expect(manifestIhlalleri(s).join(' ')).toMatch(/kaynak/)
    const c = manifest(); c.satirlar.push({ ...c.satirlar[0] })
    expect(manifestIhlalleri(c).join(' ')).toMatch(/iki kez/)
    const e = manifest(); e.satirlar.pop()
    expect(manifestIhlalleri(e).join(' ')).toMatch(/onaylı sayım/)
  })
})

describe('karar ve geri alma', () => {
  const s = { kod: 'vortice-ariett', alan: 'kisa_ad_tr', deger: 'Ariett' }
  it('boş hücreye yazar, dolu farklıya dokunmaz (dur), aynıysa zaten', () => {
    expect(aileKarari({ kisa_ad_tr: null }, s).durum).toBe('yazilacak')
    expect(aileKarari({ kisa_ad_tr: 'ARIETT' }, s).durum).toBe('dolu-farkli')
    expect(aileKarari({ kisa_ad_tr: 'Ariett' }, s).durum).toBe('zaten-yeni')
  })
  it('geri alma yalnız yazılan ad yerindeyse', () => {
    expect(aileGeriAl({ kisa_ad_tr: 'Ariett' }, s).durum).toBe('geri')
    expect(aileGeriAl({ kisa_ad_tr: 'Başka' }, s).durum).toBe('atla')
  })
})

describe('onay kapısı', () => {
  it('bayraksız çalıştırmada onay istemez; yazım özetsiz ve yanlış özetle reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('başlıktaki özet diskteki manifestle aynı; tek ad değişirse özet değişir', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl271-seri-adi-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    const m = manifest(); m.satirlar[0].deger = 'Başka'
    expect(createHash('sha256').update(JSON.stringify(m, null, 1) + '\n').digest('hex')).not.toBe(manifestOzeti())
  })
})
