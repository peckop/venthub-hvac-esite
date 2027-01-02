// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'

import { seriSorgusu } from './seri-esleme'
import { aramaMetni, MODEL_SAYFA_BOYU, MODEL_SAYFA_TAVANI, SERI_OKUNAN_KOLONLAR, serileriListele } from './seri-okuma'
import { aileSatiri, ANON_ANAHTAR, aralik, kategoriSatiri, type KayitliIstek, markaSatiri, sahteIstemci, type SahteYanit, type YanitSaglayici } from './seri-test-destek'

/** URN-380: Seri seviyesi okuma katmanı. Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (seri-test-destek.ts). */

const KIRACI = '11111111-1111-4111-8111-111111111111'
const p = (sorgu = '', dil: 'tr' | 'en' = 'tr') => seriSorgusu(adresiOku(sorgu), dil)

const modelSatirlari = (aile: string, adet: number): Array<{ aile_id: string }> => Array.from({ length: adet }, () => ({ aile_id: aile }))

/** Temel sağlayıcı: aile sayfası + üç yardımcı kaynak; `ek` bir kaynağın yanıtını ezer. */
function saglayici(ek: { aile?: YanitSaglayici; model?: YanitSaglayici; marka?: YanitSaglayici; kategori?: YanitSaglayici } = {}): YanitSaglayici {
  return (istek) => {
    const ezen = istek.kaynak === 'bilinmeyen' ? undefined : ek[istek.kaynak]
    const ezilen = ezen?.(istek)
    if (ezilen !== undefined) return ezilen
    if (istek.kaynak === 'aile') return { veri: [aileSatiri(1), aileSatiri(2, { marka_id: 'm-2', kategori_id: 'k-9' })], toplam: 2 }
    if (istek.kaynak === 'model') return { veri: [...modelSatirlari('a-1', 3), ...modelSatirlari('a-2', 1)] }
    if (istek.kaynak === 'marka') return { veri: [markaSatiri('m-1', 'Vortice'), markaSatiri('m-2', 'Soler')] }
    if (istek.kaynak === 'kategori') return { veri: [kategoriSatiri('k-1', 'Jet fan', 'Jet fan EN')] }
    return undefined
  }
}

describe('serileriListele', () => {
  it('tamam: satırlar, marka/tür adı, model sayısı TEK sorguyla; yalnız GET; anon anahtar + oturum belirteci; her sorguda tenant_id', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await serileriListele(sahteIstemci(saglayici(), istekler, 'oturum-belirteci'), KIRACI, p())
    expect(sonuc).toEqual({
      durum: 'tamam',
      sayfa: {
        toplam: 2,
        sayfa: 1,
        boyut: 50,
        satirlar: [
          { id: 'a-1', kod: 'seri-1', seriKodu: 'S1', adTr: 'Seri 1', adEn: 'Series 1', durum: 'yayinda', markaAd: 'Vortice', turAdTr: 'Jet fan', turAdEn: 'Jet fan EN', modelSayisi: 3 },
          // Tür okunamıyorsa (yayında olmayan kategori, yönetici politikası yok) uydurma yok: null.
          { id: 'a-2', kod: 'seri-2', seriKodu: 'S2', adTr: 'Seri 2', adEn: 'Series 2', durum: 'yayinda', markaAd: 'Soler', turAdTr: null, turAdEn: null, modelSayisi: 1 },
        ],
      },
    })
    expect(istekler.map((i) => i.kaynak).sort()).toEqual(['aile', 'kategori', 'marka', 'model'])
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.apikey).toBe(ANON_ANAHTAR)
      expect(i.authorization).toBe('Bearer oturum-belirteci')
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    }
    const model = istekler.filter((i) => i.kaynak === 'model')
    expect(model).toHaveLength(1) // satır satır değil: sayfadaki bütün seri kimlikleri tek akışta
    expect(model[0]?.adres.searchParams.get('aile_id')).toBe('in.(a-1,a-2)')
    expect(model[0]?.adres.searchParams.get('select')).toBe('aile_id')
    const aile = istekler.find((i) => i.kaynak === 'aile')
    expect(aile?.adres.searchParams.get('select')).toBe('id,kod,seri_kodu,ad_tr,ad_en,durum,marka_id,kategori_id')
    expect(aile?.adres.searchParams.get('order')).toBe('ad_tr.asc,id.asc')
    expect(aile === undefined ? null : aralik(aile)).toEqual({ bas: 0, adet: 50 })
  })

  it('taslak ve arşiv seri yöneticiye görünür; durum süzgeci sorguya eq olarak gider; EN sıralama ad_en önceliklidir', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await serileriListele(
      sahteIstemci(saglayici({ aile: () => ({ veri: [aileSatiri(1, { durum: 'taslak' }), aileSatiri(2, { durum: 'arsiv' })], toplam: 2 }) }), istekler),
      KIRACI,
      p('lk-s-durum=taslak&lk-o=ad%3Aazalan', 'en'),
    )
    expect(sonuc.durum === 'tamam' && sonuc.sayfa.satirlar.map((s) => s.durum)).toEqual(['taslak', 'arsiv'])
    const aile = istekler.find((i) => i.kaynak === 'aile')
    expect(aile?.adres.searchParams.get('durum')).toBe('eq.taslak')
    expect(aile?.adres.searchParams.get('order')).toBe('ad_en.desc.nullslast,ad_tr.desc,id.asc')
  })

  it('kiracı belirteçte yok: hiçbir sorgu atılmaz, yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await serileriListele(sahteIstemci(saglayici(), istekler), null, p())).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('sıfır seri: süzgeçsiz bos; süzgeçli ya da aramalı tamam (toplam 0); yardımcı sorgular atılmaz', async () => {
    const bos = saglayici({ aile: () => ({ veri: [], toplam: 0 }) })
    const istekler: KayitliIstek[] = []
    expect(await serileriListele(sahteIstemci(bos, istekler), KIRACI, p())).toEqual({ durum: 'bos' })
    expect(await serileriListele(sahteIstemci(bos), KIRACI, p('lk-s-durum=arsiv'))).toEqual({ durum: 'tamam', sayfa: { satirlar: [], toplam: 0, sayfa: 1, boyut: 50 } })
    expect(await serileriListele(sahteIstemci(bos), KIRACI, p('lk-q=yok'))).toMatchObject({ durum: 'tamam', sayfa: { toplam: 0 } })
    expect(istekler.map((i) => i.kaynak)).toEqual(['aile'])
  })

  it('sayfa taşması (PGRST103): toplam bir kez sayılır, son sayfa okunur ve gerçek sayfa döner', async () => {
    const aileler: YanitSaglayici = (istek) => {
      const { bas, adet } = aralik(istek)
      if (bas >= 120) return { kod: 'PGRST103' }
      return { veri: Array.from({ length: Math.min(adet, 120 - bas) }, (_, i) => aileSatiri(bas + i)), toplam: 120 }
    }
    const istekler: KayitliIstek[] = []
    const sonuc = await serileriListele(sahteIstemci(saglayici({ aile: aileler, model: () => ({ veri: [] }) }), istekler), KIRACI, p('lk-p=9'))
    expect(sonuc).toMatchObject({ durum: 'tamam', sayfa: { sayfa: 3, toplam: 120 } })
    expect(istekler.filter((i) => i.kaynak === 'aile').map((i) => aralik(i).bas)).toEqual([400, 0, 100])
  })

  it('sayfa taşması (boş sayfa ve toplam > 0): son sayfa bir kez daha okunur', async () => {
    const aileler: YanitSaglayici = (istek) => {
      const { bas } = aralik(istek)
      return bas >= 60 ? { veri: [], toplam: 60 } : { veri: [aileSatiri(bas)], toplam: 60 }
    }
    const istekler: KayitliIstek[] = []
    const sonuc = await serileriListele(sahteIstemci(saglayici({ aile: aileler, model: () => ({ veri: [] }) }), istekler), KIRACI, p('lk-p=7'))
    expect(sonuc).toMatchObject({ durum: 'tamam', sayfa: { sayfa: 2, toplam: 60 } })
    expect(istekler.filter((i) => i.kaynak === 'aile').map((i) => aralik(i).bas)).toEqual([300, 50])
  })

  it('42501 (her kaynakta) yetkisiz; başka hata, ağ hatası ve bozuk dönüş olculemedi', async () => {
    const hata = (kaynak: 'aile' | 'model' | 'marka' | 'kategori', y: SahteYanit) => sahteIstemci(saglayici({ [kaynak]: () => y }))
    for (const kaynak of ['aile', 'model', 'marka', 'kategori'] as const) {
      expect(await serileriListele(hata(kaynak, { kod: '42501' }), KIRACI, p()), kaynak).toEqual({ durum: 'yetkisiz' })
      expect(await serileriListele(hata(kaynak, { kod: 'XX000' }), KIRACI, p()), kaynak).toEqual({ durum: 'olculemedi' })
      expect(await serileriListele(hata(kaynak, { ag: true }), KIRACI, p()), kaynak).toEqual({ durum: 'olculemedi' })
    }
    expect(await serileriListele(hata('aile', { veri: 'dizi değil', toplam: 1 }), KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(await serileriListele(hata('aile', { veri: [{ id: 'x' }], toplam: 1 }), KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(await serileriListele(hata('aile', { veri: [aileSatiri(1, { durum: 'gizli' })], toplam: 1 }), KIRACI, p())).toEqual({ durum: 'olculemedi' })
    // Toplam sayısı gelmezse sayfalama güvenilmezdir.
    expect(await serileriListele(hata('aile', { veri: [aileSatiri(1)] }), KIRACI, p())).toEqual({ durum: 'olculemedi' })
  })

  it("model sayımı birden çok sayfada toplanır (500'lük, kimliğe göre sıralı); sayfadaki kimlik dışı satır bozuk sayılır", async () => {
    const istekler: KayitliIstek[] = []
    const modeller: YanitSaglayici = (istek) => (aralik(istek).bas === 0 ? { veri: modelSatirlari('a-1', MODEL_SAYFA_BOYU) } : { veri: modelSatirlari('a-2', 3) })
    const sonuc = await serileriListele(sahteIstemci(saglayici({ model: modeller }), istekler), KIRACI, p())
    expect(sonuc.durum === 'tamam' && sonuc.sayfa.satirlar.map((s) => s.modelSayisi)).toEqual([MODEL_SAYFA_BOYU, 3])
    const model = istekler.filter((i) => i.kaynak === 'model')
    expect(model.map((i) => aralik(i))).toEqual([{ bas: 0, adet: MODEL_SAYFA_BOYU }, { bas: MODEL_SAYFA_BOYU, adet: MODEL_SAYFA_BOYU }])
    expect(model.every((i) => i.adres.searchParams.get('order') === 'id.asc')).toBe(true)
    expect(await serileriListele(sahteIstemci(saglayici({ model: () => ({ veri: [{ aile_id: 'baska' }] }) })), KIRACI, p())).toEqual({ durum: 'olculemedi' })
  })

  it('model tavanı: 10 sayfa dolu gelirse sayı eksik olabilir, olculemedi (sessiz kesme yok)', async () => {
    const istekler: KayitliIstek[] = []
    const dolu: YanitSaglayici = () => ({ veri: modelSatirlari('a-1', MODEL_SAYFA_BOYU) })
    expect(await serileriListele(sahteIstemci(saglayici({ model: dolu }), istekler), KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(istekler.filter((i) => i.kaynak === 'model')).toHaveLength(MODEL_SAYFA_TAVANI)
  })

  it('arama: seri adı (TR/EN), kod, seri kodu ve MARKA ADI; marka eşleşmesi yoksa marka_id kolu yok; metin temizlenir', async () => {
    const istekler: KayitliIstek[] = []
    const markalar: YanitSaglayici = (istek) => (istek.adres.searchParams.get('ad') === 'ilike.%lineo%' ? { veri: [markaSatiri('m-9', 'Lineo')] } : undefined)
    await serileriListele(sahteIstemci(saglayici({ marka: markalar }), istekler), KIRACI, p('lk-q=lineo'))
    const arama = istekler.find((i) => i.kaynak === 'marka' && i.adres.searchParams.has('ad'))
    expect(arama?.adres.searchParams.get('ad')).toBe('ilike.%lineo%')
    const aile = istekler.find((i) => i.kaynak === 'aile')
    expect(aile?.adres.searchParams.get('or')).toBe('(ad_tr.ilike."%lineo%",ad_en.ilike."%lineo%",kod.ilike."%lineo%",seri_kodu.ilike."%lineo%",marka_id.in.(m-9))')
    const yok: KayitliIstek[] = []
    await serileriListele(sahteIstemci(saglayici({ marka: (i) => (i.adres.searchParams.has('ad') ? { veri: [] } : undefined) }), yok), KIRACI, p('lk-q=zzz'))
    expect(yok.find((i) => i.kaynak === 'aile')?.adres.searchParams.get('or')).not.toContain('marka_id')
    expect(aramaMetni('a,b) "c" 50% *x\\')).toBe('a b c 50 x')
    expect(aramaMetni('  vrt   17144 ')).toBe('vrt 17144')
    expect(aramaMetni('a_b')).toBe('a b')
    // Yalnız özel karakterlerden oluşan arama listeyi süzgeçsiz bırakmaz: hiçbir satırla eşleşmeyen süzgeç gider.
    const bos: KayitliIstek[] = []
    await serileriListele(sahteIstemci(saglayici(), bos), KIRACI, p('lk-q=%25%2C'))
    expect(bos.find((i) => i.kaynak === 'aile')?.adres.searchParams.get('or')).toBe('(id.is.null)')
    expect(bos.find((i) => i.kaynak === 'marka' && i.adres.searchParams.has('ad'))).toBeUndefined()
  })

  it('marka araması hata verir ya da 1000 satıra dayanırsa seri listesi okunamadı olur', async () => {
    const hata = sahteIstemci(saglayici({ marka: (i) => (i.adres.searchParams.has('ad') ? { kod: '42501' } : undefined) }))
    expect(await serileriListele(hata, KIRACI, p('lk-q=a'))).toEqual({ durum: 'yetkisiz' })
    const cok = sahteIstemci(saglayici({ marka: (i) => (i.adres.searchParams.has('ad') ? { veri: Array.from({ length: 1000 }, (_, k) => markaSatiri(`m-${k}`, 'x')) } : undefined) }))
    expect(await serileriListele(cok, KIRACI, p('lk-q=a'))).toEqual({ durum: 'olculemedi' })
  })
})

/** Seçilen ve süzülen kolonlar, canlıda authenticated'a verilen kolon düzeyi SELECT'in alt kümesi olmalı (kolon dışı seçim PostgREST 42501 verir). */
describe('grant alt kümesi (m1 tablo + m2 kolon düzeyi SELECT) ve yönetici okuma politikaları', () => {
  const kok = path.resolve(process.cwd(), '..', '..', 'supabase', 'migrations')
  const oku = (ad: string): string => readFileSync(path.join(kok, ad), 'utf8').replace(/\r\n/g, '\n')
  const m1 = oku('20261208090000_katalog_tablolari_m1.sql')
  const m2 = oku('20261208120000_katalog_yukle_m2.sql')
  const yonetici = oku('20261224220000_panel_okuma_yetkisi.sql')

  function tabloKolonlari(tablo: string): string[] {
    const bas = m1.indexOf(`create table if not exists public.${tablo} (`)
    expect(bas, `${tablo} create table`).toBeGreaterThan(-1)
    const bitis = m1.indexOf('\n);', bas)
    return m1
      .slice(bas, bitis)
      .split('\n')
      .slice(1)
      .map((s) => /^ {2}([a-z_]+) /.exec(s)?.[1])
      .filter((k): k is string => k !== undefined && k !== 'constraint')
  }

  for (const [tablo, okunan] of Object.entries(SERI_OKUNAN_KOLONLAR)) {
    it(`${tablo}: okunan kolonlar tablo kolonlarının alt kümesi ve iç kolon (kaynak, %_kaynak) değil`, () => {
      const secilen: readonly string[] = okunan
      const kolonlar = tabloKolonlari(tablo)
      expect(kolonlar.length).toBeGreaterThan(5)
      expect(secilen.filter((k) => !kolonlar.includes(k))).toEqual([])
      expect(secilen.filter((k) => k === 'kaynak' || k.endsWith('_kaynak'))).toEqual([])
    })
  }

  it('m2: iç kolonlar yalnız kaynak ve %_kaynak; tablo düzeyi SELECT geri alınıp kolon düzeyi verilir, dört tablo da katalog_tablolar() içinde', () => {
    expect(m2).toMatch(/p_kolon = 'kaynak'\s+or p_kolon like '%\\_kaynak'/)
    expect(m2).toContain("execute format('revoke select on table public.%I from anon, authenticated', t);")
    expect(m2).toContain("execute format('grant select (%s) on table public.%I to anon, authenticated', v_cols, t);")
    for (const tablo of Object.keys(SERI_OKUNAN_KOLONLAR)) expect(m2, tablo).toContain(`'${tablo}'`)
  })

  it('yönetici okuma politikası aile, model ve marka tablolarında var (taslak ve arşiv dahil); bu ekran yazma politikası istemez', () => {
    for (const tablo of ['katalog_aile', 'katalog_model', 'katalog_marka']) {
      expect(yonetici).toMatch(new RegExp(`create policy ${tablo}_okuma_yonetici on public\\.${tablo} for select to authenticated using \\(\\(select public\\.is_admin_user\\(\\)\\) and tenant_id = \\(select public\\.panel_yonetici_kiracisi\\(\\)\\)\\)`))
    }
  })

  it('okuma kaynağı yalnız select: yazma, rpc, service_role, console ve ham hata ayrıntısı yok', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'lib/panel/urunler/seri-okuma.ts'), 'utf8')
    expect(kaynak).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/)
    expect(kaynak).not.toMatch(/service_role|console\./)
    expect(kaynak).not.toMatch(/error\.message|hata\.message/)
  })
})
