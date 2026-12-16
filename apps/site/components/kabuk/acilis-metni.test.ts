import { describe, expect, it } from 'vitest'
import { acilisMetniDilden } from './dilden-metin'

describe('acilisMetniDilden', () => {
  it.each([
    ['tr', 'Geç', 'Fanlar', 'Hava Perdeleri'],
    ['en', 'Skip', 'Fans', 'Air Curtains'],
  ] as const)('%s: düğme ve beş grup adı sözlükten', (dil, gec, fan, perde) => {
    const metin = acilisMetniDilden(dil)
    expect(metin.gec).toBe(gec)
    expect(metin.etiketler?.fan).toBe(fan)
    expect(metin.etiketler?.perde).toBe(perde)
    expect(Object.keys(metin.etiketler ?? {}).sort()).toEqual(['fan', 'igk', 'kontrol', 'perde', 'sart'])
    expect(Object.values(metin.etiketler ?? {}).every((v) => v.trim() !== '')).toBe(true)
  })
})
