import { describe, expect, it } from 'vitest'
import { grupAdaylari, grupla, ozetle, ozetOlculeri } from './grup-ozet'
import { aramaMetni, motor, otoSuzgecSutunlari, sayfala, siralaKayit, suzgecSayilari, suzgecUygula, varsayilanEslesme } from './motor'
import { BOS_DURUM, type ListeDurumu, type MotorSutunu } from './tipler'

interface Satir {
  id: string
  ad: string
  tur: string
  durum: string
  tutar: string
  sayi: number
}

const S: Satir[] = [
  { id: 'a', ad: 'Alfa fan', tur: 'Fan', durum: 'Yeni', tutar: '1.000 ₺', sayi: 3 },
  { id: 'b', ad: 'Beta fan', tur: 'Fan', durum: 'Kapalı', tutar: '2.500,50 ₺', sayi: 10 },
  { id: 'c', ad: 'Çeta klima', tur: 'Klima', durum: 'Yeni', tutar: '500 ₺', sayi: 2 },
  { id: 'd', ad: 'İkinci klima', tur: 'Klima', durum: '', tutar: '', sayi: 1 },
  { id: 'e', ad: 'Ilık', tur: '', durum: 'Yeni', tutar: '300 $', sayi: 11 },
]

const SUTUN: MotorSutunu<Satir>[] = [
  { id: 'ad', ad: 'Ad', metin: (k) => k.ad },
  { id: 'tur', ad: 'Tür', metin: (k) => k.tur },
  { id: 'durum', ad: 'Durum', metin: (k) => k.durum },
  { id: 'tutar', ad: 'Tutar', hiza: 'sag', metin: (k) => k.tutar },
  { id: 'sayi', ad: 'Sayı', hiza: 'sag', metin: (k) => String(k.sayi), siraAnahtar: (k) => k.sayi },
  { id: 'islem', ad: '', eylem: true, metin: () => '' },
]

const durum = (ek: Partial<ListeDurumu> = {}): ListeDurumu => ({ ...BOS_DURUM, ...ek })
const girdi = (d: ListeDurumu, ek: object = {}) => ({ kayitlar: S, sutunlar: SUTUN, kimlik: (k: Satir) => k.id, durum: d, dil: 'tr' as const, ...ek })

describe('motor (LM-6, LK-13)', () => {
  it('süzgeç VE ile uygulanır; haric kendi süzgecini atlar', () => {
    expect(suzgecUygula(S, SUTUN, { tur: 'Fan', durum: 'Yeni' }).map((k) => k.id)).toEqual(['a'])
    expect(suzgecUygula(S, SUTUN, { tur: 'Fan', durum: 'Yeni' }, 'durum').map((k) => k.id)).toEqual(['a', 'b'])
    expect(suzgecUygula(S, SUTUN, { yok: 'x' }).length).toBe(5)
  })

  it('arama: Türkçe İ/ı duyarsız, sözcük sırası önemsiz; eylem sütunu aranmaz', () => {
    expect(varsayilanEslesme('İkinci klima', 'ikinci')).toBe(true)
    expect(varsayilanEslesme('Ilık', 'ılık')).toBe(true)
    expect(varsayilanEslesme('Alfa fan', 'fan alfa')).toBe(true)
    expect(varsayilanEslesme('Alfa fan', 'beta')).toBe(false)
    expect(aramaMetni(S[0]!, SUTUN)).toBe('Alfa fan Fan Yeni 1.000 ₺ 3')
    expect(motor(girdi(durum({ arama: 'KLİMA' }))).ids).toEqual(['c', 'd'])
  })

  it('sıralama: sayı anahtarı, doğal metin sırası, yön, boş sona, kararlı', () => {
    expect(siralaKayit(S, SUTUN, { id: 'sayi', yon: 'artan' }, 'tr').map((k) => k.id)).toEqual(['d', 'c', 'a', 'b', 'e'])
    expect(siralaKayit(S, SUTUN, { id: 'sayi', yon: 'azalan' }, 'tr').map((k) => k.id)).toEqual(['e', 'b', 'a', 'c', 'd'])
    // Metin: Türkçe sıra (Ç, İ, I harf sırasıyla), boş tür ("e") yöne bakmadan sonda.
    expect(siralaKayit(S, SUTUN, { id: 'tur', yon: 'artan' }, 'tr').map((k) => k.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(siralaKayit(S, SUTUN, { id: 'tur', yon: 'azalan' }, 'tr').map((k) => k.id)).toEqual(['c', 'd', 'a', 'b', 'e'])
    const dogal = [{ x: 'Model 10' }, { x: 'Model 9' }, { x: 'Model 2' }]
    const s2: MotorSutunu<{ x: string }>[] = [{ id: 'x', ad: 'X', metin: (k) => k.x }]
    expect(siralaKayit(dogal, s2, { id: 'x', yon: 'artan' }, 'tr').map((k) => k.x)).toEqual(['Model 2', 'Model 9', 'Model 10'])
    expect(siralaKayit(S, SUTUN, null, 'tr')).toEqual(S)
    expect(siralaKayit(S, SUTUN, { id: 'yok', yon: 'artan' }, 'tr')).toEqual(S)
  })

  it('girdiyi bozmaz', () => {
    const once = S.map((k) => k.id)
    motor(girdi(durum({ sira: { id: 'sayi', yon: 'azalan' } })))
    expect(S.map((k) => k.id)).toEqual(once)
  })

  it('sayfalama: 50 boyut, taşan sayfa son sayfaya kıstırılır, boş liste 1 sayfa', () => {
    const cok = Array.from({ length: 120 }, (_, i) => i)
    expect(sayfala(cok, 1).satirlar).toHaveLength(50)
    expect(sayfala(cok, 3).satirlar).toHaveLength(20)
    expect(sayfala(cok, 99).sayfa).toBe(3)
    expect(sayfala(cok, 0).sayfa).toBe(1)
    expect(sayfala([], 5)).toEqual({ sayfa: 1, sayfaSayisi: 1, satirlar: [] })
  })

  it('motor: sıra kaydı ids sayfalanmamış bütün sonucu verir; tumu sayfalamayı kapatır', () => {
    const cok = Array.from({ length: 120 }, (_, i) => ({ id: String(i), ad: `K${i}`, tur: '', durum: '', tutar: '', sayi: i }))
    const g = { ...girdi(durum({ sayfa: 2 })), kayitlar: cok }
    const s = motor(g)
    expect(s.n).toBe(120)
    expect(s.ids).toHaveLength(120)
    expect(s.gorunen).toHaveLength(50)
    expect(s.sayfa).toBe(2)
    expect(motor({ ...g, tumu: true }).gorunen).toHaveLength(120)
  })

  it('süzgeç sayıları: kendi süzgeci hariç, öteki süzgeç ve aramayla; seçili ama 0 satırlı değer kalır; boş değer sayılmaz', () => {
    const t = suzgecSayilari(S, SUTUN, durum({ suzgec: { tur: 'Fan' } }), ['tur', 'durum'], 'tr')
    // tur sayısı kendi süzgeci (Fan) hariç: Fan 2, Klima 2
    expect(t.tur).toEqual([{ deger: 'Fan', n: 2 }, { deger: 'Klima', n: 2 }])
    // durum sayısı tur=Fan'a göre: Yeni 1, Kapalı 1
    expect(t.durum).toEqual([{ deger: 'Kapalı', n: 1 }, { deger: 'Yeni', n: 1 }])
    const a = suzgecSayilari(S, SUTUN, durum({ suzgec: { durum: 'Kapalı' }, arama: 'klima' }), ['durum'], 'tr')
    expect(a.durum).toEqual([{ deger: 'Kapalı', n: 0 }, { deger: 'Yeni', n: 1 }])
  })
})

describe('otomatik süzgeç sütunları (LK-4)', () => {
  it('ilk sütun, eylem ve %60 doldurulmayan ya da değeri hep farklı sütun hariç; en çok 2', () => {
    // ad: ilk sütun; tur: 4 dolu/5 → %80, 2 farklı < 4 dolu → evet; durum: 4 dolu, 2 farklı → evet; tutar: 4 farklı dolu 4 → farklı < dolu değil; sayi: hep farklı
    expect(otoSuzgecSutunlari(S, SUTUN)).toEqual(['tur', 'durum'])
    expect(otoSuzgecSutunlari(S.slice(0, 3), SUTUN)).toEqual([])
    expect(otoSuzgecSutunlari(S.map((k) => ({ ...k, tur: '' })), SUTUN)).toEqual(['durum'])
  })
})

describe('gruplama (LK-7, LM-3, LM-4)', () => {
  it('adaylar: ilk sütun, sağa yaslı ve eylem hariç; 2-25 farklı ve tekrarlı; zorunlu her zaman aday', () => {
    expect(grupAdaylari(S, SUTUN)).toEqual(['tur', 'durum'])
    expect(grupAdaylari(S, SUTUN, ['ad', 'tutar'])).toEqual(['ad', 'tur', 'durum', 'tutar'])
    expect(grupAdaylari([S[0]!], SUTUN)).toEqual([])
  })

  it('gruplar Türkçe sırada, boş en sonda, sağa yaslı sütunda yalnız birim ortaksa toplam', () => {
    const g = grupla(S, SUTUN, 'tur', 'tr')
    expect(g.map((x) => x.deger)).toEqual(['Fan', 'Klima', ''])
    expect(g[0]?.toplamlar).toEqual({ tutar: '3.500,5 ₺', sayi: '13' })
    // Klima: 500 ₺ + boş → 500 ₺ (boş atlanır)
    expect(g[1]?.toplamlar.tutar).toBe('500 ₺')
    // boş tür grubu: 300 $ tek
    expect(g[2]?.toplamlar.tutar).toBe('300 $')
    expect(grupla(S, SUTUN, 'yok', 'tr')).toEqual([])
    const karisik = grupla(S, SUTUN, 'durum', 'tr')
    expect(karisik.find((x) => x.deger === 'Yeni')?.toplamlar.tutar).toBeUndefined()
  })
})

describe('özet tablo (LK-8, LM-5, LB-8)', () => {
  it('kayıt sayısı: satır × sütun, satır/sütun toplamı, genel toplam, karşılığı olmayan hücre null', () => {
    const o = ozetle(S, SUTUN, { satir: 'tur', sutun: 'durum', olcu: '__n' }, 'tr')!
    expect(o.satirlar).toEqual(['Fan', 'Klima', ''])
    expect(o.sutunlar).toEqual(['Kapalı', 'Yeni', ''])
    expect(o.hucre).toEqual([[1, 1, null], [null, 1, 1], [null, 1, null]])
    expect(o.satirToplam).toEqual([2, 2, 1])
    expect(o.sutunToplam).toEqual([1, 3, 1])
    expect(o.genel).toBe(5)
  })

  it('sayı ölçüsü: ayrıştırılamayan hücre 0, birim ortaksa taşınır; sütun sütunu yoksa tek sütun', () => {
    const o = ozetle(S, SUTUN, { satir: 'tur', sutun: null, olcu: 'sayi' }, 'tr')!
    expect(o.sutunlar).toEqual([])
    expect(o.hucre).toEqual([[13], [3], [11]])
    const t = ozetle(S.filter((k) => k.tutar.endsWith('₺') || k.tutar === ''), SUTUN, { satir: 'tur', sutun: null, olcu: 'tutar' }, 'tr')!
    expect(t.birim).toBe('₺')
    expect(t.birimOnde).toBe(false)
    expect(t.genel).toBe(4000.5)
    expect(ozetle(S, SUTUN, { satir: 'tur', sutun: null, olcu: 'tutar' }, 'tr')?.birim).toBe('')
  })

  it('satır sütunu zorunlu; satırla aynı sütun sütunu yok sayılır; 12\'den çok sütun değeri "Diğer"e toplanır', () => {
    expect(ozetle(S, SUTUN, { satir: null, sutun: null, olcu: '__n' }, 'tr')).toBeNull()
    expect(ozetle(S, SUTUN, { satir: 'tur', sutun: 'tur', olcu: '__n' }, 'tr')?.sutunlar).toEqual([])
    const cok = Array.from({ length: 15 }, (_, i) => ({ id: `${i}`, ad: 'x', tur: 'T', durum: `D${String(i).padStart(2, '0')}`, tutar: '', sayi: 1 }))
    const o = ozetle(cok, SUTUN, { satir: 'tur', sutun: 'durum', olcu: '__n' }, 'tr')!
    expect(o.sutunlar).toHaveLength(12)
    expect(o.digerVar).toBe(true)
    expect(o.hucre[0]).toHaveLength(13)
    expect(o.hucre[0]?.[12]).toBe(3)
    expect(o.genel).toBe(15)
  })

  it('ölçü adayları: yalnız sayı çözülebilen sağa yaslı sütunlar', () => {
    expect(ozetOlculeri(S, SUTUN, 'tr')).toEqual(['tutar', 'sayi'])
    expect(ozetOlculeri(S.map((k) => ({ ...k, tutar: 'abc xyz uzun' })), SUTUN, 'tr')).toEqual(['sayi'])
  })
})

describe('süzgeç kodu ve tohum değerler', () => {
  const kodlu: MotorSutunu<{ d: string; e: string }>[] = [
    { id: 'durum', ad: 'Durum', metin: (k) => k.e, suzgecDeger: (k) => k.d },
  ]
  const veri = [{ d: 'b', e: 'Beta' }, { d: 'b', e: 'Beta' }, { d: 'a', e: 'Alfa' }]
  it('süzgeç koda göre uygulanır, etiket metinden ayrıdır', () => {
    expect(suzgecUygula(veri, kodlu, { durum: 'b' })).toHaveLength(2)
    expect(suzgecUygula(veri, kodlu, { durum: 'Beta' })).toHaveLength(0)
  })
  it('tohum kodlar 0 sayılı görünür ve verilen sırada kalır; fazlalar sonra', () => {
    const s = suzgecSayilari(veri, kodlu, BOS_DURUM, ['durum'], 'tr', undefined, { durum: ['z', 'b', 'c'] })
    expect(s.durum).toEqual([{ deger: 'z', n: 0 }, { deger: 'b', n: 2 }, { deger: 'c', n: 0 }, { deger: 'a', n: 1 }])
  })
})
