import { describe, expect, it } from 'vitest'

import { seriSatiri, TUR_TEKIL_ANAHTARLARI, turYaziyor } from './tur-sozcukleri'

describe('seriSatiri (URN-403)', () => {
  const satir = (seriAdi: string | null, urunAdi: string, turAdi: string | undefined, markaAdi: string | undefined, dil: 'tr' | 'en' = 'tr') => seriSatiri({ seriAdi, urunAdi, turAdi, markaAdi, dil })

  it('"<seri adı> · <tür>"; ad yoksa null; tür yoksa yalnız ad', () => {
    expect(satir('Punto Filo', 'Vortice PUNTO FILO 100', 'Banyo Fanı', 'Vortice')).toBe('Punto Filo · Banyo Fanı')
    expect(satir(null, 'X', 'Banyo Fanı', 'Vortice')).toBeNull()
    expect(satir('SEAT', 'SEAT 400', undefined, 'SEAT')).toBe('SEAT')
    expect(satir('Punto Filo', 'Vortice X', '   ', 'Vortice')).toBe('Punto Filo')
  })

  it('marka ürün adında varsa satırda yazılmaz; yoksa başa bir kez gelir; kısa adda varsa tekrar yok', () => {
    expect(satir('Vort HRI DH', 'Vortice VORT HRI DH 400', 'Isı Geri Kazanım', 'Vortice')).toBe('Vort HRI DH · Isı Geri Kazanım')
    expect(satir('Vortice Vort HRI DH', 'Vortice VORT HRI DH 400', 'Isı Geri Kazanım', 'Vortice')).toBe('Vort HRI DH · Isı Geri Kazanım')
    expect(satir('NIMUS', 'NIMUS 1001 T4', 'Radyal Fan', 'Casals')).toBe('Casals NIMUS · Radyal Fan')
    expect(satir('Casals NIMUS', 'NIMUS 1001 T4', 'Radyal Fan', 'Casals')).toBe('Casals NIMUS · Radyal Fan')
    expect(satir('DD', 'DD 7/7 147W', 'Radyal Fan', 'Nicotra Gebhardt')).toBe('Nicotra Gebhardt DD · Radyal Fan')
    // "Vortice" sözcüğü "Vorticel"in önekidir, marka sayılmaz
    expect(satir('Vorticel EHP', 'Vortice Vorticel EHP 1', 'Aksiyel Fan', 'Vortice')).toBe('Vorticel EHP · Aksiyel Fan')
    expect(satir('Vorticel EHP', 'EHP 1', 'Aksiyel Fan', 'Vortice')).toBe('Vortice Vorticel EHP · Aksiyel Fan')
  })

  it('markaAyri=true (grup, tür, arama satırı): marka seri satırına EKLENMEZ, kısa adın başındaki marka atılır; false iken bugünkü kural', () => {
    const ayri = (seriAdi: string, urunAdi: string, markaAdi: string) => seriSatiri({ seriAdi, urunAdi, turAdi: 'Kanal Tipi Fan', markaAdi, markaAyri: true, dil: 'tr' })
    expect(ayri('CA ES', 'CA ES 100', 'Vortice')).toBe('CA ES · Kanal Tipi Fan') // başlık markasız olsa da marka eklenmez
    expect(ayri('Vortice CA ES', 'Vortice CA ES 100', 'Vortice')).toBe('CA ES · Kanal Tipi Fan')
    expect(ayri('VORTICE Vortice CA ES', 'CA ES 100', 'Vortice')).toBe('CA ES · Kanal Tipi Fan')
    expect(ayri('Vorticel EHP', 'EHP 1', 'Vortice')).toBe('Vorticel EHP · Kanal Tipi Fan') // "Vorticel" marka değildir
    expect(ayri('Vortice', 'X', 'Vortice')).toBe('Vortice · Kanal Tipi Fan') // yalnız markadan ibaret ad boşalmaz
    // markaAyri verilmezse (ana sayfa, mahal) marka ürün adında yoksa başa eklenir
    expect(seriSatiri({ seriAdi: 'CA ES', urunAdi: 'CA ES 100', turAdi: 'Kanal Tipi Fan', markaAdi: 'Vortice', dil: 'tr' })).toBe('Vortice CA ES · Kanal Tipi Fan')
  })

  it('kısa ad türü söylüyorsa tür eklenmez (onaylı listedeki ad biçimleri)', () => {
    expect(satir('Isı Geri Kazanım', 'AVenS X', 'Isı Geri Kazanım', 'AVenS')).toBe('Isı Geri Kazanım')
    expect(satir('Hız Anahtarları', 'AVenS 5 A', 'Hız Anahtarı', 'AVenS')).toBe('Hız Anahtarları')
    expect(satir('Elektrikli Kanal Isıtıcı', 'AVenS X', 'Elektrikli Kanal Isıtıcısı', 'AVenS')).toBe('Elektrikli Kanal Isıtıcı')
    expect(satir('Sulu Batarya', 'AVenS X', 'Sulu Bataryalı Kanal Isıtıcısı', 'AVenS')).toBe('Sulu Batarya')
    expect(satir('Speed Switches', 'AVenS X', 'Speed Controller', 'AVenS', 'en')).toBe('Speed Switches')
    expect(satir('Frekans Konvertörü FC 102', 'Danfoss X', 'Frekans Konvertörü', 'Danfoss')).toBe('Frekans Konvertörü FC 102')
  })

  it('tür anahtarları onaylı listedir: spare-parts-sensors yok, ısı geri kazanım iki tür mevcut anahtara bağlı', () => {
    expect(Object.keys(TUR_TEKIL_ANAHTARLARI)).toHaveLength(25)
    expect(Object.keys(TUR_TEKIL_ANAHTARLARI)).not.toContain('spare-parts-sensors')
    expect(TUR_TEKIL_ANAHTARLARI['ducted-central-hrv']).toBe('kat.igk.kisa')
    expect(TUR_TEKIL_ANAHTARLARI['single-room-hrv']).toBe('kat.igk.kisa')
  })
})

describe('turYaziyor', () => {
  it('türü adında geçen seri: kategori eklenmez', () => {
    expect(turYaziyor('Vortice VORT HR Isı Geri Kazanım', 'tr')).toBe(true)
    expect(turYaziyor('Casals NIMUS Santrifüj FANLAR', 'tr')).toBe(true)
    expect(turYaziyor('AVenS BVU-LS Kurşun Seperatör', 'tr')).toBe(true)
    expect(turYaziyor('Danfoss VLT HVAC Drive FC 102', 'en')).toBe(true)
  })

  it('adı yalnız marka ve seri olan: kategori eklenir', () => {
    for (const ad of ['Vortice Punto', 'SEAT', 'Vortice VORT Mono', 'AVenS QE-B Kasa']) expect(turYaziyor(ad, 'tr'), ad).toBe(false)
    expect(turYaziyor('Vortice Punto', 'en')).toBe(false)
  })
})
