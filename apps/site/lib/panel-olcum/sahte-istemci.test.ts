import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { firmaAyariniOku } from '@/lib/panel/ayar/firma-okuma'
import { magazaAyariniOku, satisAcikMiOku } from '@/lib/panel/ayar/magaza-okuma'
import { sekmeleriOku, yazilariOku as rehberleriOku } from '@/lib/panel/katalog-icerigi/okuma'
import { istanbulGunu } from '@/lib/panel/fiyatlar/kur'
import { kurlariOku, listeleriOku, modelFiyatlariniOku } from '@/lib/panel/fiyatlar/okuma'
import { gorselleriOku } from '@/lib/panel/gorseller/okuma'
import { markalariOku } from '@/lib/panel/markalar/okuma'
import { seoSayfalariOku } from '@/lib/panel/site-seo/okuma'
import { teknikAlanlariOku } from '@/lib/panel/teknik-alanlar/okuma'
import type { UrunRpcParametreleri } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { urunleriOku } from '@/lib/panel/urunler/okuma'
import { serileriListele } from '@/lib/panel/urunler/seri-okuma'
import { modelSayilariOku } from '@/lib/panel/urunler/sayim'
import { yazilariOku } from '@/lib/panel/yazilar/okuma'
import { OLCUM_KIRACI_ID, PANEL_OLCUM_VERISI } from './ornek-veri'
import { sahtePanelIstemcisi } from './sahte-istemci'

const istemci = () => sahtePanelIstemcisi(PANEL_OLCUM_VERISI)

function kaynakDosyalari(klasor: string): string[] {
  return readdirSync(klasor, { withFileTypes: true }).flatMap((d) => {
    const yol = path.join(klasor, d.name)
    return d.isDirectory() ? kaynakDosyalari(yol) : /\.tsx?$/.test(d.name) ? [yol] : []
  })
}

describe('sahte panel istemcisi: zincir', () => {
  it('eq, in, ilike, or, order, range ve sayım gerçek PostgREST gibi çalışır', async () => {
    const db = istemci()
    const a = await db.from('katalog_aile').select('id, ad_tr', { count: 'exact' }).eq('tenant_id', OLCUM_KIRACI_ID).order('id', { ascending: false }).range(0, 1)
    expect(a.count).toBe(3)
    expect((a.data as Array<{ id: string }>).map((s) => s.id)).toEqual(['a-3', 'a-2'])
    const i = await db.from('katalog_marka').select('id').ilike('ad', '%marka b%')
    expect((i.data as unknown[]).length).toBe(1)
    const o = await db.from('katalog_aile').select('id').or('ad_tr.ilike."%seri a1%",marka_id.in.(m-2),id.is.null')
    expect((o.data as Array<{ id: string }>).map((s) => s.id).sort()).toEqual(['a-1', 'a-3'])
  })

  it('sayfa sınırını aşan aralık PGRST103 verir (ilk sayfa hariç)', async () => {
    const db = istemci()
    expect((await db.from('katalog_aile').select('id').range(10, 19)).error?.code).toBe('PGRST103')
    expect((await db.from('katalog_marka').select('id').range(0, 9)).error).toBeNull()
  })

  it('desteklenmeyen süzgeç sessizce yok sayılmaz, yazma reddedilir', async () => {
    const db = istemci()
    expect((await db.from('katalog_aile').select('id').or('ad_tr.cs.{x}')).error?.code).toBe('OLCUM_DESTEKLENMEYEN')
    const yazma = (db.from('katalog_aile') as unknown as { insert: (v: unknown) => PromiseLike<{ error: { code: string } | null }> }).insert({ ad_tr: 'x' })
    expect((await yazma).error?.code).toBe('OLCUM_SALT_OKUNUR')
  })

  it('rpc: kayıtlı yanıt olduğu gibi, kayıtsız ad görünür hata', async () => {
    const db = istemci()
    expect((await db.rpc('satis_kipi_oku')).data).toEqual({ acik: false, damga: '2026-12-20T09:00:00Z' })
    const kayitsiz = (db as unknown as { rpc: (ad: string) => PromiseLike<{ error: { code: string } | null }> }).rpc('olmayan_rpc')
    expect((await kayitsiz).error?.code).toBe('OLCUM_RPC_YOK')
  })

  it('rpc tablo yanıtı: .in süzgeci TAM satırda, .select kolonları en sonda uygulanır (telefon ve rol dışarıda kalır); zincir olmadan yanıt aynen döner', async () => {
    type Zincir = PromiseLike<{ data: unknown }> & { select: (k: string) => Zincir; in: (k: string, d: readonly unknown[]) => Zincir }
    // Tipli istemcide `admin_list_all_users` adı yok (üretim okuması da gevşek tipli çağırır): işlev ada göre alınır.
    const rpc: (ad: string) => Zincir = Reflect.get(istemci() as object, 'rpc')
    const tam = (await rpc('admin_list_all_users')).data
    expect(Array.isArray(tam) && tam.length > 0).toBe(true)
    expect(JSON.stringify(tam)).toContain('phone')
    const dar = (await rpc('admin_list_all_users').select('id, email').in('role', ['sales'])).data
    expect(Array.isArray(dar) ? dar : []).toEqual([{ id: '00000000-0000-4000-8000-000000000802', email: 'ornek.satis@venthub.test' }])
  })

  it('oturum: kimlik ve kiracı belirteçten gelir', async () => {
    expect(await kiraciKimligiOku(istemci() as never)).toBe(OLCUM_KIRACI_ID)
  })
})

describe('sahte panel istemcisi: gerçek okuma katmanlarıyla uyum', () => {
  it('Markalar, Teknik alanlar, Katalog içeriği, Yazılar okuması tamam döner', async () => {
    const db = istemci()
    expect((await markalariOku(db, OLCUM_KIRACI_ID)).durum).toBe('tamam')
    const teknik = await teknikAlanlariOku(db, OLCUM_KIRACI_ID)
    expect(teknik.durum === 'tamam' ? teknik.veri.ozellikler.length : -1).toBeGreaterThan(0) // kiracı süzgeci örnek satırları eler mi (URN-382)
    // URN-397: kiracı süzgeci örnek satırları elemiyor (boş liste "tamam" sayılırdı, bu yüzden uzunluk da ölçülür).
    const sekmeler = await sekmeleriOku(db, OLCUM_KIRACI_ID)
    expect(sekmeler.durum === 'tamam' ? sekmeler.sekmeler.length : -1).toBeGreaterThan(0)
    const rehberler = await rehberleriOku(db, OLCUM_KIRACI_ID)
    expect(rehberler.durum === 'tamam' ? rehberler.yazilar.length : -1).toBeGreaterThan(0)
    const yazilar = await yazilariOku(db, OLCUM_KIRACI_ID)
    expect(yazilar.durum === 'tamam' ? yazilar.yazilar.length : -1).toBeGreaterThan(0)
    expect(await sekmeleriOku(db, null)).toEqual({ durum: 'yetkisiz' })
    expect(await yazilariOku(db, null)).toEqual({ durum: 'yetkisiz' })
  })

  it('Görseller (katalog_model_gorsel + katalog_model) ve Arama motoru (seoSayfalariOku) okuması tamam döner ve boş değildir (URN-392)', async () => {
    const db = istemci()
    const gorsel = await gorselleriOku(db, OLCUM_KIRACI_ID)
    expect(gorsel.durum).toBe('tamam')
    if (gorsel.durum === 'tamam') {
      expect(gorsel.kayitlar.length).toBeGreaterThan(0)
      // Her görselin modeli örnek veride çözülür (bağ kurulamayan görsel "model yok" çizerdi).
      for (const k of gorsel.kayitlar) expect(gorsel.modeller.has(k.modelId), k.id).toBe(true)
    }
    const seo = await seoSayfalariOku(db, OLCUM_KIRACI_ID)
    expect(seo.durum).toBe('tamam')
    expect(seo.durum === 'tamam' ? seo.sayfalar.length : -1).toBeGreaterThan(0)
  })

  it('Ürün listesi RPC\'si argümanı uygular: arama, durum, seri süzgeci, fotoğrafsız, sıra ve sayfalama; fiyat, liste ve kur okumaları tamam döner', async () => {
    const db = istemci()
    const rpc = (ek: Partial<UrunRpcParametreleri>): UrunRpcParametreleri => ({
      p_sirala: 'ad',
      p_yon: 'asc',
      p_sayfa: 1,
      p_boyut: 25,
      p_ara: null,
      p_durum: null,
      p_kaynak: null,
      p_aile_id: null,
      p_fotosuz: null,
      p_teklif_modu: null,
      ...ek,
    })
    expect(await modelSayilariOku(db, OLCUM_KIRACI_ID)).toEqual({ toplam: 6, gizli: 1 })
    const hepsi = await urunleriOku(db, OLCUM_KIRACI_ID, rpc({}))
    expect(hepsi.durum === 'tamam' ? hepsi.sayfa.toplam : -1).toBe(20)
    const ara = await urunleriOku(db, OLCUM_KIRACI_ID, rpc({ p_ara: 'a1-1' }))
    expect(ara.durum === 'tamam' ? ara.sayfa.satirlar.map((s) => s.id).sort() : []).toEqual(['md-1', 'md-2'])
    const taslak = await urunleriOku(db, OLCUM_KIRACI_ID, rpc({ p_durum: 'taslak' }))
    expect(taslak.durum === 'tamam' ? taslak.sayfa.toplam : -1).toBe(2)
    const seri = await urunleriOku(db, OLCUM_KIRACI_ID, rpc({ p_aile_id: 'a-3' }))
    expect(seri.durum === 'tamam' ? seri.sayfa.toplam : -1).toBe(2)
    const fotosuz = await urunleriOku(db, OLCUM_KIRACI_ID, rpc({ p_fotosuz: true }))
    expect(fotosuz.durum === 'tamam' ? fotosuz.sayfa.satirlar.every((s) => s.gorselSayisi === 0) : false).toBe(true)
    const sayfa2 = await urunleriOku(db, OLCUM_KIRACI_ID, rpc({ p_boyut: 4, p_sayfa: 2 }))
    expect(sayfa2.durum === 'tamam' ? [sayfa2.sayfa.satirlar.length, sayfa2.sayfa.toplam] : []).toEqual([4, 20])
    const fiyat = await modelFiyatlariniOku(db, OLCUM_KIRACI_ID, ['md-1', 'md-3'])
    expect(fiyat.durum === 'tamam' ? fiyat.fiyatlar.length : -1).toBeGreaterThan(0)
    const listeler = await listeleriOku(db, OLCUM_KIRACI_ID)
    expect(listeler.durum === 'tamam' ? listeler.listeler.length : -1).toBeGreaterThan(0)
    const kur = await kurlariOku(db, OLCUM_KIRACI_ID, istanbulGunu(new Date()))
    expect(kur.durum === 'tamam' ? kur.kurlar.length : -1).toBe(2)
  })

  it('Seri listesi: arama ve sayfalama örnek veriyle çalışır', async () => {
    const db = istemci()
    const sonuc = await serileriListele(db, OLCUM_KIRACI_ID, { sayfa: 1, sayfaBoyu: 25, ara: 'örnek', durum: null, yon: 'asc', dil: 'tr' } as never)
    expect(sonuc.durum).toBe('tamam')
  })

  it('Firma ve Mağaza ayarı: kayıt var, satış kipi RPC ile okunur', async () => {
    const db = istemci()
    const firma = await firmaAyariniOku(db, OLCUM_KIRACI_ID)
    expect(firma.durum).toBe('tamam')
    const magaza = await magazaAyariniOku(db, OLCUM_KIRACI_ID)
    expect(magaza.durum).toBe('tamam')
    expect((await satisAcikMiOku(db)).durum).toBe('tamam')
  })

  it('üretim yolu sahte istemciyi, örnek veriyi ya da ölçüm istemcisini İÇE ALMAZ (üretimde sahte dal yok)', () => {
    const kok = path.resolve(__dirname, '../..')
    const dosyalar = ['app/[lang]/(panel)', 'app/[lang]/(vitrin)', 'lib/panel', 'lib/yetki', 'lib/supabase', 'components/panel'].flatMap((d) => kaynakDosyalari(path.join(kok, d)))
    expect(dosyalar.length).toBeGreaterThan(50)
    const ihlal = dosyalar.filter((f) => !/\.test\.tsx?$/.test(f) && /panel-olcum\/(istemci|sahte-istemci|ornek-veri)/.test(readFileSync(f, 'utf8')))
    expect(ihlal).toEqual([])
  })

  it('örnek veride gerçek işletme verisi yok: IBAN sıfırlı, e-posta .test', () => {
    const metin = JSON.stringify(PANEL_OLCUM_VERISI)
    expect(metin).not.toMatch(/TR(?!00)\d{2}[ \d]{20,}/)
    expect(PANEL_OLCUM_VERISI.kullanici.eposta.endsWith('.test')).toBe(true)
  })
})
