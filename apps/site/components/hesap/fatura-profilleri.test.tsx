import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import type { FaturaProfiliAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hesapMetniDilden } from './dilden-metin'
import { FaturaProfilleri, type FaturaProfiliEylemleri } from './fatura-profilleri'

/**
 * Fatura bilgisi ekranı (STS-27): liste, ekleme/düzenleme formu (tür seçimi, ülke kodu, tür-ad tutarlılığı), silme onayı,
 * varsayılan atama. Kartın istediği hata yolu: ülke kodu boş ya da bozuksa ve tür ile ad tutarsızsa kullanıcı gönderimden ÖNCE
 * anlamlı bir ALAN hatası görür; sunucudan DB CHECK ihlali (alan hatası) dönerse aynı alanlarda görünür. Eylemler sahte işlevdir;
 * ekran metni sözlükten gelir (`T` aynı sözlüğü okur), beklenen DAVRANIŞ elle yazılmıştır.
 */

const { yenile } = vi.hoisted(() => ({ yenile: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

// Yük altında (CI'da paralel jsdom + axe, yerelde başka koşular) varsayılan 1 sn bekleme ve 5 sn test süresi dar kalır: sahte flaky olmasın.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const AYSE: HesapFaturaProfili = {
  id: 'p-1',
  profile_type: 'individual',
  first_name: 'Ayşe',
  last_name: 'Kaya',
  company_name: null,
  tax_number: '11111111111',
  tax_office: null,
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
  country: 'TR',
  is_default: true,
}

const FIRMA: HesapFaturaProfili = {
  id: 'p-2',
  profile_type: 'corporate',
  first_name: null,
  last_name: null,
  company_name: 'Örnek Havalandırma A.Ş.',
  tax_number: '1111111111',
  tax_office: 'Bornova',
  city: 'İzmir',
  district: 'Bornova',
  address_line: 'Sanayi Cd. 5',
  country: 'TR',
  is_default: false,
}

const TAMAM: FormSonucu = { tur: 'tamam' }
const ZORUNLU = T('hs.k-adr-zorunlu')
const ULKE_HATASI = T('hesap.fatura.hata.ulke')
const ULKE_IPUCU = T('hesap.fatura.ulke_ipucu')
const TUR_AD_HATASI = T('hesap.fatura.hata.tur_ad')

type SahteEylemler = FaturaProfiliEylemleri & {
  kaydet: ReturnType<typeof vi.fn>
  sil: ReturnType<typeof vi.fn>
  varsayilanYap: ReturnType<typeof vi.fn>
}

function eylemler(ek: Partial<FaturaProfiliEylemleri> = {}): SahteEylemler {
  return { kaydet: vi.fn(async () => TAMAM), sil: vi.fn(async () => TAMAM), varsayilanYap: vi.fn(async () => TAMAM), ...ek } as SahteEylemler
}

function ciz(profiller: readonly HesapFaturaProfili[] = [AYSE, FIRMA], e = eylemler(), ek: { hataAnahtari?: string } = {}) {
  const sonuc = render(<FaturaProfilleri metin={metin} profiller={profiller} eylemler={e} girisHref="/tr/auth/login" yenileHref="/tr/hesap" {...ek} />)
  return { ...sonuc, e }
}

const alan = (ad: string) => screen.getByRole('textbox', { name: ad })
const alanVar = (ad: string) => screen.queryByRole('textbox', { name: ad }) !== null
const doldur = (ad: string, deger: string) => fireEvent.change(alan(ad), { target: { value: deger } })
const dugme = (ad: string | RegExp) => screen.getByRole('button', { name: ad })
const tur = (ad: string) => screen.getByRole('radio', { name: ad })
const formuAc = () => fireEvent.click(dugme(T('hesap.fatura.ekle')))
const kaydet = () => fireEvent.click(dugme(T('hf.kaydet')))

/** Bireysel profilin zorunlu alanlarını doldurur (ülke varsayılanı TR kalır). */
function bireyselDoldur() {
  doldur(T('hesap.fatura.ad'), 'Ayşe')
  doldur(T('hesap.fatura.soyad'), 'Kaya')
  doldur(T('hf.tckn'), '11111111111')
  doldur(T('ck.il'), 'İstanbul')
  doldur(T('ck.ilce'), 'Kadıköy')
  doldur(T('ck.adres-satir'), 'Gül Sk. 1')
}

/** Alanın aria-describedby ile bağlı metinleri. */
const aciklamalar = (girdi: HTMLElement): string[] =>
  (girdi.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter((id) => id !== '')
    .map((id) => document.getElementById(id)?.textContent ?? '')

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

describe('FaturaProfilleri · liste', () => {
  it('bölüm başlığı, açıklama ve ekleme düğmesi; her profil bir madde', () => {
    ciz()
    const bolum = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(within(bolum).getByRole('heading', { level: 2, name: T('hf.fatura-b') })).toBeTruthy()
    expect(within(bolum).getByText(T('hf.fatura-ac'))).toBeTruthy()
    expect(within(bolum).getAllByRole('listitem')).toHaveLength(2)
    expect(dugme(T('hesap.fatura.ekle'))).toBeTruthy()
  })

  it('bireysel profil: ad soyad başlık; tür ve varsayılan rozeti; T.C. kimlik no, adres satırları', () => {
    ciz()
    const ilk = screen.getAllByRole('listitem')[0] as HTMLElement
    expect(within(ilk).getByRole('heading', { level: 3, name: 'Ayşe Kaya' })).toBeTruthy()
    expect(within(ilk).getByText(T('hf.bireysel'))).toBeTruthy()
    expect(within(ilk).getByText(T('fm.varsayilan'))).toBeTruthy()
    expect(within(ilk).getByText(`${T('hf.tckn')}: 11111111111`)).toBeTruthy()
    expect(within(ilk).getByText('Gül Sk. 1')).toBeTruthy()
    expect(within(ilk).getByText('Kadıköy / İstanbul')).toBeTruthy()
    expect(within(ilk).queryByText(new RegExp(T('hf.vd')))).toBeNull()
  })

  it('kurumsal profil: unvan başlık; firma rozeti, varsayılan rozeti yok; vergi no ve vergi dairesi', () => {
    ciz()
    const ikinci = screen.getAllByRole('listitem')[1] as HTMLElement
    expect(within(ikinci).getByRole('heading', { level: 3, name: 'Örnek Havalandırma A.Ş.' })).toBeTruthy()
    expect(within(ikinci).getByText(T('hf.firma'))).toBeTruthy()
    expect(within(ikinci).queryByText(T('fm.varsayilan'))).toBeNull()
    expect(within(ikinci).getByText(`${T('hf.vkn')}: 1111111111`)).toBeTruthy()
    expect(within(ikinci).getByText(`${T('hf.vd')}: Bornova`)).toBeTruthy()
    expect(ikinci.textContent).not.toContain('null')
  })

  it('adressiz profil (ilçe, şehir, adres satırı null): çökmez; yer satırında "/" ve "null" yok, dolu alan görünür (ALT-400)', () => {
    const adressiz: HesapFaturaProfili = { ...AYSE, id: 'p-3', city: null, district: null, address_line: null }
    const yalnizSehir: HesapFaturaProfili = { ...FIRMA, id: 'p-4', city: 'İzmir', district: null, address_line: null }
    const { container } = ciz([adressiz, yalnizSehir])
    const maddeler = screen.getAllByRole('listitem')
    expect(maddeler).toHaveLength(2)
    expect(maddeler[0]?.textContent).not.toMatch(/null|undefined|\//)
    expect(maddeler[0]?.textContent).toContain('Ayşe Kaya')
    expect(maddeler[1]?.textContent).toContain('İzmir')
    expect(maddeler[1]?.textContent).not.toMatch(/null|undefined|\//)
    expect(container.textContent).not.toContain('Kadıköy')
  })

  it('boş liste: boş durum metni, madde yok', () => {
    ciz([])
    expect(screen.getByText(T('hesap.fatura.bos'))).toBeTruthy()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('düğme adları hangi profile ait olduğunu söyler', () => {
    ciz()
    expect(dugme(`${T('hs.duzenle')}: Ayşe Kaya`)).toBeTruthy()
    expect(dugme(`${T('hs.sil')}: Örnek Havalandırma A.Ş.`)).toBeTruthy()
    expect(dugme(`${T('fm.varsayilan-yap')}: Örnek Havalandırma A.Ş.`)).toBeTruthy()
    // Varsayılan olan profilde "varsayılan yap" düğmesi yok.
    expect(screen.queryByRole('button', { name: `${T('fm.varsayilan-yap')}: Ayşe Kaya` })).toBeNull()
  })

  it('axe: liste ve boş durumda ihlal yok', async () => {
    const dolu = ciz()
    expect((await axe(dolu.container)).violations).toEqual([])
    dolu.unmount()
    const bos = ciz([])
    expect((await axe(bos.container)).violations).toEqual([])
  })
})

describe('FaturaProfilleri · okunamayan liste (hata yolu)', () => {
  it('mesaj ve "tekrar dene" bağlantısı görünür; liste ve ekleme formu yok; ham hata sızmaz', () => {
    ciz([], eylemler(), { hataAnahtari: 'hesap.hata.yetki_yok' })
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.yetki_yok'))
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap')
    expect(screen.queryByRole('button', { name: T('hesap.fatura.ekle') })).toBeNull()
    expect(screen.queryByText(T('hesap.fatura.bos'))).toBeNull()
  })
})

describe('FaturaProfilleri · form: tür seçimi alanları değiştirir', () => {
  it('varsayılan tür bireysel: ad ve soyad, T.C. kimlik no; unvan yok; ülke TR', () => {
    ciz([])
    formuAc()
    expect(screen.getByRole('form', { name: T('hesap.fatura.ekle') })).toBeTruthy()
    expect(tur(T('hf.bireysel')).getAttribute('aria-checked')).toBe('true')
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('false')
    expect(alanVar(T('hesap.fatura.ad'))).toBe(true)
    expect(alanVar(T('hesap.fatura.soyad'))).toBe(true)
    expect(alanVar(T('hf.tckn'))).toBe(true)
    expect(alanVar(T('hf.unvan'))).toBe(false)
    expect((alan(T('hesap.fatura.ulke')) as HTMLInputElement).value).toBe('TR')
  })

  it('firma seçilince: unvan ve vergi dairesi, vergi no; ad soyad gizlenir; bireysele dönünce yazılanlar korunur', () => {
    ciz([])
    formuAc()
    doldur(T('hesap.fatura.ad'), 'Ayşe')
    fireEvent.click(tur(T('hf.firma')))
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('true')
    expect(alanVar(T('hf.unvan'))).toBe(true)
    expect(alanVar(T('hf.vkn'))).toBe(true)
    expect(alanVar(T('hesap.fatura.ad'))).toBe(false)
    expect(alanVar(T('hf.tckn'))).toBe(false)
    fireEvent.click(tur(T('hf.bireysel')))
    expect((alan(T('hesap.fatura.ad')) as HTMLInputElement).value).toBe('Ayşe')
  })

  it('zorunlu alanlar aria-required; bireyselde T.C. kimlik no isteğe bağlı; kurumsalda vergi dairesi ZORUNLU (HB-45)', () => {
    ciz([])
    formuAc()
    for (const ad of [T('hesap.fatura.ad'), T('hesap.fatura.soyad'), T('ck.il'), T('ck.ilce'), T('ck.adres-satir'), T('hesap.fatura.ulke')]) {
      expect(alan(ad).getAttribute('aria-required'), ad).toBe('true')
    }
    // HB-44: bireysel T.C. kimlik no isteğe bağlıdır; kurumsal vergi no zorunludur.
    expect(alan(T('hf.tckn')).getAttribute('aria-required')).toBeNull()
    fireEvent.click(tur(T('hf.firma')))
    expect(alan(T('hf.vkn')).getAttribute('aria-required')).toBe('true')
    expect(alan(T('hf.vd')).getAttribute('aria-required')).toBe('true')
    expect(alan(T('hf.unvan')).getAttribute('aria-required')).toBe('true')
  })

  it('HB-45: kurumsalda vergi dairesi boşsa eylem çağrılmaz ve alan zorunlu hatasına bağlanır; doldurulunca kaydedilir', async () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vkn'), '1111111111')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T('hf.vd'))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(hataSatiri(girdi)?.textContent).toBe(T('hs.k-adr-zorunlu'))
    doldur(T('hf.vd'), 'Bornova')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  })

  it('tarayıcı doğrulaması kapalı (noValidate)', () => {
    ciz([])
    formuAc()
    expect(screen.getByRole('form', { name: T('hesap.fatura.ekle') }).hasAttribute('novalidate')).toBe(true)
  })
})

describe('FaturaProfilleri · gönderimden ÖNCE alan hataları (ülke kodu ve tür-ad tutarlılığı)', () => {
  it('bireysel boş gönderim: eylem ÇAĞRILMAZ; ad, soyad, il, ilçe, adres aria-invalid ve hata metnine bağlı', async () => {
    const { e } = ciz([])
    formuAc()
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    for (const ad of [T('hesap.fatura.ad'), T('hesap.fatura.soyad'), T('ck.il'), T('ck.ilce'), T('ck.adres-satir')]) {
      expect(alan(ad).getAttribute('aria-invalid'), ad).toBe('true')
      expect(aciklamalar(alan(ad)), ad).toContain(ZORUNLU)
    }
    expect(alan(T('hesap.fatura.ulke')).getAttribute('aria-invalid')).toBeNull()
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
    await waitFor(() => expect(document.activeElement).toBe(alan(T('hesap.fatura.ad'))))
  })

  it('alan hatası DS hata satırıdır: girişin altında polite satır, metin sözlükten, aria-describedby ile bağlı; düzeltilen alanın satırı kalkar, özet tek', () => {
    ciz([])
    formuAc()
    kaydet()
    const hatali = [T('hesap.fatura.ad'), T('hesap.fatura.soyad'), T('ck.il'), T('ck.ilce'), T('ck.adres-satir')]
    for (const ad of hatali) {
      const satir = hataSatiri(alan(ad))
      expect(satir, ad).toBeDefined()
      expect(satir?.getAttribute('aria-live'), ad).toBe('polite')
      expect(satir?.textContent, ad).toBe(ZORUNLU)
    }
    expect(hataSatiri(alan(T('hesap.fatura.ulke')))).toBeUndefined()
    // Alan satırları alert değil: tek alert özet kutusu.
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
    doldur(T('ck.il'), 'İstanbul')
    expect(hataSatiri(alan(T('ck.il')))).toBeUndefined()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('kurumsal: yalnız unvan zorunlu ad alanıdır (gizli ad soyad hata vermez); boş unvan hata verir', () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.vkn'), '1111111111')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    expect(alan(T('hf.unvan')).getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(alan(T('hf.unvan')))).toContain(ZORUNLU)
    expect(alan(T('hf.vkn')).getAttribute('aria-invalid')).toBeNull()
  })

  it('tür-ad tutarsızlığı: bireyselde ad boş (yalnız boşluk) ise hata; firma unvanı dolu olması kurtarmaz', () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    fireEvent.click(tur(T('hf.bireysel')))
    bireyselDoldur()
    doldur(T('hesap.fatura.ad'), '   ')
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    expect(alan(T('hesap.fatura.ad')).getAttribute('aria-invalid')).toBe('true')
    expect(alan(T('hesap.fatura.soyad')).getAttribute('aria-invalid')).toBeNull()
  })

  it('HB-44: bireysel T.C. kimlik no boş bırakılabilir (eylem çağrılır)', async () => {
    const { e } = ciz([])
    formuAc()
    bireyselDoldur()
    doldur(T('hf.tckn'), '')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({ alanlar: expect.objectContaining({ profile_type: 'individual', tax_number: '' }) })
  })

  it('HB-44: kurumsal vergi no boşsa eylem çağrılmaz ve alan hata gösterir', () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vkn'), '')
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    expect(alan(T('hf.vkn')).getAttribute('aria-invalid')).toBe('true')
  })

  it.each([
    ['10 hane', '1111111111'],
    ['harf içeren', '1111111111a'],
    ['boşluklu', '111 1111 111'],
    ['12 hane', '111111111111'],
  ])('bireysel T.C. kimlik no %s: eylem ÇAĞRILMAZ, alan T.C. kimlik no hata metnine bağlı', (_ad, no) => {
    const { e } = ciz([])
    formuAc()
    bireyselDoldur()
    doldur(T('hf.tckn'), no)
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T('hf.tckn'))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(girdi)).toEqual([T('hf.h-tckn')])
    expect(hataSatiri(girdi)?.textContent).toBe(T('hf.h-tckn'))
  })

  it.each([
    ['9 hane', '111111111'],
    ['harf içeren', '11111111ab'],
    ['12 hane', '111111111111'],
  ])('kurumsal vergi no %s: eylem ÇAĞRILMAZ, alan vergi no hata metnine bağlı', (_ad, no) => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    doldur(T('hf.vkn'), no)
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T('hf.vkn'))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(girdi)).toEqual([T('hesap.fatura.hata.vkn')])
    expect(hataSatiri(girdi)?.textContent).toBe(T('hesap.fatura.hata.vkn'))
  })

  it('kurumsal şahıs firması: 11 haneli vergi no kabul edilir', async () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Kaya Tesisat')
    doldur(T('hf.vkn'), '11111111111')
    doldur(T('hf.vd'), 'Bornova')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  })

  it.each([
    ['ad', 'hesap.fatura.ad', 301],
    ['soyad', 'hesap.fatura.soyad', 301],
    ['il', 'ck.il', 101],
    ['ilçe', 'ck.ilce', 101],
    ['adres satırı', 'ck.adres-satir', 301],
  ])('%s sınırı aşılırsa: eylem ÇAĞRILMAZ, alan "çok uzun" metnine bağlı; sınırda geçer', async (_ad, etiket, uzunluk) => {
    const { e } = ciz([])
    formuAc()
    bireyselDoldur()
    doldur(T(etiket), 'a'.repeat(uzunluk))
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T(etiket))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(girdi)).toEqual([T('hesap.form.uzun')])
    expect(hataSatiri(girdi)?.textContent).toBe(T('hesap.form.uzun'))
    doldur(T(etiket), 'a'.repeat(uzunluk - 1))
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  })

  it.each([
    ['unvan', 'hf.unvan', 301],
    ['vergi dairesi', 'hf.vd', 101],
  ])('kurumsal %s sınırı aşılırsa: eylem ÇAĞRILMAZ, alan "çok uzun" metnine bağlı; sınırda geçer', async (_ad, etiket, uzunluk) => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vkn'), '1111111111')
    doldur(T('hf.vd'), 'Bornova')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    doldur(T(etiket), 'a'.repeat(uzunluk))
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T(etiket))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(girdi)).toEqual([T('hesap.form.uzun')])
    expect(hataSatiri(girdi)?.textContent).toBe(T('hesap.form.uzun'))
    doldur(T(etiket), 'a'.repeat(uzunluk - 1))
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  })

  it('GİZLİ türün alanı gönderilmez: firmada yazılan unvan ve vergi dairesi, bireysele dönülünce boş gider', async () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vd'), 'Bornova')
    fireEvent.click(tur(T('hf.bireysel')))
    bireyselDoldur()
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({ alanlar: expect.objectContaining({ profile_type: 'individual', company_name: '', tax_office: '' }) })
  })

  it('GİZLİ türün alanı gönderilmez: bireyselde yazılan ad ve soyad, firmaya geçilince boş gider (gizli uzun değer isteği düşürmez)', async () => {
    const { e } = ciz([])
    formuAc()
    doldur(T('hesap.fatura.ad'), 'a'.repeat(400))
    doldur(T('hesap.fatura.soyad'), 'Kaya')
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vkn'), '1111111111')
    doldur(T('hf.vd'), 'Bornova')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({ alanlar: expect.objectContaining({ profile_type: 'corporate', first_name: '', last_name: '' }) })
  })

  it.each([
    ['boş', ''],
    ['yalnız boşluk', '   '],
    ['küçük harf', 'tr'],
    ['uzun ad', 'Turkey'],
    ['üç harf', 'TUR'],
    ['tek harf', 'T'],
    ['rakam', 'T1'],
  ])('ülke kodu %s: eylem ÇAĞRILMAZ, ülke alanı aria-invalid ve anlamlı metne bağlı', async (_ad, ulke) => {
    const { e } = ciz([])
    formuAc()
    bireyselDoldur()
    doldur(T('hesap.fatura.ulke'), ulke)
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    const girdi = alan(T('hesap.fatura.ulke'))
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(girdi)).toEqual([ULKE_IPUCU, ULKE_HATASI])
    expect(hataSatiri(girdi)?.textContent).toBe(ULKE_HATASI)
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
    await waitFor(() => expect(document.activeElement).toBe(girdi))
  })

  it('ülke kodu hatasız iken ipucu metnine bağlıdır; hatalıyken ipucu YERİNDE kalır ve hata satırı eklenir; düzeltilince hata satırı kalkar', () => {
    ciz([])
    formuAc()
    const girdi = alan(T('hesap.fatura.ulke'))
    expect(aciklamalar(girdi)).toEqual([ULKE_IPUCU])
    expect(hataSatiri(girdi)).toBeUndefined()
    bireyselDoldur()
    doldur(T('hesap.fatura.ulke'), 'tr')
    kaydet()
    // Hata ipucunun yerine geçmez: ikisi birden okunur (önce ipucu, sonra hata).
    expect(aciklamalar(girdi)).toEqual([ULKE_IPUCU, ULKE_HATASI])
    expect(hataSatiri(girdi)?.textContent).toBe(ULKE_HATASI)
    doldur(T('hesap.fatura.ulke'), 'TR')
    expect(girdi.getAttribute('aria-invalid')).toBeNull()
    expect(aciklamalar(girdi)).toEqual([ULKE_IPUCU])
    expect(hataSatiri(girdi)).toBeUndefined()
  })

  it('axe: hatasız ve hatalı açık formda ihlal yok (bireysel ve firma)', async () => {
    const { container } = ciz([])
    formuAc()
    expect((await axe(container)).violations).toEqual([])
    kaydet()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(tur(T('hf.firma')))
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('FaturaProfilleri · geçerli gönderim', () => {
  it('bireysel: eylem tam alan kümesiyle çağrılır (id yok); başarıda form kapanır, "kaydedildi" mesajı ve liste yenilemesi', async () => {
    const { e } = ciz([])
    formuAc()
    bireyselDoldur()
    fireEvent.click(screen.getByRole('checkbox', { name: T('hesap.fatura.varsayilan') }))
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    const beklenen: FaturaProfiliAlanlari = {
      profile_type: 'individual',
      first_name: 'Ayşe',
      last_name: 'Kaya',
      company_name: '',
      tax_number: '11111111111',
      tax_office: '',
      city: 'İstanbul',
      district: 'Kadıköy',
      address_line: 'Gül Sk. 1',
      country: 'TR',
      is_default: true,
    }
    expect(e.kaydet).toHaveBeenCalledWith({ alanlar: beklenen })
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull())
    expect(screen.getByText(T('hf.oldu'))).toBeTruthy()
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('firma: tür, unvan ve vergi dairesi gider', async () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vkn'), '1111111111')
    doldur(T('hf.vd'), 'Bornova')
    doldur(T('ck.il'), 'İzmir')
    doldur(T('ck.ilce'), 'Bornova')
    doldur(T('ck.adres-satir'), 'Sanayi Cd. 5')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      alanlar: {
        profile_type: 'corporate',
        first_name: '',
        last_name: '',
        company_name: 'Örnek A.Ş.',
        tax_number: '1111111111',
        tax_office: 'Bornova',
        city: 'İzmir',
        district: 'Bornova',
        address_line: 'Sanayi Cd. 5',
        country: 'TR',
        is_default: false,
      },
    })
  })

  it('bekleme: eylem çözülene dek kaydet düğmesi kapalı (çift gönderim yok)', async () => {
    let coz: (s: FormSonucu) => void = () => undefined
    const bekleyen = vi.fn(() => new Promise<FormSonucu>((c) => { coz = c }))
    ciz([], eylemler({ kaydet: bekleyen }))
    formuAc()
    bireyselDoldur()
    kaydet()
    await waitFor(() => expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(true))
    kaydet()
    expect(bekleyen).toHaveBeenCalledTimes(1)
    await act(async () => { coz(TAMAM) })
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull())
  })

  it('vazgeç: form kapanır, eylem çağrılmaz', () => {
    const { e } = ciz([])
    formuAc()
    fireEvent.click(dugme(T('t.vazgec')))
    expect(screen.queryByRole('form')).toBeNull()
    expect(e.kaydet).not.toHaveBeenCalled()
  })
})

describe('FaturaProfilleri · sunucu sonucu (STS-25 DB CHECK ihlali dahil) ve hata yolları', () => {
  const gonder = async (e: SahteEylemler) => {
    ciz([], e)
    formuAc()
    bireyselDoldur()
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
  }

  it('DB CHECK ihlali (sunucu: tür-ad alan hatası): ad ve soyad alanları anlamlı metinle işaretlenir; veri_hatasi görünmez; form korunur', async () => {
    const e = eylemler({
      kaydet: vi.fn(async (): Promise<FormSonucu> => ({
        tur: 'alan_hatasi',
        alanlar: { first_name: 'hesap.fatura.hata.tur_ad', last_name: 'hesap.fatura.hata.tur_ad' },
      })),
    })
    await gonder(e)
    await waitFor(() => expect(alan(T('hesap.fatura.ad')).getAttribute('aria-invalid')).toBe('true'))
    for (const ad of [T('hesap.fatura.ad'), T('hesap.fatura.soyad')]) {
      expect(aciklamalar(alan(ad)), ad).toEqual([TUR_AD_HATASI])
      expect(hataSatiri(alan(ad))?.textContent, ad).toBe(TUR_AD_HATASI)
    }
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
    expect(document.body.textContent).not.toContain(T('hesap.hata.genel'))
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İstanbul')
    expect(yenile).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(alan(T('hesap.fatura.ad'))))
  })

  it('sunucu ülke alan hatası dönerse ülke alanı işaretlenir', async () => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'alan_hatasi', alanlar: { country: 'hesap.fatura.hata.ulke' } })) })
    await gonder(e)
    await waitFor(() => expect(aciklamalar(alan(T('hesap.fatura.ulke')))).toEqual([ULKE_IPUCU, ULKE_HATASI]))
    expect(hataSatiri(alan(T('hesap.fatura.ulke')))?.textContent).toBe(ULKE_HATASI)
  })

  it.each([
    ['yetki_yok', 'hesap.hata.yetki_yok'],
    ['ag_hatasi', 'hesap.hata.ag'],
    ['veri_hatasi', 'hesap.hata.genel'],
    ['gecersiz_girdi', 'hesap.hata.gecersiz_girdi'],
    ['bulunamadi', 'hesap.hata.bulunamadi'],
  ] as const)('servis hatası %s: %s uyarı olarak görünür, form ve değerler korunur', async (kod, anahtar) => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod, sozlukAnahtari: anahtar })) })
    await gonder(e)
    expect((await screen.findByRole('alert')).textContent).toContain(T(anahtar))
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İstanbul')
    expect(yenile).not.toHaveBeenCalled()
  })

  it('oturum düştüyse giriş bağlantısı çıkar', async () => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'oturum_yok', sozlukAnahtari: 'hesap.hata.oturum_yok' })) })
    await gonder(e)
    expect((await screen.findByRole('link', { name: T('hs.giris') })).getAttribute('href')).toBe('/tr/auth/login')
  })

  it('eylem REDDEDİLİRSE (ağ koptu): ağ metni görünür, ham hata görünmez, değerler korunur, yeniden denenebilir', async () => {
    const e = eylemler({ kaydet: vi.fn(async () => { throw new Error('Failed to fetch 11111111111') }) })
    await gonder(e)
    expect((await screen.findByRole('alert')).textContent).toContain(T('hesap.hata.ag'))
    expect(document.body.textContent).not.toContain('Failed to fetch')
    expect((alan(T('hf.tckn')) as HTMLInputElement).value).toBe('11111111111')
    expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(false)
  })

  it('axe: sunucu alan hatasıyla açık formda ihlal yok', async () => {
    const e = eylemler({ kaydet: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'alan_hatasi', alanlar: { first_name: 'hesap.fatura.hata.tur_ad' } })) })
    const { container } = render(<FaturaProfilleri metin={metin} profiller={[]} eylemler={e} />)
    formuAc()
    bireyselDoldur()
    kaydet()
    await waitFor(() => expect(alan(T('hesap.fatura.ad')).getAttribute('aria-invalid')).toBe('true'))
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('FaturaProfilleri · düzenleme', () => {
  it('bireysel düzenle: tür ve alanlar dolu gelir; ülke kayıtlı değerdir', () => {
    ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ayşe Kaya`))
    expect(screen.getByRole('form', { name: T('hesap.fatura.duzenle') })).toBeTruthy()
    expect(tur(T('hf.bireysel')).getAttribute('aria-checked')).toBe('true')
    expect((alan(T('hesap.fatura.ad')) as HTMLInputElement).value).toBe('Ayşe')
    expect((alan(T('hesap.fatura.soyad')) as HTMLInputElement).value).toBe('Kaya')
    expect((alan(T('hf.tckn')) as HTMLInputElement).value).toBe('11111111111')
    expect((alan(T('ck.il')) as HTMLInputElement).value).toBe('İstanbul')
    expect((alan(T('hesap.fatura.ulke')) as HTMLInputElement).value).toBe('TR')
    expect((screen.getByRole('checkbox', { name: T('hesap.fatura.varsayilan') }) as HTMLInputElement).checked).toBe(true)
  })

  it('firma düzenle: firma türü seçili, unvan ve vergi dairesi dolu; null alanlar "null" yazmaz; kaydet id ile çağrılır', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Örnek Havalandırma A.Ş.`))
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('true')
    expect((alan(T('hf.unvan')) as HTMLInputElement).value).toBe('Örnek Havalandırma A.Ş.')
    expect((alan(T('hf.vd')) as HTMLInputElement).value).toBe('Bornova')
    doldur(T('ck.ilce'), 'Karşıyaka')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      id: 'p-2',
      alanlar: {
        profile_type: 'corporate',
        first_name: '',
        last_name: '',
        company_name: 'Örnek Havalandırma A.Ş.',
        tax_number: '1111111111',
        tax_office: 'Bornova',
        city: 'İzmir',
        district: 'Karşıyaka',
        address_line: 'Sanayi Cd. 5',
        country: 'TR',
        is_default: false,
      },
    })
  })

  it('kayıtlı ülke SESSİZCE TR yapılmaz (güvenlik incelemesi #2970 b): kayıtlı DE forma DE gelir ve DE olarak gönderilir', async () => {
    const { e } = ciz([{ ...AYSE, country: 'DE' }])
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ayşe Kaya`))
    expect((alan(T('hesap.fatura.ulke')) as HTMLInputElement).value).toBe('DE')
    expect(alan(T('hesap.fatura.ulke')).getAttribute('aria-invalid')).toBeNull()
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({ id: 'p-1', alanlar: expect.objectContaining({ country: 'DE' }) })
  })

  it.each([
    ['uzun ad', 'Turkey'],
    ['küçük harf', 'tr'],
    ['boş', ''],
  ])('kayıtlı ülke %s (eski kayıt): form ülke alan hatasıyla açılır, değer DEĞİŞTİRİLMEZ, odak ülkede; düzeltilince gönderilir', async (_ad, kayitli) => {
    const { e } = ciz([{ ...AYSE, country: kayitli }])
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ayşe Kaya`))
    const girdi = alan(T('hesap.fatura.ulke')) as HTMLInputElement
    expect(girdi.value).toBe(kayitli)
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(aciklamalar(girdi)).toEqual([ULKE_IPUCU, ULKE_HATASI])
    expect(hataSatiri(girdi)?.textContent).toBe(ULKE_HATASI)
    expect(ozetUyari().textContent).toContain(T('hesap.form.duzelt'))
    await waitFor(() => expect(document.activeElement).toBe(girdi))
    kaydet()
    expect(e.kaydet).not.toHaveBeenCalled()
    doldur(T('hesap.fatura.ulke'), 'TR')
    expect(girdi.getAttribute('aria-invalid')).toBeNull()
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({ id: 'p-1', alanlar: expect.objectContaining({ country: 'TR' }) })
  })

  it('geçerli kayıtlı ülkeyle açılan form hatasız başlar (uyarı kutusu yok)', () => {
    ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ayşe Kaya`))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(alan(T('hesap.fatura.ulke')).getAttribute('aria-invalid')).toBeNull()
  })

  it('axe: kayıtlı ülkesi hatalı açılan formda ihlal yok', async () => {
    const { container } = ciz([{ ...AYSE, country: 'Turkey' }])
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ayşe Kaya`))
    expect((await axe(container)).violations).toEqual([])
  })

  it('vergi dairesi boş (null) profil boş dizgeyle yüklenir', () => {
    ciz()
    fireEvent.click(dugme(`${T('hs.duzenle')}: Ayşe Kaya`))
    fireEvent.click(tur(T('hf.firma')))
    expect((alan(T('hf.vd')) as HTMLInputElement).value).toBe('')
  })
})

describe('FaturaProfilleri · silme ve varsayılan atama', () => {
  it('sil önce onay sorar; vazgeç eylemi çağırmaz; onay id ile siler ve liste yenilenir', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('hs.sil')}: Ayşe Kaya`))
    const onay = screen.getByRole('group', { name: (ad) => ad.startsWith(T('pn.sil-sor-b')) })
    fireEvent.click(within(onay).getByRole('button', { name: T('t.vazgec') }))
    expect(e.sil).not.toHaveBeenCalled()
    fireEvent.click(dugme(`${T('hs.sil')}: Ayşe Kaya`))
    fireEvent.click(dugme(T('pn.sil-sor-evet')))
    await waitFor(() => expect(e.sil).toHaveBeenCalledWith('p-1'))
    await waitFor(() => expect(screen.getByText(T('hesap.fatura.silindi'))).toBeTruthy())
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('silme hatası ve ağ reddi: uyarı görünür, liste yenilenmez', async () => {
    const hata = eylemler({ sil: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'yetki_yok', sozlukAnahtari: 'hesap.hata.yetki_yok' })) })
    const a = ciz([AYSE], hata)
    fireEvent.click(dugme(`${T('hs.sil')}: Ayşe Kaya`))
    fireEvent.click(dugme(T('pn.sil-sor-evet')))
    expect((await screen.findByRole('alert')).textContent).toContain(T('hesap.hata.yetki_yok'))
    a.unmount()
    const ag = eylemler({ sil: vi.fn(async () => { throw new Error('boom') }) })
    ciz([AYSE], ag)
    fireEvent.click(dugme(`${T('hs.sil')}: Ayşe Kaya`))
    fireEvent.click(dugme(T('pn.sil-sor-evet')))
    expect((await screen.findByRole('alert')).textContent).toContain(T('hesap.hata.ag'))
    expect(yenile).not.toHaveBeenCalled()
  })

  it('varsayılan yap: eylem id ile çağrılır; durum mesajı ve liste yenilemesi; hata uyarı olur', async () => {
    const { e } = ciz()
    fireEvent.click(dugme(`${T('fm.varsayilan-yap')}: Örnek Havalandırma A.Ş.`))
    await waitFor(() => expect(e.varsayilanYap).toHaveBeenCalledWith('p-2'))
    await waitFor(() => expect(screen.getByText(T('hesap.fatura.varsayilan_oldu'))).toBeTruthy())
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('varsayılan yap hatası: uyarı görünür, liste yenilenmez', async () => {
    const e = eylemler({ varsayilanYap: vi.fn(async (): Promise<FormSonucu> => ({ tur: 'hata', kod: 'bulunamadi', sozlukAnahtari: 'hesap.hata.bulunamadi' })) })
    ciz([FIRMA], e)
    fireEvent.click(dugme(`${T('fm.varsayilan-yap')}: Örnek Havalandırma A.Ş.`))
    expect((await screen.findByRole('alert')).textContent).toContain(T('hesap.hata.bulunamadi'))
    expect(yenile).not.toHaveBeenCalled()
  })
})
