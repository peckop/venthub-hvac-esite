import { describe, expect, it } from 'vitest'
import { bAdresiniOku, bAdresiniYaz, bulucuAdaylari, bulucuDegerleri, kosulKaldir, kosulSuz, type BulucuDegerleri } from './tur-bulucu'

/**
 * "Seçiminiz" paneli kuralı (URN-259, TR-32…TR-46). Beklenen değerler prototip `kosul.v2.teknik` ve `UrunTuru.dc` `adayCip` kuralından
 * elle türetilmiştir (şartname ölçümü: AC 187 / EC 2; Ø100 55, Ø120 30, Ø150 21, Ø80 10; ses 126 / 56 / 5; sensörsüz 173, zaman 15, nem 5).
 */
const modelleri = (...sayilar: Array<[BulucuDegerleri, number]>): Array<{ bul: BulucuDegerleri }> =>
  sayilar.flatMap(([bul, n]) => Array.from({ length: n }, () => ({ bul })))

describe('bulucuDegerleri (prototip teknik soru kuralları)', () => {
  it('motor: EC içeren EC, AC içeren AC, öteki yok; küçük harf ve çift yazım', () => {
    expect(bulucuDegerleri({ motor_type: 'ec' }).motor).toBe('EC')
    expect(bulucuDegerleri({ motor_type: 'AC (tek faz)' }).motor).toBe('AC')
    expect(bulucuDegerleri({ motor_type: 'EC/AC' }).motor).toBe('EC')
    expect(bulucuDegerleri({ motor_type: 'DC' }).motor).toBeUndefined()
    expect(bulucuDegerleri({}).motor).toBeUndefined()
  })

  it('çap yuvarlanır, sıfır ve eksik yok; ses yalnız dB(A): 40 sessiz, 50 orta, üstü c, eksikse yok', () => {
    expect(bulucuDegerleri({ diameter_mm: 99.6 }).cap).toBe('100')
    expect(bulucuDegerleri({ diameter_mm: 0 }).cap).toBeUndefined()
    expect(bulucuDegerleri({ noise_level_db_a: 40 }).ses).toBe('a')
    expect(bulucuDegerleri({ noise_level_db_a: 40.1 }).ses).toBe('b')
    expect(bulucuDegerleri({ noise_level_db_a: 50 }).ses).toBe('b')
    expect(bulucuDegerleri({ noise_level_db_a: 50.5 }).ses).toBe('c')
    // OPS-802: 3 m alanı önce (kartla aynı değer), eski alan yalnız yedek
    expect(bulucuDegerleri({ noise_lpa_3m_db: 30 }).ses).toBe('a')
    expect(bulucuDegerleri({ noise_lpa_3m_db: 35.3, noise_level_db_a: 52 }).ses).toBe('a')
    expect(bulucuDegerleri({ noise_lpa_3m_db: 45, noise_level_db_a: 26.1 }).ses).toBe('b')
    expect(bulucuDegerleri({}).ses).toBeUndefined()
  })

  it('kontrol: nem sensörü önce, sonra zaman rölesi, hiçbiri yoksa (teknik boş olsa da) sade', () => {
    expect(bulucuDegerleri({ has_humidistat: true, has_timer: true }).kontrol).toBe('nem')
    expect(bulucuDegerleri({ has_timer: true }).kontrol).toBe('zaman')
    expect(bulucuDegerleri({ has_humidistat: false }).kontrol).toBe('sade')
    expect(bulucuDegerleri(null).kontrol).toBe('sade')
  })

  it('faz, sıcaklık (işletme sıcaklığı yoksa ortam), koruma (iki hane de 5 ve üstü dış) ve ATEX', () => {
    expect(bulucuDegerleri({ phase: 3 }).faz).toBe('3')
    expect(bulucuDegerleri({ phase: 2 }).faz).toBeUndefined()
    expect(bulucuDegerleri({ max_operating_temperature_c: 40, max_ambient_temp_c: 90 }).sicak).toBe('yok')
    expect(bulucuDegerleri({ max_ambient_temp_c: 60 }).sicak).toBe('var')
    expect(bulucuDegerleri({}).sicak).toBeUndefined()
    expect(bulucuDegerleri({ ip_rating: 'IP55' }).ip).toBe('dis')
    expect(bulucuDegerleri({ ip_rating: 'IP45' }).ip).toBe('ic')
    expect(bulucuDegerleri({ ip_rating: 'ip 66' }).ip).toBe('dis')
    expect(bulucuDegerleri({ ip_rating: 'IPX4' }).ip).toBeUndefined()
    expect(bulucuDegerleri({ atex_zone: 'Zone 2' }).atex).toBe('var')
    expect(bulucuDegerleri({ atex_marking: '' }).atex).toBe('yok')
  })
})

describe('bulucuAdaylari (prototip adayCip: en az iki değer, soru başına en çok 4, sayıya göre azalan)', () => {
  const banyo = modelleri(
    [{ motor: 'AC', cap: '100', ses: 'a', kontrol: 'sade' }, 100],
    [{ motor: 'AC', cap: '120', ses: 'b', kontrol: 'zaman' }, 30],
    [{ motor: 'EC', cap: '150', ses: 'c', kontrol: 'nem' }, 2],
    [{ motor: 'AC', cap: '80', ses: 'a', kontrol: 'sade' }, 10],
    [{ motor: 'AC', cap: '90', ses: 'a', kontrol: 'sade' }, 1],
  )

  it('sıra soru sırası (motor, çap, ses, kontrol), her soruda sayıya göre azalan; beşinci çap değeri düşer', () => {
    const a = bulucuAdaylari(banyo, {})
    expect(a.filter((x) => x.soru === 'motor').map((x) => [x.deger, x.n])).toEqual([['AC', 141], ['EC', 2]])
    expect(a.filter((x) => x.soru === 'cap').map((x) => [x.deger, x.n])).toEqual([['100', 100], ['120', 30], ['80', 10], ['150', 2]])
    expect(a.map((x) => x.soru)).toEqual(['motor', 'motor', 'cap', 'cap', 'cap', 'cap', 'ses', 'ses', 'ses', 'kontrol', 'kontrol', 'kontrol'])
  })

  it('tek değerli soru çip üretmez (faz yok); seçili sorunun çipi aday değildir', () => {
    expect(bulucuAdaylari(modelleri([{ faz: '1', motor: 'AC' }, 5]), {})).toEqual([])
    expect(bulucuAdaylari(banyo, { motor: 'AC' }).some((x) => x.soru === 'motor')).toBe(false)
  })

  it('sayım seçime uyan modeller üzerinden yapılır: motor EC seçilince çap ve ses çipleri EC modellerine daralır', () => {
    const kosul = { motor: 'EC' }
    const kalan = kosulSuz(banyo, kosul)
    expect(kalan).toHaveLength(2)
    expect(bulucuAdaylari(kalan, kosul)).toEqual([])
  })
})

describe('kosulSuz', () => {
  it('boş seçim hepsini, çoklu seçim kesişimi verir; hiç uyan yoksa boş', () => {
    const m = modelleri([{ motor: 'AC', ses: 'a' }, 2], [{ motor: 'AC', ses: 'b' }, 1], [{ motor: 'EC', ses: 'a' }, 1])
    expect(kosulSuz(m, {})).toHaveLength(4)
    expect(kosulSuz(m, { motor: 'AC', ses: 'a' })).toHaveLength(2)
    expect(kosulSuz(m, { motor: 'EC', ses: 'b' })).toHaveLength(0)
  })

  it('girdiyi değiştirmez', () => {
    const m = modelleri([{ motor: 'AC' }, 2])
    const once = JSON.stringify(m)
    kosulSuz(m, { motor: 'EC' })
    expect(JSON.stringify(m)).toBe(once)
  })
})

describe('kosulKaldir', () => {
  it('yalnız o sorunun seçimini kaldırır ve girdiyi değiştirmez', () => {
    const girdi = { motor: 'AC', ses: 'a' }
    expect(kosulKaldir(girdi, 'motor')).toEqual({ ses: 'a' })
    expect(girdi).toEqual({ motor: 'AC', ses: 'a' })
    expect(kosulKaldir({}, 'cap')).toEqual({})
  })
})

describe('b adresi (prototip isKod/isDurum)', () => {
  it('yalnız koşul: "~motor.AC" biçimi gidiş-dönüş aynı kalır', () => {
    const o = bAdresiniOku('~motor.AC~cap.100')
    expect(o).toEqual({ on: '', kosul: { motor: 'AC', cap: '100' }, ek: [] })
    expect(bAdresiniYaz(o.on, o.kosul, o.ek)).toBe('~motor.AC~cap.100')
  })

  it('iş ön parçası ve tanınmayan parçalar (debi) korunur; yazım sırası soru sırasıdır', () => {
    const o = bAdresiniOku('is.banyo~debi.500~ses.a')
    expect(o).toEqual({ on: 'is.banyo', kosul: { ses: 'a' }, ek: ['debi.500'] })
    expect(bAdresiniYaz(o.on, { ses: 'a', motor: 'EC' }, o.ek)).toBe('is.banyo~motor.EC~ses.a~debi.500')
  })

  it('boş, bozuk ve yalnız ayraç değeri boş seçim verir; her şey kalkınca adres boş dize', () => {
    for (const b of [null, '', '  ', '~', '~motor', '~motor.', '~.AC']) expect(bAdresiniOku(b).kosul).toEqual({})
    expect(bAdresiniYaz('', {}, [])).toBe('')
  })
})
