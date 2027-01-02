// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Katalog servis katmanının kaynak kuralları (URN-188 D2): kod okunur, çalıştırılmaz. Davranış testleri her servisin
 * kendi dosyasındadır; buradakiler "bir gün yanlışlıkla eklenmesin" bekçisidir.
 *  1. Fiyat ve stok tablolarına SORGU yoktur (anon için GRANT'leri de yoktur; fiyat yüzeyi ayrıdır).
 *  2. Yalnız vitrin tabloları okunur.
 *  3. `select('*')` ve kolon dizgisi elle yazmak yoktur: tüm seçimler `secim(...)` ile izin listesinden gelir
 *     (M2 §11: yıldız anon için 42501 verir, iç kolon `kaynak` okunamaz).
 *  4. Her sorgu `durum = 'yayinda'` süzgecini AÇIKÇA koyar (RLS'e ek savunma).
 *  5. (D4) `vitrin_fiyat` adı ve `.rpc(` çağrısı yalnız `fiyat.ts`tedir; barrel fiyatı dışa vermez; `from()` sayımı fiyat RPC'sinden
 *     etkilenmez (RPC `from` zinciri değildir, durum süzgecini RPC'nin kendisi uygular).
 */
const KLASOR = path.dirname(fileURLToPath(import.meta.url))

const KAPALI_TABLOLAR = ['katalog_model_fiyat', 'katalog_model_stok', 'katalog_fiyat_listesi']
const OKUNABILIR_TABLOLAR = [
  'icerik_yasal',
  'icerik_yazi',
  'icerik_yazi_aile',
  'katalog_aile',
  'katalog_aile_uygulama',
  'katalog_kategori',
  'katalog_kategori_sss',
  'katalog_marka',
  'katalog_model',
  'katalog_model_gorsel',
  'katalog_model_kademe',
  'katalog_ozellik',
  'katalog_ozellik_deger',
  'katalog_ozellik_grup',
  'katalog_ust_aile',
  'uygulama_alani',
  'uygulama_bolum_kalemi',
  'uygulama_bolumu',
  'uygulama_mahal',
  'uygulama_mahal_parca',
  'vitrin_ayari',
]

// M2 §11: tabloya özel iç kolonlar. Hiçbir üretim dosyasında dizgi olarak geçmez (geçerse select listesine sızmış olabilir;
// anon için kolon düzeyinde kapalıdır, canlıda sorgu 42501 verir). `uygulama_alani.onay` genel bir sözcük olduğundan burada aranmaz,
// `tipler.test.ts` seçim kümesinde ölçer.
const VITRIN_AYARI_IC_KOLONLARI = ['sirket', 'yasal_deger', 'satis_kipi']

/** Üretim dosyaları: test, test yardımcısı ve yükleyici (React.cache sarmalı; sorgusu yok) hariç. */
function uretimDosyalari(): string[] {
  return readdirSync(KLASOR)
    .filter((ad) => ad.endsWith('.ts') && !ad.endsWith('.test.ts') && ad !== 'test-destek.ts')
    .sort()
}

/** Yorum satırları ve blokları çıkar; kural kodu ölçer, açıklamayı değil. */
function kodOlarak(kaynak: string): string {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/.*$/gm, '')
}

const KAYNAKLAR = uretimDosyalari().map((ad) => ({ ad, kod: kodOlarak(readFileSync(path.join(KLASOR, ad), 'utf8')) }))

describe('katalog servis kaynakları', () => {
  it('üretim dosyaları bulundu (boş tarama geçerli sayılmaz)', () => {
    const adlar = KAYNAKLAR.map((k) => k.ad)
    for (const beklenen of ['aile.ts', 'fiyat.ts', 'hata.ts', 'index.ts', 'kademe.ts', 'kategori.ts', 'marka.ts', 'model.ts', 'onbellek.ts', 'ozellik.ts', 'sorgu.ts', 'sss.ts', 'tipler.ts', 'ust-aile.ts', 'uygulama.ts', 'mahal.ts', 'vitrin-ayari.ts', 'yasal.ts', 'yukleyici.ts', 'rehber.ts']) {
      expect(adlar).toContain(beklenen)
    }
  })

  it('fiyat ve stok tablolarının adı hiçbir üretim dosyasında geçmez', () => {
    for (const { ad, kod } of KAYNAKLAR) {
      for (const kapali of KAPALI_TABLOLAR) expect(kod, `${ad} → ${kapali}`).not.toContain(kapali)
    }
  })

  // URN-188 D4: fiyatın tek yolu `vitrin_fiyat` RPC'sidir ve tek dosyada yaşar; başka servis fiyat okuyamaz, RPC çağıramaz.
  it("vitrin_fiyat adı ve rpc() çağrısı yalnız fiyat.ts'te geçer; orada tam bir çağrı vardır", () => {
    for (const { ad, kod } of KAYNAKLAR) {
      if (ad === 'fiyat.ts') continue
      expect(kod, `${ad}: vitrin_fiyat`).not.toContain('vitrin_fiyat')
      expect(kod, `${ad}: rpc(`).not.toMatch(/\.rpc\s*\(/)
    }
    const fiyat = KAYNAKLAR.find((kaynak) => kaynak.ad === 'fiyat.ts')
    expect(fiyat, 'fiyat.ts bulunamadı').toBeDefined()
    expect(fiyat?.kod.match(/\.rpc\s*\(/g) ?? []).toHaveLength(1)
    expect(fiyat?.kod.match(/'vitrin_fiyat'/g) ?? []).toHaveLength(1)
  })

  it('barrel (index.ts) fiyat modülünü dışa vermez; fiyat.ts önbellek kullanmaz (sonuç oturuma bağlıdır)', () => {
    const barrel = KAYNAKLAR.find((kaynak) => kaynak.ad === 'index.ts')
    expect(barrel, 'index.ts bulunamadı').toBeDefined()
    expect(barrel?.kod).not.toMatch(/\.\/fiyat/)
    const fiyat = KAYNAKLAR.find((kaynak) => kaynak.ad === 'fiyat.ts')
    expect(fiyat?.kod).not.toMatch(/unstable_cache|from 'react'|revalidate|onbellek/)
  })

  // URN-193: kalıcı veri önbelleği tek dosyadadır ve çerezsizdir. Fiyat oturuma bağlıdır, önbelleğe girmez (INV-FIYAT-SIZINTI-3).
  // Satış kipinin ve stokun tüketicisi bu kartta yazılmadı (önbelleğe girip girmeyecekleri ayrı karar); bu kapı onların da
  // sessizce eklenmesini durdurur, eklenirse bilinçli olarak bu kapı güncellenir.
  it('next/cache yalnız onbellek.ts içinde geçer; orada çerez, başlık, oturum, istemci fabrikası ve sorgu yok (çerez/oturum önbelleğe sızamaz)', () => {
    for (const { ad, kod } of KAYNAKLAR) {
      if (ad === 'onbellek.ts') continue
      expect(kod, `${ad}: next/cache ya da unstable_cache`).not.toMatch(/next\/cache|unstable_cache/)
    }
    const onbellek = KAYNAKLAR.find((kaynak) => kaynak.ad === 'onbellek.ts')
    expect(onbellek, 'onbellek.ts bulunamadı').toBeDefined()
    expect(onbellek?.kod).toMatch(/from 'next\/cache'/)
    expect(onbellek?.kod.match(/unstable_cache\(/g) ?? []).toHaveLength(1)
    expect(onbellek?.kod).not.toMatch(/next\/headers|cookies|supabase|sunucu|\.from\(|\.rpc\(/)
  })

  it('fiyat, stok ve satış kipi etiketi hiçbir servis dosyasında kurulmaz (fiyat bilerek önbelleksiz; stok ve satış kipi tüketicisi bu kartta yok)', () => {
    for (const { ad, kod } of KAYNAKLAR) {
      expect(kod, `${ad}: etiket.fiyat/stok/satisKipi`).not.toMatch(/etiket\.(fiyat|stok|satisKipi)\(/)
    }
  })

  it('from() yalnız vitrin tablolarına bakar ve en az bir servis her tabloyu okur', () => {
    const okunan = new Set<string>()
    for (const { ad, kod } of KAYNAKLAR) {
      for (const eslesme of kod.matchAll(/\.from\(\s*'([a-z_]+)'\s*\)/g)) {
        const tablo = eslesme[1] ?? ''
        expect(OKUNABILIR_TABLOLAR, `${ad} vitrin dışı tablo okuyor: ${tablo}`).toContain(tablo)
        okunan.add(tablo)
      }
    }
    // URN-190: üst aile tablosunun servisi (`ust-aile.ts`) var; URN-197: yasal metin tablosunun servisi (`yasal.ts`) var; URN-212 D3: mahal tablolarının servisi (`mahal.ts`) var; on dokuz okunabilir tablonun
    // HEPSİ en az bir serviste okunur.
    expect([...okunan].sort()).toEqual(OKUNABILIR_TABLOLAR)
  })

  it("select('*'), argümansız select ve elle yazılmış kolon dizgisi yoktur; seçim secim() ile gelir", () => {
    for (const { ad, kod } of KAYNAKLAR) {
      expect(kod, `${ad}: select()`).not.toMatch(/\.select\(\s*\)/)
      expect(kod, `${ad}: select('...')`).not.toMatch(/\.select\(\s*['"`]/)
      for (const eslesme of kod.matchAll(/\.select\(([^)]*)\)/g)) {
        expect(eslesme[1] ?? '', `${ad}: select argümanı secim() değil`).toMatch(/^\s*secim\(/)
      }
    }
  })

  it('iç kolon (kaynak) hiçbir üretim dosyasında dizgi olarak geçmez', () => {
    for (const { ad, kod } of KAYNAKLAR) {
      expect(kod, `${ad}: 'kaynak' dizgisi`).not.toMatch(/['"`][a-z_]*kaynak['"`]/)
      // Dizgi içinde kolon listesine eklenmiş hâl de yasak: `secim(X) + ',kaynak'`, `'id,veri_kaynak,ad'` (doğrulayıcı çekincesi 3).
      expect(kod, `${ad}: kolon listesinde 'kaynak'`).not.toMatch(/['"`](?:[^'"`\n]*,)?[a-z_]*kaynak(?:,[^'"`\n]*)?['"`]/)
    }
  })

  // URN-195: `vitrin_ayari` üç kolonu iç kolondur (şirket, yasal değer, yer tutucu satış kipi). Seçim izin listesinden gelir; bu kapı
  // adlarının koda dizgi olarak yazılmasını (elle seçim, filtre, sıralama) ayrıca durdurur.
  it('vitrin_ayari iç kolonları (sirket, yasal_deger, satis_kipi) hiçbir üretim dosyasında dizgi olarak geçmez', () => {
    for (const { ad, kod } of KAYNAKLAR) {
      for (const kolon of VITRIN_AYARI_IC_KOLONLARI) {
        expect(kod, `${ad}: '${kolon}' dizgisi`).not.toMatch(new RegExp(`['"\`][^'"\`\\n]*\\b${kolon}\\b[^'"\`\\n]*['"\`]`))
      }
    }
  })

  // URN-213: PostgREST'in gömülü SAYIM biçimi (`ilişki(count)`) anon için 401 ve 42501 verir. Canlı ölçüm (16 Aralık, anon anahtar):
  // `katalog_aile?select=id,kategori_id,katalog_model(count)` -> 401, 42501 "permission denied for table katalog_model". Sayımın kendisi yasak DEĞİLDİR:
  // aynı gün anon rolle düz SQL `select count(*) from katalog_model` 1297 verdi (anon'un katalog_model'de tablo düzeyi SELECT izni yok, yalnız kolon
  // düzeyi var, M2 §11; hata yalnız gömülü biçimde çıkar). Aynı sorgu `katalog_model(id)` ile 200 verdi. Sayım dizi uzunluğuyla yapılır; `(count)` yazılamaz.
  const GOMULU_SAYIM = /\(\s*count\s*\)/

  it('gömülü sayım (count) hiçbir servis üretim dosyasında dizgi olarak geçmez (canlıda PostgREST gömülü biçimi anon için 42501 verir)', () => {
    for (const { ad, kod } of KAYNAKLAR) expect(kod, `${ad}: gömülü (count)`).not.toMatch(GOMULU_SAYIM)
  })

  // Seçim dizgisini yazan tek yer servisler değildir: servisleri çağıran `lib/katalog` ağacı (menü, sayfalar) da bir `select` ya da PostgREST adresi yazabilir.
  // Bu kapı o ağacı da tarar (test dosyaları hariç, alt klasörler dahil); menü klasörü ayrıca adıyla beklenir (boş ya da kayık tarama geçerli sayılmaz).
  const KATALOG_AGACI = path.resolve(KLASOR, '..', '..', 'katalog')
  const KATALOG_KAYNAKLARI = readdirSync(KATALOG_AGACI, { recursive: true, encoding: 'utf8' })
    .map((ad) => ad.split(path.sep).join('/'))
    .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
    .sort()
    .map((ad) => ({ ad: `lib/katalog/${ad}`, kod: kodOlarak(readFileSync(path.join(KATALOG_AGACI, ad), 'utf8')) }))

  it('lib/katalog ağacı (menü dahil) taranır: menü dosyaları listede', () => {
    const adlar = KATALOG_KAYNAKLARI.map((k) => k.ad)
    for (const beklenen of ['lib/katalog/menu/index.ts', 'lib/katalog/menu/menu.ts', 'lib/katalog/menu/oku.ts']) expect(adlar).toContain(beklenen)
    expect(adlar.every((ad) => !/\.test\.tsx?$/.test(ad))).toBe(true)
  })

  it('gömülü sayım (count) lib/katalog ağacında (menü dahil) da geçmez', () => {
    for (const { ad, kod } of KATALOG_KAYNAKLARI) expect(kod, `${ad}: gömülü (count)`).not.toMatch(GOMULU_SAYIM)
  })

  it('gömülü sayım bekçisi (count) yakalar, gömülü kimlik seçimini yakalamaz (sabotaj örnekleri)', () => {
    expect("['id', 'kategori_id', 'katalog_model(count)']").toMatch(GOMULU_SAYIM)
    expect(".select('id,katalog_model( count )')").toMatch(GOMULU_SAYIM)
    expect("['id', 'kategori_id', 'katalog_model(id)']").not.toMatch(GOMULU_SAYIM)
    expect('Object.keys(x).length > 0').not.toMatch(GOMULU_SAYIM)
  })

  it('iç kolon dizgi bekçisi sızıntıyı yakalar, izin listesini yakalamaz (sabotaj örnekleri)', () => {
    const desen = (kolon: string): RegExp => new RegExp(`['"\`][^'"\`\\n]*\\b${kolon}\\b[^'"\`\\n]*['"\`]`)
    expect(".select('id,satis_kipi')").toMatch(desen('satis_kipi'))
    expect(".select(secim(X) + ',sirket')").toMatch(desen('sirket'))
    expect(".eq('yasal_deger', 1)").toMatch(desen('yasal_deger'))
    expect(".select(secim(VITRIN_AYARI_KOLONLARI))").not.toMatch(desen('satis_kipi'))
    expect("'garanti_yil'").not.toMatch(desen('sirket'))
  })

  it('bekçi, kolon listesine birleştirilmiş kaynak kolonunu yakalar (sabotaj örnekleri)', () => {
    const desen = /['"`](?:[^'"`\n]*,)?[a-z_]*kaynak(?:,[^'"`\n]*)?['"`]/
    expect(".select(secim(X) + ',kaynak')").toMatch(desen)
    expect(".select('id,veri_kaynak,ad')").toMatch(desen)
    expect(".select(secim(X))").not.toMatch(desen)
  })

  // URN-199: sınırlı yeniden deneme TEK yerdedir (`sorgu.ts` `dayanikliOku`). Bir servis sorguyu çıplak `await supabase.from(...)` ile
  // atarsa o sorgu geçici hatada (57014) yine derlemeyi düşürür ve hiçbir test görmez: bu kapı çıplak sorguyu yasaklar.
  const SARILI_SORGU = /\b(?:listeOku|tekilOku)\(\s*'([a-z_]+)'\s*,\s*supabase\s*\.from\(\s*'([a-z_]+)'\s*\)/g

  it('her from() zinciri listeOku/tekilOku içinden geçer (yeniden deneme tek yerde) ve okuma adı tabloyla aynıdır', () => {
    let toplam = 0
    for (const { ad, kod } of KAYNAKLAR) {
      const zincir = kod.match(/\.from\(/g)?.length ?? 0
      const sarili = [...kod.matchAll(SARILI_SORGU)]
      expect(sarili.length, `${ad}: çıplak from() zinciri var (listeOku/tekilOku ile sarılı değil)`).toBe(zincir)
      for (const eslesme of sarili) expect(eslesme[1], `${ad}: okuma adı from() tablosundan farklı`).toBe(eslesme[2])
      toplam += zincir
    }
    expect(toplam).toBeGreaterThan(0)
  })

  it('listeSonucu/tekilSonucu çıplak çağrılmaz ve yalnız sorgu.ts bekler (zamanlayıcı başka dosyada yok)', () => {
    for (const { ad, kod } of KAYNAKLAR) {
      if (ad === 'sorgu.ts') continue
      expect(kod, `${ad}: listeSonucu/tekilSonucu çağrısı (yeniden denemeyi atlar)`).not.toMatch(/\b(?:listeSonucu|tekilSonucu)\(/)
      expect(kod, `${ad}: setTimeout`).not.toMatch(/\bsetTimeout\b/)
    }
    const sorgu = KAYNAKLAR.find((kaynak) => kaynak.ad === 'sorgu.ts')
    expect(sorgu, 'sorgu.ts bulunamadı').toBeDefined()
    expect(sorgu?.kod.match(/\bsetTimeout\(/g) ?? []).toHaveLength(1)
  })

  it('çıplak sorgu bekçisi sızıntıyı yakalar, sarılı sorguyu yakalamaz (sabotaj örnekleri)', () => {
    const sarili = (kod: string): number => [...kod.matchAll(SARILI_SORGU)].length
    expect(sarili("return listeOku('katalog_marka', supabase.from('katalog_marka').select(secim(X)))")).toBe(1)
    expect(sarili("const yanit = await supabase.from('katalog_marka').select(secim(X))")).toBe(0)
    expect(sarili("return tekilOku(\n    'katalog_aile',\n    supabase.from('katalog_aile').select(secim(X)))")).toBe(1)
    // Okuma adı başka tabloyu gösteriyorsa eşleşme bulunur ama ad ayrımı testte kırmızı verir.
    const [yanlis] = [...("listeOku('katalog_marka', supabase.from('katalog_aile')").matchAll(SARILI_SORGU)]
    expect(yanlis?.[1]).not.toBe(yanlis?.[2])
  })

  it("her from() zinciri .eq('durum', YAYINDA) süzgecini taşır", () => {
    let zincir = 0
    for (const { ad, kod } of KAYNAKLAR) {
      const parcalar = kod.split(/\.from\(/).slice(1)
      for (const parca of parcalar) {
        zincir += 1
        // Zincir bir sonraki from()'a ya da dosya sonuna kadar sürer.
        expect(parca, `${ad}: durum süzgeci yok → .from(${parca.slice(0, 30).trim()}`).toContain(".eq('durum', YAYINDA)")
      }
    }
    // Servis zincir sayısı: kategori 2, marka 3 (marka, markalar ve URN-202: markaya göre seriler), aile 3 (seri + kategorinin serileri, URN-189 D1; kategori başına model sayımı, URN-213),
    // üst aile 4 (üst aile + kimlikle üst aile, URN-260 + serileri + içerik, URN-333), model 8 (URN-346: seri ölçü tablosundaki kardeş SKU'ların yayın durumu, toplu; URN-212: model fotoğrafı olan model kimlikleri; URN-245: seri galeri yolları dahil; URN-304: derleme toplu galeri), ozellik 3, uygulama 3, kademe 4 (model başına + URN-260: serinin ses kademeleri toplu + URN-278: serinin eğri kademeleri toplu + URN-304: derleme toplu kademe),
    // sss 2 (kategori başına ve toplu: arama önerisi), vitrin ayarı 1 (URN-195), yasal metin 2 (URN-197: tek metin ve liste), mahal 6 (URN-212 D3: mahal, parça, bölüm, kalem, seri etiketi, tüm seriler), rehber 4 (URN-212 D4: yazı ve seri bağı; URN-204: yazı özetleri toplu ve kodla tek yazı) = 43.
    // kart ALT-385 (site haritası): model +1 (yayındaki tüm model adresleri), üst aile +1 (yayındaki tüm üst aileler); master 45 (#3521, #3527) + 2; model +1 (URN-286: serinin model sırası, katalog_model.sira) = 48.
    // ALT-426 (derleme anlık görüntüsü, tabloyu sayfa sayfa okuyan 5 zincir): kategori +1 (tumKategoriler), aile +1 (tumAileler), üst aile +1 (tumUstAileler), model +2 (tumModellerOzet, tumModellerTam) = 53.
    // URN-331: model +1 (seri ölçü tablosundaki kardeş modelin adı, yayındaki SKU okumasıyla aynı süzgeç) = 54.
    // STS-103: model +1 (teklifModundakiSkular, sepetin teklif kümesi; aynı durum süzgeci) = 55.
    // URN-397: kategoriAgaci ve tumAileler'in isteğe bağlı kiracı dalı (panel okuması): kategori +1, aile +1 = 57.
    // ALT-460: aile +2 (aileAgirGetir: tek serinin ağır alanları; tumAileAgirlari: derleme anlık görüntüsünün ağır okuması) = 59.
    // ALT-460 madde 5: model galerisi +1 (topluModelGorselleri: verilen modellerin galerisi tek `in(model_id)` okumasıyla) = 60.
    // ALT-460 madde 5 (ikinci PR): model +1 (topluAileModelleri: serilerin modelleri ve sıraları tek `in(aile_id)` okumasıyla) = 61.
    // ALT-490 (b): model +1 (tumModelSiralari: derleme anlık görüntüsünün model sıra okuması, topluAileModelleri türetimi için) = 62.
    expect(zincir).toBe(62)
  })
})
