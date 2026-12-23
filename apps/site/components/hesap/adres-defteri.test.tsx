import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { AdresAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { AdresDefteri, type AdresEylemleri } from './adres-defteri'
import { hesapMetniDilden } from './dilden-metin'

/**
 * Adres defteri ekranı (STS-27): liste, ekleme/düzenleme formu, silme onayı, varsayılan atama. Davranış testi: eylemler SAHTE
 * işlevdir (sunucu eylemi yerine); ekran servis sonucunu (`tamam`, `alan_hatasi`, hata birleşimi) ve eylemin REDDİNİ (ağ yok)
 * anlamlı metne çevirmeli. Ekran metni sözlükten gelir (`T` aynı sözlüğü okur); beklenen DAVRANIŞ elle yazılmıştır.
 */

const { yenile } = vi.hoisted(() => ({ yenile: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

// Yük altında (CI'da paralel jsdom + axe, yerelde başka koşular) varsayılan 1 sn bekleme ve 5 sn test süresi dar kalır: sahte flaky olmasın.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const EV: HesapAdresi = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: '+905000000000',
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: '34000',
  country: 'TR',
  is_default_shipping: true,
  is_default_billing: false,
}

const ISYERI: HesapAdresi = {
  id: 'a-2',
  label: null,
  full_name: null,
  phone: null,
  address_line: 'Sanayi Cd. 5',
  city: 'Ankara',
  district: 'Çankaya',
  postal_code: null,
  country: 'TR',
  is_default_shipping: false,
  is_default_billing: true,
}

const TAMAM: FormSonucu = { tur: 'tamam' }

function eylemler(ek: Partial<AdresEylemleri> = {}): AdresEylemleri & { kaydet: ReturnType<typeof vi.fn>; sil: ReturnType<typeof vi.fn>; varsayilanYap: ReturnType<typeof vi.fn> } {
  return {
    kaydet: vi.fn(async () => TAMAM),
    sil: vi.fn(async () => TAMAM),
    varsayilanYap: vi.fn(async () => TAMAM),
    ...ek,
  } as AdresEylemleri & { kaydet: ReturnType<typeof vi.fn>; sil: ReturnType<typeof vi.fn>; varsayilanYap: ReturnType<typeof vi.fn> }
}

function ciz(adresler: readonly HesapAdresi[] = [EV, ISYERI], e = eylemler(), ek: { hataAnahtari?: string } = {}) {
  const sonuc = render(<AdresDefteri metin={metin} adresler={adresler} eylemler={e} girisHref="/tr/auth/login" yenileHref="/tr/hesap" {...ek} />)
  return { ...sonuc, e }
}

const alan = (ad: string) => screen.getByRole('textbox', { name: ad })
const doldur = (ad: string, deger: string) => fireEvent.change(alan(ad), { target: { value: deger } })
const dugme = (ad: string | RegExp) => screen.getByRole('button', { name: ad })
const formuAc = () => fireEvent.click(dugme(T('hs.k-adr-ekle')))
const zorunluDoldur = () => {
  doldur(T('ck.ad'), 'Mehmet Demir')
  doldur(T('ck.tel'), '05321112233')
  doldur(T('ck.adres-satir'), 'Atatürk Cad. 5')
  doldur(T('ck.il'), 'İzmir')
  doldur(T('ck.ilce'), 'Bornova')
}

/**
 * Alanın DS hata satırı (STS-27): DS `TextField` `hata` yazısı verilince girişin altına `data-alan-hata` işaretli, `aria-live="polite"`
 * bir satır çizer ve `aria-describedby`'a ekler. Hata metni `aciklama` ile (düz açıklama satırı) taşınırsa bu satır YOKTUR.
 */
const hataSatiri = (girdi: HTMLElement): HTMLElement | undefined =>
  (girdi.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter((id) => id !== '')
    .map((id) => document.getElementById(id))
    .find((oge): oge is HTMLElement => oge !== null && oge.hasAttribute('data-alan-hata'))

/** Form özeti ("düzeltin" kutusu): `role="alert"` taşıyan TEK öğe odur; alan hata satırları yalnız polite duyurulur (TSR-114). */
const ozetUyari = (): HTMLElement => {
  const ozetler = screen.getAllByRole('alert')
  expect(ozetler).toHaveLength(1)
  return ozetler[0] as HTMLElement
}

beforeEach(() => {
  yenile.mockClear()
  window.scrollTo = vi.fn()
})
afterEach(cleanup)

describe('AdresDefteri · liste', () => {
  it('başlık adres sayısını taşır; her adres bir madde; etiketsiz adresin başlığı il olur', () => {
    ciz()
    const bolum = screen.getByRole('region', { name: /Adreslerim/ })
    expect(within(bolum).getByRole('heading', { level: 2, name: 'Adreslerim (2)' })).toBeTruthy()
    const maddeler = within(bolum).getAllByRole('listitem')
    expect(maddeler).toHaveLength(2)
    expect(within(maddeler[0] as HTMLElement).getByRole('heading', { level: 3, name: 'Ev' })).toBeTruthy()
    expect(within(maddeler[1] as HTMLElement).getByRole('heading', { level: 3, name: 'Ankara' })).toBeTruthy()
  })

  it('adres satırı, ilçe / il, posta kodu, ad ve telefon görünür; boş alan boş satır üretmez', () => {
    ciz()
    const ilk = screen.getAllByRole('listitem')[0] as HTMLElement
    expect(within(ilk).getByText('Gül Sk. 1')).toBeTruthy()
    expect(within(ilk).getByText(/Kadıköy \/ İstanbul/)).toBeTruthy()
    expect(within(ilk).getByText(/34000/)).toBeTruthy()
    expect(within(ilk).getByText(/Ayşe Kaya/)).toBeTruthy()
    expect(within(ilk).getByText(/\+905000000000/)).toBeTruthy()
    const ikinci = screen.getAllByRole('listitem')[1] as HTMLElement
    expect(within(ikinci).getByText('Çankaya / Ankara')).toBeTruthy()
    expect(ikinci.textContent).not.toContain('null')
  })

  it('varsayılan rozetleri: teslimat ve fatura ayrı ayrı, yalnız ilgili adreste', () => {
    ciz()
    const [ilk, ikinci] = screen.getAllByRole('listitem') as [HTMLElement, HTMLElement]
    expect(within(ilk).getByText(T('hesap.adres.varsayilan_teslimat'))).toBeTruthy()
    expect(within(ilk).queryByText(T('hesap.adres.varsayilan_fatura'))).toBeNull()
    expect(within(ikinci).getByText(T('hesap.adres.varsayilan_fatura'))).toBeTruthy()
    expect(within(ikinci).queryByText(T('hesap.adres.varsayilan_teslimat'))).toBeNull()
  })

  it('boş liste: boş durum metni görünür, madde yok, ekleme düğmesi var', () => {
    ciz([])
    expect(screen.getByText(T('hs.adr-bos'))).toBeTruthy()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(dugme(T('hs.k-adr-ekle'))).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Adreslerim (0)' })).toBeTruthy()
  })

  it('düğme adları hangi adrese ait olduğunu söyler (ekran okuyucu "Düzenle" tekrarında kaybolmaz)', () => {
    ciz()
    expect(dugme(`${T('hs.duzenle')}: Ev`)).toBeTruthy()
    expect(dugme(`${T('hs.duzenle')}: Ankara`)).toBeTruthy()
    expect(dugme(`${T('hs.sil')}: Ev`)).toBeTruthy()
  })

  it('axe: liste durumunda ihlal yok', async () => {
    const { container } = ciz()
    expect((await axe(container)).violations).toEqual([])
  })

  it('axe: boş durumda ihlal yok', async () => {
    const { container } = ciz([])
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('AdresDefteri · okunamayan liste (hata yolu)', () => {
  it('liste okunamadıysa anlamlı mesaj ve "tekrar dene" bağlantısı görünür; liste ve ekleme formu yok', () => {
    ciz([], eylemler(), { hataAnahtari: 'hesap.hata.ag' })
    const uyari = screen.getByRole('alert')
    expect(uyari.textContent).toContain(T('hesap.hata.ag'))
    const tekrar = screen.getByRole('link', { name: T('ck.r-tekrar') })
    expect(tekrar.getAttribute('href')).toBe('/tr/hesap')
    expect(screen.queryByRole('button', { name: T('hs.k-adr-ekle') })).toBeNull()
    expect(screen.queryByText(T('hs.adr-bos'))).toBeNull()
  })

  it('ham hata metni ekrana sızmaz: yalnız sözlük metni görünür', () => {
    ciz([], eylemler(), { hataAnahtari: 'hesap.hata.genel' })
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.genel'))
  })

  it('HB-8: okunamayan listenin başlığında sahte "(0)" yok; "kayıt yok" metni de çıkmaz (okunamadı ile kayıt yok ayrı)', () => {
    ciz([], eylemler(), { hataAnahtari: 'hesap.hata.ag' })
    expect(screen.getByRole('heading', { level: 2, name: 'Adreslerim' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Adreslerim (0)' })).toBeNull()
    expect(screen.queryByText(T('hs.adr-bos'))).toBeNull()
  })
})

describe('AdresDefteri · prototip farkları (HB-34, HB-35, HB-36, HB-38)', () => {
  it('HB-36: kayıtlı adresler auto-fit 300 px kart ızgarasıdır (tek sütun değil)', () => {
    ciz()
    const liste = screen.getAllByRole('list')[0] as HTMLElement
    expect(liste.style.display).toBe('grid')
    expect(liste.style.gridTemplateColumns).toContain('auto-fit')
    expect(liste.style.gridTemplateColumns).toContain('18.75rem')
  })

  it('HB-38: boş durum düz paragraf değil kartın içindedir ve "kayıt yok" iletisini taşır', () => {
    ciz([])
    const metin = screen.getByText(T('hs.adr-bos'))
    expect(metin.parentElement?.tagName).toBe('DIV')
    expect(metin.parentElement?.parentElement?.tagName).toBe('SECTION')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('HB-34: adres alanı TEK satırlıdır (çok satırlı kutu değil)', () => {
    ciz([])
    formuAc()
    expect(alan(T('ck.adres-satir')).tagName).toBe('INPUT')
  })

  it('HB-35: Kaydet ana düğme, Vazgeç çerçeveli düğmedir (prototip); ikisi de gerçek düğme', () => {
    ciz([])
    formuAc()
    const kaydet = dugme(T('hf.kaydet'))
    const vazgec = dugme(T('t.vazgec'))
    expect(kaydet.getAttribute('type')).toBe('submit')
    expect(vazgec.getAttribute('type')).toBe('button')
    expect(kaydet.getAttribute('style')).toContain('eylem-ana')
    expect(vazgec.getAttribute('style')).not.toContain('eylem-ana')
    expect(vazgec.getAttribute('style')).toContain('solid')
    expect(vazgec.getAttribute('style')).not.toContain('underline')
  })

  it('HB-30/31: yalnız ad soyad boşsa eylem çağrılmaz ve yalnız o alan hatalıdır; telefon boşsa aynı', () => {
    const { e } = ciz([])
    formuAc()
    zorunluDoldur()
    doldur(T('ck.ad'), '')
    fireEvent.click(dugme(T('hf.kaydet')))
    expect(e.kaydet).not.toHaveBeenCalled()
    expect(alan(T('ck.ad')).getAttribute('aria-invalid')).toBe('true')
    expect(alan(T('ck.tel')).getAttribute('aria-invalid')).toBeNull()
    doldur(T('ck.ad'), 'Mehmet Demir')
    doldur(T('ck.tel'), '  ')
    fireEvent.click(dugme(T('hf.kaydet')))
    expect(e.kaydet).not.toHaveBeenCalled()
    expect(alan(T('ck.tel')).getAttribute('aria-invalid')).toBe('true')
  })

  it('HB-35 (karar 5): başarı iletisi yalnız kayıt gerçekten yazıldıktan sonra görünür; ağ hatasında görünmez', async () => {
    const red = vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'ag_hatasi', sozlukAnahtari: 'hesap.hata.ag' }))
    ciz([], eylemler({ kaydet: red }))
    formuAc()
    zorunluDoldur()
    fireEvent.click(dugme(T('hf.kaydet')))
    await waitFor(() => expect(red).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(T('hesap.adres.kaydedildi'))).toBeNull()
    expect(screen.getByRole('form', { name: T('hs.k-adr-ekle') })).toBeTruthy()
  })
})

describe('AdresDefteri · yeni adres formu', () => {
  it('ekle düğmesi formu açar; her alan etiketli; zorunlu alanlar aria-required; ekle düğmesi gizlenir', () => {
    ciz([])
    formuAc()
    const form = screen.getByRole('form', { name: T('hs.k-adr-ekle') })
    expect(form).toBeTruthy()
    // Yalnız adres adı isteğe bağlı; ad soyad, telefon, adres, il, ilçe zorunlu (HB-30..34, prototip ZOR).
    expect(alan(T('hs.k-adr-ad')).getAttribute('aria-required')).toBeNull()
    for (const ad of [T('ck.ad'), T('ck.tel'), T('ck.adres-satir'), T('ck.il'), T('ck.ilce')]) expect(alan(ad).getAttribute('aria-required')).toBe('true')
    expect(screen.queryByRole('button', { name: T('hs.k-adr-ekle') })).toBeNull()
    expect(screen.getByRole('checkbox', { name: T('hesap.adres.varsayilan_teslimat') })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: T('hesap.adres.varsayilan_fatura') })).toBeTruthy()
  })

  it('tarayıcı doğrulaması kapalı (noValidate): boş gönderimde hata metni bizim sözlükten gelir', () => {
    ciz([])
    formuAc()
    expect(screen.getByRole('form', { name: T('hs.k-adr-ekle') }).hasAttribute('novalidate')).toBe(true)
  })

  it('boş gönderim: eylem ÇAĞRILMAZ; zorunlu alanlar aria-invalid ve hata metnine aria-describedby ile bağlı', async () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(dugme(T('hf.kaydet')))
    expect(e.kaydet).not.toHaveBeenCalled()
    for (const ad of [T('ck.ad'), T('ck.tel'), T('ck.adres-satir'), T('ck.il'), T('ck.ilce')]) {
      const girdi = alan(ad)
      expect(girdi.getAttribute('aria-invalid')).toBe('true')
      const bagli = (girdi.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent)
      expect(bagli, ad).toContain(T('hs.k-adr-zorunlu'))
    }
    // İsteğe bağlı alan (adres adı) işaretlenmez.
    expect(alan(T('hs.k-adr-ad')).getAttribute('aria-invalid')).toBeNull()
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
    // İlk hatalı alana odak (DS ilkHata: kısa gecikmeyle).
    await waitFor(() => expect(document.activeElement).toBe(alan(T('ck.ad'))))
  })

  it('alan hatası DS hata satırıdır: girişin altında polite satır, metin sözlükten, aria-describedby ile bağlı; isteğe bağlı alanda satır yok, özet tek', () => {
    ciz([])
    formuAc()
    fireEvent.click(dugme(T('hf.kaydet')))
    const hatali = [T('ck.ad'), T('ck.tel'), T('ck.adres-satir'), T('ck.il'), T('ck.ilce')]
    for (const ad of hatali) {
      const satir = hataSatiri(alan(ad))
      expect(satir, ad).toBeDefined()
      expect(satir?.getAttribute('aria-live'), ad).toBe('polite')
      expect(satir?.textContent, ad).toBe(T('hs.k-adr-zorunlu'))
    }
    expect(hataSatiri(alan(T('hs.k-adr-ad')))).toBeUndefined()
    // Alan satırları alert değil: tek alert özet kutusu.
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
  })

  it('alan düzeltilince o alanın hatası kalkar (aria-invalid, açıklama bağı ve hata satırı)', () => {
    ciz([])
    formuAc()
    fireEvent.click(dugme(T('hf.kaydet')))
    expect(alan(T('ck.il')).getAttribute('aria-invalid')).toBe('true')
    expect(hataSatiri(alan(T('ck.il')))).toBeDefined()
    doldur(T('ck.il'), 'İzmir')
    expect(alan(T('ck.il')).getAttribute('aria-invalid')).toBeNull()
    expect(alan(T('ck.il')).hasAttribute('aria-describedby')).toBe(false)
    expect(hataSatiri(alan(T('ck.il')))).toBeUndefined()
    expect(alan(T('ck.ilce')).getAttribute('aria-invalid')).toBe('true')
    expect(hataSatiri(alan(T('ck.ilce')))).toBeDefined()
  })

  it.each([
    ['ad (etiket)', 'hs.k-adr-ad', 51],
    ['ad soyad', 'ck.ad', 301],
    ['telefon', 'ck.tel', 33],
    ['adres satırı', 'ck.adres-satir', 301],
    ['il', 'ck.il', 101],
    ['ilçe', 'ck.ilce', 101],
  ])('%s sınırı aşılırsa (güvenlik incelemesi #2970 a): eylem ÇAĞRILMAZ, alan "çok uzun" metnine bağlı; sınırda geçer', async (_ad, etiket, uzunluk) => {
    const { e } = ciz([])
    formuAc()
    zorunluDoldur()
    doldur(T(etiket), 'a'.repeat(uzunluk))
    fireEvent.click(dugme(T('hf.kaydet')))
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T(etiket))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    const bagli = (girdi.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent)
    expect(bagli).toContain(T('hesap.form.uzun'))
    expect(hataSatiri(girdi)?.textContent).toBe(T('hesap.form.uzun'))
    doldur(T(etiket), 'a'.repeat(uzunluk - 1))
    fireEvent.click(dugme(T('hf.kaydet')))
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  })

  it('geçerli gönderim: eylem alanlarla çağrılır (id yok), başarıda form kapanır, durum mesajı ve liste yenilemesi', async () => {
    const { e } = ciz([])
    formuAc()
    doldur(T('hs.k-adr-ad'), 'Depo')
    zorunluDoldur()
    fireEvent.click(screen.getByRole('checkbox', { name: T('hesap.adres.varsayilan_teslimat') }))
    fireEvent.click(dugme(T('hf.kaydet')))
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    const beklenen: AdresAlanlari = {
      label: 'Depo',
      full_name: 'Mehmet Demir',
      phone: '05321112233',
      address_line: 'Atatürk Cad. 5',
      city: 'İzmir',
      district: 'Bornova',
      is_default_shipping: true,
      is_default_billing: false,
    }
    expect(e.kaydet).toHaveBeenCalledWith({ alanlar: beklenen })
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(screen.getByText(T('hesap.adres.kaydedildi'))).toBeTruthy()
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('bekleme: eylem çözülene dek kaydet düğmesi kapalı (çift gönderim yok)', async () => {
    let coz: (s: FormSonucu) => void = () => undefined
    const bekleyen = vi.fn(() => new Promise<FormSonucu>((c) => { coz = c }))
    ciz([], eylemler({ kaydet: bekleyen }))
    formuAc()
    zorunluDoldur()
    fireEvent.click(dugme(T('hf.kaydet')))
    await waitFor(() => expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(true))
    fireEvent.click(dugme(T('hf.kaydet')))
    expect(bekleyen).toHaveBeenCalledTimes(1)
    await act(async () => { coz(TAMAM) })
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull())
  })

  it('vazgeç: form kapanır, eylem çağrılmaz; yeniden açılınca alanlar boştur', () => {
    const { e } = ciz([])
    formuAc()
    doldur(T('ck.il'), 'İzmir')
    fireEvent.click(dugme(T('t.vazgec')))
    expect(screen.queryByRole('form')).toBeNull()
    expect(e.kaydet).not.toHaveBeenCalled()
    formuAc()
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('')
  })

  it('axe: açık formda (hatasız ve hatalı) ihlal yok', async () => {
    const { container } = ciz([])
    formuAc()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(dugme(T('hf.kaydet')))
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('AdresDefteri · form hata yolları (sunucu sonucu ve ağ)', () => {
  const gonder = async (e: ReturnType<typeof eylemler>) => {
    ciz([], e)
    formuAc()
    zorunluDoldur()
    fireEvent.click(dugme(T('hf.kaydet')))
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  }

  it('sunucu alan hatası döner: o alan işaretlenir ve metni bağlanır; form açık kalır, girilen değerler korunur', async () => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'alan_hatasi', alanlar: { city: 'hs.k-adr-zorunlu' } })) })
    await gonder(e)
    await waitFor(() => expect(alan(T('ck.il')).getAttribute('aria-invalid')).toBe('true'))
    expect(hataSatiri(alan(T('ck.il')))?.textContent).toBe(T('hs.k-adr-zorunlu'))
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İzmir')
    expect(screen.getByRole('form')).toBeTruthy()
    expect(yenile).not.toHaveBeenCalled()
  })

  it.each([
    ['yetki_yok', 'hesap.hata.yetki_yok'],
    ['ag_hatasi', 'hesap.hata.ag'],
    ['veri_hatasi', 'hesap.hata.genel'],
    ['gecersiz_girdi', 'hesap.hata.gecersiz_girdi'],
    ['bulunamadi', 'hesap.hata.bulunamadi'],
  ] as const)('servis hatası %s: %s metni uyarı olarak görünür, form ve değerler korunur', async (kod, anahtar) => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod, sozlukAnahtari: anahtar })) })
    await gonder(e)
    const uyari = await screen.findByRole('alert')
    expect(uyari.textContent).toContain(T(anahtar))
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İzmir')
    expect(yenile).not.toHaveBeenCalled()
  })

  it('oturum süresi dolduysa (oturum_yok): mesajın yanında giriş bağlantısı çıkar', async () => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'oturum_yok', sozlukAnahtari: 'hesap.hata.oturum_yok' })) })
    await gonder(e)
    const giris = await screen.findByRole('link', { name: T('hs.giris') })
    expect(giris.getAttribute('href')).toBe('/tr/auth/login')
    expect(screen.getByRole('alert').textContent).toContain(T('hesap.hata.oturum_yok'))
  })

  it('eylem REDDEDİLİRSE (ağ koptu, sunucu hatası): ağ metni görünür, ham hata metni görünmez, form korunur', async () => {
    const e = eylemler({ kaydet: vi.fn(async () => { throw new Error('Failed to fetch ayse@example.com') }) })
    await gonder(e)
    const uyari = await screen.findByRole('alert')
    expect(uyari.textContent).toContain(T('hesap.hata.ag'))
    expect(document.body.textContent).not.toContain('ayse@example.com')
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İzmir')
    // Hata sonrası yeniden denenebilir: kaydet düğmesi tekrar açık.
    expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(false)
  })

  it('axe: hata kutusu açıkken ihlal yok', async () => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'yetki_yok', sozlukAnahtari: 'hesap.hata.yetki_yok' })) })
    const { container } = render(<AdresDefteri metin={metin} adresler={[]} eylemler={e} girisHref="/tr/auth/login" yenileHref="/tr/hesap" />)
    formuAc()
    zorunluDoldur()
    fireEvent.click(dugme(T('hf.kaydet')))
    await screen.findByRole('alert')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('AdresDefteri · düzenleme', () => {
  it('düzenle: form mevcut değerlerle dolar, başlık düzenleme başlığıdır', () => {
    ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ev`))
    expect(screen.getByRole('form', { name: T('hesap.adres.duzenle') })).toBeTruthy()
    expect((alan(T('hs.k-adr-ad')) as HTMLInputElement).value).toBe('Ev')
    expect((alan(T('ck.ad')) as HTMLInputElement).value).toBe('Ayşe Kaya')
    expect((alan(T('ck.tel')) as HTMLInputElement).value).toBe('+905000000000')
    expect((alan(T('ck.adres-satir')) as HTMLTextAreaElement).value).toBe('Gül Sk. 1')
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İstanbul')
    expect((alan(T('ck.ilce')) as HTMLInputElement).value).toBe('Kadıköy')
    expect((screen.getByRole('checkbox', { name: T('hesap.adres.varsayilan_teslimat') }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: T('hesap.adres.varsayilan_fatura') }) as HTMLInputElement).checked).toBe(false)
  })

  it('null alanlar boş dizge olarak yüklenir (formda "null" görünmez)', () => {
    ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ankara`))
    expect((alan(T('hs.k-adr-ad')) as HTMLInputElement).value).toBe('')
    expect((alan(T('ck.ad')) as HTMLInputElement).value).toBe('')
    expect((alan(T('ck.tel')) as HTMLInputElement).value).toBe('')
  })

  it('kaydet: eylem id ile çağrılır', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ev`))
    doldur(T('ck.ilce'), 'Üsküdar')
    fireEvent.click(dugme(T('hf.kaydet')))
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      id: 'a-1',
      alanlar: {
        label: 'Ev',
        full_name: 'Ayşe Kaya',
        phone: '+905000000000',
        address_line: 'Gül Sk. 1',
        city: 'İstanbul',
        district: 'Üsküdar',
        is_default_shipping: true,
        is_default_billing: false,
      },
    })
  })

  it('başka adrese geçilince form o adresin değerleriyle yeniden dolar (eski adresin değeri kalmaz)', () => {
    ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ev`))
    fireEvent.click(dugme(T('t.vazgec')))
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ankara`))
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('Ankara')
  })
})

describe('AdresDefteri · silme (onay adımı)', () => {
  it('sil düğmesi doğrudan silmez: önce onay sorulur; vazgeç eylemi çağırmaz', () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hs.sil')}: Ev`))
    const onay = screen.getByRole('group', { name: (ad) => ad.startsWith(T('pn.sil-sor-b')) })
    expect(within(onay).getByText(T('pn.sil-sor-b'))).toBeTruthy()
    fireEvent.click(within(onay).getByRole('button', { name: T('t.vazgec') }))
    expect(screen.queryByRole('group', { name: (ad) => ad.startsWith(T('pn.sil-sor-b')) })).toBeNull()
    expect(e.sil).not.toHaveBeenCalled()
  })

  it('onay: eylem id ile çağrılır, başarıda durum mesajı ve liste yenilemesi', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hs.sil')}: Ev`))
    fireEvent.click(dugme(T('pn.sil-sor-evet')))
    await waitFor(() => expect(e.sil).toHaveBeenCalledWith('a-1'))
    await waitFor(() => expect(screen.getByText(T('hesap.adres.silindi'))).toBeTruthy())
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('silme hatası: uyarı görünür, liste yenilenmez', async () => {
    const e = eylemler({ sil: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'bulunamadi', sozlukAnahtari: 'hesap.hata.bulunamadi' })) })
    ciz([EV], e)
    fireEvent.click(dugme(`${T('hs.sil')}: Ev`))
    fireEvent.click(dugme(T('pn.sil-sor-evet')))
    const uyari = await screen.findByRole('alert')
    expect(uyari.textContent).toContain(T('hesap.hata.bulunamadi'))
    expect(yenile).not.toHaveBeenCalled()
  })

  it('silme eylemi reddedilirse (ağ yok): ağ metni görünür', async () => {
    const e = eylemler({ sil: vi.fn(async () => { throw new Error('boom') }) })
    ciz([EV], e)
    fireEvent.click(dugme(`${T('hs.sil')}: Ev`))
    fireEvent.click(dugme(T('pn.sil-sor-evet')))
    expect((await screen.findByRole('alert')).textContent).toContain(T('hesap.hata.ag'))
  })
})

describe('AdresDefteri · varsayılan atama', () => {
  it('yalnız varsayılan OLMAYAN türler için düğme görünür', () => {
    ciz()
    const [ilk, ikinci] = screen.getAllByRole('listitem') as [HTMLElement, HTMLElement]
    // Ev: varsayılan teslimat zaten bu; yalnız "fatura yap" düğmesi var.
    expect(within(ilk).queryByRole('button', { name: new RegExp(T('hesap.adres.teslimat_yap')) })).toBeNull()
    expect(within(ilk).getByRole('button', { name: new RegExp(T('hesap.adres.fatura_yap')) })).toBeTruthy()
    // Ankara: varsayılan fatura zaten bu; yalnız "teslimat yap" düğmesi var.
    expect(within(ikinci).getByRole('button', { name: new RegExp(T('hesap.adres.teslimat_yap')) })).toBeTruthy()
    expect(within(ikinci).queryByRole('button', { name: new RegExp(T('hesap.adres.fatura_yap')) })).toBeNull()
  })

  it('teslimat yap: eylem (shipping, id) ile çağrılır; durum mesajı ve liste yenilemesi', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hesap.adres.teslimat_yap')}: Ankara`))
    await waitFor(() => expect(e.varsayilanYap).toHaveBeenCalledWith('shipping', 'a-2'))
    await waitFor(() => expect(screen.getByText(T('hesap.adres.varsayilan_oldu'))).toBeTruthy())
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('fatura yap: eylem (billing, id) ile çağrılır', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hesap.adres.fatura_yap')}: Ev`))
    await waitFor(() => expect(e.varsayilanYap).toHaveBeenCalledWith('billing', 'a-1'))
  })

  it('varsayılan atama hatası: uyarı görünür, liste yenilenmez', async () => {
    const e = eylemler({ varsayilanYap: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'yetki_yok', sozlukAnahtari: 'hesap.hata.yetki_yok' })) })
    ciz([EV, ISYERI], e)
    fireEvent.click(dugme(`${T('hesap.adres.teslimat_yap')}: Ankara`))
    expect((await screen.findByRole('alert')).textContent).toContain(T('hesap.hata.yetki_yok'))
    expect(yenile).not.toHaveBeenCalled()
  })
})
