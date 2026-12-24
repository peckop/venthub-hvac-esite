import { describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { BOS_FORM } from './form/form-durumu'
import {
  KVKK_AYDINLATMA_SURUMU,
  PAZARLAMA_IZNI_METIN_SURUMU,
  TALEP_EDGE_HATALARI,
  TALEP_HATA_ANAHTARLARI,
  TALEP_UCU,
  formdanTalepGirdisi,
  kalemleriAyir,
  panelTalepGirdisi,
  skuUygunMu,
  talepGonder,
  talepGovdesiKur,
  type TalepGirdisi,
  type TalepIstemcisi,
  type TalepKalemi,
} from './misafir-talep'

/** Sahte istemci: `invoke` çağrılarını sayar; dönen değeri test belirler. */
function istemci(yanit: { data: unknown; error: unknown } | (() => Promise<{ data: unknown; error: unknown }>)) {
  const invoke = vi.fn<TalepIstemcisi['functions']['invoke']>(async () => (typeof yanit === 'function' ? yanit() : yanit))
  const sahte: TalepIstemcisi = { functions: { invoke } }
  return { sahte, invoke }
}

/** `functions` yüzüne HİÇ dokunulmamasını ölçer: dokunan test patlar (kapalıyken ağ yok). */
function dokunulmazIstemci(): { sahte: TalepIstemcisi; dokunuldu: () => number } {
  let sayac = 0
  const sahte = new Proxy<TalepIstemcisi>({ functions: { invoke: () => Promise.resolve({ data: null, error: null }) } }, {
    get() {
      sayac += 1
      throw new Error('functions yuzune dokunuldu')
    },
  })
  return { sahte, dokunuldu: () => sayac }
}

const GIRDI: TalepGirdisi = {
  yol: 'a',
  iletisim: { ad: ' Ayşe Yılmaz ', eposta: 'ayse@firma.com.tr', telefon: '0532 111 22 33', firma: '', rol: null },
  donusKanallari: [],
  il: 'Ankara',
  sektorler: [],
  projeDurumu: null,
  zaman: null,
  projeAdi: '',
  not: '',
  muadil: null,
  montaj: null,
  siklik: null,
  ihtiyac: '',
  teknik: null,
  kalemler: [{ sku: 'ES-375', adet: 2 }],
  kvkkOnay: true,
}

/** Tipi bozuk KVKK değeri taşıyan girdi (çalışma anında gelebilecek değerler). */
function bozukKvkk(deger: unknown): TalepGirdisi {
  const girdi: TalepGirdisi = { ...GIRDI }
  Reflect.set(girdi, 'kvkkOnay', deger)
  return girdi
}

/** supabase-js `FunctionsHttpError` biçimi: ad + `context` (Response benzeri: status, json()). */
function httpHatasi(durum: number, govde: unknown) {
  return { name: 'FunctionsHttpError', context: { status: durum, json: async () => govde } }
}

describe('talepGonder: kapı (fail-closed)', () => {
  it.each<unknown>([false, 'true', 1, 0, null, undefined, {}, []])('kapı değeri %j KAPALI sayılır: ağa çıkılmaz, istemciye dokunulmaz', async (kip) => {
    const { sahte, dokunuldu } = dokunulmazIstemci()
    const sonuc = await talepGonder(sahte, kip as boolean, GIRDI)
    expect(sonuc).toEqual({ tur: 'kapali', sozlukAnahtari: 'teklifIste.hata-kapali' })
    expect(dokunuldu()).toBe(0)
  })

  it('yalnız boolean true ağa çıkar: tek invoke, uç adı ve gövde', async () => {
    const { sahte, invoke } = istemci({ data: { ok: true, referans: 'A1B2C3D4' }, error: null })
    const sonuc = await talepGonder(sahte, true, GIRDI)
    expect(sonuc).toEqual({ tur: 'tamam', referans: 'A1B2C3D4' })
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke.mock.calls[0]?.[0]).toBe(TALEP_UCU)
  })

  it('KVKK beyanı boolean true değilse ağa çıkılmaz', async () => {
    const { sahte, invoke } = istemci({ data: { ok: true, referans: 'A1B2C3D4' }, error: null })
    for (const deger of [false, 'true', 1, null, undefined]) {
      expect(await talepGonder(sahte, true, bozukKvkk(deger))).toMatchObject({ tur: 'hata', kod: 'kvkk_onay_gerekli' })
    }
    expect(invoke).not.toHaveBeenCalled()
  })

  it('A yolunda kalemsiz talep ağa çıkmaz', async () => {
    const { sahte, invoke } = istemci({ data: { ok: true, referans: 'A1B2C3D4' }, error: null })
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [] })).toMatchObject({ tur: 'hata', kod: 'urun_gerekli' })
    expect(invoke).not.toHaveBeenCalled()
  })
})

describe('talepGovdesiKur: tel biçimi', () => {
  it('asgari A talebi: yalnız dolu alanlar gider, anahtar adları uç ile aynı, honeypot boş', () => {
    expect(talepGovdesiKur(GIRDI)).toEqual({
      tur: 'hazir',
      govde: {
        tur: 'teklif',
        yol: 'a',
        iletisim: { ad: 'Ayşe Yılmaz', eposta: 'ayse@firma.com.tr', telefon: '0532 111 22 33' },
        il: 'Ankara',
        urunler: [{ sku: 'ES-375', adet: 2 }],
        kvkkOnay: true,
        kvkkAydinlatmaSurumu: KVKK_AYDINLATMA_SURUMU,
        pazarlamaIzni: false,
        website: '',
      },
    })
  })

  it('dolu B talebi: bütün alanlar uç anahtarlarıyla', () => {
    const sonuc = talepGovdesiKur({
      yol: 'b',
      iletisim: { ad: 'Ali', eposta: 'ali@x.com', telefon: '', firma: 'Acme', rol: 'mekanik-muteahhit' },
      donusKanallari: ['eposta', 'whatsapp'],
      il: 'İzmir',
      sektorler: ['otel', 'restoran'],
      projeDurumu: 'var',
      zaman: '3ay',
      projeAdi: 'Otel mutfağı',
      not: 'Not metni',
      muadil: 'evet',
      montaj: 'hayir',
      siklik: 'duzenli',
      ihtiyac: 'Mutfak egzozu',
      teknik: { debi: '4500', basinc: '', ses: 'normal' },
      kalemler: [],
      kvkkOnay: true,
      pazarlamaIzni: true,
      pazarlamaIzniDil: 'en',
      website: '',
    })
    expect(sonuc).toEqual({
      tur: 'hazir',
      govde: {
        tur: 'teklif',
        yol: 'b',
        iletisim: { ad: 'Ali', eposta: 'ali@x.com', firma: 'Acme', rol: 'mekanik-muteahhit' },
        donusKanallari: ['eposta', 'whatsapp'],
        il: 'İzmir',
        sektorler: ['otel', 'restoran'],
        projeDurumu: 'var',
        zaman: '3ay',
        projeAdi: 'Otel mutfağı',
        not: 'Not metni',
        muadil: 'evet',
        montaj: 'hayir',
        siklik: 'duzenli',
        ihtiyac: 'Mutfak egzozu',
        teknik: { debi: '4500', ses: 'normal' },
        kvkkOnay: true,
        kvkkAydinlatmaSurumu: KVKK_AYDINLATMA_SURUMU,
        pazarlamaIzni: true,
        pazarlamaIzniMetinSurumu: PAZARLAMA_IZNI_METIN_SURUMU,
        pazarlamaIzniDil: 'en',
        website: '',
      },
    })
  })

  it('kalem notu ve seçim bağlamı: bağlam yoksa anahtar hiç yok', () => {
    const baglamli: TalepKalemi = { sku: 'A-1', adet: 1, not: ' acil ' }
    Reflect.set(baglamli, 'secimBaglami', { yontem: 'debi' })
    const sonuc = talepGovdesiKur({ ...GIRDI, kalemler: [baglamli, { sku: 'B-2', adet: 3, not: '  ' }] })
    expect(sonuc.tur === 'hazir' && sonuc.govde.urunler).toEqual([
      { sku: 'A-1', adet: 1, not: 'acil', secimBaglami: { yontem: 'debi' } },
      { sku: 'B-2', adet: 3 },
    ])
  })

  it('honeypot değeri aynen taşınır (uç sahte başarı döner); verilmezse boş dize', () => {
    expect(talepGovdesiKur({ ...GIRDI, website: 'x' })).toMatchObject({ govde: { website: 'x' } })
    expect(talepGovdesiKur(GIRDI)).toMatchObject({ govde: { website: '' } })
  })

  it('aydınlatma sürümü uçtaki biçime uyar', () => {
    expect(KVKK_AYDINLATMA_SURUMU).toMatch(/^[A-Za-z0-9._-]{1,40}$/)
  })
})

describe('formdanTalepGirdisi ve panelTalepGirdisi', () => {
  it('form: B yolunda ihtiyaç ve teknik gider, satış dışı kipte sıklık düşer', () => {
    const girdi = formdanTalepGirdisi({
      form: { ...BOS_FORM, ad: 'Ali', eposta: 'ali@x.com', sehir: 'Ankara', yol: 'b', uygulama: 'Otel egzozu', teknik: 'evet', debi: '900', basinc: '120', ses: 'normal', siklik: 'tek' },
      yol: 'b',
      kalemler: [],
      kvkkOnay: true,
    })
    expect(girdi).toMatchObject({ yol: 'b', ihtiyac: 'Otel egzozu', siklik: null, teknik: { debi: '900', basinc: '120', ses: 'normal' }, kalemler: [] })
    expect(formdanTalepGirdisi({ form: { ...BOS_FORM, siklik: 'tek' }, yol: 'a', kalemler: [], kvkkOnay: true, satis: true }).siklik).toBe('tek')
  })

  it('ticari ileti izni: form işaretliyse true gider, işaretsiz ya da verilmemişse false; panel her zaman false', () => {
    const temel = { form: { ...BOS_FORM }, yol: 'a' as const, kalemler: [{ sku: 'A-1', adet: 1 }], kvkkOnay: true }
    expect(formdanTalepGirdisi({ ...temel, pazarlamaIzni: true }).pazarlamaIzni).toBe(true)
    expect(formdanTalepGirdisi({ ...temel, pazarlamaIzni: false }).pazarlamaIzni).toBe(false)
    expect(formdanTalepGirdisi(temel).pazarlamaIzni).toBe(false)
    const panel = panelTalepGirdisi({ ad: 'Ali', eposta: 'a@x.com', tel: '', sehir: '', projeAdi: '', not: '' }, [{ sku: 'A-1', adet: 1 }], true)
    expect(panel.pazarlamaIzni).toBe(false)
    expect(panel).not.toHaveProperty('pazarlamaIzniDil')
  })

  it('izin dili: yalnız izin true iken girdiye geçer; izin false ya da panel iken dil verilse bile gönderilmez', () => {
    const temel = { form: { ...BOS_FORM }, yol: 'a' as const, kalemler: [{ sku: 'A-1', adet: 1 }], kvkkOnay: true }
    expect(formdanTalepGirdisi({ ...temel, pazarlamaIzni: true, dil: 'en' })).toMatchObject({ pazarlamaIzni: true, pazarlamaIzniDil: 'en' })
    expect(formdanTalepGirdisi({ ...temel, pazarlamaIzni: true, dil: 'tr' })).toMatchObject({ pazarlamaIzniDil: 'tr' })
    expect(formdanTalepGirdisi({ ...temel, pazarlamaIzni: false, dil: 'en' })).not.toHaveProperty('pazarlamaIzniDil')
    expect(formdanTalepGirdisi({ ...temel, dil: 'en' })).not.toHaveProperty('pazarlamaIzniDil')
    const govde = talepGovdesiKur(formdanTalepGirdisi({ ...temel, pazarlamaIzni: false, dil: 'en' }))
    expect(govde.tur === 'hazir' && govde.govde).not.toHaveProperty('pazarlamaIzniDil')
    const acik = talepGovdesiKur(formdanTalepGirdisi({ ...temel, pazarlamaIzni: true, dil: 'en' }))
    expect(acik.tur === 'hazir' && acik.govde).toMatchObject({ pazarlamaIzni: true, pazarlamaIzniMetinSurumu: PAZARLAMA_IZNI_METIN_SURUMU, pazarlamaIzniDil: 'en' })
  })

  it('izin true ama dil yok ya da geçersiz: ağa çıkılmaz, pazarlama_izni_gecersiz (KALICI metin); izin false iken dil sorulmaz', () => {
    for (const dil of [undefined, 'de', '', 'TR', null, 1]) {
      const girdi: TalepGirdisi = { ...GIRDI, pazarlamaIzni: true }
      if (dil !== undefined) Reflect.set(girdi, 'pazarlamaIzniDil', dil)
      const sonuc = talepGovdesiKur(girdi)
      expect(sonuc, String(dil)).toEqual({ tur: 'hata', kod: 'pazarlama_izni_gecersiz', sozlukAnahtari: 'teklifIste.hata-kalici' })
    }
    expect(talepGovdesiKur({ ...GIRDI, pazarlamaIzni: false }).tur).toBe('hazir')
  })

  it('uç pazarlama_izni_gecersiz ile reddederse sonuç KALICI metinli hata olur', async () => {
    const { sahte, invoke } = istemci({ data: { error: 'pazarlama_izni_gecersiz' }, error: null })
    const sonuc = await talepGonder(sahte, true, { ...GIRDI, pazarlamaIzni: true, pazarlamaIzniDil: 'tr' })
    expect(sonuc).toEqual({ tur: 'hata', kod: 'pazarlama_izni_gecersiz', sozlukAnahtari: 'teklifIste.hata-kalici' })
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it('görünmeyen yola özgü alan gönderilmez: A yolunda ihtiyaç ve teknik, B yolunda muadil ve sıklık', () => {
    const eski = { ...BOS_FORM, uygulama: 'Eski taslak metni', teknik: 'evet' as const, debi: '9', basinc: '8', ses: 'normal' as const, muadil: 'evet' as const, siklik: 'tek' as const }
    const a = formdanTalepGirdisi({ form: eski, yol: 'a', kalemler: [{ sku: 'A-1', adet: 1 }], kvkkOnay: true, satis: true })
    expect(a.ihtiyac).toBe('')
    expect(a.teknik).toBeNull()
    expect(a.muadil).toBe('evet')
    const b = formdanTalepGirdisi({ form: eski, yol: 'b', kalemler: [], kvkkOnay: true, satis: true })
    expect(b.ihtiyac).toBe('Eski taslak metni')
    expect(b.teknik).toMatchObject({ debi: '9' })
    expect(b.muadil).toBeNull()
    expect(b.siklik).toBeNull()
  })

  it('panel: KVKK beyanı çağıranın verdiği değerdir (sabit true değil); false ağa çıkmaz', async () => {
    const bilgi = { ad: 'Ali', eposta: 'ali@x.com', tel: '', sehir: 'Bursa', projeAdi: '', not: '' }
    expect(panelTalepGirdisi(bilgi, [{ sku: 'A-1', adet: 1 }], false).kvkkOnay).toBe(false)
    const { sahte, invoke } = istemci({ data: { ok: true, referans: 'A1B2C3D4' }, error: null })
    expect(await talepGonder(sahte, true, panelTalepGirdisi(bilgi, [{ sku: 'A-1', adet: 1 }], false))).toMatchObject({ kod: 'kvkk_onay_gerekli' })
    expect(invoke).not.toHaveBeenCalled()
  })

  it('form: A yolunda liste kalemleri satır notlarıyla; teknik "hayır" ise gitmez', () => {
    const girdi = formdanTalepGirdisi({
      form: { ...BOS_FORM, teknik: 'hayir', debi: '5', satirNotlari: { 'ES-375': 'beyaz' } },
      yol: 'a',
      kalemler: [
        { sku: 'ES-375', adet: 2 },
        { sku: 'X-1', adet: 1 },
      ],
      kvkkOnay: true,
    })
    expect(girdi.teknik).toBeNull()
    expect(girdi.kalemler).toEqual([
      { sku: 'ES-375', adet: 2, not: 'beyaz' },
      { sku: 'X-1', adet: 1, not: null },
    ])
  })

  it('panel: bilgiler ve liste A yolu talebine çevrilir', () => {
    const girdi = panelTalepGirdisi({ ad: 'Ali', eposta: 'ali@x.com', tel: '', sehir: 'Bursa', projeAdi: 'P1', not: '' }, [{ sku: 'A-1', adet: 4 }], true)
    expect(talepGovdesiKur(girdi)).toEqual({
      tur: 'hazir',
      govde: {
        tur: 'teklif',
        yol: 'a',
        iletisim: { ad: 'Ali', eposta: 'ali@x.com' },
        il: 'Bursa',
        projeAdi: 'P1',
        urunler: [{ sku: 'A-1', adet: 4 }],
        kvkkOnay: true,
        kvkkAydinlatmaSurumu: KVKK_AYDINLATMA_SURUMU,
        pazarlamaIzni: false,
        website: '',
      },
    })
  })
})

describe('talepGonder: cevap ve hata sınıflaması', () => {
  it('2xx ama referans yok ya da bozuk: başarı SAYILMAZ', async () => {
    for (const data of [{ ok: true }, { ok: true, referans: '' }, { ok: true, referans: 'kisa' }, { ok: true, referans: 'a1b2c3d4' }, { ok: false, referans: 'A1B2C3D4' }, null, 'ok']) {
      const { sahte } = istemci({ data, error: null })
      expect(await talepGonder(sahte, true, GIRDI)).toMatchObject({ tur: 'hata', kod: 'bilinmiyor' })
    }
  })

  it('2xx gövdede taşınan red kodu hataya, mükerrer kodu "zaten alındı"ya çevrilir', async () => {
    expect(await talepGonder(istemci({ data: { error: 'iletisim_eksik' }, error: null }).sahte, true, GIRDI)).toMatchObject({ tur: 'hata', kod: 'iletisim_eksik', sozlukAnahtari: 'teklifIste.hata-iletisim' })
    expect(await talepGonder(istemci({ data: { error: 'ayni_talep_yeni_gonderildi' }, error: null }).sahte, true, GIRDI)).toEqual({ tur: 'zaten-alindi' })
  })

  it('ağ hatası (FunctionsFetchError ve fırlatma) sunucu reddinden AYRI: ag_hatasi', async () => {
    const a = await talepGonder(istemci({ data: null, error: { name: 'FunctionsFetchError', context: {} } }).sahte, true, GIRDI)
    expect(a).toEqual({ tur: 'hata', kod: 'ag_hatasi', sozlukAnahtari: 'teklifIste.hata-ag' })
    const b = await talepGonder(istemci(() => Promise.reject(new Error('ag'))).sahte, true, GIRDI)
    expect(b).toMatchObject({ tur: 'hata', kod: 'ag_hatasi' })
  })

  it('sunucu reddi: gövdedeki kod sözlük anahtarına iner', async () => {
    const sonuc = await talepGonder(istemci({ data: null, error: httpHatasi(400, { error: 'eposta_gecersiz' }) }).sahte, true, GIRDI)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'eposta_gecersiz', sozlukAnahtari: 'teklifIste.hata-iletisim' })
    const hiz = await talepGonder(istemci({ data: null, error: httpHatasi(429, { error: 'cok_fazla_istek' }) }).sahte, true, GIRDI)
    expect(hiz).toEqual({ tur: 'hata', kod: 'cok_fazla_istek', sozlukAnahtari: 'teklifIste.hata-cok-istek' })
    const kayit = await talepGonder(istemci({ data: null, error: httpHatasi(500, { error: 'talep_yazilamadi' }) }).sahte, true, GIRDI)
    expect(kayit).toMatchObject({ kod: 'talep_yazilamadi', sozlukAnahtari: 'teklifIste.hata-genel' })
  })

  it('409: "zaten alındı" YALNIZ gövdede açık ayni_talep_yeni_gonderildi kodu varsa; kodsuz, tanınmayan ya da okunamayan 409 genel hata', async () => {
    expect(await talepGonder(istemci({ data: null, error: httpHatasi(409, { error: 'ayni_talep_yeni_gonderildi' }) }).sahte, true, GIRDI)).toEqual({ tur: 'zaten-alindi' })
    const okunamaz = { name: 'FunctionsHttpError', context: { status: 409, json: () => Promise.reject(new Error('x')) } }
    for (const hata of [okunamaz, httpHatasi(409, {}), httpHatasi(409, { error: 'uydurma' }), httpHatasi(409, null), { name: 'FunctionsHttpError', context: { status: 409 } }]) {
      expect(await talepGonder(istemci({ data: null, error: hata }).sahte, true, GIRDI)).toMatchObject({ tur: 'hata', kod: 'bilinmiyor', sozlukAnahtari: 'teklifIste.hata-genel' })
    }
  })

  it('kalıcı retler "birkaç dakika sonra" demez; geçici sunucu hataları der; liste ve adet ayrı metin', async () => {
    const anahtar = async (kod: string, durum = 400) => {
      const sonuc = await talepGonder(istemci({ data: null, error: httpHatasi(durum, { error: kod }) }).sahte, true, GIRDI)
      return sonuc.tur === 'hata' ? sonuc.sozlukAnahtari : sonuc.tur
    }
    expect(await anahtar('yol_gecersiz')).toBe('teklifIste.hata-kalici')
    expect(await anahtar('urun_sku_gecersiz')).toBe('teklifIste.hata-kalici')
    expect(await anahtar('tablo_yok', 503)).toBe('teklifIste.hata-kalici')
    expect(await anahtar('katalog_okunamadi', 503)).toBe('teklifIste.hata-genel')
    expect(await anahtar('talep_yazilamadi', 500)).toBe('teklifIste.hata-genel')
    expect(await anahtar('urunler_cok_buyuk')).toBe('teklifIste.hata-liste-buyuk')
    expect(await anahtar('urun_adet_gecersiz')).toBe('teklifIste.hata-adet-fazla')
    const genel = sozluk('tr')['teklifIste.hata-genel']
    const kalici = sozluk('tr')['teklifIste.hata-kalici']
    expect(genel).toContain('birkaç dakika')
    expect(kalici).not.toContain('birkaç dakika')
  })

  it('uç sınırları ağa çıkmadan söylenir: 51 kalem, 999 üstü adet, 300 karakter üstü kalem notu, uyumsuz SKU', async () => {
    const { sahte, invoke } = istemci({ data: { ok: true, referans: 'A1B2C3D4' }, error: null })
    const elli = Array.from({ length: 50 }, (_, i) => ({ sku: `K-${i}`, adet: 1 }))
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [...elli, { sku: 'K-50', adet: 1 }] })).toMatchObject({ kod: 'urunler_cok_buyuk', sozlukAnahtari: 'teklifIste.hata-liste-buyuk' })
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [{ sku: 'A-1', adet: 1000 }] })).toMatchObject({ kod: 'urun_adet_gecersiz', sozlukAnahtari: 'teklifIste.hata-adet-fazla' })
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [{ sku: 'A-1', adet: 1.5 }] })).toMatchObject({ kod: 'urun_adet_gecersiz' })
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [{ sku: 'A-1', adet: 1, not: 'x'.repeat(301) }] })).toMatchObject({ kod: 'urun_not_gecersiz' })
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [{ sku: 'A.1', adet: 1 }] })).toMatchObject({ kod: 'urun_sku_gecersiz' })
    expect(invoke).not.toHaveBeenCalled()
    // Sınırın kendisi geçer: 50 kalem, adet 999, 300 karakterlik not.
    const sinirda = await talepGonder(sahte, true, { ...GIRDI, kalemler: [...elli.slice(0, 49), { sku: 'A-1', adet: 999, not: 'x'.repeat(300) }] })
    expect(sinirda).toMatchObject({ tur: 'tamam' })
  })

  it('alan sınırı hataları alanı söyler: kalem notu ürün kodunu taşır, proje adı 200, proje notu ve ihtiyaç 4000; sınırın kendisi geçer', async () => {
    const { sahte, invoke } = istemci({ data: { ok: true, referans: 'A1B2C3D4' }, error: null })
    expect(await talepGonder(sahte, true, { ...GIRDI, kalemler: [{ sku: 'A-1', adet: 1, not: 'x'.repeat(301) }] })).toMatchObject({
      kod: 'urun_not_gecersiz',
      sozlukAnahtari: 'teklifIste.hata-not-uzun',
      ayrinti: { sku: 'A-1' },
    })
    expect(await talepGonder(sahte, true, { ...GIRDI, projeAdi: 'p'.repeat(201) })).toMatchObject({ kod: 'proje_adi_gecersiz', sozlukAnahtari: 'teklifIste.hata-proje-adi-uzun' })
    expect(await talepGonder(sahte, true, { ...GIRDI, not: 'n'.repeat(4001) })).toMatchObject({ kod: 'not_gecersiz', sozlukAnahtari: 'teklifIste.hata-proje-notu-uzun' })
    expect(await talepGonder(sahte, true, { ...GIRDI, ihtiyac: 'i'.repeat(4001) })).toMatchObject({ kod: 'ihtiyac_gecersiz', sozlukAnahtari: 'teklifIste.hata-ihtiyac-uzun' })
    expect(invoke).not.toHaveBeenCalled()
    const sinirda = await talepGonder(sahte, true, { ...GIRDI, projeAdi: 'p'.repeat(200), not: 'n'.repeat(4000), ihtiyac: 'i'.repeat(4000) })
    expect(sinirda).toMatchObject({ tur: 'tamam' })
    // Uçtan gelen kalem notu reddi ürün kodunu bilmez: metin ürün kodsuz kalmasın diye genel kalıcı metne düşer.
    const ucReddi = await talepGonder(istemci({ data: null, error: httpHatasi(400, { error: 'urun_not_gecersiz' }) }).sahte, true, GIRDI)
    expect(ucReddi).toMatchObject({ tur: 'hata', kod: 'urun_not_gecersiz', sozlukAnahtari: 'teklifIste.hata-kalici' })
  })

  it('satirNotlari düz nesne: __proto__ ve constructor adlı SKU kalem notu sızdırmaz, notu olmayan kalem null gider', () => {
    const f = { ...BOS_FORM, satirNotlari: { 'A-1': 'not bir' } }
    const girdi = formdanTalepGirdisi({
      form: f,
      yol: 'a',
      kalemler: [{ sku: 'A-1', adet: 1 }, { sku: '__proto__', adet: 1 }, { sku: 'constructor', adet: 1 }],
      kvkkOnay: true,
    })
    expect(girdi.kalemler.map((k) => k.not)).toEqual(['not bir', null, null])
    const govde = talepGovdesiKur({ ...girdi, kalemler: girdi.kalemler.filter((k) => k.sku === 'A-1') })
    expect(govde).toMatchObject({ tur: 'hazir', govde: { urunler: [{ sku: 'A-1', adet: 1, not: 'not bir' }] } })
  })

  it('kalemleriAyir: SKU biçimi uca uymayanları ayırır (küçük harf uyar, nokta ve alt çizgi uymaz); skuUygunMu uç kuralı', () => {
    expect(skuUygunMu('vrt-16153')).toBe(true)
    expect(skuUygunMu('VRT.1')).toBe(false)
    expect(skuUygunMu('A_B')).toBe(false)
    expect(skuUygunMu('')).toBe(false)
    expect(skuUygunMu('A'.repeat(65))).toBe(false)
    expect(kalemleriAyir([{ sku: 'A-1' }, { sku: 'B.2' }, { sku: 'c_3' }, { sku: 'd4' }])).toEqual({ uygun: [{ sku: 'A-1' }, { sku: 'd4' }], atilan: ['B.2', 'c_3'] })
  })

  it('gövde okunamaz ya da tanınmaz kod: duruma, o da yoksa bilinmiyor (ham kod sızmaz)', async () => {
    expect(await talepGonder(istemci({ data: null, error: httpHatasi(429, { error: 'uydurma_kod' }) }).sahte, true, GIRDI)).toMatchObject({ kod: 'cok_fazla_istek' })
    expect(await talepGonder(istemci({ data: null, error: httpHatasi(500, { error: 'uydurma_kod' }) }).sahte, true, GIRDI)).toMatchObject({ kod: 'bilinmiyor', sozlukAnahtari: 'teklifIste.hata-genel' })
    expect(await talepGonder(istemci({ data: null, error: { name: 'FunctionsHttpError' } }).sahte, true, GIRDI)).toMatchObject({ kod: 'bilinmiyor' })
    expect(await talepGonder(istemci({ data: null, error: new Error('bir sey') }).sahte, true, GIRDI)).toMatchObject({ kod: 'bilinmiyor' })
    expect(await talepGonder(istemci({ data: null, error: 'metin' }).sahte, true, GIRDI)).toMatchObject({ kod: 'bilinmiyor' })
  })

  it('hata nesnesinin message ve details alanları HİÇ okunmaz', async () => {
    const okundu: string[] = []
    const hata = { ...httpHatasi(400, { error: 'ad_gecersiz', message: 'Ayse Yilmaz', details: 'ayse@firma.com.tr' }), message: 'Ayse Yilmaz', details: 'ayse@firma.com.tr' }
    const izlenen = new Proxy(hata, {
      get(hedef, anahtar, alici) {
        if (anahtar === 'message' || anahtar === 'details') okundu.push(String(anahtar))
        return Reflect.get(hedef, anahtar, alici) as unknown
      },
    })
    const sonuc = await talepGonder(istemci({ data: null, error: izlenen }).sahte, true, GIRDI)
    expect(sonuc).toMatchObject({ kod: 'ad_gecersiz' })
    expect(okundu).toEqual([])
    expect(JSON.stringify(sonuc)).not.toContain('ayse')
  })
})

describe('sözlük anahtarları', () => {
  it('her hata kodunun anahtarı TR ve EN sözlüğünde var ve boş değil (yeni anahtar gerekmez)', () => {
    const tr: Readonly<Record<string, string>> = sozluk('tr')
    const en: Readonly<Record<string, string>> = sozluk('en')
    for (const anahtar of new Set([...Object.values(TALEP_HATA_ANAHTARLARI), 'teklifIste.hata-kapali', 'teklifIste.gonderiliyor'])) {
      expect(tr[anahtar], anahtar).toBeTruthy()
      expect(en[anahtar], anahtar).toBeTruthy()
    }
  })

  it('uç kodlarının tamamı eşlenir (mükerrer hariç)', () => {
    const eslenen = Object.keys(TALEP_HATA_ANAHTARLARI).filter((k) => k !== 'ag_hatasi' && k !== 'bilinmiyor')
    expect(eslenen.sort()).toEqual(TALEP_EDGE_HATALARI.filter((k) => k !== 'ayni_talep_yeni_gonderildi').sort())
  })
})
