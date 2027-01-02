/**
 * OPS-875 paketi ve ortak yedek denetimi: manifest sayımı, özet, yalnız boş alana yazım, düz metin, geri alma kuralları (özet üçlüsü, yedek satırı, üçüncü değerde durma).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hedefKarari, manifestIhlalleri } from '../ops875-kurallar.mjs'
import { BAG } from '../ops875-yaz.mjs'
import { argumanlar, main, manifestOzeti, rpcSatirlari, yedekDenetle } from '../ops875-motor.mjs'
import { geriAlmaKarari, yedekBasligiDenetle, yedekSatirlariDenetle } from '../yedek-denetim-kurallari.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { sku: string; alan: string; eski: null; yeni: string; seri: string; dizin: string; alinti: string }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))

describe('OPS-875 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 875\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('96 hücre (TR 49 + EN 47); 49 model, 9 seri; seri başına model sayısı kartla aynı; yalnız boş alana (eski null)', () => {
    expect(satirlar).toHaveLength(96)
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(49)
    const sayim: Record<string, Set<string>> = {}
    for (const s of satirlar) { (sayim[s.seri] ??= new Set()).add(s.sku); expect(s.eski).toBeNull() }
    expect(Object.fromEntries(Object.entries(sayim).map(([k, v]) => [k, v.size]))).toEqual({
      'avens-bvu-ls': 2, 'avens-dikdortgen-kanal-radyal': 7, 'avens-elektrikli-isiticilar': 6, 'avens-hiz-anahtarlari': 2,
      'avens-hucreli-aspiratorler': 6, 'avens-hucreli-hf-s': 7, 'avens-siginak-havalandirma-uniteleri': 3, 'avens-sulu-batarya': 8, 'nicotra-gebhardt-at': 8,
    })
  })

  it('AVE-30110 ve AVE-30111 EN metni (Bullet separator çeviri şüphesi) pakette yok, TR metinleri var; şüphe listesi manifestte', () => {
    for (const sku of ['AVE-30110', 'AVE-30111']) {
      expect(satirlar.some((s) => s.sku === sku && s.alan === 'kisa_aciklama_en')).toBe(false)
      expect(satirlar.some((s) => s.sku === sku && s.alan === 'kisa_aciklama_tr')).toBe(true)
    }
    expect(satirlar.some((s) => /Bullet separator/.test(s.yeni))).toBe(false)
    expect(manifest.unopim_ceviri_suphesi.map((x: { sku: string }) => x.sku)).toEqual(['AVE-30110', 'AVE-30111'])
  })

  it('yeni değer düz metin: etiket yok, UnoPIM ham metninin <p> sıyrılmışı; her satırda dizin sınıfı ve kaynak', () => {
    for (const s of satirlar) {
      expect(s.yeni).not.toMatch(/[<>]/)
      expect(s.alinti.replace(/<\/?p>/g, '').replace(/&amp;/g, '&').trim()).toBe(s.yeni)
      expect(['birebir', 'cevrim']).toContain(s.dizin)
    }
    expect(satirlar.find((s) => s.sku === 'AVE-1250' && s.alan === 'kisa_aciklama_tr')?.yeni).toBe('Dikdörtgen kanal tipi radyal fan; en yüksek debi 1.800 m³/h.')
    expect(satirlar.find((s) => s.sku === 'AVE-1250' && s.alan === 'kisa_aciklama_en')?.yeni).toBe('Rectangular duct centrifugal fan; maximum airflow 1,800 m³/h.')
  })

  it('manifest ihlalleri: dolu eski, etiketli metin, iki kez, yanlış alan, yanlış kiracı, sayım', () => {
    const m = kopya(); m.satirlar[0].eski = 'x'; expect(manifestIhlalleri(m, BAG.kural).join()).toMatch(/eski null/)
    const e = kopya(); e.satirlar[0].yeni = '<p>x</p>'; expect(manifestIhlalleri(e, BAG.kural).join()).toMatch(/düz metin/)
    const c = kopya(); c.satirlar.push({ ...c.satirlar[0] }); expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/iki kez/)
    const a = kopya(); a.satirlar[0].alan = 'teknik'; expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/yazılamaz/)
    const k = kopya(); k.kiraci = 'x'; expect(manifestIhlalleri(k, BAG.kural).join()).toMatch(/kiracı/)
    const n = kopya(); n.satirlar.pop(); expect(manifestIhlalleri(n, BAG.kural).join()).toMatch(/beklenen 4[79]/)
  })

  it('hedef kararı: boş → yazılacak; aynı → zaten-yeni; başka dolu değer → beklenmeyen (durdurur)', () => {
    const s = { yeni: 'metin' }
    expect(hedefKarari(null, s).durum).toBe('yazilacak')
    expect(hedefKarari('  ', s).durum).toBe('yazilacak')
    expect(hedefKarari('metin', s).durum).toBe('zaten-yeni')
    expect(hedefKarari('başka', s).durum).toBe('beklenmeyen')
  })

  it('RPC satırı iki alanı aynı sku altında birleştirir', () => {
    expect(rpcSatirlari([{ sku: 'A', alan: 'kisa_aciklama_tr', deger: 'x' }, { sku: 'A', alan: 'kisa_aciklama_en', deger: 'y' }])).toEqual([{ sku: 'A', kisa_aciklama_tr: 'x', kisa_aciklama_en: 'y' }])
  })

  it('yazım bayrağı onay ve özet olmadan reddedilir; kuru koşu kapıya takılmaz; bilinmeyen argüman reddedilir', async () => {
    expect(argumanlar(['--hedef', 'canli', '--cikti', 'x']).apply).toBe(false)
    expect(() => argumanlar(['--yaz'])).toThrow(/bilinmeyen/)
    await expect(main(['--hedef', 'canli', '--cikti', 'C:/tmp/ktl250/ops875/test-cikti', '--apply'], BAG)).rejects.toThrow(/YAZIM ONAYI YOK/)
    await expect(main(['--hedef', 'canli'], BAG)).rejects.toThrow(/Kullanım/)
  })
})

describe('ortak yedek denetimi (yedek-denetim-kurallari)', () => {
  const OZET = 'a'.repeat(64)
  const yedek = () => ({ is: 'ops875', kiraci: manifest.kiraci, ozet: OZET, satirlar: [{ sku: 'AVE-1250', alan: 'kisa_aciklama_tr', onceki: null }] })

  it('özet üçlüsü: yedek = verilen = başlık; biri farklıysa ya da yoksa ihlal', () => {
    const bekle = { beklenenOzet: OZET, baslikOzeti: OZET, kiraci: manifest.kiraci, is: 'ops875' }
    expect(yedekBasligiDenetle(yedek(), bekle)).toEqual([])
    expect(yedekBasligiDenetle({ ...yedek(), ozet: 'b'.repeat(64) }, bekle).join()).toMatch(/yedekteki paket özeti/)
    expect(yedekBasligiDenetle(yedek(), { ...bekle, beklenenOzet: undefined }).join()).toMatch(/--beklenen-ozet verilmemiş/)
    expect(yedekBasligiDenetle(yedek(), { ...bekle, baslikOzeti: 'c'.repeat(64) }).join()).toMatch(/başlığındaki/)
    expect(yedekBasligiDenetle({ ...yedek(), ozet: undefined }, bekle).join()).toMatch(/özeti yok/)
    expect(yedekBasligiDenetle({ ...yedek(), kiraci: 'x' }, bekle).join()).toMatch(/kiracı/)
    expect(yedekBasligiDenetle({ ...yedek(), is: 'baska' }, bekle).join()).toMatch(/bu iş/)
  })

  it('yedek satırları: onaylı pakette olmayan, çift ve dolu eski değerli satır reddedilir', () => {
    const onayli = ['A/x', 'B/x']
    expect(yedekSatirlariDenetle([{ anahtar: 'A/x', eski: null }, { anahtar: 'B/x', eski: '' }], onayli)).toEqual([])
    expect(yedekSatirlariDenetle([{ anahtar: 'C/x', eski: null }], onayli).join()).toMatch(/onaylı pakette yok/)
    expect(yedekSatirlariDenetle([{ anahtar: 'A/x', eski: null }, { anahtar: 'A/x', eski: null }], onayli).join()).toMatch(/iki kez/)
    expect(yedekSatirlariDenetle([{ anahtar: 'A/x', eski: 'dolu veri' }], onayli).join()).toMatch(/eski değer boş değil/)
    expect(yedekSatirlariDenetle([], onayli)).toEqual(['yedekte satır yok'])
  })

  it('geri alma kararı: canlı = onaylı yeni → geri; canlı = yedek → iş yok; üçüncü değer → dur', () => {
    expect(geriAlmaKarari('yeni', null, 'yeni').eylem).toBe('geri')
    expect(geriAlmaKarari(null, null, 'yeni').eylem).toBe('zaten-eski')
    expect(geriAlmaKarari('elle değişmiş', null, 'yeni').eylem).toBe('dur')
    expect(geriAlmaKarari({ a: 1, b: 2 }, null, { b: 2, a: 1 }).eylem).toBe('geri')
  })

  it('yedekDenetle: özet verilmeden ve başka paketin yedeğiyle geri alma reddedilir; doğru yedek geçer', () => {
    const ozet = manifestOzeti(BAG.manifestYolu)
    const y = { is: 'ops875', kiraci: manifest.kiraci, ozet, satirlar: [{ sku: 'AVE-1250', alan: 'kisa_aciklama_tr', onceki: null }] }
    expect(() => yedekDenetle(y, { 'beklenen-ozet': ozet }, BAG, manifest)).not.toThrow()
    expect(() => yedekDenetle(y, {}, BAG, manifest)).toThrow(/YEDEK REDDEDİLDİ/)
    expect(() => yedekDenetle({ ...y, ozet: 'd'.repeat(64) }, { 'beklenen-ozet': ozet }, BAG, manifest)).toThrow(/yedekteki paket özeti/)
    expect(() => yedekDenetle({ ...y, satirlar: [{ sku: 'ZZZ-1', alan: 'kisa_aciklama_tr', onceki: null }] }, { 'beklenen-ozet': ozet }, BAG, manifest)).toThrow(/onaylı pakette yok/)
    expect(() => yedekDenetle({ ...y, satirlar: [{ sku: 'AVE-1250', alan: 'kisa_aciklama_tr', onceki: 'dolu' }] }, { 'beklenen-ozet': ozet }, BAG, manifest)).toThrow(/eski değer boş değil/)
  })
})
