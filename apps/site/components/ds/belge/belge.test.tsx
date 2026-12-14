import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import { fiyatYaz, miktarYaz, iskontoYaz, tarihYaz, toplamSatirlari, tutarYaz, kurusYaz, yaziylaTutar, belgeToplami } from './hesap'
import { BELGE_SOZLUK_KARSILIGI, belgeM, belgeMetni } from './metin'
import { BelgeBaslik } from './BelgeKabugu'
import { Proforma, type ProformaVeri } from './Proforma'
import { SiparisOnayi, type SiparisOnayiVeri } from './SiparisOnayi'
import { TeklifV3, type TeklifVeri } from './TeklifV3'
import { TeklifV4, type TeklifV4Veri } from './TeklifV4'
import { KALEMLER, METIN, SATICI } from './ornek.fikstur'

afterEach(cleanup)

const M = belgeM(METIN)
const metinsiz = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')

describe('belge hesabı', () => {
  it('tutar yazımı: sıfır "0,00", binlik ayracı yerele göre', () => {
    expect(tutarYaz(0)).toBe('0,00')
    expect(tutarYaz(1234.5)).toBe('1.234,50')
    expect(tutarYaz(1234.5, 'en-US')).toBe('1,234.50')
    expect(kurusYaz(30934)).toBe('309,34')
  })

  it('kuruş yuvarlaması sabit: 100,50 × 3, %10 + %5 iskonto, %20 KDV', () => {
    const T = belgeToplami([KALEMLER[0]!])
    expect(toplamSatirlari(T, M)).toEqual([
      { ad: 'Ara toplam', tutar: '301,50' },
      { ad: 'İskonto', tutar: '− 43,72' },
      { ad: 'Net', tutar: '257,78' },
      { ad: 'KDV %20', tutar: '51,56' },
    ])
    expect(kurusYaz(T.genel)).toBe('309,34')
  })

  it('KDV oranları küçükten büyüğe, tevkifat ayrı satır, alternatif toplama girmez', () => {
    const T = belgeToplami([
      { ad: 'a', miktar: 1, fiyat: 100, kdv: 20, tevkifat: 0.5 },
      { ad: 'b', miktar: 1, fiyat: 50, kdv: 0 },
      { ad: 'c', miktar: 1, fiyat: 999, kdv: 20, alternatif: true },
    ])
    expect(toplamSatirlari(T, M).map((s) => s.ad)).toEqual(['Ara toplam', 'KDV %0', 'KDV %20', 'KDV tevkifatı'])
    expect(kurusYaz(T.genel)).toBe('160,00')
  })

  it('tarih, iskonto ve yazıyla tutar', () => {
    expect(tarihYaz('2026-09-12')).toBe('12 Eylül 2026')
    expect(tarihYaz('')).toBe('—')
    expect(tarihYaz('belirsiz')).toBe('belirsiz')
    expect(iskontoYaz([5, 10, 0])).toBe('%5 + %10')
    expect(iskontoYaz(undefined)).toBe('—')
    expect(yaziylaTutar(1234567)).toEqual({ lira: 'OnİkiBinÜçYüzKırkBeş', kurus: 'AltmışYedi' })
    expect(yaziylaTutar(100000)).toEqual({ lira: 'Bin', kurus: '' })
    expect(yaziylaTutar(0)).toEqual({ lira: 'Sıfır', kurus: '' })
  })

  it('sözlükte karşılığı olan anahtarlar gerçek sözlükten gelir ve kaynak metinle aynı', () => {
    const s = sozluk('tr')
    const cozulen = belgeMetni(s)
    for (const anahtar of Object.keys(BELGE_SOZLUK_KARSILIGI) as Array<keyof typeof BELGE_SOZLUK_KARSILIGI>) {
      expect(cozulen[anahtar], anahtar).toBe(METIN[anahtar])
    }
    expect(Object.keys(BELGE_SOZLUK_KARSILIGI).length).toBeGreaterThan(10)
  })

  it('eksik metin anahtarı görünür (⟦anahtar⟧)', () => {
    expect(belgeM({})('bg.kalemler')).toBe('⟦bg.kalemler⟧')
  })
})

describe('belge kabuğu', () => {
  it('künye eksikse "basılmaz" şeridi eksik alanları sayar', () => {
    const { container } = render(<BelgeBaslik satici={{ unvan: 'Örnek Satıcı A.Ş.' }} baslik="Proforma" M={M} />)
    expect(metinsiz(container)).toContain('Künye eksik · basılmaz')
    expect(metinsiz(container)).toContain('Eksik: adres · VKN · vergi dairesi · MERSİS ya da sicil no.')
  })

  it('künye tamsa şerit yok; güvensiz logo adresi basılmaz', () => {
    const { container } = render(<BelgeBaslik satici={{ ...SATICI, logo: 'javascript:alert(1)' }} baslik="e-Fatura" M={M} />)
    expect(metinsiz(container)).not.toContain('Künye eksik')
    expect(container.querySelector('img')?.getAttribute('src')).not.toContain('javascript')
    expect(container.querySelector('h1')?.textContent).toBe('e‑Fatura')
  })
})

const PROFORMA: ProformaVeri = {
  no: 'PF-ORN-1',
  tarih: '2026-09-14',
  siparisNo: 'SP-ORN-1',
  para: 'TRY',
  satici: SATICI,
  alici: { unvan: 'Örnek Alıcı Ltd.', vkn: '0000000000', vergiDairesi: 'Örnek', adres: 'Alıcı Adresi', yetkili: 'Örnek Kişi', tel: '+90 000 000 00 01' },
  teslimAdresi: 'Teslim Adresi',
  kalemler: KALEMLER.map((k) => ({ ...k, isk: undefined })),
  kargo: 'Alıcıya ait',
  gecerlilik: 'Örnek geçerlilik metni',
  odemeMetni: 'Örnek ödeme metni',
  teslimMetni: 'Örnek teslim metni',
  hazirlayan: 'Örnek Kişi · Satış',
}

const TEKLIF3: TeklifVeri = {
  no: 'TK-ORN-1',
  durum: 'gonderildi',
  tarih: '2026-09-01',
  gecerlilik: '2026-09-15',
  para: 'EUR',
  kur: 40,
  satici: SATICI,
  alici: PROFORMA.alici,
  kalemler: [{ ...KALEMLER[0]!, grup: 'Blok A' }, KALEMLER[1]!],
  kosullar: [{ ad: 'Teslim', metin: 'Örnek teslim' }],
  imza: { ad: 'Örnek Hazırlayan' },
}

const TEKLIF4: TeklifV4Veri = { ...TEKLIF3, para: 'TRY', kur: undefined, projeAd: 'Örnek proje' }

const SIPARIS: SiparisOnayiVeri = {
  no: 'SP-ORN-1',
  tarih: '2026-09-12',
  para: 'TRY',
  durum: 'acik',
  odeme: 'Havale / EFT',
  vade: '2026-09-19',
  satici: SATICI,
  alici: PROFORMA.alici,
  kalemler: KALEMLER,
  bagliBelgeler: [{ tur: 'Teklif', no: 'TK-ORN-1', teklif: true }],
  kosullar: [{ ad: 'Teslim', metin: 'Örnek teslim' }, { ad: 'Boş', metin: '  ' }],
  imza: { ad: 'Örnek Kişi', unvan: 'Satış' },
}

const bosYok = (el: Element) => expect(el.textContent).not.toContain('⟦')

describe('Proforma v2', () => {
  it('başlık, numaralar, kalem tablosu, toplam ve künye', () => {
    const { container } = render(<Proforma veri={PROFORMA} metin={METIN} />)
    const t = metinsiz(container)
    expect(container.querySelector('h1')?.textContent).toBe('Proforma')
    expect(t).toContain('14 Eylül 2026')
    expect(t).toContain('2 kalem · TRY · KDV hariç')
    expect(t).toContain('Mal / hizmet toplamı301,50')
    expect(t).toContain('Hesaplanan KDV %100,00')
    expect(t).toContain('Hesaplanan KDV %2060,30')
    expect(t).toContain('Ödenecek tutar361,80')
    expect(t).toContain('KargoAlıcıya ait')
    expect(t).toContain('Proforma PF-ORN-1')
    expect(container.querySelectorAll('thead th')).toHaveLength(7)
    bosYok(container)
  })

  it('teklif bağı yoksa dayanak bloğu, kargo yoksa satır çizilmez; axe 0', async () => {
    const { container } = render(<Proforma veri={{ ...PROFORMA, kargo: undefined }} metin={METIN} />)
    expect(metinsiz(container)).not.toContain('Dayanak teklif')
    expect(metinsiz(container)).not.toContain('Kargo')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Teklif v3', () => {
  it('grup satırı, iskonto kolonu, TL karşılığı, kabul kutusu; axe 0', async () => {
    const { container } = render(<TeklifV3 veri={TEKLIF3} metin={METIN} />)
    const t = metinsiz(container)
    expect(t).toContain('Blok A')
    expect(t).toContain('%10 + %5')
    expect(t).toContain('15 Eylül 2026')
    expect(t).toContain('Genel toplam309,34 EUR')
    expect(t).toContain('TL karşılığı · kur 4012.373,60 TRY')
    expect(t).toContain('Teklifi kabul ediyorsanız')
    expect(t).toContain('Fiyatlı teklif · geçerlilik süresi içinde')
    bosYok(container)
    expect((await axe(container)).violations).toEqual([])
  })

  it('kabul edilmiş, kapanmış ve revizyonlu hâller', () => {
    const kabul = render(<TeklifV3 veri={{ ...TEKLIF3, durum: 'kabul', kabul: { tarih: '2026-09-03', kanal: 'site' } }} metin={METIN} />)
    expect(metinsiz(kabul.container)).toContain('Kabul edildi3 Eylül 2026 · kanal: site · TK-ORN-1')
    cleanup()
    const kapali = render(<TeklifV3 veri={{ ...TEKLIF3, durum: 'suresi_doldu', revizyon: 2 }} metin={METIN} />)
    expect(metinsiz(kapali.container)).toContain('Geçerlilik tarihi geçti.')
    expect(metinsiz(kapali.container)).toContain('TK-ORN-1R2')
    expect(metinsiz(kapali.container)).toContain('Bu belge TK-ORN-1 numaralı teklifin yerine geçer')
    expect(metinsiz(kapali.container)).not.toContain('Teklifi kabul ediyorsanız')
  })
})

describe('Teklif v4', () => {
  it('yazıyla tutar, birim, sıfır fiyatlı satır "0,00", imza özeti; axe 0', async () => {
    const { container } = render(<TeklifV4 veri={TEKLIF4} metin={METIN} />)
    const t = metinsiz(container)
    expect(t).toContain('REV-0')
    expect(t).toContain('Yazıyla Genel Toplam (KDV Dahil): ÜçYüzDokuz Türk Lirası OtuzDört Kuruş (309,34)')
    expect(t).toContain('TK-ORN-1, 2 kalem, genel toplam 309,34')
    expect(t).toContain('0,00')
    expect(t).toContain('Tarih: ____ / ____ / 2026')
    expect(t).not.toContain('Kod: ')
    expect(container.querySelector('.vh-belge-kalip thead')).not.toBeNull()
    expect(container.querySelector('.vh-belge-kalip tfoot')).not.toBeNull()
    bosYok(container)
    expect((await axe(container)).violations).toEqual([])
  })

  it('doğrulama kodu verilirse altbilgi ve onay kutusu', () => {
    const { container } = render(<TeklifV4 veri={{ ...TEKLIF4, dogrulamaKodu: 'ORN-KOD' }} metin={METIN} />)
    expect(metinsiz(container)).toContain('Kod: ORN-KOD')
    expect(metinsiz(container)).toContain('Çevrimiçi Teklif Onayı')
  })

  // jsdom yerleşim ölçmez; taşma gerçek tarayıcıda ölçülür, burada yalnız kırılma izni korunur (TSR-116).
  it('iskonto yalnız "+" önünden kırılır: her oran kendi nowrap parçasında', () => {
    const kalemler = [{ ...KALEMLER[0]!, isk: [12.5, 5] }]
    const { container } = render(<TeklifV4 veri={{ ...TEKLIF4, kalemler }} metin={METIN} />)
    const hucre = container.querySelector('td.pt-isk')!
    expect(hucre.textContent).toBe('%12,5 + %5')
    expect([...hucre.querySelectorAll('.pt-isk-parca')].map((p) => p.textContent)).toEqual(['%12,5', '+ %5'])
    const css = readFileSync(resolve(__dirname, '../../../styles/belge-teklif-v4.css'), 'utf8')
    expect(css).toMatch(/td\.pt-sag\.pt-isk\{white-space:\s*normal;\}/)
    expect(css).toMatch(/\.pt-isk-parca\{white-space:\s*nowrap;\}/)
    expect(css).toMatch(/\.pt-col-isk\{width:\s*42px;\}/)
  })
})

describe('Sipariş Onayı v2', () => {
  it('ödeme ve vade, bağlı teklif notu, IBAN uyarısı, iskonto kolonu; axe 0', async () => {
    const { container } = render(<SiparisOnayi veri={SIPARIS} metin={METIN} />)
    const t = metinsiz(container)
    expect(t).toContain('Havale / EFT · Vade 19 Eylül 2026')
    expect(t).toContain('Teklif TK-ORN-1')
    expect(t).toContain('fiyat listesinden yeniden hesaplanmaz')
    expect(t).toContain('IBAN eksik')
    expect(t).toContain('Genel toplam309,34')
    expect(t).not.toContain('Boş')
    expect(container.querySelectorAll('thead th')).toHaveLength(8)
    bosYok(container)
    expect((await axe(container)).violations).toEqual([])
  })

  it('kartlı ödemede banka satırı yok; banka varsa IBAN satırı', () => {
    const kart = render(<SiparisOnayi veri={{ ...SIPARIS, kartli: true }} metin={METIN} />)
    expect(metinsiz(kart.container)).not.toContain('Banka')
    cleanup()
    const hesap = { banka: 'Örnek Banka', iban: 'TR00 0000', para: 'TRY' }
    const banka = render(<SiparisOnayi veri={{ ...SIPARIS, satici: { ...SATICI, banka: [hesap] } }} metin={METIN} />)
    expect(metinsiz(banka.container)).toContain('Örnek Banka · TR00 0000 · TRY')
    expect(metinsiz(banka.container)).not.toContain('IBAN eksik')
  })
})

describe('onarım: Proforma satır işaretleri ve toplam (PR 2977)', () => {
  const kalemler: ProformaVeri['kalemler'] = [
    { ad: 'Fiyatlı', miktar: 2, fiyat: 100, isk: [10], kdv: 20, tevkifat: 0.5 },
    { ad: 'Ek seçenek', miktar: 1, fiyat: 50, kdv: 20, opsiyonel: true },
    { ad: 'Montaj', miktar: 1, fiyat: 999, kdv: 20, bedel: 'dahil' },
  ]

  it('opsiyonel işaretli, dahil satır fiyatsız, iskonto ve tevkifat toplamda görünür', () => {
    const { container } = render(<Proforma veri={{ ...PROFORMA, kalemler }} metin={METIN} />)
    const satirlar = [...container.querySelectorAll('.vh-bc-kalemler tbody tr')].map(metinsiz)
    expect(satirlar[0]).toContain('%10')
    expect(satirlar[0]).toContain('180,00')
    expect(satirlar[1]).toContain('Opsiyonel')
    expect(satirlar[2]).toContain('Dahil')
    expect(satirlar[2]).not.toContain('999')
    const t = metinsiz(container)
    expect(t).toContain('Mal / hizmet toplamı200,00İskonto− 20,00Net180,00Hesaplanan KDV %2036,00KDV tevkifatı− 18,00')
    expect(t).toContain('Ödenecek tutar198,00')
    expect(container.querySelectorAll('thead th')).toHaveLength(8)
    bosYok(container)
  })

  it('kargo yalnız metindir, toplama girmez; tutar verilirse görünür tire', () => {
    const tutarli = render(<Proforma veri={{ ...PROFORMA, kargo: '250,00 TL' }} metin={METIN} />)
    expect(metinsiz(tutarli.container)).toContain('Kargo—Ödenecek tutar361,80')
  })
})

describe('onarım: geçersiz tutar sessizce 0,00 basılmaz', () => {
  it('yazım işlevleri tire döner', () => {
    expect(tutarYaz(Number.NaN)).toBe('—')
    expect(fiyatYaz('abc')).toBe('—')
    expect(fiyatYaz(Number.NaN)).toBe('—')
    expect(fiyatYaz(undefined)).toBe('—')
    expect(fiyatYaz(0)).toBe('0,00')
    expect(miktarYaz(Number.NaN, 'adet')).toBe('—')
    expect(yaziylaTutar(Number.NaN)).toEqual({ lira: '—', kurus: '' })
  })

  it('geçersiz fiyatlı satır ve ona bağlı toplamlar tire basar', () => {
    const veri = { ...PROFORMA, kalemler: [{ ad: 'Bozuk', miktar: 1, fiyat: Number.NaN, kdv: 20 }, KALEMLER[0]!] }
    const { container } = render(<Proforma veri={veri} metin={METIN} />)
    expect(metinsiz(container.querySelector('.vh-bc-kalemler tbody tr')!)).not.toContain('0,00')
    expect(metinsiz(container)).toContain('Ödenecek tutar—')
  })
})

describe('onarım: kartlı ödeme ve koşul adları', () => {
  it.each([{ odeme: 'Havale / EFT · Kartal Şubesi' }, { odeme: 'Havale (kredi kartı değil)', kartli: false }])('havalede banka basılır: %o', (ek) => {
    const hesap = { banka: 'Örnek Banka', iban: 'TR00 0000', para: 'TRY' }
    const { container } = render(<SiparisOnayi veri={{ ...SIPARIS, ...ek, satici: { ...SATICI, banka: [hesap] } }} metin={METIN} />)
    expect(metinsiz(container)).toContain('TR00 0000')
  })

  it.each(['Kredi kartı ile ödendi', 'KART (3D)', 'Credit card'])('bayraksız "%s" ödeme metninde banka basılmaz', (odeme) => {
    const hesap = { banka: 'Örnek Banka', iban: 'TR00 0000', para: 'TRY' }
    const { container } = render(<SiparisOnayi veri={{ ...SIPARIS, odeme, satici: { ...SATICI, banka: [hesap] } }} metin={METIN} />)
    expect(metinsiz(container)).not.toContain('TR00 0000')
    expect(metinsiz(container)).not.toContain('IBAN eksik')
  })

  const kosullar = [
    { ad: 'odeme', metin: 'Peşin' },
    { ad: '', tur: 'kur_esasi', metin: 'Sabit' },
    { ad: 'Özel koşul', metin: 'Aynen' },
  ]

  it.each([
    ['Teklif v3', <TeklifV3 key="3" veri={{ ...TEKLIF3, kosullar }} metin={METIN} />],
    ['Sipariş Onayı', <SiparisOnayi key="s" veri={{ ...SIPARIS, kosullar }} metin={METIN} />],
  ])('%s: anahtar adlı koşul etikete çevrilir', (_ad, belge) => {
    const t = metinsiz(render(belge).container)
    expect(t).toContain('ÖdemePeşin')
    expect(t).toContain('Kur esasıSabit')
    expect(t).toContain('Özel koşulAynen')
  })
})

describe('yazdırma CSS kapsamı', () => {
  const kok = resolve(__dirname, '../../../styles')
  it.each([
    ['belge-cikti.css', '.vh-bc'],
    ['belge-teklif-v4.css', '.vh-belge-kalip'],
  ])('%s: her kural %s kapsamında, @page adlı', (dosya, sinif) => {
    const css = readFileSync(resolve(kok, dosya), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css.match(/@page\b[^{]*\{/g)?.every((p) => /@page\s+[a-z]/.test(p))).toBe(true)
    const kurallar = css
      .replace(/@page[^{]*\{[^}]*\}/g, '')
      .replace(/@media[^{]*\{/g, '')
      .split('}')
      .map((k) => k.split('{')[0]!.trim())
      .filter(Boolean)
    expect(kurallar.length).toBeGreaterThan(10)
    for (const secici of kurallar.flatMap((k) => k.split(','))) expect(secici.trim().startsWith(sinif), secici).toBe(true)
  })
})
