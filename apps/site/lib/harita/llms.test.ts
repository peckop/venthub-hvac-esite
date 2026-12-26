// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { SATICI_EPOSTA } from '@/lib/iletisim/veri'
import { ROTA_TABLOSU, adresParcala, kayitAdresi, type RotaKaydi, type RotaTuru } from '@/lib/rota'
import { haritaGirdileri } from './girdiler'
import type { YayinKumeleri } from './kumeler'
import { llmsMetni } from './llms'

/** kart ALT-466: metin harita kümelerinden ve rota modülünden üretilir; her bağlantı haritada olan bir adrestir, sayılar kümelerle eşittir. */
const KOK = 'https://venthub.com.tr'

function parca(kayit: RotaKaydi, dil: Dil): string | null {
  const adres = kayitAdresi(kayit, dil)
  return adres === null ? null : (adresParcala(adres)?.ad ?? null)
}

function dilKumesi(tur: RotaTuru): Record<Dil, string[]> {
  const cikti: Record<Dil, string[]> = { tr: [], en: [] }
  for (const dil of DILLER) cikti[dil] = ROTA_TABLOSU.filter((k) => k.tur === tur && k.yonlenir === undefined).flatMap((k) => parca(k, dil) ?? [])
  return cikti
}

function tamKume(): YayinKumeleri {
  return {
    kategori: dilKumesi('kategori'),
    aile: dilKumesi('aile'),
    aileSayfa: dilKumesi('aileSayfa'),
    urun: dilKumesi('urun'),
    marka: ROTA_TABLOSU.filter((k) => k.tur === 'marka').flatMap((k) => parca(k, 'tr') ?? []),
    uygulama: ROTA_TABLOSU.filter((k) => k.tur === 'uygulama' && k.yonlenir === undefined).map((k) => k.kimlik),
    yazi: ROTA_TABLOSU.filter((k) => k.tur === 'rehber' && k.yonlenir === undefined).flatMap((k) => {
      const slugTr = parca(k, 'tr')
      return slugTr === null ? [] : [{ kod: k.kimlik, slugTr }]
    }),
  }
}

const k = tamKume()
const girdiler = haritaGirdileri(k, KOK)
const metin = llmsMetni(k, KOK, girdiler)

describe('llmsMetni', () => {
  it('başlık, dil satırı ve bölümler eski sitenin yapısındadır; TR ve EN birlikte', () => {
    expect(metin.startsWith('# VentHub HVAC\n')).toBe(true)
    expect(metin).toContain('Languages (ISO 639-1): tr, en')
    for (const baslik of ['## Key pages', '## Content areas', '## Notes']) expect(metin, baslik).toContain(baslik)
  })

  it('her bağlantı sitenin kök adresiyle başlar ve haritada olan bir adrestir (sitemap.xml hariç); TR ve EN adresleri var', () => {
    const haritadakiler = new Set(girdiler.flatMap((g) => DILLER.flatMap((d) => g.diller[d] ?? [])))
    const baglantilar = [...metin.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1] ?? '')
    expect(baglantilar.length).toBeGreaterThan(10)
    for (const url of baglantilar) {
      expect(url.startsWith(KOK), url).toBe(true)
      if (url === `${KOK}/sitemap.xml`) continue
      expect(haritadakiler.has(url), `${url} haritada yok`).toBe(true)
    }
    expect(baglantilar.some((u) => u.startsWith(`${KOK}/tr`))).toBe(true)
    expect(baglantilar.some((u) => u.startsWith(`${KOK}/en`))).toBe(true)
  })

  it('sayılar kümelerden gelir ve eşittir', () => {
    expect(metin).toContain(`${k.kategori.tr.length} categories, ${k.aile.tr.length} series and ${k.urun.tr.length} models`)
    expect(metin).toContain(`${k.kategori.en.length} categories, ${k.aile.en.length} series and ${k.urun.en.length} models`)
    expect(metin).toContain(`${k.marka.length} manufacturers`)
    expect(metin).toContain(`Application areas:** ${k.uygulama.length}`)
    expect(metin).toContain(`${k.yazi.length} guide articles (Turkish only)`)
    const toplam = girdiler.reduce((t, g) => t + Object.keys(g.diller).length, 0)
    expect(metin).toContain(`${toplam} indexable URLs`)
  })

  it('kümeler değişince metin değişir (elle sayı yok)', () => {
    const az = llmsMetni({ ...k, marka: k.marka.slice(0, 1) }, KOK, girdiler)
    expect(az).toContain('1 manufacturers')
    expect(az).not.toBe(metin)
  })

  it('e-posta kaynak sabitten gelir; yeni sitede karşılığı olmayan eski iddialar yoktur', () => {
    expect(metin).toContain(SATICI_EPOSTA)
    for (const yasak of ['3D', 'ASHRAE', 'launched', 'Last updated', 'Do not claim that an English', 'quote mode', 'checkout is not open', 'certif']) {
      expect(metin, yasak).not.toContain(yasak)
    }
  })

  it('çıktı kararlıdır (aynı girdi, bayt bayt aynı metin)', () => {
    expect(llmsMetni(k, KOK, girdiler)).toBe(metin)
  })
})
