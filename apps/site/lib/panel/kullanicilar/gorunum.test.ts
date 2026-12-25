import { describe, expect, it } from 'vitest'

import { ROLLER } from '@/lib/yetki/roller'

import { ATANABILIR_ROLLER, PERSONEL_ROLLERI, ROL_ANAHTARI, SUZGEC_KIMLIKLERI, adaGoreSirala, atanabilirRolMu, personelRoluMu, sayaclar, suzgecCoz, suzgecUyar } from './gorunum'
import { degisimEngeli } from './son-sahip'

describe('rol kümeleri', () => {
  it('müşteri rolü (user) ekranda yoktur; personel + user = bütün roller', () => {
    expect(PERSONEL_ROLLERI).not.toContain('user')
    expect([...PERSONEL_ROLLERI, 'user'].sort()).toEqual([...ROLLER].sort())
  })

  it('atanabilir roller firma sahibini ve müşteriyi içermez ve personelin altkümesidir', () => {
    expect(ATANABILIR_ROLLER).not.toContain('super_admin')
    expect(ATANABILIR_ROLLER).not.toContain('user')
    for (const r of ATANABILIR_ROLLER) expect(PERSONEL_ROLLERI).toContain(r)
    expect(atanabilirRolMu('sales')).toBe(true)
    expect(atanabilirRolMu('super_admin')).toBe(false)
    expect(personelRoluMu('user')).toBe(false)
    expect(personelRoluMu('super_admin')).toBe(true)
  })

  it('her personel rolünün sözlük anahtarı vardır', () => {
    expect(Object.keys(ROL_ANAHTARI).sort()).toEqual([...PERSONEL_ROLLERI].sort())
  })
})

describe('süzgeç ve sayaç', () => {
  it('tanınmayan ya da yok → hepsi; rol kodu tanınır; müşteri rolü süzgeç değildir', () => {
    expect(suzgecCoz(undefined)).toBe('hepsi')
    expect(suzgecCoz('user')).toBe('hepsi')
    expect(suzgecCoz('x')).toBe('hepsi')
    expect(suzgecCoz(['sales', 'admin'])).toBe('sales')
    expect(SUZGEC_KIMLIKLERI).toEqual(['hepsi', ...PERSONEL_ROLLERI])
  })

  it('suzgecUyar ve sayaclar', () => {
    const liste = [{ rol: 'admin' }, { rol: 'sales' }, { rol: 'sales' }]
    expect(sayaclar(liste)).toMatchObject({ hepsi: 3, admin: 1, sales: 2, viewer: 0 })
    expect(liste.filter((x) => suzgecUyar('sales', x.rol))).toHaveLength(2)
    expect(liste.filter((x) => suzgecUyar('hepsi', x.rol))).toHaveLength(3)
  })

  it('ada göre sıralar; adsızlar sonda; eşitlikte kimlik', () => {
    const s = adaGoreSirala([
      { id: 'c', ad: null },
      { id: 'b', ad: 'Zeynep' },
      { id: 'a', ad: 'Ali' },
      { id: 'd', ad: 'Ali' },
    ])
    expect(s.map((x) => x.id)).toEqual(['a', 'd', 'b', 'c'])
  })
})

describe('degisimEngeli (ön kapı)', () => {
  it('kendi satırı kapalı (rol ne olursa olsun)', () => {
    expect(degisimEngeli({ id: 'ben', rol: 'super_admin' }, 'ben')).toBe('kendi')
    expect(degisimEngeli({ id: 'ben', rol: 'admin' }, 'ben')).toBe('kendi')
  })
  it('firma sahibi satırına dokunulmaz', () => {
    expect(degisimEngeli({ id: 'x', rol: 'super_admin' }, 'ben')).toBe('sahip')
  })
  it('profili olmayan ya da müşteri: yok', () => {
    expect(degisimEngeli({ id: 'x', rol: null }, 'ben')).toBe('yok')
    expect(degisimEngeli({ id: 'x', rol: 'user' }, 'ben')).toBe('yok')
  })
  it('personel satırı serbest', () => {
    for (const r of ATANABILIR_ROLLER) expect(degisimEngeli({ id: 'x', rol: r }, 'ben')).toBeNull()
  })
})
