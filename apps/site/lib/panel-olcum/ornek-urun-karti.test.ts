import { describe, expect, it } from 'vitest'
import { teknikAlanlariOku } from '@/lib/panel/teknik-alanlar/okuma'
import { kartGorselleriniOku } from '@/lib/panel/urunler/kart-gorsel'
import { kartIliskileriniOku } from '@/lib/panel/urunler/kart-iliski'
import { komsulariOku } from '@/lib/panel/urunler/kart-komsu'
import { urunKartiniOku } from '@/lib/panel/urunler/kart-okuma'
import { turIlkUcAlan } from '@/lib/panel/urunler/kart-sozluk'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { OLCUM_KIRACI_ID, PANEL_OLCUM_VERISI } from './ornek-veri'
import { ORNEK_KART_SKULARI, prototipOlcumEki, urunKartiBosVerisi, urunKartiOlcumVerisi } from './ornek-urun-karti'
import { sahtePanelIstemcisi } from './sahte-istemci'

/**
 * Ürün kartı ölçüm verisi (URN-404): kartın GERÇEK okuma katmanları (`lib/panel/urunler/kart-*.ts`) sahte istemciyle, ağ olmadan çalışır; her okuma "tamam" döner ve
 * örnek veri kartı doldurur. Beklenen değerler `ornek-veri.ts` ve `ornek-urun-karti.ts` satırlarından elle yazılmıştır (okuma sonucundan türetilmez).
 */
const istemci = () => sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
const kartIstemcisi = () => sahtePanelIstemcisi(urunKartiOlcumVerisi(PANEL_OLCUM_VERISI))
const DOLU = ORNEK_KART_SKULARI.dolu
const MERKEZI = ORNEK_KART_SKULARI.merkezi

describe('kart okuma RPC\'si (katalog_panel_model_oku) ve liste çözümlemesi', () => {
  it('elle eklenen örnek ürün: kimlik, adlar, tür, seri, marka, kaynak ve teknik değerleri okunur', async () => {
    const okuma = await urunKartiniOku(istemci(), OLCUM_KIRACI_ID, DOLU)
    expect(okuma.durum).toBe('tamam')
    if (okuma.durum !== 'tamam') return
    const k = okuma.kart
    expect({ id: k.id, sku: k.sku, kaynak: k.kaynak, durum: k.durum, kdv: k.kdvOrani, teklif: k.teklifModu }).toEqual({ id: 'md-2', sku: 'ORNEK-A1-125', kaynak: 'panel', durum: 'yayinda', kdv: 20, teklif: false })
    expect({ tr: k.adTr, en: k.adEn, seri: k.seriAd, marka: k.markaAd }).toEqual({ tr: 'Örnek Kanal Fanı 125', en: 'Example Duct Fan 125', seri: 'Örnek Seri A1', marka: 'Örnek Marka Bir' })
    expect({ tur: k.turAdTr, turEn: k.turAdEn }).toEqual({ tur: 'Örnek Kanal Fanları', turEn: 'Example Duct Fans' })
    expect(k.kisaAciklamaTr).toBe('Kanal tipi montaja uygun, düşük gürültülü örnek fan.')
    expect(k.maddeler).toEqual({ bicim: 'dizi', maddeler: ['Düşük gürültülü çalışma', 'Kanal tipi montaj'] })
    expect(k.teknik.map((t) => t.anahtar)).toEqual(['max_delivery_m3h', 'max_static_pressure_pa', 'diameter_mm', 'ip_rating']) // kayıttaki sıra korunur; görünür sıra özellik sözlüğü sira'sındandır
  })

  it('merkezi katalog ürünü kaynak unopim okunur; kısa açıklaması ve maddesi yoktur', async () => {
    const okuma = await urunKartiniOku(istemci(), OLCUM_KIRACI_ID, MERKEZI)
    expect(okuma.durum).toBe('tamam')
    if (okuma.durum !== 'tamam') return
    expect(okuma.kart.kaynak).toBe('unopim')
    expect(okuma.kart.adEn).toBe('Example Duct Fan 100')
    expect(okuma.kart.maddeler).toEqual({ bicim: 'yok' })
    expect(okuma.kart.kisaAciklamaEn).toBeNull()
  })

  it('olmayan SKU "yok"tur (404 ölçümü); kiracısız çağrı yetkisiz', async () => {
    expect(await urunKartiniOku(istemci(), OLCUM_KIRACI_ID, 'ORNEK-YOK-1')).toEqual({ durum: 'yok' })
    expect(await urunKartiniOku(istemci(), null, DOLU)).toEqual({ durum: 'yetkisiz' })
  })

  it('model okuma RPC\'si bilinmeyen kimlik için null döner (satır yok); kayıtlı kimlik için satır döner', async () => {
    const yok = await istemci().rpc('katalog_panel_model_oku', { p_tenant: OLCUM_KIRACI_ID, p_id: 'md-yok' })
    expect(yok.error).toBeNull()
    expect(yok.data).toBeNull()
    const dolu = await istemci().rpc('katalog_panel_model_oku', { p_tenant: OLCUM_KIRACI_ID, p_id: 'md-2' })
    expect(dolu.error).toBeNull()
    expect(dolu.data).not.toBeNull()
  })

  it('tür adı yalnız kartın SKU çözümlemesine eklenir: Ürünler listesi çağrısı satırları DEĞİŞMEZ', async () => {
    const liste = await istemci().rpc('katalog_panel_model_liste', { p_tenant: OLCUM_KIRACI_ID, p_ara: 'ORNEK-', p_sirala: 'ad', p_yon: 'asc', p_sayfa: 1, p_boyut: 200 })
    const satirlar = (liste.data as { satirlar: Record<string, unknown>[] }).satirlar
    expect(satirlar.length).toBe(6) // ortak listede "ORNEK-" ile başlayan altı örnek (md-1..md-6); prototip satırları ayrıca durur ve zaten tür adı taşır
    for (const s of satirlar) expect(Object.keys(s), String(s.sku)).not.toContain('tur_ad_tr')
  })
})

describe('kartın yardımcı okumaları örnek veriyle "tamam" döner', () => {
  it('ilişkiler: iki giden ilişki, tür sırası (aksesuar, alternatif); ilişkisiz ürün "bos"', async () => {
    const o = await kartIliskileriniOku(kartIstemcisi(), OLCUM_KIRACI_ID, 'md-2')
    expect(o.durum).toBe('tamam')
    if (o.durum !== 'tamam') return
    expect(o.satirlar.map((s) => [s.tur, s.kod, s.adTr])).toEqual([
      ['aksesuar', 'ORNEK-A2-160', 'Örnek Kanal Fanı 160'],
      ['alternatif', 'ORNEK-A1-100', 'Örnek Kanal Fanı 100'],
    ])
    expect(await kartIliskileriniOku(kartIstemcisi(), OLCUM_KIRACI_ID, 'md-6')).toEqual({ durum: 'bos' })
  })

  it('fotoğraflar: dolu ürün iki görsel (https medya adresi, alt metin); süzgeç modele göredir', async () => {
    const g = await kartGorselleriniOku(istemci(), OLCUM_KIRACI_ID, 'md-2')
    expect(g.durum).toBe('tamam')
    if (g.durum !== 'tamam') return
    expect(g.gorseller.map((x) => x.adres)).toEqual(['https://medya.venthub.com.tr/katalog/ornek-g-3.jpg', 'https://medya.venthub.com.tr/katalog/ornek-g-4.jpg'])
    expect(g.gorseller[0]?.altTr).toBe('Örnek kanal fanı 125 ön görünüş')
    expect(g.gorseller[1]?.altTr).toBeNull()
  })

  it('komşular: SKU sırasında önceki ve sonraki okunur (lt/gt süzgeci); uçtaki ürünün o yönü "yok" (okunamadı DEĞİL)', async () => {
    const orta = await komsulariOku(istemci(), OLCUM_KIRACI_ID, DOLU, 'tr')
    expect(orta).toEqual({ onceki: { sku: 'ORNEK-A1-100', ad: 'Örnek Kanal Fanı 100' }, sonraki: { sku: 'ORNEK-A1-UZUN-315', ad: expect.stringContaining('Örnek Sessiz Çalışan') }, okunamadi: [], sayac: { sira: 2, toplam: 7 } })
    const bas = await komsulariOku(istemci(), OLCUM_KIRACI_ID, MERKEZI, 'en')
    expect(bas).toEqual({ onceki: null, sonraki: { sku: 'ORNEK-A1-125', ad: 'Example Duct Fan 125' }, okunamadi: [], sayac: { sira: 1, toplam: 7 } })
  })

  it('teknik sözlük okunur ve türün liste sütunları (UK-22 ölçütü) debi ve basınçtır', async () => {
    const t = await teknikAlanlariOku(istemci(), OLCUM_KIRACI_ID)
    expect(t.durum).toBe('tamam')
    if (t.durum !== 'tamam') return
    expect(turIlkUcAlan(t.veri, 'Örnek Kanal Fanları', 'Example Duct Fans')).toEqual(['debi', 'basinc'])
  })

  it('oturum: doğrulanmış belirteçten kiracı kimliği okunur', async () => {
    expect(await kiraciKimligiOku(istemci())).toBe(OLCUM_KIRACI_ID)
  })
})

describe('?bos=1: kayıt VAR, görsel ve ilişki YOK', () => {
  const bos = () => sahtePanelIstemcisi(urunKartiBosVerisi(PANEL_OLCUM_VERISI))

  it('kart ve komşular aynen okunur; görsel ve ilişki "bos" döner (okunamadı değil)', async () => {
    const okuma = await urunKartiniOku(bos(), OLCUM_KIRACI_ID, DOLU)
    expect(okuma.durum).toBe('tamam')
    expect(await kartGorselleriniOku(bos(), OLCUM_KIRACI_ID, 'md-2')).toEqual({ durum: 'bos' })
    expect(await kartIliskileriniOku(bos(), OLCUM_KIRACI_ID, 'md-2')).toEqual({ durum: 'bos' })
    expect((await komsulariOku(bos(), OLCUM_KIRACI_ID, DOLU, 'tr')).sonraki?.sku).toBe('ORNEK-A1-UZUN-315')
  })

  it('boş varyant bir kopyadır: örnek verinin görsel ve ilişki satırları yerinde kalır', () => {
    expect(PANEL_OLCUM_VERISI.tablolar.katalog_model_gorsel?.length).toBeGreaterThan(0)
    // Ortak örnek veri #3948'in yedi ilişkisini taşır (Ürünler ilişkileri ölçümü); kartın iki ilişkisi yalnız kart varyantına eklenir.
    expect(PANEL_OLCUM_VERISI.tablolar.katalog_model_iliski?.length).toBe(7)
    expect(urunKartiOlcumVerisi(PANEL_OLCUM_VERISI).tablolar.katalog_model_iliski?.length).toBe(9)
  })
})

describe('sahte istemci lt ve gt süzgeçleri', () => {
  it('metin ve sayı sıralanır; tür uyuşmazlığı satırı eler', async () => {
    const k = istemci()
    const sayiBuyuk = await k.from('katalog_marka').select('id, sira').gt('sira', 1).order('sira', { ascending: true })
    expect(sayiBuyuk.data).toEqual([{ id: 'm-2', sira: 2 }, { id: 'm-3', sira: 3 }])
    const metinKucuk = await k.from('katalog_marka').select('id').lt('ad', 'Örnek Marka B').order('id', { ascending: true })
    expect(metinKucuk.data).toEqual([{ id: 'm-1' }])
    const turFarkli = await k.from('katalog_marka').select('id').gt('ad', 5)
    expect(turFarkli.data).toEqual([])
    const turFarkli2 = await k.from('katalog_marka').select('id').lt('sira', 'z')
    expect(turFarkli2.data).toEqual([])
  })
})

describe('prototip ürünü AVE-13034 (urunKartiOlcumVerisi)', () => {
  const AVE = ORNEK_KART_SKULARI.prototip

  it('prototiple aynı ad, seri, marka ve teknik değerler okunur', async () => {
    const okuma = await urunKartiniOku(kartIstemcisi(), OLCUM_KIRACI_ID, AVE)
    expect(okuma.durum).toBe('tamam')
    if (okuma.durum !== 'tamam') return
    const k = okuma.kart
    expect({ sku: k.sku, tr: k.adTr, en: k.adEn, marka: k.markaAd, kaynak: k.kaynak }).toEqual({ sku: 'AVE-13034', tr: '12 kW Elektrikli Isıtıcı', en: '12 kW Electric Duct Heater', marka: 'AVenS', kaynak: 'unopim' })
    expect(k.teknik.map((t) => t.anahtar).sort()).toEqual(['compatible_model', 'frequency_hz', 'heating_power_w', 'nominal_delivery_m3h', 'phase', 'voltage_v'])
  })

  it('ortak ölçüm verisi DEĞİŞMEZ: AVE yalnız kart varyantında vardır, ORNEK-A1-100 önceki komşusu yok kalır', async () => {
    const ortak = await urunKartiniOku(istemci(), OLCUM_KIRACI_ID, AVE)
    expect(ortak.durum).not.toBe('tamam')
    const bas = await komsulariOku(kartIstemcisi(), OLCUM_KIRACI_ID, MERKEZI, 'tr')
    expect(bas.onceki).toBeNull()
    const ave = await komsulariOku(kartIstemcisi(), OLCUM_KIRACI_ID, AVE, 'tr')
    expect(ave.sonraki?.sku).toBe(MERKEZI)
    // AVE-13034 `katalog_model` tablosunda yoktur (örnek veri): sayaç tablodaki satırlardan hesaplanır, prototipin "1 / 1306"sı değildir.
    expect(ave.sayac).toEqual({ sira: 1, toplam: 8 })
  })
})

describe('prototipOlcumEki: yalnız prototip ürünü için ölçüm ek verisi', () => {
  const metin = { 'pk.tip-mamul': 'Mamul', 'pk.fat-pol-teslim': 'Teslim edilen miktar', 'pk.b-adet': 'adet', 'pk.lj-mensei-ipucu': 'Ör. Türkiye' }

  it('AVE-13034 (büyük/küçük harf duyarsız): stok 0/0/0/boş, teklif 0, bağlantı 0, iki eksik; alan değerleri prototipteki gibi', () => {
    for (const sku of ['AVE-13034', 'ave-13034']) {
      const ek = prototipOlcumEki(sku, metin)
      expect(ek?.stok).toEqual({ stok: 0, yolda: 0, ayrilmis: 0, sonAlis: null })
      expect(ek?.teklif).toEqual({ acik: 0, kazanilan: 0, toplam: 0 })
      expect(ek?.baglanti).toEqual({ agac: 0, tedarik: 0 })
      expect(ek?.eksik.map((e) => e.id)).toEqual(['tedarik', 'gtip'])
      expect(ek?.alanlar.tip?.deger).toBe('Mamul')
      expect(ek?.alanlar['fat-pol']?.deger).toBe('Teslim edilen miktar')
      expect(ek?.alanlar['lj-birim']?.deger).toBe('adet')
      expect(ek?.alanlar['lj-gtip']?.yerTutucu).toBe('8414.59')
      expect(ek?.alanlar.barkod?.yerTutucu).toBe('8690000000000')
    }
  })

  it('başka SKU için ek veri yoktur (undefined)', () => {
    for (const sku of ['ORNEK-A1-125', MERKEZI, 'AVE-13035', '']) expect(prototipOlcumEki(sku, metin)).toBeUndefined()
  })
})
