import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { type KayitliIstek, sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import KullanicilarSayfasi from './page'
import { kullaniciMetniDilden } from './metin-dilden'

/** Panel › Kullanıcılar sayfası ve istemci davranışı. Ağ yok: Supabase, kapı, eylemler ve indirme sahte. Oturumlu canlı ölçüm yapılmadı. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const yenile = vi.hoisted(() => vi.fn())
const itme = vi.hoisted(() => vi.fn())
const rolEylem = vi.hoisted(() => vi.fn())
const topluEylem = vi.hoisted(() => vi.fn())
const csvEylem = vi.hoisted(() => vi.fn())
const excelEylem = vi.hoisted(() => vi.fn())
const indir = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('./eylemler', () => ({ kaydetKullaniciRol: rolEylem, topluKullaniciRol: topluEylem, kullaniciCsvIndir: csvEylem, kullaniciExcelIndir: excelEylem }))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: itme, refresh: yenile }),
}))

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const ORTAK = '22222222-2222-4222-8222-222222222222'
const ALI = '33333333-3333-4333-8333-333333333333'
const BORA = '44444444-4444-4444-8444-444444444444'
const MUSTERI = '66666666-6666-4666-8666-666666666666'
const PROFIL = (id: string, role: string, full_name: string | null): Record<string, unknown> => ({ id, role, full_name, created_at: '2026-12-05T10:00:00Z' })
const PROFILLER = [PROFIL(BEN, 'super_admin', 'Firma Sahibi'), PROFIL(ORTAK, 'super_admin', 'Ortak Sahip'), PROFIL(ALI, 'sales', 'Ali'), PROFIL(BORA, 'viewer', 'Bora'), PROFIL(MUSTERI, 'user', 'Müşteri Kişi')]
const EPOSTALAR = PROFILLER.map((p) => ({ id: p.id, email: `${String(p.full_name).split(' ')[0]?.toLowerCase()}@example.com`, phone: '+905550000000', full_name: p.full_name, role: p.role, created_at: p.created_at, updated_at: p.created_at }))
const SAHIP = { oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN }

type Dugum = ReactNode
async function coz(dugum: Dugum): Promise<Dugum> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: Dugum): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

let istekler: KayitliIstek[] = []
async function ac(opts: { lang?: string; s?: string; profiller?: unknown[]; epostalar?: unknown } = {}) {
  istekler = []
  istemciFabrikasi.mockResolvedValue(sahteIstemci({ user_profiles: opts.profiller ?? PROFILLER, [EPOSTA_RPC]: (opts.epostalar ?? EPOSTALAR) as never }, istekler))
  const searchParams = Promise.resolve(opts.s === undefined ? {} : { s: opts.s })
  render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang: opts.lang ?? 'tr' }), searchParams })))
}

beforeEach(() => {
  for (const f of [kapi, istemciFabrikasi, cagiran, yenile, itme, rolEylem, topluEylem, csvEylem, excelEylem, indir]) f.mockReset()
  kapi.mockResolvedValue(undefined)
  cagiran.mockResolvedValue(SAHIP)
})
afterEach(() => cleanup())

const T = kullaniciMetniDilden('tr')
const kart = (id: string) => document.querySelector(`[data-kullanici="${id}"]`) as HTMLElement
const kartlar = () => [...document.querySelectorAll('[data-kullanici]')].map((e) => e.getAttribute('data-kullanici'))

describe('kapı ve yetki', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(KullanicilarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ lang: 'de' })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each([['admin'], ['moderator'], ['warehouse'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yalnız-firma-sahibi iletisi, HİÇBİR veri sorgusu atılmaz', async (rol) => {
    cagiran.mockResolvedValue({ ...SAHIP, oturumRolu: rol })
    await ac()
    expect(screen.getByRole('alert').textContent).toBe(T['sy.ku-yalniz-sahip'])
    expect(istekler).toHaveLength(0)
    expect(kartlar()).toEqual([])
  })

  it('firma sahibi ama kiracı belirteçte yok: yetkisiz der, sorgu atılmaz', async () => {
    cagiran.mockResolvedValue({ ...SAHIP, kiraciId: null })
    await ac()
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
    expect(istekler).toHaveLength(0)
  })

  it('profil okunamazsa "okunamadı"; boş liste gibi görünmez', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({ user_profiles: { kod: 'XX000' } }))
    render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })))
    expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({}))
    const el = await KullanicilarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(suspenseBul(el)?.props.fallback).toBeTruthy()
    render(el)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T['ku.kullanicilar'])
  })
})

describe('liste', () => {
  it('personel görünür; müşteri (user) satırı görünmez; e-posta ve telefon: yalnız e-posta', async () => {
    await ac()
    expect(kartlar().sort()).toEqual([ALI, BEN, BORA, ORTAK].sort())
    expect(within(kart(ALI)).getByText('ali@example.com')).toBeTruthy()
    expect(document.body.textContent).not.toContain('5550000000')
    expect(document.body.textContent).not.toContain('Müşteri Kişi')
  })

  it('süzgeç sekmeleri: Hepsi + altı personel rolü, müşteri sekmesi yok, sayaçlar doğru', async () => {
    await ac()
    const sekmeler = screen.getAllByRole('tab').map((r) => r.textContent ?? '')
    expect(sekmeler).toHaveLength(7)
    expect(sekmeler[0]).toBe('Hepsi · 4')
    expect(sekmeler.join('|')).toContain('Firma sahibi · 2')
    expect(sekmeler.join('|')).toContain('Satış · 1')
    expect(sekmeler.join('|')).not.toMatch(/Müşteri|Site müşterisi/)
  })

  it('?s=sales yalnız satış rolündekileri gösterir; tanınmayan değer Hepsi', async () => {
    await ac({ s: 'sales' })
    expect(kartlar()).toEqual([ALI])
    cleanup()
    await ac({ s: 'user' })
    expect(kartlar()).toHaveLength(4)
  })

  it('kendi satırı "(siz)", rol formu YOK ve seçilemez; firma sahibi satırı da seçilemez ve formsuz', async () => {
    await ac()
    expect(kart(BEN).textContent).toContain(`(${T['ku.ben']})`)
    for (const id of [BEN, ORTAK]) {
      expect((within(kart(id)).getByRole('checkbox') as HTMLInputElement).disabled).toBe(true)
      expect(within(kart(id)).queryByRole('combobox')).toBeNull()
      expect(within(kart(id)).queryByRole('button', { name: T['sy.rol-kaydet'] })).toBeNull()
    }
  })

  it('değiştirilebilir satırda rol formu var; seçenekler yalnız atanabilir roller (firma sahibi ve müşteri yok)', async () => {
    await ac()
    const secici = within(kart(ALI)).getByRole('combobox') as HTMLSelectElement
    expect([...secici.options].map((o) => o.value).filter((d) => d !== '')).toEqual(['admin', 'moderator', 'warehouse', 'sales', 'viewer'])
  })

  it('e-postalar okunamazsa liste gelir, uyarı çıkar ve CSV düğmesi kapalıdır', async () => {
    await ac({ epostalar: { kod: 'P0001' } })
    expect(screen.getByText(T['sy.ku-eposta-yok'])).toBeTruthy()
    expect((screen.getByRole('button', { name: T['kh.csv'] }) as HTMLButtonElement).disabled).toBe(true)
    expect(kartlar()).toHaveLength(4)
  })

  it('200 sınırı aşılırsa kesildi notu çıkar', async () => {
    const cok = Array.from({ length: 201 }, (_, i) => PROFIL(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'sales', `K${i}`))
    await ac({ profiller: cok, epostalar: [] })
    expect(screen.getByText(T['sy.ku-kesildi'].replace('{n}', '200'))).toBeTruthy()
  })

  it('İngilizce sözlükle çizilir', async () => {
    await ac({ lang: 'en' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(kullaniciMetniDilden('en')['ku.kullanicilar'])
  })
})

describe('tek rol değiştirme', () => {
  it('seçilen rol sunucu eylemine (kimlik, rol) gider; başarıda ileti ve liste tazelenir', async () => {
    rolEylem.mockResolvedValue({ ok: true })
    await ac()
    const k = kart(ALI)
    fireEvent.change(within(k).getByRole('combobox'), { target: { value: 'admin' } })
    fireEvent.click(within(k).getByRole('button', { name: T['sy.rol-kaydet'] }))
    await waitFor(() => expect(rolEylem).toHaveBeenCalledWith(ALI, 'admin'))
    await waitFor(() => expect(within(k).getByRole('status').textContent).toBe(T['sy.uye-rol-kaydedildi']))
    expect(yenile).toHaveBeenCalled()
  })

  it('hata kodu metne çevrilir; seçim korunur; ham ileti yok', async () => {
    rolEylem.mockResolvedValue({ ok: false, hata: { kod: 'son-sahip' } })
    await ac()
    const k = kart(ALI)
    fireEvent.change(within(k).getByRole('combobox'), { target: { value: 'viewer' } })
    fireEvent.click(within(k).getByRole('button', { name: T['sy.rol-kaydet'] }))
    await waitFor(() => expect(within(k).getByRole('alert').textContent).toBe(T['sy.uye-hata-son-sahip']))
    expect((within(k).getByRole('combobox') as HTMLSelectElement).value).toBe('viewer')
  })

  it('eylem fırlatırsa bağlantı hatası gösterilir', async () => {
    rolEylem.mockRejectedValue(new Error('x'))
    await ac()
    const k = kart(ALI)
    fireEvent.change(within(k).getByRole('combobox'), { target: { value: 'viewer' } })
    fireEvent.click(within(k).getByRole('button', { name: T['sy.rol-kaydet'] }))
    await waitFor(() => expect(within(k).getByRole('alert').textContent).toBe(T['sy.hata-ag']))
  })
})

describe('toplu rol', () => {
  const sec = (id: string) => fireEvent.click(within(kart(id)).getByRole('checkbox'))

  it('seçim yokken toplu çubuk yok; "hepsini seç" yalnız değiştirilebilirleri seçer', async () => {
    await ac()
    expect(document.querySelector('[data-toplu]')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: T['sy.ku-tumunu-sec'] }))
    expect(document.querySelector('[data-toplu]')?.textContent).toContain(T['ds.secim-n'].replace('{n}', '2'))
    expect((within(kart(BEN)).getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
  })

  it('seçim 50 sınırını aşınca sınır metni görünür, "Rolü uygula" kapanır; sınıra inince açılır', async () => {
    const uyeler = Array.from({ length: 51 }, (_, i) => PROFIL(`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`, 'viewer', `Kisi${i}`))
    const profiller = [PROFIL(BEN, 'super_admin', 'Firma Sahibi'), ...uyeler]
    const epostalar = profiller.map((p) => ({ id: p.id, email: `${String(p.full_name).split(' ')[0]?.toLowerCase()}@example.com`, phone: null, full_name: p.full_name, role: p.role, created_at: p.created_at, updated_at: p.created_at }))
    await ac({ profiller, epostalar })
    fireEvent.click(screen.getByRole('checkbox', { name: T['sy.ku-tumunu-sec'] }))
    const metin = T['sy.ku-toplu-sinir'].replace('{n}', '50')
    expect(screen.getByText(metin)).toBeTruthy()
    expect((screen.getByRole('button', { name: T['sy.ku-toplu-uygula'] }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(kart(String(uyeler[0]?.id))).getByRole('checkbox'))
    expect(screen.queryByText(metin)).toBeNull()
    expect((screen.getByRole('button', { name: T['sy.ku-toplu-uygula'] }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('onay penceresinden sonra seçilenler SIRAYLA eylemine gider; özet ve başarısızlar adıyla listelenir; başarılılar seçimden çıkar', async () => {
    topluEylem.mockResolvedValue({ ok: true, basarili: 1, basarisiz: 1, hatalar: [{ id: BORA, kod: 'yetkisiz' }] })
    await ac()
    sec(ALI)
    sec(BORA)
    fireEvent.change(screen.getByRole('combobox', { name: T['sy.ku-toplu-rol'] }), { target: { value: 'admin' } })
    fireEvent.click(screen.getByRole('button', { name: T['sy.ku-toplu-uygula'] }))
    expect(topluEylem).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(topluEylem).toHaveBeenCalledWith([ALI, BORA], 'admin'))
    await waitFor(() => expect(screen.getByText(T['sy.ku-toplu-ozet'].replace('{n}', '1').replace('{m}', '1'))).toBeTruthy())
    const hata = document.querySelector(`[data-hata-kimlik="${BORA}"]`)
    expect(hata?.textContent).toBe(`Bora: ${T['sy.hata-yetkisiz']}`)
    expect((within(kart(ALI)).getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect((within(kart(BORA)).getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    expect(yenile).toHaveBeenCalled()
  })

  it('kapı reddi (ok:false) pencerede hata olarak görünür; özet yok', async () => {
    topluEylem.mockResolvedValue({ ok: false, hata: { kod: 'yetkisiz' } })
    await ac()
    sec(ALI)
    fireEvent.click(screen.getByRole('button', { name: T['sy.ku-toplu-uygula'] }))
    fireEvent.click(screen.getByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(screen.getAllByText(T['sy.hata-yetkisiz']).length).toBeGreaterThan(0))
    expect(screen.queryByText(/başarılı/)).toBeNull()
  })

  it('seçimi temizle çubuğu kapatır', async () => {
    await ac()
    sec(ALI)
    fireEvent.click(screen.getByRole('button', { name: T['t.secimi-temizle'] }))
    expect(document.querySelector('[data-toplu]')).toBeNull()
  })
})

describe('özet kartı (STS-135)', () => {
  const ozetDegerleri = (): Record<string, string> => {
    const kap = document.querySelector('[data-kullanici-ozet]') as HTMLElement
    return Object.fromEntries([...kap.querySelectorAll('.vh-pano-o')].map((o) => [o.firstChild?.textContent?.replace(/:\s*$/, '') ?? '', o.querySelector('strong')?.textContent ?? '']))
  }

  it('Etkin kullanıcı gerçek sayıdır (okunan tüm personel; süzgeçten bağımsız); öteki üçü "Henüz açık değil", uydurma sayı yok', async () => {
    await ac({ s: 'sales' })
    expect(ozetDegerleri()).toEqual({
      [T['ku.oz-etkin']]: '4',
      [T['ku.oz-rol']]: T['pu.henuz-acik-degil'],
      [T['ku.oz-davet']]: T['pu.henuz-acik-degil'],
      [T['ku.oz-maliyet']]: T['pu.henuz-acik-degil'],
    })
  })

  it('200 sınırı aşılırsa etkin sayısı "200+" (kesik sayı tam sayı gibi sunulmaz)', async () => {
    const cok = Array.from({ length: 201 }, (_, i) => PROFIL(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'sales', `K${i}`))
    await ac({ profiller: cok, epostalar: [] })
    expect(ozetDegerleri()[T['ku.oz-etkin']]).toBe('200+')
  })

  it('İngilizce etiketlerle çizilir', async () => {
    await ac({ lang: 'en' })
    const E = kullaniciMetniDilden('en')
    expect(Object.keys(ozetDegerleri())).toEqual([E['ku.oz-etkin'], E['ku.oz-rol'], E['ku.oz-davet'], E['ku.oz-maliyet']])
    expect(E['ku.oz-etkin']).not.toBe(T['ku.oz-etkin'])
  })

  it('yetkisiz oturumda özet de yok (veri sorgusu atılmaz)', async () => {
    cagiran.mockResolvedValue({ ...SAHIP, oturumRolu: 'sales' })
    await ac()
    expect(document.querySelector('[data-kullanici-ozet]')).toBeNull()
  })
})

describe('süzgeç sonucu yok (STS-135)', () => {
  it('kayıt var ama süzgeç hepsini eledi: ayrı "süzgece uyan yok" metni ve Süzgeci temizle; genel boş metin YOK', async () => {
    await ac({ s: 'warehouse' })
    expect(kartlar()).toEqual([])
    const beklenen = T['bl.bos-suzgec'].replace('{b}', T['ku.kullanicilar'].toLocaleLowerCase('tr'))
    expect(screen.getByText(beklenen)).toBeTruthy()
    expect(screen.queryByText(T['sy.ku-bos'])).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T['bl.suzgec-temizle'] }))
    expect(itme).toHaveBeenCalledWith('/tr/panel/kullanicilar?s=hepsi')
  })

  it('İngilizce metin', async () => {
    await ac({ lang: 'en', s: 'warehouse' })
    const E = kullaniciMetniDilden('en')
    expect(screen.getByText(E['bl.bos-suzgec'].replace('{b}', E['ku.kullanicilar'].toLocaleLowerCase('en')))).toBeTruthy()
  })

  it('kayıt hiç yoksa süzgeç metni değil genel boş hâl çizilir (süzgeçle karışmaz)', async () => {
    await ac({ profiller: [], epostalar: [] })
    expect(screen.getByText(T['sy.ku-bos'])).toBeTruthy()
    expect(screen.queryByText(/Süzgece uyan/)).toBeNull()
    expect(screen.queryByRole('button', { name: T['bl.suzgec-temizle'] })).toBeNull()
  })
})

describe('Excel (STS-135)', () => {
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const ICERIK = Buffer.from('PK-ornek-icerik').toString('base64')

  it('başarıda .xlsx baytları (base64 çözülmüş) doğru türle indirilir ve satır sayısı yazılır; CSV eylemi çağrılmaz', async () => {
    excelEylem.mockResolvedValue({ ok: true, dosyaAdi: 'kullanicilar.xlsx', icerik: ICERIK, satir: 4, kesildi: false })
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['liste.excel'] }))
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    const [ad, bayt, tur] = indir.mock.calls[0] as [string, Uint8Array, string]
    expect(ad).toBe('kullanicilar.xlsx')
    expect(tur).toBe(XLSX)
    expect(new TextDecoder().decode(bayt)).toBe('PK-ornek-icerik')
    expect(excelEylem).toHaveBeenCalledWith('tr')
    expect(csvEylem).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText(T['sy.ku-csv-indi'].replace('{n}', '4'))).toBeTruthy())
  })

  it('iz yazılamadıysa Excel DOSYASI İNDİRİLMEZ ve uyarı çıkar', async () => {
    excelEylem.mockResolvedValue({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['liste.excel'] }))
    await waitFor(() => expect(screen.getByText(T['sy.ku-csv-hata-iz'])).toBeTruthy())
    expect(indir).not.toHaveBeenCalled()
  })

  it('eylem fırlatırsa dosya yok ve genel hata', async () => {
    excelEylem.mockRejectedValue(new Error('x'))
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['liste.excel'] }))
    await waitFor(() => expect(screen.getByText(T['sy.ku-csv-hata'])).toBeTruthy())
    expect(indir).not.toHaveBeenCalled()
  })

  it('e-postalar okunamazsa Excel düğmesi de kapalıdır', async () => {
    await ac({ epostalar: { kod: 'P0001' } })
    expect((screen.getByRole('button', { name: T['liste.excel'] }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('CSV', () => {
  it('başarıda dosya indirilir (ad, içerik, tür) ve satır sayısı yazılır', async () => {
    csvEylem.mockResolvedValue({ ok: true, dosyaAdi: 'kullanicilar.csv', icerik: 'ICERIK', satir: 4, kesildi: false })
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['kh.csv'] }))
    await waitFor(() => expect(indir).toHaveBeenCalledWith('kullanicilar.csv', 'ICERIK', 'text/csv;charset=utf-8'))
    expect(csvEylem).toHaveBeenCalledWith('tr')
    await waitFor(() => expect(screen.getByText(T['sy.ku-csv-indi'].replace('{n}', '4'))).toBeTruthy())
  })

  it('kesilmiş dosya açık uyarıyla bildirilir', async () => {
    csvEylem.mockResolvedValue({ ok: true, dosyaAdi: 'kullanicilar.csv', icerik: 'X', satir: 200, kesildi: true })
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['kh.csv'] }))
    await waitFor(() => expect(screen.getByText(new RegExp(T['sy.ku-csv-kesildi'].replace('{n}', '200')))).toBeTruthy())
  })

  it('iz yazılamadıysa dosya İNDİRİLMEZ ve uyarı çıkar', async () => {
    csvEylem.mockResolvedValue({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['kh.csv'] }))
    await waitFor(() => expect(screen.getByText(T['sy.ku-csv-hata-iz'])).toBeTruthy())
    expect(indir).not.toHaveBeenCalled()
  })

  it('eylem fırlatırsa dosya yok ve genel hata', async () => {
    csvEylem.mockRejectedValue(new Error('x'))
    await ac()
    fireEvent.click(screen.getByRole('button', { name: T['kh.csv'] }))
    await waitFor(() => expect(screen.getByText(T['sy.ku-csv-hata'])).toBeTruthy())
    expect(indir).not.toHaveBeenCalled()
  })
})
