// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { markaAnahtari, markaSecimi, markalariOku } from './marka-adres'

describe('marka adres parçası (URN-319 K3)', () => {
  it('anahtar: küçük harf, boşluk tire; parça # ile ya da #siz okunur; başka anahtar yok sayılır', () => {
    expect(markaAnahtari(' Sistem Air ')).toBe('sistem-air')
    expect(markalariOku('#marka=Vortice,Seat')).toEqual(['vortice', 'seat'])
    expect(markalariOku('marka=Sistem%20Air')).toEqual(['sistem-air'])
    expect(markalariOku('#baska=1')).toEqual([])
    expect(markalariOku('')).toEqual([])
  })

  it('seçim: sayfadaki GERÇEK marka adı döner (ad ya da kod eşleşir); sayfada olmayan marka yok sayılır; tekrar tek yazılır', () => {
    const adlar = ['Vortice', 'Vortice', 'Sistem Air', '']
    expect(markaSecimi('#marka=vortice', adlar)).toEqual(['Vortice'])
    expect(markaSecimi('#marka=sistem-air,yok', adlar)).toEqual(['Sistem Air'])
    expect(markaSecimi('#marka=sa', adlar, new Map([['Sistem Air', ['sa']]]))).toEqual(['Sistem Air'])
    expect(markaSecimi('#marka=sa', adlar)).toEqual([])
    expect(markaSecimi('', adlar)).toEqual([])
  })
})
