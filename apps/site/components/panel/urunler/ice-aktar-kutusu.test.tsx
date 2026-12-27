import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import type { DosyaOkuyucular } from '@/lib/panel/urunler/ice-aktar/akis'
import type { YazimRaporu, YazimSatiri, YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'
import { IceAktarKutusu, type IceAktarKutusuProps } from './ice-aktar-kutusu'

const indir = vi.hoisted(() => vi.fn())
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir }))

/** Sunucunun okuduğu `updated_at` HAM metni; kutu bunu olduğu gibi `beklenen`e geçirmelidir (kartın okuduğu damganın aynısı). */
const DAMGA = '2026-12-24T22:15:03.123456+00:00'

const SOZLUK_TR: Readonly<Record<string, string>> = sozluk('tr')
const SOZLUK_EN: Readonly<Record<string, string>> = sozluk('en')

const rapor = (ek: Partial<YazimRaporu> = {}): YazimRaporu => ({ eklenen: 0, guncellenen: 0, degismeyen: 0, hatalar: [], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [], ...ek })

const CSV = ['model_kodu;model_adi;seri;tur;debi', 'VAR-1;Eski ad;;;1.250', 'YENI-1;Yeni model;Kanal Fanı;Kanal Tipi Fanlar;abc', ';adsız;;;'].join('\r\n') + '\r\n'

/** Yalnız hatalı satırlar: model kodu boş (11 satır; liste 8 + "… ve 3 daha"). */
const CSV_HATALI = `model_kodu;model_adi\r\n${Array.from({ length: 11 }, (_, i) => `;ad-${i}`).join('\r\n')}\r\n`

const csvDosyasi = (icerik: string, ad = 'urunler.csv'): File => new File([icerik], ad, { type: 'text/csv' })

function varsayilanlar(ek: Partial<IceAktarKutusuProps> = {}): IceAktarKutusuProps {
  return {
    acik: true,
    onKapat: vi.fn(),
    dil: 'tr',
    metin: SOZLUK_TR,
    mevcut: new Map([['VAR-1', { kaynak: 'panel', guncelleme: DAMGA }]]),
    seriler: [{ id: 'seri-1', ad: 'Kanal Fanı' }],
    turler: [{ id: 'tur-1', adTr: 'Kanal Tipi Fanlar' }],
    teknik: { debi: { tip: 'sayi', birim: 'm³/h' } },
    onUygula: vi.fn(async (): Promise<YazimSonucu> => ({ ok: true, rapor: rapor({ eklenen: 1, guncellenen: 1 }) })),
    mobil: false,
    ...ek,
  }
}

function ac(ek: Partial<IceAktarKutusuProps> = {}) {
  const props = varsayilanlar(ek)
  const sonuc = render(<IceAktarKutusu {...props} />)
  return { props, ...sonuc }
}

const dosyaAlani = (): HTMLInputElement => {
  const alan = document.querySelector<HTMLInputElement>('input[type="file"]')
  if (alan === null) throw new Error('dosya alanı yok')
  return alan
}
const dosyaSec = async (dosya: File): Promise<void> => {
  await act(async () => {
    fireEvent.change(dosyaAlani(), { target: { files: [dosya] } })
  })
}
const dugme = (ad: string | RegExp): HTMLElement => screen.getByRole('button', { name: ad })

beforeEach(() => {
  indir.mockClear()
})
afterEach(() => {
  cleanup()
})

describe('açılış (IA-1, IA-2, IA-3)', () => {
  it('kapalıyken pencere çizilmez; açıkken başlık, açıklama, şablon bağlantısı, dosya alanı ve iki düğme görünür', () => {
    const kapali = render(<IceAktarKutusu {...varsayilanlar({ acik: false })} />)
    expect(screen.queryByText(SOZLUK_TR['pu.ak-baslik'] ?? '')).toBeNull()
    kapali.unmount()
    ac()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Excel ile içe aktar')).toBeTruthy()
    expect(screen.getByText(SOZLUK_TR['pu.ak-alt'] ?? '')).toBeTruthy()
    expect(dugme('Şablonu indir')).toBeTruthy()
    expect(screen.getByText('Dosya')).toBeTruthy()
    expect(screen.getByText('Excel ya da CSV dosyası seç')).toBeTruthy()
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(true)
    expect(dugme('Değişiklikleri geri al').hasAttribute('disabled')).toBe(false)
    expect(document.querySelector('[data-ia-onizleme]')).toBeNull()
  })

  it('EN sözlükle aynı yapı: Apply ve Undo changes', () => {
    ac({ dil: 'en', metin: SOZLUK_EN })
    expect(screen.getByText('Import from Excel')).toBeTruthy()
    expect(dugme('Apply').hasAttribute('disabled')).toBe(true)
    expect(dugme('Undo changes')).toBeTruthy()
  })

  it('"Şablonu indir": tür seçili değilken genel ad, seçiliyken türün adı ve alanlarıyla iner (UTF-8 BOM, ayraç ;)', () => {
    const { unmount } = ac()
    fireEvent.click(dugme('Şablonu indir'))
    expect(indir).toHaveBeenCalledTimes(1)
    const [ad, icerik, tur] = indir.mock.calls[0] as [string, string, string]
    expect(ad).toBe('urun-sablonu.csv')
    expect(tur).toBe('text/csv;charset=utf-8')
    expect(icerik.startsWith('\uFEFFmodel_kodu;model_adi;seri;tur;marka;fiyat;para_birimi;kdv;sitede;stok;teslim_gun;debi')).toBe(true)
    unmount()
    ac({ sablonTuru: { kod: 'kanal-fan', ad: 'Kanal Tipi Fanlar', teknikKodlari: ['debi'] } })
    fireEvent.click(dugme('Şablonu indir'))
    expect(indir.mock.calls[1]?.[0]).toBe('urun-sablonu-kanal-fan.csv')
  })
})

describe('dosya seç → önizleme (IA-4..IA-9)', () => {
  it('özet kartı: yeni · güncellenecek · yeni seri · hatalı satır; seçilen dosya adı görünür; Uygula açılır', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV))
    expect(await screen.findByText('1 yeni · 1 güncellenecek · 0 yeni seri · 1 hatalı satır')).toBeTruthy()
    expect(screen.getByText('urunler.csv')).toBeTruthy()
    expect(screen.getByText('4. satır (–): model kodu boş')).toBeTruthy()
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(false)
  })

  it('sayıya çevrilemeyen teknik değer SESSİZ atlanmaz: önizlemede görünür uyarı', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    expect(screen.getByText(/YENI-1\): debi sayı değil, bu değer atlandı/)).toBeTruthy()
  })

  it('hata listesi: ilk 8 satır numarasıyla, fazlası "… ve n hatalı satır daha"; liste dosya sırasında', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV_HATALI))
    await screen.findByText('0 yeni · 0 güncellenecek · 0 yeni seri · 11 hatalı satır')
    const liste = document.querySelector('[data-ia-hatalar]')
    const satirlar = within(liste as HTMLElement).getAllByRole('listitem').map((li) => li.textContent)
    expect(satirlar).toHaveLength(9)
    expect(satirlar[0]).toBe('2. satır (–): model kodu boş')
    expect(satirlar[7]).toBe('9. satır (–): model kodu boş')
    expect(satirlar[8]).toBe('… ve 3 hatalı satır daha')
  })

  it('Uygula kuralı: yalnız hatalı satır varken kapalı; yeni ya da güncel varken açık', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV_HATALI))
    await screen.findByText(/11 hatalı satır/)
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(true)
    await dosyaSec(csvDosyasi('model_kodu;model_adi;seri;tur\r\nVAR-1;Yeni ad;;\r\n', 'duzeltilmis.csv'))
    await screen.findByText('0 yeni · 1 güncellenecek · 0 yeni seri · 0 hatalı satır')
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(false)
  })

  it('hata dosyası: yalnız hata>0 iken düğme var; dosya adı <ad>-hatali-satirlar.csv, gerçek satır numarası ve hata sütunu', async () => {
    ac()
    await dosyaSec(csvDosyasi('model_kodu;model_adi;seri;tur\r\nVAR-1;Yeni ad;;\r\n', 'temiz.csv'))
    await screen.findByText(/0 hatalı satır/)
    expect(screen.queryByRole('button', { name: /satırı indir/ })).toBeNull()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 hatalı satır/)
    fireEvent.click(dugme('Hatalı 1 satırı indir (düzeltip yeniden yükleyin)'))
    expect(indir).toHaveBeenCalledTimes(1)
    const [ad, icerik] = indir.mock.calls[0] as [string, string]
    expect(ad).toBe('urunler-hatali-satirlar.csv')
    expect(icerik).toBe('\uFEFFmodel_kodu;model_adi;seri;tur;debi;satir_no;hata\r\n;adsız;;;;4;model kodu boş')
  })
})

describe('dosya reddi ve okuma hatası (IA-4, D2 F3 F4)', () => {
  it('.xls reddedilir, sebep panelde görünür, özet yok', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV, 'eski.xls'))
    expect(await screen.findByText('Yalnız .xlsx ve .csv dosyaları kabul edilir.')).toBeTruthy()
    expect(document.querySelector('[data-ia-onizleme]')).toBeNull()
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(true)
  })

  it('5 MB üstü ve 5000 satır üstü dosya TAMAMEN reddedilir, sebebi sayıyla yazılır', async () => {
    ac()
    await dosyaSec(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'buyuk.csv'))
    expect(await screen.findByText(/Dosya 5 MB sınırını aşıyor\./)).toBeTruthy()
    const cok = `model_kodu\r\n${Array.from({ length: 5001 }, (_, i) => `K-${i}`).join('\r\n')}\r\n`
    await dosyaSec(csvDosyasi(cok, 'cok.csv'))
    expect(await screen.findByText(/Dosyada 5000 satır sınırı aşıldı\./)).toBeTruthy()
    expect(document.querySelector('[data-ia-onizleme]')).toBeNull()
  })

  it('model_kodu sütunu olmayan dosya ve okuma hatası görünür metinle reddedilir', async () => {
    const okuyucu: Partial<DosyaOkuyucular> = {
      metinOku: async () => {
        throw new Error('okuma')
      },
    }
    ac({ okuyucu })
    await dosyaSec(csvDosyasi(CSV, 'bozuk.csv'))
    expect(await screen.findByText('Dosya okunamadı. Dosyayı yeniden seçin.')).toBeTruthy()
    cleanup()
    ac()
    await dosyaSec(csvDosyasi('ad;seri\r\nA;B\r\n'))
    expect(await screen.findByText('Başlık satırında model_kodu sütunu yok.')).toBeTruthy()
  })

  it('xlsx okuyucu hatası "Excel dosyası okunamadı" olarak görünür', async () => {
    const okuyucu: Partial<DosyaOkuyucular> = { xlsxOku: async () => ({ ok: false, sebep: 'okunamadi' }) }
    ac({ okuyucu })
    await dosyaSec(new File(['x'], 'liste.xlsx'))
    expect(await screen.findByText(/Excel dosyası okunamadı/)).toBeTruthy()
  })
})

describe('kapatma (IA-11, IA-16)', () => {
  it('"Değişiklikleri geri al" ve X aynı işi yapar: kapatır, hiçbir şey yazılmaz', async () => {
    const { props } = ac()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    fireEvent.click(dugme('Değişiklikleri geri al'))
    expect(props.onKapat).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getAllByRole('button', { name: 'Kapat' })[0] as HTMLElement)
    expect(props.onKapat).toHaveBeenCalledTimes(2)
    expect(props.onUygula).not.toHaveBeenCalled()
  })

  /* Prototip akPanel: ikincil onClick AYRI bir işlev; kutunun onKapat'ı ile aynı referans olursa DS Panel ikinciyi "Vazgeç" sayıp ayrı Vazgeç çizmez. */
  const altCubuk = (): string[] => Array.from(document.querySelectorAll<HTMLElement>('[data-panel-eylem] button')).map((b) => b.textContent ?? '')

  it('masaüstü alt çubuk: solda Vazgeç, sağda "Değişiklikleri geri al" ve Uygula (prototip sırası)', async () => {
    const { props } = ac()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    expect(altCubuk()).toEqual(['Vazgeç', 'Değişiklikleri geri al', 'Uygula'])
    fireEvent.click(dugme('Vazgeç'))
    expect(props.onKapat).toHaveBeenCalledTimes(1)
    expect(props.onUygula).not.toHaveBeenCalled()
  })

  it('telefon alt çubuk: dikey sırayla Uygula, "Değişiklikleri geri al", Vazgeç; hepsi tam genişlik', async () => {
    ac({ mobil: true })
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    expect(altCubuk()).toEqual(['Uygula', 'Değişiklikleri geri al', 'Vazgeç'])
    const kap = document.querySelector<HTMLElement>('[data-panel-eylem]')
    expect(kap?.style.flexDirection).toBe('column')
  })

  it('İngilizce: Cancel / Undo changes / Apply', async () => {
    ac({ dil: 'en', metin: SOZLUK_EN })
    await dosyaSec(csvDosyasi(CSV))
    await waitFor(() => expect(altCubuk()).toEqual(['Cancel', 'Undo changes', 'Apply']))
  })

  it('kapanıp yeniden açılınca boş başlar', async () => {
    const props = varsayilanlar()
    const { rerender } = render(<IceAktarKutusu {...props} />)
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    rerender(<IceAktarKutusu {...props} acik={false} />)
    rerender(<IceAktarKutusu {...props} acik />)
    expect(document.querySelector('[data-ia-onizleme]')).toBeNull()
    expect(screen.queryByText('urunler.csv')).toBeNull()
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(true)
  })

  it('kapanışta uçuştaki okuma kapalı kutuya yazmaz', async () => {
    let bitir: (s: string) => void = () => {}
    const okuyucu: Partial<DosyaOkuyucular> = { metinOku: () => new Promise<string>((coz) => (bitir = coz)) }
    const props = varsayilanlar({ okuyucu })
    const { rerender } = render(<IceAktarKutusu {...props} />)
    await dosyaSec(csvDosyasi(CSV))
    expect(screen.getByText('Dosya okunuyor…')).toBeTruthy()
    rerender(<IceAktarKutusu {...props} acik={false} />)
    await act(async () => {
      bitir(CSV)
    })
    rerender(<IceAktarKutusu {...props} acik />)
    expect(document.querySelector('[data-ia-onizleme]')).toBeNull()
  })
})

describe('Uygula ve sonuç bölümü (IA-12, IA-13, D2 F7, OPS kabul şartı)', () => {
  it('başarı: satırlar yazılır, "1 yeni eklendi, 1 güncellendi." görünür, kutu açık kalır ve "Kapat" ile kapanır', async () => {
    const { props } = ac()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(await screen.findByText('1 yeni eklendi, 1 güncellendi.')).toBeTruthy()
    const cagri = vi.mocked(props.onUygula).mock.calls[0]?.[0] ?? []
    // dosyadaki satır sırasıyla: VAR-1 (2. satır, güncel), YENI-1 (3. satır, yeni)
    expect(cagri.map((s) => [s.tur, s.kod])).toEqual([['guncel', 'VAR-1'], ['yeni', 'YENI-1']])
    expect(props.onKapat).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Uygula' })).toBeNull()
    const kapat = screen.getAllByRole('button', { name: 'Kapat' })
    fireEvent.click(kapat[kapat.length - 1] as HTMLElement)
    expect(props.onKapat).toHaveBeenCalledTimes(1)
  })

  it('damga sözleşmesi: önizlemenin okuduğu updated_at HAM metni `beklenen` olarak değişmeden yazıcıya gider', async () => {
    const { props } = ac()
    await dosyaSec(csvDosyasi('model_kodu;model_adi;seri;tur\r\nVAR-1;Yeni ad;;\r\n'))
    await screen.findByText(/1 güncellenecek/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    const satirlar = vi.mocked(props.onUygula).mock.calls[0]?.[0] ?? []
    expect(satirlar).toHaveLength(1)
    const satir: YazimSatiri | undefined = satirlar[0]
    expect(satir?.tur === 'guncel' && satir.beklenen).toBe(DAMGA)
  })

  it('kısmi yazma: kısmi mesaj, yayına alınmayan, arşiv durumu korunan ve atlanan teknik uyarıları, reddedilen satır listesi ve hata dosyası; kutu KAPANMAZ', async () => {
    const onUygula = vi.fn(
      async (): Promise<YazimSonucu> => ({
        ok: true,
        rapor: rapor({ eklenen: 1, guncellenen: 0, hatalar: [{ satirNo: 3, kod: 'YENI-1', hata: 'var' }], yayinaAlinmayan: 2, arsivDurumuKorunan: 1, atlananTeknik: 3 }),
      }),
    )
    const { props } = ac({ onUygula })
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(await screen.findByText('1 yeni eklendi, 0 güncellendi; 1 satır yazılamadı.')).toBeTruthy()
    const sonuc = document.querySelector('[data-ia-sonuc]') as HTMLElement
    expect(within(sonuc).getByText('2 yeni ürün taslak olarak eklendi; yayına almak için ürün kartından yayınlayın.')).toBeTruthy()
    expect(within(sonuc).getByText('1 ürün arşivde olduğu için durumu değiştirilmedi; diğer alanları yazıldı.')).toBeTruthy()
    expect(within(sonuc).getByText(/3 teknik değer yazılmadı/)).toBeTruthy()
    expect(within(sonuc).getByText('3. satır (YENI-1): Bu model kodu başka bir üründe kullanılıyor; satır eklenmedi.')).toBeTruthy()
    expect(props.onKapat).not.toHaveBeenCalled()
    indir.mockClear()
    fireEvent.click(within(sonuc).getByRole('button', { name: 'Hatalı 1 satırı indir (düzeltip yeniden yükleyin)' }))
    const [ad, icerik] = indir.mock.calls[0] as [string, string]
    expect(ad).toBe('urunler-hatali-satirlar.csv')
    expect(icerik).toContain('satir_no;hata')
    // sebep metni ayraç (;) içerdiğinden hücre tırnaklanır
    expect(icerik).toContain('YENI-1;Yeni model;Kanal Fanı;Kanal Tipi Fanlar;abc;3;"Bu model kodu başka bir üründe kullanılıyor; satır eklenmedi."')
  })

  it('uyarı yoksa uyarı satırı çizilmez (boş kutu yok): hata ve uyarısız sonuç yalnız tek satırdır', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    await screen.findByText('1 yeni eklendi, 1 güncellendi.')
    const sonuc = document.querySelector('[data-ia-sonuc]') as HTMLElement
    expect(sonuc.querySelector('[data-ia-sonuc-uyarilar]')).toBeNull()
    expect(sonuc.querySelector('[data-ia-hatalar]')).toBeNull()
    expect(within(sonuc).queryByRole('button')).toBeNull()
  })

  it('ağ hatası: "sonuç doğrulanamadı, yeniden deneyin" görünür, satırlar yazıldı sayılmaz, kutu açık kalır', async () => {
    const onUygula = vi.fn(async (): Promise<YazimSonucu> => {
      throw new TypeError('fetch failed')
    })
    const { props } = ac({ onUygula })
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(await screen.findByText('Sonuç doğrulanamadı; satırlar yazılmış olabilir. Dosyayı yeniden yükleyip tekrar deneyin.')).toBeTruthy()
    expect(screen.getByText('0 yeni eklendi, 0 güncellendi; 2 satır yazılamadı.')).toBeTruthy()
    expect(screen.getAllByText(/Sonuç doğrulanamadı; satır yazılmış olabilir/)).toHaveLength(2)
    expect(props.onKapat).not.toHaveBeenCalled()
  })

  it('sunucu girdiyi reddederse ve oturum yoksa görünür metin', async () => {
    const girdi = vi.fn(async (): Promise<YazimSonucu> => ({ ok: false, hata: 'girdi' }))
    ac({ onUygula: girdi })
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(await screen.findByText('Sunucu aktarımı kabul etmedi; satırlar yazılmadı. Dosyayı kontrol edip yeniden yükleyin.')).toBeTruthy()
    cleanup()
    ac({ onUygula: vi.fn(async (): Promise<YazimSonucu> => ({ ok: false, hata: 'yetkisiz' })) })
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(await screen.findByText('Ürün yazma yetkiniz yok ya da oturumunuz sona erdi; satırlar yazılmadı.')).toBeTruthy()
  })

  it('uzun aktarım 100 satırlık parçalara bölünür ve sonuç toplanır', async () => {
    const cok = `model_kodu;model_adi;seri;tur\r\n${Array.from({ length: 150 }, (_, i) => `K-${i};Ad ${i};Kanal Fanı;Kanal Tipi Fanlar`).join('\r\n')}\r\n`
    const onUygula = vi.fn(async (p: readonly YazimSatiri[]): Promise<YazimSonucu> => ({ ok: true, rapor: rapor({ eklenen: p.length }) }))
    ac({ onUygula })
    await dosyaSec(csvDosyasi(cok))
    await screen.findByText(/150 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(await screen.findByText('150 yeni eklendi, 0 güncellendi.')).toBeTruthy()
    expect(onUygula.mock.calls.map((c) => c[0].length)).toEqual([100, 50])
  })

  it('yazma sürerken: durum satırı görünür, Uygula ve geri al kapalı, X ve ikinci tık yok sayılır; yazma bitince kapanabilir', async () => {
    let bitir: (s: YazimSonucu) => void = () => {}
    const onUygula = vi.fn(() => new Promise<YazimSonucu>((coz) => (bitir = coz)))
    const { props } = ac({ onUygula })
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    expect(screen.getByText('Satırlar yazılıyor…')).toBeTruthy()
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(true)
    expect(dugme('Değişiklikleri geri al').hasAttribute('disabled')).toBe(true)
    fireEvent.click(dugme('Uygula'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Kapat' })[0] as HTMLElement)
    expect(props.onKapat).not.toHaveBeenCalled()
    expect(onUygula).toHaveBeenCalledTimes(1)
    await act(async () => {
      bitir({ ok: true, rapor: rapor({ eklenen: 1, guncellenen: 1 }) })
    })
    await waitFor(() => expect(screen.getByText('1 yeni eklendi, 1 güncellendi.')).toBeTruthy())
  })

  it('yeni dosya seçmek sonucu temizler ve baştan önizler', async () => {
    ac()
    await dosyaSec(csvDosyasi(CSV))
    await screen.findByText(/1 yeni/)
    await act(async () => {
      fireEvent.click(dugme('Uygula'))
    })
    await screen.findByText('1 yeni eklendi, 1 güncellendi.')
    await dosyaSec(csvDosyasi('model_kodu;model_adi;seri;tur\r\nVAR-1;Yeni ad;;\r\n', 'ikinci.csv'))
    await screen.findByText('0 yeni · 1 güncellenecek · 0 yeni seri · 0 hatalı satır')
    expect(document.querySelector('[data-ia-sonuc]')).toBeNull()
    expect(dugme('Uygula').hasAttribute('disabled')).toBe(false)
  })
})
