// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import { grupSimgeleriEkle } from './grup-simge'

const grup = (id: string): MegaMenuGrup => ({ id, ad: id, model: 1, turler: [] })

/** Beklenen dosya adları prototip `GRUP_IKON` eşlemesinden (katalog.js; eşlenmeyen grup 'fan') elle yazıldı. */
const BEKLENEN: Readonly<Record<string, string>> = {
  konut: 'fan',
  'ticari-fan': 'fan',
  'acid-resistant-fans': 'fan',
  'smoke-exhaust-fans': 'fan',
  'jet-fans': 'fan',
  'atex-fans': 'fan',
  igk: 'isi-geri-kazanim',
  isitici: 'hava-sartlandirma',
  dehumidifiers: 'hava-sartlandirma',
  perde: 'hava-perdesi',
  siginak: 'siginak-havalandirma',
  kontrol: 'kontrol-suruculer',
}

const dosya = (ad: string) => path.join(path.dirname(fileURLToPath(import.meta.url)), 'varlik', `venthub-kat-${ad}-24-lacivert.svg`)

describe('grupSimgeleriEkle', () => {
  it('on iki grup kimliğinin her biri prototipin simge dosyasına bağlanır', () => {
    const kimlikler = Object.keys(BEKLENEN)
    expect(kimlikler).toHaveLength(12)
    const sonuc = grupSimgeleriEkle(kimlikler.map(grup))
    sonuc.forEach((g) => expect(g.ikon, g.id).toMatch(new RegExp(`venthub-kat-${BEKLENEN[g.id]}-24-lacivert[^/]*\\.svg$`)))
  })

  it('tanınmayan kimlik prototip gibi fan simgesine düşer; grubun öteki alanları değişmez', () => {
    const [sonuc] = grupSimgeleriEkle([grup('yeni-grup')])
    expect(sonuc).toEqual({ ...grup('yeni-grup'), ikon: expect.stringContaining('venthub-kat-fan-24-lacivert') })
  })

  it('altı simge dosyası depodadır ve SVG olarak okunur', () => {
    const adlar = [...new Set(Object.values(BEKLENEN))]
    expect(adlar).toHaveLength(6)
    for (const ad of adlar) {
      expect(existsSync(dosya(ad)), ad).toBe(true)
      expect(readFileSync(dosya(ad), 'utf8'), ad).toContain('<svg')
    }
  })
})
