// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { csvAyristir } from './csv-ayristir'

const tamam = (metin: string, maksSatir?: number) => {
  const s = csvAyristir(metin, maksSatir === undefined ? {} : { maksSatir })
  if (!s.ok) throw new Error(`beklenmeyen ret: ${s.sebep}`)
  return s
}

describe('csv ayrıştırma (IA-5)', () => {
  it('BOM atılır; ayraç ; , sekme otomatik seçilir', () => {
    expect(tamam('\uFEFFa;b\r\n1;2').baslik).toEqual(['a', 'b'])
    expect(tamam('a;b\n1;2').ayrac).toBe(';')
    expect(tamam('a,b\n1,2').ayrac).toBe(',')
    expect(tamam('a\tb\n1\t2').ayrac).toBe('\t')
    expect(tamam('a\tb\n1\t2').satirlar).toEqual([['1', '2']])
  })

  it('tırnak içindeki ayraç ve satır sonu hücrenin parçasıdır; "" kaçıştır', () => {
    const s = tamam('ad;not\n"Fan; 5"" çap";"iki\nsatır"\nB;c')
    expect(s.satirlar).toEqual([['Fan; 5" çap', 'iki\nsatır'], ['B', 'c']])
  })

  it('ayraç tırnaktaki virgüllerle şaşmaz', () => {
    expect(tamam('"a,b,c";d\n1;2').ayrac).toBe(';')
  })

  it('F2: boş satır atlanır ama satır numarası dosyadaki gerçek satırdır', () => {
    const s = tamam('kod;ad\n\nA;1\n\n\nB;2\n')
    expect(s.satirlar).toEqual([['A', '1'], ['B', '2']])
    expect(s.satirNolari).toEqual([3, 6])
  })

  it('F2: tırnak içi satır sonu sonraki kaydın numarasını kaydırır, CRLF tek satırdır', () => {
    const s = tamam('kod;ad\r\n"A";"x\r\ny"\r\nB;2\r\n')
    expect(s.satirNolari).toEqual([2, 4])
  })

  it('başlık da ilk dolu satırdır (baştaki boş satır varsa numarası 3 olur)', () => {
    const s = tamam('\n\nkod;ad\nA;1')
    expect(s.satirNolari).toEqual([4])
  })

  it('eksik hücre satırda kısa kalır (okuyucu boş sayar)', () => {
    expect(tamam('a;b;c\n1;2').satirlar).toEqual([['1', '2']])
  })

  it('kapanmamış tırnak ve veri satırı yoksa ret', () => {
    expect(csvAyristir('a;b\n"1;2', {})).toEqual({ ok: false, sebep: 'kapanmamisTirnak' })
    expect(csvAyristir('a;b\n', {})).toEqual({ ok: false, sebep: 'bos' })
    expect(csvAyristir('', {})).toEqual({ ok: false, sebep: 'bos' })
    expect(csvAyristir('a;b\n;\n  ;  \n', {})).toEqual({ ok: false, sebep: 'bos' })
  })

  it('F4: satır sınırı: sınırdaki dosya kabul, bir fazlası TAMAMEN ret', () => {
    const govde = (n: number) => Array.from({ length: n }, (_, i) => `K${i};x`).join('\n')
    expect(tamam(`kod;ad\n${govde(3)}`, 3).satirlar).toHaveLength(3)
    expect(csvAyristir(`kod;ad\n${govde(4)}`, { maksSatir: 3 })).toEqual({ ok: false, sebep: 'cokSatir' })
    // sonda boş satırlar sayılmaz
    expect(tamam(`kod;ad\n${govde(3)}\n\n\n\n`, 3).satirlar).toHaveLength(3)
  })

  it('varsayılan sınır 5000', () => {
    const satirlar = Array.from({ length: 5001 }, (_, i) => `K${i};x`).join('\n')
    expect(csvAyristir(`kod;ad\n${satirlar}`)).toEqual({ ok: false, sebep: 'cokSatir' })
  })
})
