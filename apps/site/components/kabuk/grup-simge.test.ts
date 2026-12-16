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
  isitici: 'fan',
  dehumidifiers: 'fan',
  perde: 'hava-perdesi',
  siginak: 'siginak-havalandirma',
  kontrol: 'kontrol-suruculer',
}

describe('grupSimgeleriEkle', () => {
  it('on iki grup kimliğinin her biri prototipin simge dosyasına bağlanır', () => {
    const kimlikler = Object.keys(BEKLENEN)
    expect(kimlikler).toHaveLength(12)
    const sonuc = grupSimgeleriEkle(kimlikler.map(grup), '/ikon/')
    expect(sonuc.map((g) => g.ikon)).toEqual(kimlikler.map((k) => `/ikon/venthub-kat-${BEKLENEN[k]}-24-lacivert.svg`))
  })

  it('tanınmayan kimlik prototip gibi fan simgesine düşer', () => {
    expect(grupSimgeleriEkle([grup('yeni-grup')], '/ikon/')[0]?.ikon).toBe('/ikon/venthub-kat-fan-24-lacivert.svg')
  })

  it('simge kökü yoksa (dosyalar depoda değil) simge alanı hiç yazılmaz', () => {
    const [sonuc] = grupSimgeleriEkle([grup('igk')], undefined)
    expect(sonuc).toEqual(grup('igk'))
    expect(sonuc && 'ikon' in sonuc).toBe(false)
  })
})
