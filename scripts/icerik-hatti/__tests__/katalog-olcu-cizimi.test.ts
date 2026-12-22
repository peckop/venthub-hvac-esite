import { describe, expect, it } from 'vitest'
import { argumanlar, DUZELTMELER, dizinOku, gorselAdresi, kaynakAyir, MEDYA, paketKur, raporDenetle } from '../katalog-olcu-cizimi.mjs'

const dizin = {
  'seri-a': {
    cizim: [{ dosya: 'gorsel/olcu/a.png', kaynakSayfa: 35, modeller: ['VRT-1', 'VRT-2'] }, { dosya: 'gorsel/olcu/a2.png', kaynakSayfa: 36, modeller: ['VRT-3'] }],
    olcu: { birim: 'mm', harf: ['A', 'ØD'], kaynak: { tr: 'Vortice LINEO (193047) · s.35, 36' }, deger: { 'VRT-1': { A: 10, 'ØD': '75-120' }, 'VRT-2': { A: 11 }, 'VRT-3': { A: 12 } } },
  },
  'seri-b': { cizim: [{ dosya: 'gorsel/olcu/b.png', kaynakSayfa: 5, kaynak: 'Nicotra föyü · s.5' }], olcuYeri: 'cizim', olcuEksik: [] },
  'seri-c': { cizim: [{ dosya: 'gorsel/olcu/c.png', kaynakSayfa: 9, modeller: ['VRT-9'] }], olcu: { birim: 'mm', harf: ['A'], deger: { 'VRT-9': { A: 1 } } } },
}
const canli = new Map([['VRT-1', 'yayinda'], ['VRT-2', 'taslak'], ['VRT-3', 'yayinda'], ['VRT-9', 'yayinda']])
const aileler = new Set(['seri-a', 'seri-b', 'seri-c'])

describe('katalog-olcu-cizimi (KTL-178)', () => {
  it('görsel adresi 24 Kasım yüklemesinin medya yoluna çevrilir; kaynak metni belge ve sayfaya ayrılır', () => {
    expect(gorselAdresi('gorsel/olcu/ariett-habitat.png')).toBe(`${MEDYA}/olcu/ariett-habitat.png`)
    expect(kaynakAyir('Vortice LINEO (193047) · s.35')).toEqual({ belge: 'Vortice LINEO (193047)', sayfa: '35' })
    expect(kaynakAyir('Vortice Residential Ventilation 2024 (186926) · s.59, 63, 67')).toEqual({ belge: 'Vortice Residential Ventilation 2024 (186926)', sayfa: '59, 63, 67' })
    expect(kaynakAyir('Vortice Catalogue · p.12').sayfa).toBe('12')
    expect(kaynakAyir('yalnız belge')).toEqual({ belge: 'yalnız belge', sayfa: null })
    expect(kaynakAyir(undefined)).toEqual({ belge: null, sayfa: null })
  })

  it('yalnız yayındaki modelin ölçüsü ve çizimdeki model listesi girer; eşleşmeyenler nedeniyle ayrı listelenir; sayı sayı, metin metin', () => {
    const p = paketKur(dizin, canli, aileler)
    const a = p.satirlar.find((s: { kod: string }) => s.kod === 'seri-a')!.olcu_cizimi
    expect(Object.keys(a.olcu)).toEqual(['VRT-1', 'VRT-3'])
    expect(a.olcu['VRT-1']).toEqual({ A: 10, 'ØD': '75-120' })
    expect(a.cizim[0]).toEqual({ gorsel: `${MEDYA}/olcu/a.png`, kaynakSayfa: 35, modeller: ['VRT-1'] })
    expect(a.kaynak).toEqual({ belge: 'Vortice LINEO (193047)', sayfa: '35, 36' })
    expect(a.harf).toEqual(['A', 'ØD'])
    expect(p.eslesmeyen).toEqual([{ seri: 'seri-a', sku: 'VRT-2', neden: 'yayında değil (taslak)' }])
    expect(p.sayim).toMatchObject({ model: 3, deger: 4 })
  })

  it('canlıda yok modelin nedeni "canlıda yok"; olmayan aile pakete girmez, listelenir', () => {
    const p = paketKur(dizin, new Map(), new Set(['seri-a']))
    expect(p.eslesmeyen.map((x: { neden: string }) => x.neden)).toEqual(['canlıda yok', 'canlıda yok', 'canlıda yok'])
    expect(p.aileYok).toEqual(['seri-b', 'seri-c'])
    expect(p.satirlar.map((s: { kod: string }) => s.kod)).toEqual(['seri-a'])
  })

  it('ölçüsü yalnız çizimde yazan seri: olcu boş, olcuYeri taşınır, kaynak çizimin kaynağından', () => {
    const b = paketKur(dizin, canli, aileler).satirlar.find((s: { kod: string }) => s.kod === 'seri-b')!.olcu_cizimi
    expect(b.olcu).toEqual({})
    expect(b.olcuYeri).toBe('cizim')
    expect(b.kaynak).toEqual({ belge: 'Nicotra föyü', sayfa: '5' })
  })

  it('medyada olmayan çizim kayıttan çıkar ve sayılır; hiç içeriği kalmayan seri satır üretmez', () => {
    const yuklu = new Set([`${MEDYA}/olcu/a.png`])
    const p = paketKur(dizin, canli, aileler, yuklu)
    expect(p.eksikGorsel.map((x: { gorsel: string }) => x.gorsel).sort()).toEqual([`${MEDYA}/olcu/a2.png`, `${MEDYA}/olcu/b.png`, `${MEDYA}/olcu/c.png`])
    const a = p.satirlar.find((s: { kod: string }) => s.kod === 'seri-a')!.olcu_cizimi
    expect(a.cizim).toHaveLength(1)
    expect(p.bosKalan).toEqual(['seri-b'])
    expect(p.satirlar.map((s: { kod: string }) => s.kod)).toEqual(['seri-a', 'seri-c'])
  })

  it('gerçek dizin: 87 seri okunur, her çizim görseli medya adresine çevrilir', () => {
    const d = dizinOku()
    expect(Object.keys(d)).toHaveLength(87)
    const adresler = new Set(Object.values(d as Record<string, { cizim?: { dosya: string }[] }>).flatMap((s) => (s.cizim ?? []).map((z) => gorselAdresi(z.dosya))))
    expect(adresler.size).toBe(170)
    for (const ad of adresler) expect(ad).toMatch(/^https:\/\/medya\.venthub\.com\.tr\/olcu\/[^/]+\.png$/)
  })

  it('kaynak sayfasına karşı doğrulanmış düzeltme: Lineo Quiet VRT-17166 satırı katalog s.19 değerleriyle yazılır, komşu satırlar ham kalır', () => {
    const d = dizinOku()
    const lq = paketKur({ 'vortice-lineo-quiet': d['vortice-lineo-quiet'] }, new Map([['VRT-17165', 'yayinda'], ['VRT-17166', 'yayinda']]), new Set(['vortice-lineo-quiet']))
    const o = lq.satirlar[0].olcu_cizimi.olcu
    expect(o['VRT-17166']).toEqual({ A: 415.5, B: 496.5, C: 940, 'ØD': 307, E: 244, F: 441, G: 309, H: 110, L: 255, 'ØM': 8.5, N: 780 })
    expect(o['VRT-17165']).toEqual(d['vortice-lineo-quiet'].olcu.deger['VRT-17165'])
    expect(Object.keys(DUZELTMELER['vortice-lineo-quiet'])).toEqual(['VRT-17166'])
  })

  it('in-line MD modelleri (extra EU): yalnız C ikinci tablodan değişir, diğer harfler ham kalır', () => {
    const d = dizinOku()['vortice-vort-commercial-in-line-circular']
    const canliHepsi = new Map(Object.keys(d.olcu.deger).map((s) => [s, 'yayinda']))
    const o = paketKur({ 'vortice-vort-commercial-in-line-circular': d }, canliHepsi, new Set(['vortice-vort-commercial-in-line-circular'])).satirlar[0].olcu_cizimi.olcu
    expect(['VRT-16107', 'VRT-16108', 'VRT-16109', 'VRT-16153', 'VRT-16155', 'VRT-16156', 'VRT-16157'].map((s) => o[s].C)).toEqual([300, 300, 300, 424, 424, 394, 458])
    expect(o['VRT-16156'].B).toBe(275)
    expect(o['VRT-16107']).toMatchObject({ 'ØA': 255, B: 239, 'ØD': 97, E: 15, F: 15 })
  })

  it('kuru koşu raporu: beklenen sayı, 0 hata, silme ve ekleme yok, hedef dışı kolon reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 87, ekle: 0, guncelle: 87, degismez: 0, hata: 0, sil: 0 }, satirlar: [] }
    expect(raporDenetle(iyi, 87)).toEqual([])
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 1 } }, 87)[0]).toMatch(/ekleniyor/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 87)[0]).toMatch(/siliniyor/)
    expect(raporDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { ad_tr: {} } }] }, 87)[0]).toMatch(/hedef dışı/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, toplam: 86 } }, 87)[0]).toMatch(/satır sayısı/)
  })

  it('bayraklar: bilinmeyen durdurur, --sadece-paket kabul edilir', () => {
    expect(() => argumanlar(['--yaa'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    expect(argumanlar(['--kiraci', 'k', '--sadece-paket'])).toEqual({ yaz: false, kiraci: 'k', 'sadece-paket': true })
  })
})
