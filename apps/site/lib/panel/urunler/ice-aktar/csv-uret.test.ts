// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { csvAyristir } from './csv-ayristir'
import { hataCsv, hataDosyaAdi, sablonCsv, sablonDosyaAdi } from './csv-uret'
import { parcaliFormulKoru, parcaliKorumayiGeriAl } from './formul-koruma'
import { onizlemeHesapla } from './onizleme'
import { hataKaydiYap } from './rapor'
import { enMetin, trMetin } from './test-destek'
import { satirlariAyristir } from './satirlari-ayristir'
import type { HataKaydi, TeknikAlanlar } from './tipler'

const TEKNIK: TeknikAlanlar = {
  debi: { tip: 'sayi', birim: 'm³/h', ornek: '1200' },
  sesLw: { tip: 'sayi', ornek: '45' },
  kutuphane: { tip: 'secim', secenek: ['EC', 'AC'] },
}

describe('şablon CSV (IA-3)', () => {
  it('11 taban sütun + tüm teknik kodlar; örnek satır; BOM, ; ayraç, CRLF', () => {
    const csv = sablonCsv({ teknik: TEKNIK })
    expect(csv.split('\r\n')).toEqual([
      '\uFEFFmodel_kodu;model_adi;seri;tur;marka;fiyat;para_birimi;kdv;sitede;stok;teslim_gun;debi;sesLw;kutuphane',
      'ORNEK-001;Örnek Model 160;Örnek Seri;Kanal Tipi Fanlar;Mağaza;1.250,00;TL;hariç;evet;;;1200;45;EC',
    ])
  })

  it('tür seçiliyse yalnız o türün teknik alanları ve tür adı', () => {
    const csv = sablonCsv({ teknik: TEKNIK, teknikKodlari: ['debi'], turAdi: 'Duct Fans' })
    const [baslik, ornek] = csv.slice(1).split('\r\n')
    expect(baslik).toBe('model_kodu;model_adi;seri;tur;marka;fiyat;para_birimi;kdv;sitede;stok;teslim_gun;debi')
    expect(ornek).toContain('Duct Fans')
  })

  it('kendi şablonu hatasız okunur (yeni model, tür sözlükte)', () => {
    const c = csvAyristir(sablonCsv({ teknik: TEKNIK }))
    if (!c.ok) throw new Error('ret')
    const a = satirlariAyristir(c, TEKNIK)
    if (!a.ok) throw new Error('ret')
    expect(a.uyarilar).toEqual([])
    const s = onizlemeHesapla(a.satirlar, { mevcut: new Map(), seriler: [], turler: [{ id: 't', adTr: 'Kanal Tipi Fanlar' }], teknik: TEKNIK })
    expect(s.ozet).toMatchObject({ yeni: 1, hatali: 0 })
    expect(s.yeni[0]?.teknik).toEqual({ debi: 1200, sesLw: 45, kutuphane: 'EC' })
  })

  it('dosya adı', () => {
    expect(sablonDosyaAdi()).toBe('urun-sablonu.csv')
    expect(sablonDosyaAdi('Kanal Tipi Fanlar')).toBe('urun-sablonu-kanal-tipi-fanlar.csv')
    expect(sablonDosyaAdi('###')).toBe('urun-sablonu.csv')
  })
})

describe('hata dosyası CSV (IA-10, F2, F6) ve tek hata biçimi', () => {
  const HAM = 'Model Kodu;Model Adı;Fiyat;;Renk\n\nA;Fan;1.250;x;kırmızı\n\nB;"Fan; çift";abc;y;mavi\nC;Şu;1;z;sarı\nD;=HYPERLINK("x");kötü;w;siyah\n'

  function hazirla() {
    const c = csvAyristir(HAM)
    if (!c.ok) throw new Error('ret')
    const a = satirlariAyristir(c)
    if (!a.ok) throw new Error('ret')
    const s = onizlemeHesapla(a.satirlar, { mevcut: new Map(['A', 'B', 'C', 'D'].map((k) => [k, { kaynak: null, guncelleme: null }] as const)), seriler: [], turler: [], teknik: {} })
    return { c, s }
  }

  it('hata satır numarası dosyadaki gerçek satırdır (boş satırlar kaydırmaz)', () => {
    expect(hazirla().s.hatalar.map((h) => h.satirNo)).toEqual([5, 7])
  })

  it('normalize başlıklar (adsız sütun atılır) + satir_no + hata; yalnız hatalı satırlar', () => {
    const { c, s } = hazirla()
    const kayitlar = s.hatalar.map((h) => hataKaydiYap(h, trMetin))
    expect(hataCsv(c, kayitlar, trMetin).slice(1).split('\r\n')).toEqual([
      'model_kodu;model_adi;fiyat;renk;satir_no;hata',
      'B;"Fan; çift";abc;mavi;5;fiyat okunamadı',
      'D;"\'=HYPERLINK(""x"")";kötü;siyah;7;fiyat okunamadı',
    ])
  })

  it('sunucunun reddettiği satır AYNI biçimle ve aynı dosyada iner', () => {
    const { c, s } = hazirla()
    const sunucu: HataKaydi = { satirNo: 3, kod: 'A', sebep: 'sunucu: kod başka kiracıda' }
    const csv = hataCsv(c, [...s.hatalar.map((h) => hataKaydiYap(h, trMetin)), sunucu], trMetin).slice(1).split('\r\n')
    expect(csv).toHaveLength(4)
    expect(csv[1]).toBe('A;Fan;1.250;kırmızı;3;sunucu: kod başka kiracıda')
  })

  it('EN başlık ve metin', () => {
    const { c, s } = hazirla()
    const [baslik, ilk] = hataCsv(c, s.hatalar.map((h) => hataKaydiYap(h, enMetin)), enMetin).slice(1).split('\r\n')
    expect(baslik).toBe('model_kodu;model_adi;fiyat;renk;row_no;error')
    expect(ilk?.endsWith(';5;price unreadable')).toBe(true)
  })

  it('düzeltilip yeniden yüklenince: ek sütunlar uyarı vermez, koruma öneki geri alınır', () => {
    const { c, s } = hazirla()
    const yeniden = csvAyristir(hataCsv(c, s.hatalar.map((h) => hataKaydiYap(h, trMetin)), trMetin))
    if (!yeniden.ok) throw new Error('ret')
    expect(yeniden.satirNolari).toEqual([2, 3])
    const a = satirlariAyristir(yeniden)
    if (!a.ok) throw new Error('ret')
    expect(a.uyarilar).toEqual([{ tur: 'taninmayan-sutun', ad: 'renk' }])
    expect(a.satirlar[1]?.deger.model_adi).toBe('=HYPERLINK("x")')
  })

  it('virgül ya da sekmeden sonra gelen formül başlangıcı her parçada korunur; yeniden yüklenince önek geri alınır', () => {
    const giris = { baslik: ['model_kodu', 'model_adi', 'seri'], satirlar: [['A', 'x,=HYPERLINK("u")', 'p\t+cmd'], ['B', 'a, -1 ,@b', 'düz, metin']], satirNolari: [2, 3] }
    const hatalar: HataKaydi[] = [{ satirNo: 2, kod: 'A', sebep: 's' }, { satirNo: 3, kod: 'B', sebep: 's' }]
    const csv = hataCsv(giris, hatalar, trMetin).slice(1).split('\r\n')
    expect(csv[1]).toBe('A;"x,\'=HYPERLINK(""u"")";p\t\'+cmd;2;s')
    expect(csv[2]).toBe('B;a,\' -1 ,\'@b;düz, metin;3;s')
    // virgül ya da sekmeden sonra HAM formül başlangıcı kalmaz
    expect(csv.slice(1).join('\n')).not.toMatch(/[,\t][\s]*[=+\-@]/)
    const yeniden = csvAyristir(csv.length > 0 ? `\uFEFF${csv.join('\r\n')}` : '')
    if (!yeniden.ok) throw new Error('ret')
    const a = satirlariAyristir(yeniden)
    if (!a.ok) throw new Error('ret')
    expect(a.satirlar.map((s) => [s.deger.model_adi, s.deger.seri])).toEqual([['x,=HYPERLINK("u")', 'p\t+cmd'], ['a, -1 ,@b', 'düz, metin']])
  })

  it('noktalı virgül, satır sonu ve tırnak sonrası formül başlangıcı da korunur; geri alınınca özgün metin döner', () => {
    const metin = 'a;=1\r\nb;"=2'
    const korunmus = parcaliFormulKoru(metin)
    expect(korunmus).toBe('a;\'=1\r\nb;\'"=2')
    expect(parcaliKorumayiGeriAl(korunmus)).toBe(metin)
  })

  it('önek formül başlangıcından hemen önceki ayraçtan sonra konur (art arda ayraç, satır sonu, sekme)', () => {
    for (const [metin, beklenen] of [
      ['a\r\n=1', "a\r\n'=1"],
      ['a,\t=1', "a,\t'=1"],
      ['a\n\n=1', "a\n\n'=1"],
    ] as const) {
      expect(parcaliFormulKoru(metin)).toBe(beklenen)
      expect(parcaliKorumayiGeriAl(beklenen)).toBe(metin)
    }
  })

  it('virgül ya da sekme içermeyen hücrede ek önek ya da tırnak oluşmaz', () => {
    const giris = { baslik: ['model_kodu', 'model_adi'], satirlar: [['A', 'x=1 y-2 a@b']], satirNolari: [2] }
    expect(hataCsv(giris, [{ satirNo: 2, kod: 'A', sebep: 's' }], trMetin).slice(1).split('\r\n')[1]).toBe('A;x=1 y-2 a@b;2;s')
  })

  it('dosya adı', () => {
    expect(hataDosyaAdi('urunler.xlsx')).toBe('urunler-hatali-satirlar.csv')
    expect(hataDosyaAdi('a.b.csv')).toBe('a.b-hatali-satirlar.csv')
    expect(hataDosyaAdi('')).toBe('urunler-hatali-satirlar.csv')
  })
})
