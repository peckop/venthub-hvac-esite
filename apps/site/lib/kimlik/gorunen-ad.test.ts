import { describe, expect, it } from 'vitest'
import { adiTemizle, basHarf } from './gorunen-ad'

/** Adlar UYDURMADIR: gerçek kişi yoktur. Beklenen değerler prototipin `basHarf` kuralından elle yazıldı. */
describe('basHarf (tek kural: ilk + son kelimenin baş harfi, tek kelimede ilk iki harf, e-postada ilk harf)', () => {
  it.each([
    ['iki kelime', 'Ayşe Yılmaz', 'AY'],
    ['üç kelime: ilk ve SON, ortadaki atlanır', 'Ayşe Nur Yılmaz', 'AY'],
    ['dört kelime', 'Ali Veli Can Demir', 'AD'],
    ['tek ad: ilk iki harf', 'Ayşe', 'AY'],
    ['tek harfli tek ad', 'A', 'A'],
    ['e-posta: yalnız ilk harf', 'ali.veli@ornek.test', 'A'],
    ['e-posta Türkçe baş harf', 'ışık@ornek.test', 'I'],
    ['ad @ içeriyorsa e-posta sayılır', 'Ali Veli @ornek', 'A'],
    ['boş', '', ''],
    ['yalnız boşluk', '   \t\n ', ''],
    ['fazla boşluk ve kenar boşluğu', '  Ali    Veli  ', 'AV'],
    ['noktalama kelimeden sonra', 'Ali. Veli.', 'AV'],
    ['sekme ve satır sonu ayırıcıdır', 'Ali\tVeli\nCan', 'AC'],
  ])('%s', (_ad, girdi, beklenen) => {
    expect(basHarf(girdi)).toBe(beklenen)
  })

  it.each([
    ['i → İ', 'ilker şahin', 'İŞ'],
    ['ı → I', 'ışıl ırmak', 'II'],
    ['İ korunur', 'İlker İnce', 'İİ'],
    ['ş ve ğ büyür', 'şule ğazi', 'ŞĞ'],
    ['tek kelimede iki harf: "iş" → "İŞ"', 'iş', 'İŞ'],
  ])('Türkçe büyütme: %s', (_ad, girdi, beklenen) => {
    expect(basHarf(girdi)).toBe(beklenen)
  })

  it('null ve undefined boş döner', () => {
    expect(basHarf(null)).toBe('')
    expect(basHarf(undefined)).toBe('')
  })

  it('çok uzun ad: yine en çok iki harf, tek kelimede de', () => {
    expect(basHarf(`${'a'.repeat(5000)} ${'b'.repeat(5000)}`)).toBe('AB')
    expect(basHarf('c'.repeat(10000))).toBe('CC')
  })

  it('birim çifti olan karakter yarım kesilmez (kod noktası)', () => {
    expect(basHarf('😀 Ali')).toBe('😀A')
    expect(basHarf('𝐀𝐁𝐂')).toBe('𝐀𝐁')
  })
})

describe('adiTemizle (dışarıdan gelen ad yalnız gösterim için)', () => {
  it('dize olmayan ve boş değer null', () => {
    for (const ham of [undefined, null, 5, {}, ['Ali'], '', '   ', '\u2060\u00ad\u061c']) expect(adiTemizle(ham)).toBeNull()
  })

  it('denetim, yön ve sıfır genişlikli karakterler atılır, boşluk sadeleşir', () => {
    expect(adiTemizle('  Ali\u202e\u0007   Veli\n')).toBe('Ali Veli')
    expect(adiTemizle('\u061cAli\u2060 Veli')).toBe('Ali Veli')
  })

  it('HTML düz metin kalır (kaçışlanmaz, çalıştırılmaz): React metni olarak basılır', () => {
    expect(adiTemizle('<b>Ali</b>')).toBe('<b>Ali</b>')
  })

  it('uzunluk 120 karakterle sınırlanır', () => {
    expect(Array.from(adiTemizle('x'.repeat(400)) ?? '').length).toBe(120)
  })
})
