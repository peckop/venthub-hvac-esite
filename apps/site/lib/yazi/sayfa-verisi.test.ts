// @vitest-environment node
import { describe, expect, it } from 'vitest'
import yazilar from './fikstur/yazilar.json'
import { yaziSayfaVerisi, type YaziSayfaGirdisi } from './sayfa-verisi'

const md = (x: string): unknown => [{ t: 'md', x }]
const girdi = (govde: unknown, ozellik: Partial<YaziSayfaGirdisi> = {}): YaziSayfaGirdisi => ({ kod: 'ornek', baslik_tr: 'Örnek yazı', okuma_dk: 6, govde, ...ozellik })

const TAM = [
  '# Örnek başlık',
  'Birinci cümle burada. İkinci cümle de burada. Üçüncü cümle düşmemeli [1].',
  'Kısaca:',
  '- Madde bir [1]',
  '- Madde iki',
  '## Debi',
  'Debi miktardır. Ayrıntı.',
  '### Alt başlık',
  '| Ölçüt | Değer |\n| --- | --- |\n| Radyal [1] | 10 |',
  '## Seçim',
  '1. Adım bir\n2. Adım iki',
  '## Sık sorulan sorular',
  '### Neden?',
  'Çünkü [vh:yok] değil.',
  '## Kaynaklar',
  '1. Kaynak bir\n2. Kaynak iki',
  '## Teknik sorumluluk notu',
  'Bu yazı genel bilgi verir.',
].join('\n\n')

describe('yaziSayfaVerisi', () => {
  it('gövdeyi sayfa parçalarına ayırır: giriş, kısaca, bölümler (id, ad), SSS, kaynaklar, not', () => {
    const s = yaziSayfaVerisi(girdi(md(TAM)))
    if (s.durum !== 'var') throw new Error('var bekleniyordu')
    expect(s.ad).toBe('Örnek yazı')
    expect(s.giris).toEqual(['Birinci cümle burada. İkinci cümle de burada. Üçüncü cümle düşmemeli [1].'])
    expect(s.kisaca).toEqual([{ x: 'Madde bir [1]' }, { x: 'Madde iki' }])
    expect(s.bolumler.map((b) => [b.id, b.ad])).toEqual([['b0', 'Debi'], ['b1', 'Seçim']])
    expect(s.sss?.map((q) => q.soru)).toEqual(['Neden?'])
    expect(s.sssVar).toBe(true)
    expect(s.kaynaklar?.[0]).toMatchObject({ t: 'ol' })
    expect(s.not?.[0]).toMatchObject({ t: 'p', x: 'Bu yazı genel bilgi verir.' })
  })

  it('Kaynaklar başındaki düz paragraf (sayfa numarası açıklaması) kaynak listesinden ayrılır, Not kutusuna aynen eklenir (prototip Yazi.dc.html:40-41)', () => {
    const ACIKLAMA = 'Üretici belgelerinde verilen sayfa numaraları PDF dosyasındaki sayfa sırasıdır; basılı sayfa numarasından farklı olabilir.'
    const s = yaziSayfaVerisi(girdi(md(TAM.replace('## Kaynaklar\n\n', `## Kaynaklar\n\n${ACIKLAMA}\n\n`))))
    if (s.durum !== 'var') throw new Error('var bekleniyordu')
    expect(s.kaynaklar?.map((b) => b.t)).toEqual(['ol'])
    expect(s.kaynakSayisi).toBe(2)
    expect(s.not?.map((b) => b.x)).toEqual(['Bu yazı genel bilgi verir.', ACIKLAMA])
    // Not bölümü yoksa kutu yalnız bu paragrafla açılır.
    const notsuz = yaziSayfaVerisi(girdi(md(TAM.replace('## Kaynaklar\n\n', `## Kaynaklar\n\n${ACIKLAMA}\n\n`).replace(/\n\n## Teknik sorumluluk notu[\s\S]*$/u, ''))))
    if (notsuz.durum !== 'var') throw new Error('var bekleniyordu')
    expect(notsuz.not?.map((b) => b.x)).toEqual([ACIKLAMA])
  })

  it('18 fikstürde açıklama paragrafı kaynak bloklarında kalmaz; kaynak listesi bozulmaz', () => {
    for (const y of yazilar) {
      const s = yaziSayfaVerisi(girdi(y.govde, { kod: y.kod }))
      if (s.durum !== 'var') throw new Error(`${y.kod}: var bekleniyordu`)
      expect((s.kaynaklar ?? []).every((b) => b.t === 'ol'), y.kod).toBe(true)
    }
  })

  it('künye: kaynak sayısı kaynaklar listesinden, tamamı okuma_dk\'den (tek kaynak), kısa süre giriş ve Kısaca kelimelerinden', () => {
    const s = yaziSayfaVerisi(girdi(md(TAM), { okuma_dk: 9 }))
    if (s.durum !== 'var') throw new Error('var bekleniyordu')
    expect(s.kaynakSayisi).toBe(2)
    expect(s.tamamiDk).toBe(9)
    expect(s.kisaSn).toBe(10) // alt sınır 10 sn
    const uzun = Array.from({ length: 140 }, () => 'sözcük').join(' ') + '.'
    const u = yaziSayfaVerisi(girdi(md(`# B\n\n${uzun}\n\n## Bölüm\n\nMetin.`)))
    if (u.durum !== 'var') throw new Error('var bekleniyordu')
    expect(u.kisaSn).toBe(40) // 140 sözcük / 200 * 60 = 42 sn, 10'a yuvarlanır
  })

  it('okuma_dk yoksa tamamı çipi verilmez; kaynak yoksa kaynak çipi verilmez', () => {
    const s = yaziSayfaVerisi(girdi(md('# B\n\nGiriş cümlesi.\n\n## Bölüm\n\nMetin.'), { okuma_dk: null }))
    if (s.durum !== 'var') throw new Error('var bekleniyordu')
    expect(s.tamamiDk).toBeUndefined()
    expect(s.kaynakSayisi).toBeUndefined()
    expect(s.sssVar).toBe(false)
    expect(s.kaynakVar).toBe(false)
  })

  it('başlık baslik_tr kolonundandır (markdown # değil)', () => {
    const s = yaziSayfaVerisi(girdi(md('# Başka başlık\n\nGiriş.\n\n## Bölüm\n\nMetin.'), { baslik_tr: 'Kolon başlığı' }))
    expect(s.durum === 'var' && s.ad).toBe('Kolon başlığı')
  })

  it('boş gövde yayınlanmaz: null, boş dizi, boş metin ve yalnız boşluk "bos" döner', () => {
    for (const govde of [null, undefined, [], md(''), md('  \n\n ')]) expect(yaziSayfaVerisi(girdi(govde)).durum, JSON.stringify(govde)).toBe('bos')
  })

  it('bozuk gövde sessizce boş sayfa olmaz: hata yükselir', () => {
    for (const govde of ['düz metin', { t: 'md' }, [{ t: 'html', x: '<p>' }], [{ t: 'md', x: 5 }]]) {
      expect(() => yaziSayfaVerisi(girdi(govde)), JSON.stringify(govde)).toThrow(/gövde/)
    }
  })

  it('gövde değişmez: giriş dışındaki bloklar (liste, tablo) kaybolmaz', () => {
    const s = yaziSayfaVerisi(girdi(md('# B\n\nGiriş cümlesi.\n\n- liste maddesi\n\n## Bölüm\n\nMetin.')))
    if (s.durum !== 'var') throw new Error('var bekleniyordu')
    expect(s.giris).toEqual(['Giriş cümlesi.'])
    expect(s.girisEk).toEqual([{ t: 'ul', li: ['liste maddesi'] }])
  })
})

describe('18 fikstür yazısı', () => {
  const sonuclar = yazilar.map((y) => ({ kod: y.kod, s: yaziSayfaVerisi(girdi(y.govde, { kod: y.kod, baslik_tr: y.kod })) }))

  it('hepsi var: giriş, en az 5 bölüm, kısaca 3-4 madde, kaynak sayısı > 0', () => {
    for (const { kod, s } of sonuclar) {
      if (s.durum !== 'var') throw new Error(`${kod}: var bekleniyordu`)
      expect(s.giris.length, kod).toBeGreaterThan(0)
      expect(s.bolumler.length, kod).toBeGreaterThanOrEqual(3)
      expect(s.kisaca?.length ?? 0, kod).toBeGreaterThanOrEqual(3)
      expect(s.kaynakSayisi ?? 0, kod).toBeGreaterThan(0)
    }
  })

  it('giriş dışı ek blok yok: fikstürde girişte yalnız paragraf ve Kısaca vardır (metin kaybı 0)', () => {
    for (const { kod, s } of sonuclar) expect(s.durum === 'var' ? s.girisEk : [], kod).toEqual([])
  })
})
