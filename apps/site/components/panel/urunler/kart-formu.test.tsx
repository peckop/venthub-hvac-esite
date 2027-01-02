import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { urunKartiMetniDilden } from '@/app/[lang]/(panel)/panel/urunler/[kod]/metin-dilden'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'
import type { EkleEylemi, KaydetEylemi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'

import { KartKabugu, type KartKabuguProps } from './kart-kabugu'

/** TSR-260 PR2: kart formu. Sunucu eylemleri sahte (ağ yok, canlı veritabanı yok). */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urunler/FAN-1' }))

const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const YENI_DAMGA = '2026-12-25T10:00:00.654321+00:00'
const SERI = '22222222-2222-4222-8222-222222222222'
const metin = urunKartiMetniDilden('tr')

const kart = (ek: Partial<UrunKarti> = {}): UrunKarti => ({
  id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', modelKodu: 'MK-1', adTr: 'Fan 1', adEn: 'Fan EN', kisaAciklamaTr: 'Sessiz', kisaAciklamaEn: null,
  maddeler: { bicim: 'dizi', maddeler: ['A', 'B'] }, durum: 'yayinda', teklifModu: false, kdvOrani: 20, teslimGun: null, kaynak: 'panel', guncelleme: DAMGA, slugEn: 'fan-en',
  aileId: SERI, seriAd: 'Lineo', markaAd: null, gorselSayisi: 0, turAdTr: null, turAdEn: null, fiyat: null,
  teknik: [{ anahtar: 'debi', deger: { tur: 'sayi', sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] }],
  ...ek,
})

const tamam = (islem: 'guncelle' | 'degismez' | 'ekle' = 'guncelle', sku = 'FAN-1', guncelleme = YENI_DAMGA): YazmaSonucu => ({ ok: true, islem, sku, guncelleme })

function ciz(k: UrunKarti | null, o: { kaydet?: Mock<KaydetEylemi>; ekle?: Mock<EkleEylemi>; seriler?: KartKabuguProps['form']['seriler']; seriDurumu?: 'tamam' | 'olculemedi'; sozluk?: KartKabuguProps['form']['sozluk'] } = {}) {
  const kaydet = o.kaydet ?? vi.fn<KaydetEylemi>(async () => tamam())
  const ekle = o.ekle ?? vi.fn<EkleEylemi>(async () => tamam('ekle', 'FAN-9'))
  const props: KartKabuguProps = {
    baslik: k?.adTr ?? 'Yeni ürün', alt: 'alt', konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: k?.adTr ?? 'Yeni ürün' }], yeni: k === null, eylemler: [], metin, ilkSekme: 'genel',
    form: { kart: k, kaynak: k?.kaynak ?? 'panel', dil: 'tr', seriler: o.seriler ?? [{ deger: SERI, ad: 'Lineo' }], seriDurumu: o.seriDurumu ?? 'tamam', kaydet, ekle, sozluk: o.sozluk },
    paneller: { gorsel: null, tedarik: null, iliski: null, agac: null, gecmis: null },
  }
  const r = render(<KartKabugu {...props} />)
  return { kaydet, ekle, props, ...r }
}

const kutu = (etiket: RegExp): HTMLInputElement => screen.getAllByLabelText(etiket)[0] as HTMLInputElement
const yaz = (el: HTMLElement, deger: string): void => void fireEvent.change(el, { target: { value: deger } })
const kaydetDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: /^Kaydet$/ }) as HTMLButtonElement
const durum = (): string => screen.getByRole('status').textContent ?? ''

beforeEach(() => {
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
})
afterEach(() => cleanup())

describe('kayıt çubuğu: değişiklik izleme (UK-4)', () => {
  it('değişiklik yokken "Kayıtlı", Kaydet pasif; yazınca "Kaydedilmemiş değişiklik" ve Kaydet açık; Vazgeç son kayda döner', () => {
    ciz(kart())
    expect(durum()).toBe('Kayıtlı')
    expect(kaydetDugmesi().disabled).toBe(true)
    yaz(kutu(/Model adı/), 'Fan 2')
    expect(durum()).toBe('Kaydedilmemiş değişiklik')
    expect(kaydetDugmesi().disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: /Değişiklikleri geri al/ }))
    expect(kutu(/Model adı/).value).toBe('Fan 1')
    expect(durum()).toBe('Kayıtlı')
  })

  it('değişen alan yoksa Kaydet pasiftir: sunucuya gidilmez (gereksiz çağrı yok)', () => {
    const { kaydet } = ciz(kart())
    fireEvent.click(kaydetDugmesi())
    yaz(kutu(/Model adı/), 'Fan 2')
    yaz(kutu(/Model adı/), 'Fan 1')
    fireEvent.click(kaydetDugmesi())
    expect(kaydet).not.toHaveBeenCalled()
  })

  it('HL-11: değişiklik varken kabuk bayrağı ve beforeunload; temizlenince kalkar', () => {
    ciz(kart())
    const w = window as unknown as { __vhDegisti?: boolean }
    expect(w.__vhDegisti).toBe(false)
    yaz(kutu(/Model adı/), 'Fan 2')
    expect(w.__vhDegisti).toBe(true)
    const olay = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(olay)
    expect(olay.defaultPrevented).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Değişiklikleri geri al/ }))
    const temiz = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(temiz)
    expect(temiz.defaultPrevented).toBe(false)
    expect(w.__vhDegisti).toBe(false)
  })

  it('HL-11: kirliyken menü/kırıntı bağlantısı onay sorar; vazgeçilirse gezinme iptal, temizken sormaz', () => {
    ciz(kart())
    const a = document.createElement('a')
    a.href = '/tr/panel/talepler'
    document.body.appendChild(a)
    const sor = vi.spyOn(window, 'confirm')
    sor.mockReturnValue(true)
    a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(sor).not.toHaveBeenCalled()
    yaz(kutu(/Model adı/), 'Fan 2')
    sor.mockReturnValue(false)
    const iptal = new MouseEvent('click', { bubbles: true, cancelable: true })
    a.dispatchEvent(iptal)
    expect(sor).toHaveBeenCalledWith(metin['pn.degisti-cik'])
    expect(iptal.defaultPrevented).toBe(true)
    sor.mockReturnValue(true)
    const devam = new MouseEvent('click', { bubbles: true, cancelable: true })
    a.dispatchEvent(devam)
    expect(devam.defaultPrevented).toBe(false)
    a.remove()
    sor.mockRestore()
  })
})

describe('kaydetme', () => {
  it('YALNIZ değişen alanlar gider; beklenen damga okunan ham metin; başarıda yeni damga bir sonrakinin beklenen damgası olur (HL-12)', async () => {
    const { kaydet } = ciz(kart())
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect(kaydet).toHaveBeenLastCalledWith('FAN-1', DAMGA, { ad_tr: 'Fan 2' })
    await waitFor(() => expect(durum()).toBe('Kaydedildi'))
    expect(yonlendir.refresh).toHaveBeenCalledTimes(1) // B4: kart prop'u taze gelsin
    expect(kaydetDugmesi().disabled).toBe(true)
    // UK-13 (OPS 26 Aralık): teklif modu ve KDV Genel'den Satış ve fiyat sekmesine taşındı.
    fireEvent.click(screen.getByRole('tab', { name: /Satış ve fiyat/ }))
    yaz(kutu(/KDV oranı/), '10')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    expect(kaydet).toHaveBeenLastCalledWith('FAN-1', YENI_DAMGA, { kdv_orani: 10 })
  })

  it('maddeler değişmediyse çağrıda YOK; değiştiyse tam dizi', async () => {
    const { kaydet } = ciz(kart())
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    expect(Object.keys((kaydet.mock.calls[0] as unknown[])[2] as object)).not.toContain('ekstra')
    yaz(document.querySelector('[data-alan="ekstra"] textarea') as HTMLElement, 'A\nB\nC')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    expect((kaydet.mock.calls[1] as unknown[])[2]).toEqual({ ekstra: ['A', 'B', 'C'] })
  })

  it('RPC `degismez` dönerse durum "Kayıtlı" kalır, "Kaydedildi" yazmaz', async () => {
    const kaydet = vi.fn(async () => tamam('degismez'))
    ciz(kart(), { kaydet })
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    await waitFor(() => expect(durum()).toBe('Kayıtlı'))
  })

  it('teknik: yalnız değişen anahtar, birim korunur (alan sözlükteki adıyla etiketlidir; adı olmayan anahtar ekrana çıkmaz)', async () => {
    const sozluk = { gruplar: [{ kod: 'performans', etiketTr: 'Performans', etiketEn: 'Performance', sira: 1 }], alanlar: [{ anahtar: 'debi', etiketTr: 'Hava debisi', etiketEn: 'Airflow', birim: 'm3/h', grup: 'performans', sira: 1 }] }
    const { kaydet } = ciz(kart(), { sozluk })
    fireEvent.click(screen.getByRole('tab', { name: /Teknik/ }))
    expect(screen.queryByLabelText('debi')).toBeNull()
    yaz(screen.getByLabelText(/^Hava debisi/), '1500,5')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    expect((kaydet.mock.calls[0] as unknown[])[2]).toEqual({ teknik: { debi: [1500.5, 'm3/h'] } })
  })

  it('teknik: adı sözlükte olmayan anahtar gösterilmez ama kaydetmede değişmez (başka alan kaydedilirken teknik gönderilmez)', async () => {
    const { kaydet } = ciz(kart())
    fireEvent.click(screen.getByRole('tab', { name: /Teknik/ }))
    expect(screen.queryByLabelText('debi')).toBeNull()
    expect(document.body.textContent).not.toMatch(/\bdebi\b/)
    fireEvent.click(screen.getByRole('tab', { name: /Genel/ }))
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    expect((kaydet.mock.calls[0] as unknown[])[2]).toEqual({ ad_tr: 'Fan 2' })
  })
})

describe('UnoPIM ürünü (HL-6)', () => {
  it('yalnız durum, teklif modu ve KDV giriş kutusudur; diğer alanlar salt gösterim', async () => {
    const { kaydet } = ciz(kart({ kaynak: 'unopim' }))
    const yazilabilir = (): (string | null)[] => [...document.querySelectorAll('[data-alan][data-yazilabilir="true"]')].map((e) => e.getAttribute('data-alan')).sort()
    // Şablonda merkezi katalog ürününün Genel sekmesi yalnız katalogdan gelen bilgiyi gösterir: yazılabilir alan yok. Durum, teklif modu ve KDV firmaya aittir ve Satış ve fiyat sekmesindedir.
    expect(yazilabilir()).toEqual([])
    expect(screen.queryByLabelText(/Model adı/)).toBeNull()
    expect(document.querySelector('[data-not="merkezi"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: /Satış ve fiyat/ }))
    expect(yazilabilir()).toEqual(['durum', 'kdv_orani', 'teklif_modu', 'teslim_gun'])
    yaz(kutu(/KDV oranı/), '10')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    expect(kaydet).toHaveBeenLastCalledWith('FAN-1', DAMGA, { kdv_orani: 10 })
  })

  it('teknik sekmesi salt: giriş kutusu yok', () => {
    ciz(kart({ kaynak: 'unopim' }))
    fireEvent.click(screen.getByRole('tab', { name: /Teknik/ }))
    expect(screen.queryByLabelText('debi')).toBeNull()
  })
})

describe('hâller (HL-7..HL-10)', () => {
  it('HL-8 VH409: girdi korunur, "Yenile" yenilemeyi ister; yeni sürüm gelince girdiler "Değişikliklerimi göster" altında durur', async () => {
    const kaydet = vi.fn(async (): Promise<YazmaSonucu> => ({ ok: false, hata: { kod: 'eski' } }))
    const { rerender, props } = ciz(kart(), { kaydet })
    yaz(kutu(/Model adı/), 'Benim adım')
    fireEvent.click(kaydetDugmesi())
    await screen.findByText(/siz çalışırken değişti/)
    expect(kutu(/Model adı/).value).toBe('Benim adım')
    expect(screen.queryByText('Değişikliklerimi göster')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Yenile' }))
    expect(yonlendir.refresh).toHaveBeenCalledTimes(1)
    // Sunucu güncel kaydı getirir (yeni damga, başkasının değişikliği).
    rerender(<KartKabugu {...props} form={{ ...props.form, kart: kart({ adTr: 'Başkasının adı', guncelleme: YENI_DAMGA }) }} />)
    expect(kutu(/Model adı/).value).toBe('Başkasının adı')
    expect(screen.getByText('Değişikliklerimi göster')).toBeTruthy()
    expect(document.querySelector('[data-kayip]')?.textContent).toContain('Benim adım')
    expect(durum()).toBe('Kayıtlı')
  })

  it('HL-10 ağ kopması: girdi korunur, mesaj, aynı beklenen damgayla yeniden denenir', async () => {
    const kaydet = vi.fn(async (): Promise<YazmaSonucu> => {
      throw new Error('fetch failed')
    })
    ciz(kart(), { kaydet })
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await screen.findByText(/bağlantıyı kontrol edin/)
    expect(kutu(/Model adı/).value).toBe('Fan 2')
    kaydet.mockResolvedValueOnce(tamam())
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    expect(kaydet.mock.calls[1]).toEqual(['FAN-1', DAMGA, { ad_tr: 'Fan 2' }])
    await waitFor(() => expect(durum()).toBe('Kaydedildi'))
  })

  it('HL-9 satır yok: "artık yok" + listeye dön; Kaydet pasif', async () => {
    const kaydet = vi.fn(async (): Promise<YazmaSonucu> => ({ ok: false, hata: { kod: 'yok' } }))
    ciz(kart(), { kaydet })
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await screen.findByText(/artık yok/)
    expect(screen.getAllByRole('link', { name: 'Ürünlere dön' })[0]?.getAttribute('href')).toBe('/tr/panel/urunler')
    expect(kaydetDugmesi().disabled).toBe(true)
  })

  it('42501: sözlük metni, Kaydet pasif; 22023 kod hatası: yalnız "Kayıt yazılamadı", ayrıntı yok', async () => {
    const yetki = vi.fn(async (): Promise<YazmaSonucu> => ({ ok: false, hata: { kod: 'yetkisiz' } }))
    ciz(kart(), { kaydet: yetki })
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await screen.findByText('Bu işlem için yetkiniz yok.')
    expect(kaydetDugmesi().disabled).toBe(true)
    cleanup()
    const kod = vi.fn(async (): Promise<YazmaSonucu> => ({ ok: false, hata: { kod: 'kayit-yapilamadi' } }))
    ciz(kart(), { kaydet: kod })
    yaz(kutu(/Model adı/), 'Fan 2')
    fireEvent.click(kaydetDugmesi())
    await screen.findByText('Kayıt yazılamadı.')
  })

  it('HL-7 satır içi: yerel doğrulama sunucuya gitmez; sunucu alan hatası o alanın altında', async () => {
    const kaydet = vi.fn(async (): Promise<YazmaSonucu> => ({ ok: false, hata: { kod: 'dogrulama', alanlar: { ad_en: 'zorunlu' } } }))
    ciz(kart(), { kaydet })
    yaz(kutu(/Model adı/), '   ')
    fireEvent.click(kaydetDugmesi())
    expect(kaydet).not.toHaveBeenCalled()
    expect(screen.getAllByText('Bu alan zorunlu.').length).toBeGreaterThan(0)
    expect(durum()).toBe('Kırmızı alanları doldurun.')
    yaz(kutu(/Model adı/), 'Fan 3')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalled())
    await waitFor(() => expect(screen.getAllByText('Bu alan zorunlu.').length).toBeGreaterThan(0))
    expect(kutu(/Model adı/).value).toBe('Fan 3')
  })
})

describe('yeni ürün (HL-5, UK-19)', () => {
  it('zorunlu alanlar boşken sunucuya gidilmez; alan altı hata (Kaydet ilk girdiyle açılır: URN-404 şablon ölçümü)', () => {
    const { ekle } = ciz(null)
    // Şablon: yeni üründe değişiklik yokken Kaydet PASİFTİR; tıklama hiçbir şey yapmaz.
    expect(kaydetDugmesi().disabled).toBe(true)
    fireEvent.click(kaydetDugmesi())
    expect(screen.queryAllByText('Bu alan zorunlu.')).toHaveLength(0)
    yaz(kutu(/Model adı/), 'Fan 9')
    expect(kaydetDugmesi().disabled).toBe(false)
    fireEvent.click(kaydetDugmesi())
    expect(ekle).not.toHaveBeenCalled()
    // Model adı dolu: Seri ve Model kodu zorunlu hatası verir.
    expect(screen.getAllByText('Bu alan zorunlu.').length).toBe(2)
    expect(durum()).toBe('Kırmızı alanları doldurun.')
  })

  it('seri listesi boş/okunamadı: not yerinde, Kaydet pasif', () => {
    ciz(null, { seriler: [], seriDurumu: 'olculemedi' })
    expect(screen.getByText(/Seri listesi okunamadı ya da boş/)).toBeTruthy()
    expect(kaydetDugmesi().disabled).toBe(true)
  })

  it('başarıda adres /panel/urunler/<sku> (router.replace) ve "Kaydedildi"', async () => {
    const { ekle } = ciz(null)
    fireEvent.change(screen.getByLabelText(/^Seri/), { target: { value: 'Lineo' } }) /* F4: Seri aranır combobox; adı yazınca seçilir */
    yaz(kutu(/Model kodu/), 'fan-9')
    yaz(kutu(/Model adı/), 'Fan 9')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalled())
    expect(ekle).toHaveBeenLastCalledWith({ sku: 'FAN-9', aile_id: SERI, ad_tr: 'Fan 9', durum: 'taslak', teklif_modu: false, kdv_orani: 20 })
    await waitFor(() => expect(yonlendir.replace).toHaveBeenCalledWith('/tr/panel/urunler/FAN-9'))
    expect(durum()).toBe('Kaydedildi')
    // B5: yönlendirme bitene kadar Kaydet açılmaz (çift ekleme yok), alan değişse bile.
    expect(kaydetDugmesi().disabled).toBe(true)
    yaz(kutu(/Model adı/), 'Fan 10')
    expect(kaydetDugmesi().disabled).toBe(true)
    fireEvent.click(kaydetDugmesi())
    expect(ekle).toHaveBeenCalledTimes(1)
    expect(yonlendir.refresh).not.toHaveBeenCalled()
  })

  it('kod başka üründe varsa model kodu alanı altında "Bu kod zaten var."', async () => {
    const ekle = vi.fn(async (): Promise<YazmaSonucu> => ({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'var' } } }))
    ciz(null, { ekle })
    fireEvent.change(screen.getByLabelText(/^Seri/), { target: { value: 'Lineo' } }) /* F4: Seri aranır combobox; adı yazınca seçilir */
    yaz(kutu(/Model kodu/), 'FAN-1')
    yaz(kutu(/Model adı/), 'Fan')
    fireEvent.click(kaydetDugmesi())
    await screen.findByText('Bu kod zaten var.')
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })
})
