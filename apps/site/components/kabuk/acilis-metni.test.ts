import { describe, expect, it } from 'vitest'
import { acilisMetniDilden } from './dilden-metin'

describe('acilisMetniDilden', () => {
  it('tr: prototipteki gibi SVG yazısı kalır (etiket verilmez); yalnız katalogdan gelen kontrol adı yazılır (AN-17)', () => {
    expect(acilisMetniDilden('tr').gec).toBe('Geç')
    expect(acilisMetniDilden('tr').etiketler).toEqual({})
    expect(acilisMetniDilden('tr', 'Elektrik Aksesuarları').etiketler).toEqual({ kontrol: 'Elektrik Aksesuarları' })
  })

  it('en: SVG yazısı Türkçe olduğundan beş grup adı sözlükten gelir, Türkçe kalıntı çıkmaz', () => {
    const metin = acilisMetniDilden('en')
    expect(metin.gec).toBe('Skip')
    expect(metin.etiketler?.fan).toBe('Fans')
    expect(metin.etiketler?.perde).toBe('Air Curtains')
    expect(Object.keys(metin.etiketler ?? {}).sort()).toEqual(['fan', 'igk', 'kontrol', 'perde', 'sart'])
    expect(Object.values(metin.etiketler ?? {}).every((v) => v.trim() !== '')).toBe(true)
    expect(acilisMetniDilden('en', 'Electrical Accessories').etiketler?.kontrol).toBe('Electrical Accessories')
  })
})
