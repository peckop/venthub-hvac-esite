import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import { TEKLIF_FORMU_ANAHTARLARI } from '@/lib/teklif/form/anahtarlar'
import { TASLAK_ANAHTARI, TASLAK_OTURUM_ANAHTARI } from '@/lib/teklif/form/taslak-deposu'
import { KVKK_AYDINLATMA_SURUMU, PAZARLAMA_IZNI_METIN_SURUMU, TALEP_UCU, type TalepIstemcisi } from '@/lib/teklif/misafir-talep'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { TeklifFormu, type TeklifFormuGirdisi } from './teklif-formu'

/**
 * STS-79 (plan PR-D): teklif iste formunun gönderimi `satis-talep-guest` ucuna bağlanır. Uç sahte istemciyle (`istemciUret`) sınanır;
 * liste deposu, taslak, çizim ve sözlük GERÇEKTİR. Kapalıyken HİÇ ağ çağrısı yoktur (istemci bile kurulmaz).
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.setConfig({ testTimeout: 30_000 })

type Yanit = { data: unknown; error: unknown }

function metinKur(): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk('tr')
  const metin: Record<string, string> = {}
  for (const anahtar of TEKLIF_FORMU_ANAHTARLARI) metin[anahtar] = s[anahtar] ?? ''
  for (const anahtar of Object.keys(s)) if (anahtar.startsWith('teklifIste.')) metin[anahtar] = s[anahtar] ?? ''
  return metin
}

function girdi(ek: Partial<TeklifFormuGirdisi> = {}): TeklifFormuGirdisi {
  return {
    dil: 'TR',
    metin: metinKur(),
    adresler: { urunler: '/tr/urunler', secici: '/tr/hesapla', kvkk: '/tr/kvkk', anasayfa: '/tr', hesapOlustur: '/tr/auth/register' },
    yolSimgeleri: { a: null, b: null },
    gonderimAcik: true,
    ...ek,
  }
}

/** Geçerli bir A talebi: listede bir ürün, ad + e-posta + telefon oturumdan, şehir taslaktan. KVKK kutusu işaretlenmedi. */
function gecerliTalebiHazirla(): void {
  window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: null }]))
  window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { sehir: 'Ankara' } }))
  window.sessionStorage.setItem(TASLAK_OTURUM_ANAHTARI, JSON.stringify({ ad: 'Ayşe Yılmaz', eposta: 'ayse@firma.com.tr', tel: '0532 111 22 33' }))
}

function istemci(yanit: () => Promise<Yanit>) {
  const invoke = vi.fn<TalepIstemcisi['functions']['invoke']>(async () => yanit())
  const sahte: TalepIstemcisi = { functions: { invoke } }
  const uret = vi.fn(() => sahte)
  return { invoke, uret }
}

async function ciz(g: TeklifFormuGirdisi) {
  const sonuc = render(
    <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' }}>
      <TeklifFormu {...g} />
    </TeklifKabugu>,
  )
  await act(async () => {})
  await act(async () => {})
  return sonuc
}

const kvkkKutusu = () => screen.getByRole('checkbox', { name: /KVKK|aydınlatma/i })
const gonderDugmesi = () => screen.getByRole('button', { name: /Teklif talebini gönder|Gönderiliyor/ })

async function gonderBas() {
  fireEvent.click(kvkkKutusu())
  fireEvent.click(gonderDugmesi())
  await act(async () => {})
}

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  gecerliTalebiHazirla()
})
afterEach(() => cleanup())

describe('gönderim kapıyken (TALEP_GONDERIMI_ACIK=false)', () => {
  it('geçerli talepte hata-kapali metni çıkar, istemci KURULMAZ ve uç çağrılmaz', async () => {
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ gonderimAcik: false, istemciUret: uret }))
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(uret).not.toHaveBeenCalled()
    expect(screen.getByText(/Gönderim henüz açık değil/)).toBeTruthy()
    expect(screen.queryByText('Talebiniz alındı.')).toBeNull()
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).not.toBeNull()
    expect(window.localStorage.getItem('vh-liste')).not.toBeNull()
  })

  it('bozuk kip değeri de kapalı sayılır', async () => {
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    const g = girdi({ istemciUret: uret })
    Reflect.set(g, 'gonderimAcik', 'true')
    await ciz(g)
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(uret).not.toHaveBeenCalled()
  })
})

describe('gönderim açıkken', () => {
  it('başarı: tek istek, doğru gövde; "alındı" ekranı uç referansıyla; taslak ve liste temizlenir, özet kalır', async () => {
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(invoke).toHaveBeenCalledTimes(1)
    const [ad, secenek] = invoke.mock.calls[0] ?? []
    expect(ad).toBe(TALEP_UCU)
    expect(secenek?.body).toMatchObject({
      tur: 'teklif',
      yol: 'a',
      iletisim: { ad: 'Ayşe Yılmaz', eposta: 'ayse@firma.com.tr', telefon: '0532 111 22 33' },
      il: 'Ankara',
      urunler: [{ sku: 'VRT-1', adet: 2 }],
      kvkkOnay: true,
      kvkkAydinlatmaSurumu: KVKK_AYDINLATMA_SURUMU,
      website: '',
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı.' })).toBeTruthy()
    expect(screen.getByText('A1B2C3D4')).toBeTruthy()
    expect(screen.getByText('Teklif ayse@firma.com.tr adresine gönderilir.')).toBeTruthy()
    expect(screen.getByText('Kanal Fanı')).toBeTruthy()
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).toBeNull()
    expect(window.sessionStorage.getItem(TASLAK_OTURUM_ANAHTARI)).toBeNull()
    expect(JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]')).toEqual([])
  })

  it('art arda üç tık: ikinci istek uçuştayken kurulmaz, düğme kilitli ve "Gönderiliyor…" yazar', async () => {
    let bitir: (y: Yanit) => void = () => {}
    const { invoke, uret } = istemci(() => new Promise<Yanit>((coz) => (bitir = coz)))
    await ciz(girdi({ istemciUret: uret }))
    fireEvent.click(kvkkKutusu())
    fireEvent.click(gonderDugmesi())
    fireEvent.click(gonderDugmesi())
    fireEvent.click(gonderDugmesi())
    await act(async () => {})
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(uret).toHaveBeenCalledTimes(1)
    const dugme = screen.getByRole('button', { name: 'Gönderiliyor…' })
    expect((dugme as HTMLButtonElement).disabled).toBe(true)
    await act(async () => bitir({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    expect(screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı.' })).toBeTruthy()
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it('409 mükerrer (açık kodla): "alındı" ekranı DEĞİL; bilgi metni, form, taslak ve liste yerinde', async () => {
    const hata = { name: 'FunctionsHttpError', context: { status: 409, json: async () => ({ error: 'ayni_talep_yeni_gonderildi' }) } }
    const { invoke, uret } = istemci(async () => ({ data: null, error: hata }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { level: 1, name: 'Talebiniz alındı.' })).toBeNull()
    expect(screen.getByText(/Aynı talep az önce gönderilmiş görünüyor/)).toBeTruthy()
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).not.toBeNull()
    expect(JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]')).toHaveLength(1)
    expect((gonderDugmesi() as HTMLButtonElement).disabled).toBe(false)
  })

  it('kodsuz 409 genel hatadır ("zaten alındı" değil)', async () => {
    const hata = { name: 'FunctionsHttpError', context: { status: 409, json: async () => ({}) } }
    const { uret } = istemci(async () => ({ data: null, error: hata }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(screen.getByText(/Talebiniz gönderilemedi/)).toBeTruthy()
    expect(screen.queryByText(/Aynı talep az önce gönderilmiş görünüyor/)).toBeNull()
  })

  it('uçuş sırasında: e-posta anlık kopyadan yazılır; sonradan eklenen ürün silinmez, gönderilen silinir', async () => {
    let bitir: (y: Yanit) => void = () => {}
    const { uret } = istemci(() => new Promise<Yanit>((coz) => (bitir = coz)))
    await ciz(girdi({ istemciUret: uret }))
    fireEvent.click(kvkkKutusu())
    fireEvent.click(gonderDugmesi())
    await act(async () => {})
    fireEvent.change(screen.getByLabelText(/E-posta/), { target: { value: 'baska@firma.com.tr' } })
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: null }, { sku: 'YENI-9', adet: 1, ad_tr: 'Sonradan', ad_en: null }]))
    window.dispatchEvent(new StorageEvent('storage', { key: 'vh-liste' }))
    await act(async () => bitir({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    expect(screen.getByText('Teklif ayse@firma.com.tr adresine gönderilir.')).toBeTruthy()
    const kalan = (JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as Array<{ sku: string }>).map((k) => k.sku)
    expect(kalan).toEqual(['YENI-9'])
  })

  it('gönderim sürerken proje değişir: silme GÖNDERİLEN projenin hücresine uygulanır, öbür projenin aynı kodlu kalemi kalır', async () => {
    window.localStorage.setItem('vh-projeler', JSON.stringify([{ id: 'p1', ad: 'Proje 1' }]))
    window.localStorage.setItem('vh-liste:p1', JSON.stringify([{ sku: 'VRT-1', adet: 7, ad_tr: 'Kanal Fanı', ad_en: null }]))
    let bitir: (y: Yanit) => void = () => {}
    const { uret } = istemci(() => new Promise<Yanit>((coz) => (bitir = coz)))
    await ciz(girdi({ istemciUret: uret }))
    fireEvent.click(kvkkKutusu())
    fireEvent.click(gonderDugmesi())
    await act(async () => {})
    // Uçuştayken kullanıcı projeyi değiştirir (genel liste -> p1).
    window.localStorage.setItem('vh-proje-aktif', 'p1')
    window.dispatchEvent(new StorageEvent('storage', { key: 'vh-proje-aktif' }))
    await act(async () => bitir({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    expect(screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı.' })).toBeTruthy()
    expect(JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]')).toEqual([])
    expect(JSON.parse(window.localStorage.getItem('vh-liste:p1') ?? '[]')).toEqual([{ sku: 'VRT-1', adet: 7, ad_tr: 'Kanal Fanı', ad_en: null }])
  })

  it('300 karakterden uzun kalem notu (taslaktan yüklenmiş): talep gitmez, ürün kodunu söyleyen metin çıkar, ürün ekleri bölümü açılır, not kırpılmaz', async () => {
    const uzun = 'n'.repeat(301)
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { sehir: 'Ankara', satirNotlari: { 'VRT-1': uzun } } }))
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(screen.getByText('VRT-1 ürününün notu 300 karakterden uzun; kısaltıp yeniden gönderin.')).toBeTruthy()
    const alan = screen.getByDisplayValue(uzun)
    expect((alan as HTMLTextAreaElement | HTMLInputElement).value).toHaveLength(301)
  })

  it('proje adı 200 karakterden uzun (taslaktan yüklenmiş): talep gitmez, alan adını söyleyen metin çıkar, ek bilgiler açılır', async () => {
    window.localStorage.setItem('vh-liste', '[]')
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { sehir: 'Ankara', yol: 'b', uygulama: 'Atölye havalandırması', projeAd: 'p'.repeat(201), sektor: ['konut'], prj: 'var' } }))
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(screen.getByText('Proje adı 200 karakterden uzun; kısaltıp yeniden gönderin.')).toBeTruthy()
    expect(screen.getByDisplayValue('p'.repeat(201))).toBeTruthy()
  })

  it('999 üstü adet: görünür not (role=status), talep gitmez; düşürülünce gider', async () => {
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 5000, ad_tr: 'Kanal Fanı', ad_en: null }]))
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    expect(screen.getAllByRole('status').some((e) => /999/.test(e.textContent ?? ''))).toBe(true)
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(screen.getAllByText(/adedi 999/).length).toBeGreaterThan(0)
    expect(JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]')[0].adet).toBe(5000)
  })

  it('SKU biçimi uca uymayan kalem gönderilmez ve görünür söylenir; öteki kalemler gider', async () => {
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: null }, { sku: 'ESKI.7', adet: 1, ad_tr: 'Nokta', ad_en: null }]))
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    expect(screen.getAllByRole('status').some((e) => /ESKI\.7/.test(e.textContent ?? ''))).toBe(true)
    await gonderBas()
    expect(invoke.mock.calls[0]?.[1].body.urunler).toEqual([{ sku: 'VRT-1', adet: 2 }])
    expect(JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]').map((k: { sku: string }) => k.sku)).toEqual(['ESKI.7'])
  })

  it('ticari ileti izni kutusu: görünür, etiketli, varsayılan işaretsiz, zorunlu değil, axe temiz', async () => {
    const { container } = await ciz(girdi())
    const kutu = screen.getByRole('checkbox', { name: /haberdar olmak/ })
    expect(kutu).toBeTruthy()
    expect((kutu as HTMLInputElement).checked).toBe(false)
    expect(kutu.getAttribute('aria-required')).toBeNull()
    expect((await axe(container, { rules: { 'heading-order': { enabled: false } } })).violations).toEqual([])
  })

  it('izin işaretliyse gövdede pazarlamaIzni true ve metin sürümü; işaretsizse false ve sürüm anahtarı yok; izin taslağa yazılmaz', async () => {
    const acik = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: acik.uret }))
    fireEvent.click(screen.getByRole('checkbox', { name: /haberdar olmak/ }))
    await act(async () => {})
    expect(window.localStorage.getItem(TASLAK_ANAHTARI) ?? '').not.toMatch(/izin|pazarlama/i)
    await gonderBas()
    expect(acik.invoke.mock.calls[0]?.[1].body).toMatchObject({ pazarlamaIzni: true, pazarlamaIzniMetinSurumu: PAZARLAMA_IZNI_METIN_SURUMU, pazarlamaIzniDil: 'tr' })
    cleanup()
    window.localStorage.clear()
    gecerliTalebiHazirla()
    const kapali = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: kapali.uret }))
    await gonderBas()
    const govde = kapali.invoke.mock.calls[0]?.[1].body ?? {}
    expect(govde).toMatchObject({ pazarlamaIzni: false })
    expect(govde).not.toHaveProperty('pazarlamaIzniMetinSurumu')
    expect(govde).not.toHaveProperty('pazarlamaIzniDil')
  })

  it('İngilizce sayfada izin işaretliyse gövdede pazarlamaIzniDil "en" gider', async () => {
    const acik = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ dil: 'EN', istemciUret: acik.uret }))
    fireEvent.click(screen.getByRole('checkbox', { name: /haberdar olmak/ }))
    await gonderBas()
    expect(acik.invoke.mock.calls[0]?.[1].body).toMatchObject({ pazarlamaIzni: true, pazarlamaIzniMetinSurumu: PAZARLAMA_IZNI_METIN_SURUMU, pazarlamaIzniDil: 'en' })
  })

  it('izin işaretli olsa da gönderim kapalıyken ağa çıkılmaz ve istemci kurulmaz', async () => {
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ gonderimAcik: false, istemciUret: uret }))
    fireEvent.click(screen.getByRole('checkbox', { name: /haberdar olmak/ }))
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(uret).not.toHaveBeenCalled()
  })

  it('seçilen dosya için "gönderilmez" notu görünür', async () => {
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { yol: 'b', uygulama: 'Otel mutfağı', sektor: ['otel'], prj: 'var', sehir: 'Ankara' } }))
    window.localStorage.removeItem('vh-liste')
    const { container } = await ciz(girdi())
    const dosya = container.querySelector<HTMLInputElement>('input[type="file"]')
    if (dosya === null) throw new Error('dosya alanı yok')
    fireEvent.change(dosya, { target: { files: [new File(['x'], 'plan.pdf', { type: 'application/pdf' })] } })
    await act(async () => {})
    expect(screen.getAllByRole('status').some((e) => /Dosya yükleme henüz açık değil/.test(e.textContent ?? ''))).toBe(true)
  })

  it('A yolunda görünmeyen B alanları (ihtiyaç, teknik) taslaktaki eski değerle bile gitmez', async () => {
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { sehir: 'Ankara', uygulama: 'Eski B metni', teknik: 'evet', debi: '9' } }))
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    const govde = invoke.mock.calls[0]?.[1].body ?? {}
    expect(govde).not.toHaveProperty('ihtiyac')
    expect(govde).not.toHaveProperty('teknik')
  })

  it('bal alanı "Baştan başla" ile sıfırlanır', async () => {
    const { uret } = istemci(async () => ({ data: null, error: null }))
    const { container } = await ciz(girdi({ istemciUret: uret }))
    const alan = container.querySelector<HTMLInputElement>('input[name="vh-bal-q7"]')
    if (alan === null) throw new Error('bal alanı yok')
    fireEvent.change(alan, { target: { value: 'spam' } })
    expect(alan.value).toBe('spam')
    fireEvent.click(screen.getByRole('button', { name: 'Baştan başla' }))
    fireEvent.click(screen.getByRole('button', { name: /Evet/ }))
    await act(async () => {})
    expect(container.querySelector<HTMLInputElement>('input[name="vh-bal-q7"]')?.value).toBe('')
  })

  it('ağ hatası: ağ metni, form ve taslak yerinde, düğme yeniden açılır ve ikinci deneme gider', async () => {
    const { invoke, uret } = istemci(async () => ({ data: null, error: { name: 'FunctionsFetchError', context: {} } }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(screen.getByText(/Bağlantı kurulamadı/)).toBeTruthy()
    expect(screen.queryByText('Talebiniz alındı.')).toBeNull()
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).not.toBeNull()
    expect(JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]')).toHaveLength(1)
    expect((gonderDugmesi() as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(gonderDugmesi())
    await act(async () => {})
    expect(invoke).toHaveBeenCalledTimes(2)
  })

  it('sunucu reddi ağ hatasından AYRI metin verir (hız sınırı)', async () => {
    const hata = { name: 'FunctionsHttpError', context: { status: 429, json: async () => ({ error: 'cok_fazla_istek' }) } }
    const { uret } = istemci(async () => ({ data: null, error: hata }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(screen.getByText(/Çok fazla deneme/)).toBeTruthy()
    expect(screen.queryByText(/Bağlantı kurulamadı/)).toBeNull()
  })

  it('istemci kurulamazsa (ortam eksik) genel hata gösterilir, form çökmez', async () => {
    const uret = vi.fn((): TalepIstemcisi => {
      throw new Error('ortam yok')
    })
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(screen.getByText(/Talebiniz gönderilemedi/)).toBeTruthy()
    expect((gonderDugmesi() as HTMLButtonElement).disabled).toBe(false)
  })

  it('eksik alan varken uç çağrılmaz (istemci doğrulaması önce)', async () => {
    window.sessionStorage.clear()
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    await ciz(girdi({ istemciUret: uret }))
    await gonderBas()
    expect(invoke).not.toHaveBeenCalled()
    expect(uret).not.toHaveBeenCalled()
    expect(screen.getByText('Eksik bilgi')).toBeTruthy()
  })

  it('boş Gönder: ad soyad ve e-postanın altında "{alan} alanını doldurun." satırı çıkar (TK-44, STS-85)', async () => {
    window.sessionStorage.clear()
    await ciz(girdi({ istemciUret: istemci(async () => ({ data: { ok: true }, error: null })).uret }))
    expect(screen.queryByText('Ad soyad alanını doldurun.')).toBeNull()
    await gonderBas()
    expect(screen.getByText('Ad soyad alanını doldurun.')).toBeTruthy()
    expect(screen.getByText('E-posta alanını doldurun.')).toBeTruthy()
  })
})

describe('bal tuzağı', () => {
  it('görünmez (aria-hidden, odak sırasında yok) ve boş gönderilir', async () => {
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    const { container } = await ciz(girdi({ istemciUret: uret }))
    const alan = container.querySelector<HTMLInputElement>('input[name="vh-bal-q7"]')
    expect(alan).not.toBeNull()
    expect(alan?.value).toBe('')
    expect(alan?.tabIndex).toBe(-1)
    expect(alan?.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(screen.queryByRole('textbox', { name: /website/i })).toBeNull()
    await gonderBas()
    expect(invoke.mock.calls[0]?.[1].body.website).toBe('')
  })

  it('bir otomat doldurursa değer aynen gider (uç sahte başarı döner)', async () => {
    const { invoke, uret } = istemci(async () => ({ data: { ok: true, referans: 'A1B2C3D4' }, error: null }))
    const { container } = await ciz(girdi({ istemciUret: uret }))
    const alan = container.querySelector<HTMLInputElement>('input[name="vh-bal-q7"]')
    if (alan === null) throw new Error('bal alanı yok')
    fireEvent.change(alan, { target: { value: 'http://spam' } })
    await gonderBas()
    expect(invoke.mock.calls[0]?.[1].body.website).toBe('http://spam')
  })

  it('axe: bal alanıyla birlikte 0 ihlal', async () => {
    const { uret } = istemci(async () => ({ data: null, error: null }))
    const { container } = await ciz(girdi({ istemciUret: uret }))
    // `heading-order` kapalı: kartlar prototipte h2 olmadan h3'tür (page.siklik.test.tsx ile aynı ayar); öteki kurallar açık.
    expect((await axe(container, { rules: { 'heading-order': { enabled: false } } })).violations).toEqual([])
  })
})
