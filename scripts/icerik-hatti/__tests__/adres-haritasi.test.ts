/**
 * KTL-129 · Design adres haritası okuyucusu (adres-semasi-standard §1A, A1). Her kural kabul ve red yönüyle sınanır.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { adresHaritasi, modelKayitlari, yoldanSlug } from '../adres-haritasi-kurallar.mjs'

const BETIK = join(__dirname, '..', 'adres-haritasi-oku.mjs')
const gecici = mkdtempSync(join(tmpdir(), 'ktl129-adres-'))
afterAll(() => rmSync(gecici, { recursive: true, force: true }))

const KAYIT = { sku: 'VRT-1', tr: '/tr/urunler/kanal-fani-p-vrt-1', en: '/en/products/duct-fan-p-vrt-1' }

describe('yoldanSlug', () => {
  it('son -p-\'den böler, sku harf duyarsız eşleşir', () => {
    expect(yoldanSlug('/tr/urunler/kanal-fani-p-vrt-1', 'tr', 'VRT-1')).toEqual({ slug: 'kanal-fani' })
    expect(yoldanSlug('kanal-fani-p-vrt-1', 'tr', 'VRT-1')).toEqual({ slug: 'kanal-fani' })
  })
  it('yanlış önek, eksik ayırıcı, başka sku ve bozuk slug RED', () => {
    expect(yoldanSlug('/en/products/duct-fan-p-vrt-1', 'tr', 'VRT-1').hata).toContain('başlamıyor')
    expect(yoldanSlug('/tr/urunler/kanal-fani', 'tr', 'VRT-1').hata).toContain('-p-')
    expect(yoldanSlug('/tr/urunler/kanal-fani-p-vrt-2', 'tr', 'VRT-1').hata).toContain('≠')
    expect(yoldanSlug('/tr/urunler/Kanal_Fani-p-vrt-1', 'tr', 'VRT-1').hata).toContain('desen')
  })
})

describe('adresHaritasi', () => {
  it('"model" dizisi ve "kayitlar" (tur=model) biçimi okunur', () => {
    expect(adresHaritasi({ model: [KAYIT] }).harita).toEqual({ 'VRT-1': { slug_tr: 'kanal-fani', slug_en: 'duct-fan' } })
    const r = adresHaritasi({ kayitlar: [{ tur: 'seri', sku: 'X' }, { tur: 'model', ...KAYIT }] })
    expect(Object.keys(r.harita)).toEqual(['VRT-1'])
  })
  it('bilinmeyen biçim sessiz boş harita DEĞİL, hata (sabotaj)', () => {
    expect(() => modelKayitlari({ modeller: [KAYIT] })).toThrow('tanınmadı')
  })
  it('çift sku ve eksik dil reddedilir, geçerli kayıt kalır', () => {
    const r = adresHaritasi({ model: [KAYIT, KAYIT, { sku: 'VRT-2', tr: '/tr/urunler/a-p-vrt-2' }] })
    expect(Object.keys(r.harita)).toEqual(['VRT-1'])
    expect(r.hatalar.map((h) => h.ayrinti).join()).toContain('iki kez')
    expect(r.hatalar.map((h) => h.ayrinti).join()).toContain('en yolu yok')
  })
})

describe('CLI', () => {
  it('hatasız girdi çıkış 0 ve harita yazılır', () => {
    writeFileSync(join(gecici, 'a.json'), JSON.stringify({ model: [KAYIT] }))
    const r = spawnSync('node', [BETIK, '--girdi', join(gecici, 'a.json'), '--cikti', join(gecici, 'h.json')])
    expect(r.status).toBe(0)
    expect(JSON.parse(readFileSync(join(gecici, 'h.json'), 'utf8'))['VRT-1'].slug_en).toBe('duct-fan')
  })
  it('reddedilen kayıt çıkış 1, tanınmayan biçim çıkış 2', () => {
    writeFileSync(join(gecici, 'b.json'), JSON.stringify({ model: [KAYIT, { sku: 'X' }] }))
    expect(spawnSync('node', [BETIK, '--girdi', join(gecici, 'b.json'), '--cikti', join(gecici, 'h2.json')]).status).toBe(1)
    writeFileSync(join(gecici, 'c.json'), '{"baska":1}')
    expect(spawnSync('node', [BETIK, '--girdi', join(gecici, 'c.json'), '--cikti', join(gecici, 'h3.json')]).status).toBe(2)
  })
})

describe('KTL-129 · gerçek Design adres.json biçimi (sku anahtarlı nesne)', () => {
  const GERCEK = {
    model: {
      'VRT-17160': { tr: '/tr/urunler/lineo-100-p-vrt-17160', en: '/en/products/lineo-100-p-vrt-17160', aile: 'x', durum: 'plan-442' },
      'VRT-11641': { tr: '/tr/urunler/punto-m-100-4-p-p-vrt-11641', en: '/en/products/punto-m-100-4-p-p-vrt-11641' },
      'VRT-12454': { tr: '/tr/urunler/vario-230-9-p-ll-s-p-vrt-12454', en: '/en/products/vario-230-9-p-ll-s-p-vrt-12454' },
    },
  }
  it('nesne biçimi okunur; SON ayırıcıdan bölünür (slug "-p" ile biter ya da ayırıcı içerir)', () => {
    const r = adresHaritasi(GERCEK)
    expect(r.hatalar).toEqual([])
    expect(r.harita['VRT-11641'].slug_tr).toBe('punto-m-100-4-p')
    expect(r.harita['VRT-12454'].slug_en).toBe('vario-230-9-p-ll-s')
  })
  it('boş nesne ya da nesne olmayan değerler tanınmaz (fail-closed)', () => {
    expect(() => modelKayitlari({ model: {} })).toThrow('tanınmadı')
    expect(() => modelKayitlari({ model: { 'VRT-1': '/tr/urunler/a-p-vrt-1' } })).toThrow('tanınmadı')
  })
})
