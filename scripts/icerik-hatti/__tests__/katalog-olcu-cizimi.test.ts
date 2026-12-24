import { describe, expect, it } from 'vitest'
import { yazimDurdur, argumanlar, BAYT_SINIRI, belgeAdiTamamla, belgeAdlari, DUZELTMELER, dizinOku, gorselAdresi, kaynakAyir, konumOku, MEDYA, paketKur, pgBayt, raporDenetle } from '../katalog-olcu-cizimi.mjs'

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

  it('KTL-179 düzeltmeleri: tam satır, harf silme ve satır çıkarma doğru uygulanır; komşu satırlar ham kalır', () => {
    const d = dizinOku()
    const paket = (kod: string) => {
      const canliHepsi = new Map(Object.keys(d[kod].olcu.deger).map((s) => [s, 'yayinda']))
      return paketKur({ [kod]: d[kod] }, canliHepsi, new Set([kod]))
    }
    // CMS: 30187 satırı s.9'dan tam değişir (30158 kopyasından eser kalmaz), 30158 ham kalır
    const cms = paket('vortice-vorticent-cms')
    const co = cms.satirlar[0].olcu_cizimi.olcu
    expect(co['VRT-30187']).toMatchObject({ A2: 292.4, B1: 266.2, 'ØD': 394.5, N1: 224 })
    expect(co['VRT-30187'].A).toBeUndefined()
    expect(co['VRT-30158']).toEqual(d['vortice-vorticent-cms'].olcu.deger['VRT-30158'])
    expect(co['VRT-30150'].S).toBe(282)
    expect(co['VRT-30159'].X).toBeUndefined()
    expect(co['VRT-30159'].Z).toBeUndefined()
    expect(co['VRT-30161'].Z).toBe(200)
    // C-E: A–R bloğu boyut satırından, ikinci blok (ØA…ØG) ham
    const ce = paket('vortice-vorticent-c-e').satirlar[0].olcu_cizimi.olcu
    expect(ce['VRT-30321']).toMatchObject({ A: 350, 'ØB': 258, R: 90, 'ØA': 152, B: 123, 'ØG': 8.5 })
    expect(ce['VRT-30302'].A).toBe(260)
    // Vort Press: 140 LL I (11971) s.80'de doğru, ham kalır; 110 LL I (11995) yanlış satırdan geldiği için s.80 değerleriyle tam değişir
    const press = paket('vortice-vort-press').satirlar[0].olcu_cizimi.olcu
    expect(press['VRT-11971']).toEqual(d['vortice-vort-press'].olcu.deger['VRT-11971'])
    expect(press['VRT-11995']).toEqual({ A: 252, B: 23, C: 65, 'ØD': 214.5, E: 228, F: 135.5, H: 96.5, I: 180 })
    // kaynakta eşlemesi doğrulanamayan satır paketten çıkar ve nedeniyle listelenir
    const seat0 = paket('seat-serisi')
    expect(seat0.eslesmeyen).toContainEqual({ seri: 'seat-serisi', sku: 'SEA-51350000', neden: 'kaynakta satır eşlemesi doğrulanamadı' })
    // Ariett LL I / LL I T: A–F s.67'den, H–M ham, G yazılmaz
    const ar = paket('vortice-ariett').satirlar[0].olcu_cizimi.olcu
    expect(ar['VRT-12010']).toEqual({ A: 252, B: 23, C: 65, D: 214.5, E: 228, F: 135.5, H: 96.5, I: 180, L: 92, M: 76 })
    // Nimus O sayı, SEAT 51352001 s.18 ATEX satırı
    expect(paket('avens-nimus').satirlar[0].olcu_cizimi.olcu.NS501614107.O).toBe(130)
    const seat = paket('seat-serisi')
    expect(seat.satirlar[0].olcu_cizimi.olcu['SEA-51352001']).toMatchObject({ P: 822, S: 432, X1: 132, X2: 600 })
    expect(seat.eslesmeyen.map((e: { sku: string }) => e.sku).sort()).toEqual(['52302000', '52302010', '52352000', 'SEA-51350000'])
    expect(seat.satirlar[0].olcu_cizimi.olcu['SEA-51352004']).toMatchObject({ P: 822, S: 432, X1: 132, X2: 600 })
  })

  it('önek eksik prototip anahtarı canlı SKU ile eşleşir ve canlı SKU adıyla yazılır; belirsiz ya da yayında olmayan eşleşmez', () => {
    const d2 = { 'seri-x': { cizim: [{ dosya: 'gorsel/olcu/x.png', kaynakSayfa: 1, modeller: ['17147'] }], olcu: { birim: 'mm', harf: ['A'], deger: { '17147': { A: 5 }, '99999': { A: 6 } } } } }
    const c2 = new Map([['VRT-17147', 'yayinda'], ['VRT-99999', 'yayinda'], ['AVE-99999', 'yayinda']])
    const p = paketKur(d2, c2, new Set(['seri-x']))
    expect(Object.keys(p.satirlar[0].olcu_cizimi.olcu)).toEqual(['VRT-17147'])
    expect(p.satirlar[0].olcu_cizimi.cizim[0].modeller).toEqual(['VRT-17147'])
    expect(p.eslesmeyen).toEqual([{ seri: 'seri-x', sku: '99999', neden: 'canlıda yok' }])
  })

  it('kuru koşu raporu: beklenen sayı, 0 hata, silme ve ekleme yok, hedef dışı kolon reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 87, ekle: 0, guncelle: 87, degismez: 0, hata: 0, sil: 0 }, satirlar: [] }
    expect(raporDenetle(iyi, 87)).toEqual([])
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 1 } }, 87)[0]).toMatch(/ekleniyor/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 87)[0]).toMatch(/siliniyor/)
    expect(raporDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { ad_tr: {} } }] }, 87)[0]).toMatch(/hedef dışı/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, toplam: 86 } }, 87)[0]).toMatch(/satır sayısı/)
  })

  it('KTL-186 konum: çizime aynen eklenir ("çizimde yok", "veri yok", etiketEk dahil), başka hiçbir alan değişmez; verisiz çizim ve artık kayıt sayılır', () => {
    const konum = {
      'seri-a': { 'a.png': { A: [0.1, 0.2], 'ØD': 'çizimde yok', etiketEk: { A: [[0.3, 0.4]] } }, 'yok.png': { A: [0.5, 0.5] } },
      'seri-c': { 'c.png': { A: 'veri yok' } },
    }
    const ham = paketKur(dizin, canli, aileler)
    const p = paketKur(dizin, canli, aileler, null, konum)
    const a = p.satirlar.find((s: { kod: string }) => s.kod === 'seri-a')!.olcu_cizimi
    expect(a.cizim[0].konum).toEqual({ A: [0.1, 0.2], 'ØD': 'çizimde yok', etiketEk: { A: [[0.3, 0.4]] } })
    expect(a.cizim[1]).not.toHaveProperty('konum')
    expect(p.satirlar.find((s: { kod: string }) => s.kod === 'seri-c')!.olcu_cizimi.cizim[0].konum).toEqual({ A: 'veri yok' })
    // konum çıkarılınca kayıt konumsuz paketle birebir aynı
    const temiz = JSON.parse(JSON.stringify(p.satirlar))
    for (const s of temiz) for (const c of s.olcu_cizimi.cizim) delete c.konum
    expect(temiz).toEqual(ham.satirlar)
    expect(p.sayim).toMatchObject({ konumlu: 2, konumsuz: 2, konumluSeri: 2 })
    expect(p.konumsuzCizim).toEqual([{ seri: 'seri-a', dosya: 'a2.png' }, { seri: 'seri-b', dosya: 'b.png' }])
    expect(p.artikKonum).toEqual([{ seri: 'seri-a', dosya: 'yok.png' }])
    // konum verilmezse sayaç ve alan yok
    expect(ham.sayim).toMatchObject({ konumlu: 0, konumsuz: 0 })
    expect(JSON.stringify(ham.satirlar)).not.toContain('konum')
  })

  it('KTL-186 gerçek veri: 81 seri 107 çizim konumu dizindeki çizimlerle birebir eşleşir (artık 0), konumsuz 64 çizim 6 seride; en büyük satır CHECK sınırının altında', () => {
    const d = dizinOku()
    const k = konumOku()
    const canliHepsi = new Map<string, string>(Object.values(d as Record<string, { olcu?: { deger?: Record<string, unknown> } }>).flatMap((s) => Object.keys(s.olcu?.deger ?? {}).map((x): [string, string] => [x, 'yayinda'])))
    const p = paketKur(d, canliHepsi, new Set(Object.keys(d)), null, k)
    expect(Object.keys(k)).toHaveLength(81)
    expect(p.sayim).toMatchObject({ konumluSeri: 81, konumlu: 107, konumsuz: 64 })
    expect(p.artikKonum).toEqual([])
    expect(new Set(p.konumsuzCizim.map((x: { seri: string }) => x.seri)).size).toBe(6)
    expect(p.sayim.enBuyukBayt).toBeLessThan(BAYT_SINIRI)
  })

  it('pgBayt: jsonb::text biçimi (iki noktadan ve virgülden sonra boşluk), UTF-8 bayt', () => {
    expect(pgBayt({ a: 1, b: [1, 2] })).toBe('{"a": 1, "b": [1, 2]}'.length)
    expect(pgBayt({ 'ØD': 'ç' })).toBe(Buffer.byteLength('{"ØD": "ç"}', 'utf8'))
  })

  it('KTL-190: ham belge numarası dizindeki adla ad + numaraya çevrilir; adı olmayan ham kalır ve raporlanır', () => {
    const k = (belge: string) => ({ olcu: { kaynak: { tr: `${belge} · s.5` }, birim: 'mm', harf: ['A'], deger: { 'VRT-1': { A: 1 } } }, cizim: [] })
    const d = { 'seri-ad': k('Vortice Industrial Ventilation (163043)'), 'seri-ham': k('163043'), 'seri-adsiz': k('999999') }
    const canli = new Map([['VRT-1', 'yayinda']])
    const p = paketKur(d, canli, new Set(Object.keys(d)))
    const belge = (kod: string) => p.satirlar.find((s: { kod: string }) => s.kod === kod)!.olcu_cizimi.kaynak.belge
    expect(belge('seri-ham')).toBe('Vortice Industrial Ventilation (163043)')
    expect(belge('seri-ad')).toBe('Vortice Industrial Ventilation (163043)')
    expect(belge('seri-adsiz')).toBe('999999')
    expect(p.belgeAdsiz).toEqual([{ seri: 'seri-adsiz', belge: '999999' }])
    expect(p.sayim.belgeAdiTamamlanan).toBe(1)
  })

  it('KTL-190: belgeAdlari bir numaranın en sık yazımını seçer, eşitlikte seçmez', () => {
    const k = (belge: string) => ({ olcu: { kaynak: { tr: `${belge} · s.1` } } })
    const a = belgeAdlari({ x: k('Vortice MEV - Heat Recovery (188510)'), y: k('Vortice MEV - Heat Recovery (188510)'), z: k('Vortice MEV - Heat Recovery kataloğu (188510)') })
    expect(a.get('188510')).toBe('Vortice MEV - Heat Recovery (188510)')
    expect(belgeAdlari({ x: k('Ad Bir (111111)'), y: k('Ad Iki (111111)') }).has('111111')).toBe(false)
    expect(belgeAdiTamamla('Ad Bir (111111)', a)).toMatchObject({ tamamlandi: false, adsiz: false })
  })

  it('KTL-190: gerçek dizinde ham numaralı seri kalmaz (188510, 186926, 163043 adlandırılır)', () => {
    const d = dizinOku()
    const canli = new Map<string, string>()
    for (const s of Object.values(d) as { olcu?: { deger?: object } }[]) for (const x of Object.keys(s.olcu?.deger ?? {})) canli.set(x, 'yayinda')
    const p = paketKur(d, canli, new Set(Object.keys(d)))
    const ham = p.satirlar.filter((s: { olcu_cizimi: { kaynak: { belge: string } } }) => /^\d{5,6}$/.test(s.olcu_cizimi.kaynak.belge))
    expect(ham).toEqual([])
    expect(p.sayim.belgeAdiTamamlanan).toBeGreaterThanOrEqual(10)
  })

  it('bayraklar: bilinmeyen durdurur, --sadece-paket kabul edilir', () => {
    expect(() => argumanlar(['--yaa'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    expect(argumanlar(['--kiraci', 'k', '--sadece-paket'])).toEqual({ yaz: false, kiraci: 'k', 'sadece-paket': true })
  })

  it('KTL-306: yazım bayrağı durur (canlı paketten ileride); kuru koşu ve geri alma çalışır', () => {
    expect(() => yazimDurdur(argumanlar(['--kiraci', 'k', '--cikti', 'c', '--yaz']))).toThrow(/YAZIM DURDURULDU.*Genel yazıcıyı kullan/)
    expect(() => yazimDurdur(argumanlar(['--kiraci', 'k', '--cikti', 'c']))).not.toThrow()
    expect(() => yazimDurdur(argumanlar(['--kiraci', 'k', '--cikti', 'c', '--sadece-paket']))).not.toThrow()
    expect(() => yazimDurdur(argumanlar(['--kiraci', 'k', '--cikti', 'c', '--geri-al', 'yedek.json']))).not.toThrow()
    expect(() => yazimDurdur(argumanlar(['--kiraci', 'k', '--cikti', 'c', '--geri-al', 'yedek.json', '--yaz']))).not.toThrow()
  })
})
