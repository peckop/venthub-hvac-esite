/**
 * KTL-334 (KTL-306 D1a): genel veri yazıcısında düz kolonlar, boşaltma (`yeni: null`), geri almada geri okuma ve atlanan satırda hata çıkışı,
 * son denetimde eski değer. Ağa çıkmaz (durumlu sahte Supabase); onay modülü yalnız testte taklit edilir.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { argumanlar, calis, metinIcerikIhlalleri, paketOzeti } from '../veri-paketi-yaz.mjs'
import { DUZ_ALANLARI, TABLOLAR, hucreGeriAl, hucreKarari, paketIhlalleri } from '../veri-paketi-kurallar.mjs'

vi.mock('../_ops-onay.mjs', () => ({
  betikIsaretiPaket: () => true,
  paketOnayNo: () => '1',
  onayDurumu: () => ({ izin: true, sebep: 'sahte izin', yol: 'anahtar' }),
}))

type Kayit = Record<string, unknown>
interface Satir { tablo: string; anahtar: string; hucre: string; yeni: unknown; beklenen_eski?: unknown; kaynak: string; alinti: string }

const satir = (tablo: string, anahtar: string, hucre: string, yeni: unknown, beklenen_eski: unknown): Satir => ({ tablo, anahtar, hucre, yeni, beklenen_eski, kaynak: 'Katalog 2026 s.12', alinti: 'ham değer' })
const paket = (satirlar: Satir[], kurallar: Record<string, Kayit> = {}) => {
  const sayim: Record<string, number> = {}
  const alan: Record<string, Kayit> = {}
  for (const s of satirlar) {
    const ad = `${s.tablo}.${s.hucre}`
    sayim[ad] = (sayim[ad] ?? 0) + 1
    alan[ad] = kurallar[ad] ?? { tur: DUZ_ALANLARI[ad as keyof typeof DUZ_ALANLARI]?.tur ?? 'sayi' }
  }
  return {
    paket: 'deneme-duz', onay_no: '1', kiraci: 'd3b07384-d113-495f-a558-8c38634e0000', kaynak_dosyalar: [], kaynak_dosyasiz_gerekce: 'deneme',
    alan_kurallari: alan, beklenen_sayim: sayim, beklenen_hedef: new Set(satirlar.map((s) => `${s.tablo}/${s.anahtar}`)).size, satirlar,
  }
}
const ihlal = (s: Satir[], kurallar: Record<string, Kayit> = {}) => paketIhlalleri(paket(s, kurallar)).join(' | ')

/** Her yeni düz kolon için geçerli bir doldurma satırı. */
const GECERLI: Satir[] = [
  satir('katalog_model', 'VRT-1', 'sira', 2, null),
  satir('katalog_model', 'VRT-1', 'kisa_aciklama_tr', 'Kısa açıklama', null),
  satir('katalog_model', 'VRT-1', 'kisa_aciklama_en', 'Short description', null),
  satir('katalog_aile', 'lineo', 'aciklama_tr', 'Açıklama', null),
  satir('katalog_aile', 'lineo', 'aciklama_en', 'Description', null),
  satir('katalog_aile', 'lineo', 'kisa_ad_tr', 'Lineo', null),
  satir('katalog_aile', 'lineo', 'kisa_ad_en', 'Lineo', null),
  satir('katalog_ozellik', 'voltage_v', 'etiket_tr', 'Gerilim', 'Voltaj'),
  satir('katalog_ozellik', 'voltage_v', 'etiket_en', 'Voltage', null),
  satir('katalog_ozellik', 'voltage_v', 'grup', 'elektrik', 'genel'),
  satir('icerik_yazi', 'sessiz-fan-secimi', 'baslik_en', 'How to choose', null),
  satir('icerik_yazi', 'sessiz-fan-secimi', 'ozet_en', 'Summary text', null),
  satir('icerik_yazi', 'sessiz-fan-secimi', 'kart_ozeti_en', 'Card text', null),
]

describe('KTL-334: yazılabilir kolonlar', () => {
  it('D1a düz kolonlarının her biri için doldurma paketi ihlalsiz', () => {
    expect(paketIhlalleri(paket(GECERLI))).toEqual([])
    // D1d kolonlarının eşdeğer kapsaması veri-paketi-d1d.test.ts'tedir
    for (const s of GECERLI) expect(Object.keys(DUZ_ALANLARI)).toContain(`${s.tablo}.${s.hucre}`)
  })

  it('her düz kolon RPC paket (P) kümesinde, panel (Y) kümesinde değil (migration metninden)', () => {
    const MIG = join(__dirname, '..', '..', '..', '..', 'supabase', 'migrations')
    const m2 = readFileSync(join(MIG, '20261208120000_katalog_yukle_m2.sql'), 'utf8')
    const yazi = readFileSync(join(MIG, '20261217090000_icerik_yazi_yazma_yolu.sql'), 'utf8')
    const modelSira = readFileSync(join(MIG, '20261224160000_katalog_model_sira.sql'), 'utf8')
    const kume = (metin: string, tablo: string) => {
      const e = new RegExp(`\\('${tablo}', '[^']*',\\s*'([^']*)',\\s*'([^']*)'`).exec(metin)
      if (!e) throw new Error(`kural satırı bulunamadı: ${tablo}`)
      return { p: e[1].split(','), y: e[2].split(',') }
    }
    for (const [tablo, t] of Object.entries(TABLOLAR)) {
      if ('bilesik' in t) continue
      const { p, y } = kume(tablo === 'icerik_yazi' ? yazi : m2, tablo)
      if (tablo === 'katalog_model') {
        expect(modelSira).toContain("kaynak,durum,sira'''")
        p.push('sira')
      }
      // olcu_cizimi ve seri_kaydi P'ye sonraki migration ile girdi (KTL-225 öncesi), düz kolon değildir
      for (const kolon of t.kolonlar.filter((k) => DUZ_ALANLARI[`${tablo}.${k}` as keyof typeof DUZ_ALANLARI])) {
        expect(p, `${tablo}.${kolon} P kümesinde`).toContain(kolon)
        expect(y, `${tablo}.${kolon} Y kümesinde olmamalı`).not.toContain(kolon)
      }
    }
  })

  it('panel ve sistem kolonu, kapsam dışı adres kolonu yazılamaz', () => {
    for (const [tablo, anahtar, kolonlar] of [
      ['katalog_model', 'VRT-1', ['durum', 'teklif_modu', 'kdv_orani', 'id', 'tenant_id', 'aile_id', 'kaynak', 'sku']],
      ['katalog_aile', 'lineo', ['durum', 'sira', 'id', 'updated_at', 'slug_tr', 'kod']],
      ['katalog_ozellik', 'voltage_v', ['durum', 'anahtar', 'id']],
      ['icerik_yazi', 'sessiz-fan-secimi', ['durum', 'slug_en', 'kod', 'created_at']],
    ] as const) {
      for (const kolon of kolonlar) expect(ihlal([satir(tablo, anahtar, kolon, 'x', null)]), `${tablo}.${kolon}`).toMatch(/hücre bu tabloda yazılamaz/)
    }
  })

  it('aynı kolonda hem bütün hücre hem alt alan hücresi yazılamaz (sıraya bağlı sonuç)', () => {
    const kurallar = { 'katalog_aile.seri_kaydi': { tur: 'nesne' }, 'katalog_aile.seri_kaydi.ozetMetin': { tur: 'nesne' } }
    expect(ihlal([satir('katalog_aile', 'lineo', 'seri_kaydi', { a: 1 }, null), satir('katalog_aile', 'lineo', 'seri_kaydi.ozetMetin', { b: 2 }, null)], kurallar)).toMatch(/hem bütün hücre hem alt alan/)
    expect(ihlal([satir('katalog_aile', 'lineo', 'seri_kaydi.ozetMetin', { b: 2 }, null), satir('katalog_aile', 'lineo', 'seri_kaydi', { a: 1 }, null)], kurallar)).toMatch(/hem bütün hücre hem alt alan/)
    expect(ihlal([satir('katalog_aile', 'lineo', 'seri_kaydi.ozetMetin', { b: 2 }, null), satir('katalog_aile', 'kuzey', 'seri_kaydi', { a: 1 }, null)], kurallar)).not.toMatch(/hem bütün hücre hem alt alan/)
  })

  it('düz kolon kuralı sabit: tür, alt alan, tam sayı, grup kodu', () => {
    expect(ihlal([satir('katalog_aile', 'lineo', 'aciklama_tr', 5, null)], { 'katalog_aile.aciklama_tr': { tur: 'sayi' } })).toMatch(/kural türü "metin" olmalı/)
    expect(ihlal([satir('katalog_aile', 'lineo', 'aciklama_tr.x', 'a', null)])).toMatch(/düz kolondur/)
    for (const v of [0, -1, 1.5, 3000000000]) expect(ihlal([satir('katalog_model', 'VRT-1', 'sira', v, null)]), String(v)).toMatch(/tam sayı olmalı/)
    expect(ihlal([satir('katalog_ozellik', 'voltage_v', 'grup', 'Elektrik Grubu', 'genel')])).toMatch(/kod biçimi geçersiz/)
  })

  it('düz metinde sağlık beyanı sözcüğü reddedilir; boşaltma ve grup kodu taramaya girmez', () => {
    expect(metinIcerikIhlalleri(paket([satir('katalog_aile', 'lineo', 'aciklama_tr', 'Antibakteriyel gövde', null)]))).toHaveLength(1)
    expect(metinIcerikIhlalleri(paket([satir('katalog_aile', 'lineo', 'aciklama_tr', null, 'Antibakteriyel gövde'), satir('katalog_ozellik', 'voltage_v', 'grup', 'hijyen', 'genel')]))).toEqual([])
  })
})

describe('KTL-334: boşaltma (yeni: null)', () => {
  const bosalt = satir('katalog_aile', 'lineo', 'kisa_ad_en', null, 'Eski')

  it('dolu beklenen_eski ile geçerli; ikisi de null, boş metin ya da eksik beklenen_eski ihlal', () => {
    expect(ihlal([bosalt])).toBe('')
    expect(ihlal([satir('katalog_model', 'VRT-1', 'teknik.rated_power_w', null, 60)])).toBe('')
    expect(ihlal([satir('katalog_aile', 'lineo', 'kisa_ad_en', null, null)])).toMatch(/yalnız dolu beklenen_eski/)
    expect(ihlal([satir('katalog_aile', 'lineo', 'kisa_ad_en', null, '  ')])).toMatch(/yalnız dolu beklenen_eski/)
    const eksik = { ...bosalt }
    delete eksik.beklenen_eski
    expect(ihlal([eksik])).toMatch(/beklenen_eski yazılmamış/)
  })

  it('zorunlu kolon ve bütün teknik boşaltılamaz; kademe hücresi boşaltılamaz; bilinmeyen kural türü null ile geçmez', () => {
    expect(ihlal([satir('katalog_ozellik', 'voltage_v', 'etiket_tr', null, 'Gerilim')])).toMatch(/boşaltılamaz/)
    expect(ihlal([satir('katalog_ozellik', 'voltage_v', 'grup', null, 'genel')])).toMatch(/boşaltılamaz/)
    expect(ihlal([satir('katalog_model', 'VRT-1', 'teknik', null, { a: 1 })], { 'katalog_model.teknik': { tur: 'nesne' } })).toMatch(/boşaltılamaz/)
    expect(ihlal([satir('katalog_model_kademe', 'VRT-1#1', 'guc_w', null, 8)])).toMatch(/yalnız boş alana yazılır/)
    expect(ihlal([satir('katalog_model', 'VRT-1', 'teknik.x', null, 1)], { 'katalog_model.teknik.x': { tur: 'uydurma' } })).toMatch(/boşaltmada kullanılamaz/)
  })

  it('hücre kararı: canlı eskiye eşitse yazar, farklıysa dokunmaz, zaten boşsa zaten-yeni; jsonb alanı anahtarıyla çıkar', () => {
    expect(hucreKarari('Eski', bosalt)).toEqual({ durum: 'yazilacak', onceki: 'Eski', yeniKolon: null })
    expect(hucreKarari('Başka', bosalt).durum).toBe('dolu-farkli')
    expect(hucreKarari(null, bosalt).durum).toBe('zaten-yeni')
    const t = satir('katalog_model', 'VRT-1', 'teknik.a', null, 1)
    expect(hucreKarari({ a: 1, b: 2 }, t)).toMatchObject({ durum: 'yazilacak', yeniKolon: { b: 2 } })
    expect(hucreKarari({ a: 9 }, t).durum).toBe('dolu-farkli')
  })

  it('geri alma: boş hücre eski değere döner; sonradan dolmuşsa atlanır', () => {
    expect(hucreGeriAl(null, bosalt)).toEqual({ durum: 'geri', yeniKolon: 'Eski' })
    expect(hucreGeriAl('Yeni yazılmış', bosalt)).toEqual({ durum: 'atla' })
    const t = satir('katalog_model', 'VRT-1', 'teknik.a', null, 1)
    expect(hucreGeriAl({ b: 2 }, t)).toEqual({ durum: 'geri', yeniKolon: { b: 2, a: 1 } })
    expect(hucreGeriAl({ a: 7 }, t)).toEqual({ durum: 'atla' })
  })
})

describe('KTL-334: yazıcı bağlantısı (calis, durumlu sahte Supabase)', () => {
  const dizinler: string[] = []
  const hatalar: string[] = []
  beforeEach(() => {
    hatalar.length = 0
    vi.stubEnv('SUPABASE_URL', 'http://sahte.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'x')
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation((m: unknown) => { hatalar.push(String(m)) })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    for (const d of dizinler.splice(0)) rmSync(d, { recursive: true, force: true })
  })

  const ANAHTAR: Record<string, string> = { katalog_aile: 'kod', katalog_model: 'sku', katalog_ozellik: 'anahtar', icerik_yazi: 'kod' }
  const CANLI = () => ({
    katalog_aile: [{ kod: 'lineo', durum: 'yayinda', aciklama_tr: null, kisa_ad_en: 'Eski' }] as Kayit[],
    katalog_model: [{ sku: 'VRT-1', durum: 'yayinda', sira: null, teknik: { a: 1, b: 2 } }] as Kayit[],
  })
  const SATIRLAR = () => [
    satir('katalog_aile', 'lineo', 'aciklama_tr', 'Yeni açıklama', null),
    satir('katalog_aile', 'lineo', 'kisa_ad_en', null, 'Eski'),
    satir('katalog_model', 'VRT-1', 'sira', 3, null),
    satir('katalog_model', 'VRT-1', 'teknik.a', null, 1),
  ]

  interface Ayar { eski?: (kuru: boolean, kolon: string, eski: unknown) => unknown; uygulama?: (satirlar: Kayit[]) => boolean }
  function kur(satirlar = SATIRLAR(), canli: Record<string, Kayit[]> = CANLI()) {
    const ayar: Ayar = {}
    const yazmalar: { p_tablo: string; p_satirlar: Kayit[] }[] = []
    vi.stubGlobal('fetch', async (u: string, o: { body?: string } = {}) => {
      const yanit = (g: unknown) => ({ ok: true, status: 200, json: async () => structuredClone(g) })
      const url = String(u)
      if (url.includes('/rpc/katalog_yukle')) {
        const b = JSON.parse(o.body ?? '{}') as { p_tablo: string; p_satirlar: Kayit[]; p_kuru_kosu: boolean }
        const k = ANAHTAR[b.p_tablo]
        const rapor = b.p_satirlar.map((r, sira) => {
          const m = canli[b.p_tablo].find((x) => x[k] === r[k]) ?? {}
          const fark = Object.fromEntries(Object.keys(r).filter((c) => c !== k).map((c) => [c, { eski: ayar.eski ? ayar.eski(b.p_kuru_kosu, c, m[c] ?? null) : (m[c] ?? null), yeni: r[c] }]))
          return { sira, fark }
        })
        if (!b.p_kuru_kosu) {
          yazmalar.push(b)
          if (ayar.uygulama?.(b.p_satirlar) !== false) for (const r of b.p_satirlar) Object.assign(canli[b.p_tablo].find((x) => x[k] === r[k]) ?? {}, r)
        }
        return yanit({ ok: true, ozet: { toplam: b.p_satirlar.length, guncelle: b.p_satirlar.length }, satirlar: rapor })
      }
      if (url.includes('/rest/v1/katalog_ozellik?select=anahtar&')) return yanit([{ anahtar: 'a' }])
      const tablo = /\/rest\/v1\/([a-z_]+)\?/.exec(url)?.[1] ?? ''
      const k = ANAHTAR[tablo]
      const liste = decodeURIComponent(url.split(`&${k}=in.(`)[1]?.split(')')[0] ?? '').split(',')
      return yanit((canli[tablo] ?? []).filter((x) => liste.includes(String(x[k]))))
    })
    const cikti = mkdtempSync(join(tmpdir(), 'ktl334-'))
    dizinler.push(cikti)
    const p = paket(satirlar)
    const yol = join(cikti, 'p.json')
    writeFileSync(yol, JSON.stringify(p))
    const bul = (on: string) => readdirSync(cikti).filter((f: string) => f.startsWith(on)).sort().at(-1) ?? ''
    const kos = (...ek: string[]) => calis(argumanlar(['--paket', 'deneme-duz', '--cikti', cikti, ...ek]), p as never, yol)
    return {
      ayar, canli, yazmalar,
      kuru: () => kos(),
      yaz: () => kos('--apply', '--beklenen-ozet', paketOzeti(yol)),
      geri: () => kos('--rollback', join(cikti, bul('yedek-')), '--beklenen-ozet', paketOzeti(yol)),
      geriDosyasi: () => JSON.parse(readFileSync(join(cikti, bul('geri-alma-')), 'utf8')) as { atlanan: { neden: string }[]; dogrulanamayan: string[] },
    }
  }

  it('paket kuralları temiz ve kuru koşu çıkış 0, hiçbir yazım yok', async () => {
    expect(paketIhlalleri(paket(SATIRLAR()))).toEqual([])
    const s = kur()
    expect(await s.kuru()).toBe(0)
    expect(s.yazmalar).toEqual([])
    expect(s.canli).toEqual(CANLI())
  })

  it('dolu farklı hücre (doldurma ve boşaltma): çıkış 3, hiçbir yazım yok', async () => {
    for (const degis of [(c: ReturnType<typeof CANLI>) => { c.katalog_aile[0].aciklama_tr = 'Başkası' }, (c: ReturnType<typeof CANLI>) => { c.katalog_aile[0].kisa_ad_en = 'Başkası' }]) {
      const canli = CANLI()
      degis(canli)
      const s = kur(SATIRLAR(), canli)
      expect(await s.yaz()).toBe(3)
      expect(s.yazmalar).toEqual([])
    }
  })

  it('yazım düz kolonları doldurur ve boşaltır; geri alma eski hâle döndürür ve geri okur, çıkış 0', async () => {
    const s = kur()
    expect(await s.yaz()).toBe(0)
    expect(s.canli.katalog_aile[0]).toMatchObject({ aciklama_tr: 'Yeni açıklama', kisa_ad_en: null })
    expect(s.canli.katalog_model[0]).toMatchObject({ sira: 3, teknik: { b: 2 } })
    expect(await s.geri()).toBe(0)
    expect(s.canli).toEqual(CANLI())
    expect(s.geriDosyasi()).toEqual({ atlanan: [], dogrulanamayan: [] })
  })

  it('özellik sözlüğü ve rehber yazısı: kendi anahtar kolonlarıyla yazılır; yayında olmayan yazı çıkış 3', async () => {
    const satirlar = [satir('katalog_ozellik', 'voltage_v', 'etiket_tr', 'Gerilim', 'Voltaj'), satir('icerik_yazi', 'sessiz-fan-secimi', 'baslik_en', 'How to choose', null)]
    const canli = (durum: string): Record<string, Kayit[]> => ({ katalog_ozellik: [{ anahtar: 'voltage_v', durum: 'taslak', etiket_tr: 'Voltaj' }], icerik_yazi: [{ kod: 'sessiz-fan-secimi', durum, baslik_en: null }] })
    const s = kur(satirlar, canli('yayinda'))
    expect(await s.yaz()).toBe(0)
    expect(s.yazmalar.map((y) => y.p_satirlar[0])).toEqual([{ anahtar: 'voltage_v', etiket_tr: 'Gerilim' }, { kod: 'sessiz-fan-secimi', baslik_en: 'How to choose' }])
    expect(await kur(satirlar, canli('taslak')).yaz()).toBe(3)
  })

  it('geri alma: sonradan değişen ve sonradan dolan hücre atlanır → dosya yazılır, çıkış 1, KISMİ uyarısı', async () => {
    const s = kur()
    expect(await s.yaz()).toBe(0)
    s.canli.katalog_aile[0].aciklama_tr = 'Panelde değişti'
    s.canli.katalog_aile[0].kisa_ad_en = 'Panelde dolduruldu'
    expect(await s.geri()).toBe(1)
    expect(s.canli.katalog_aile[0]).toMatchObject({ aciklama_tr: 'Panelde değişti', kisa_ad_en: 'Panelde dolduruldu' })
    expect(s.canli.katalog_model[0]).toMatchObject({ sira: null, teknik: { a: 1, b: 2 } })
    expect(s.geriDosyasi().atlanan).toHaveLength(2)
    expect(hatalar.join('\n')).toMatch(/GERİ ALMA KISMİ: 2 satır atlandı/)
  })

  it('geri alma: canlıda olmayan satır, boşaltılmış hücresi "boş" diye geri yazılmaz; atlanır, çıkış 1', async () => {
    const s = kur()
    expect(await s.yaz()).toBe(0)
    s.canli.katalog_aile.length = 0
    s.yazmalar.length = 0
    expect(await s.geri()).toBe(1)
    expect(s.yazmalar.map((y) => y.p_tablo)).toEqual(['katalog_model'])
    expect(s.geriDosyasi().atlanan.map((x) => x.neden)).toEqual(['satır canlıda yok', 'satır canlıda yok'])
  })

  it('geri alma: RPC başarılı der ama canlı dönmezse geri okuma yakalar, çıkış 1', async () => {
    const s = kur()
    expect(await s.yaz()).toBe(0)
    s.ayar.uygulama = (satirlar) => !('sku' in satirlar[0])
    expect(await s.geri()).toBe(1)
    expect(s.geriDosyasi().dogrulanamayan).toEqual(['katalog_model/VRT-1.sira', 'katalog_model/VRT-1.teknik'])
    expect(hatalar.join('\n')).toMatch(/GERİ ALMA DOĞRULANAMADI/)
  })

  it('yazım sonrası geri okuma: boşaltma canlıya işlemezse ya da satır okunamazsa çıkış 1', async () => {
    const islemez = kur()
    islemez.ayar.uygulama = () => false
    expect(await islemez.yaz()).toBe(1)
    const kaybolur = kur([satir('katalog_aile', 'lineo', 'kisa_ad_en', null, 'Eski')])
    kaybolur.ayar.uygulama = () => { kaybolur.canli.katalog_aile.length = 0; return false }
    expect(await kaybolur.yaz()).toBe(1)
  })

  it('son denetim: kuru koşuda RPC eski değeri beklenenden farklıysa (düz kolon, boşaltma, teknik alanı) çıkış 3, yazım yok', async () => {
    for (const [kolon, baska] of [['aciklama_tr', 'Dolmuş'], ['kisa_ad_en', 'Başkası'], ['sira', 9], ['teknik', { a: 5, b: 2 }]] as const) {
      const s = kur()
      s.ayar.eski = (_kuru, c, eski) => (c === kolon ? baska : eski)
      expect(await s.yaz(), kolon).toBe(3)
      expect(s.yazmalar, kolon).toEqual([])
    }
  })

  it('son denetim: yazımın kendi raporu boşaltılan hücrede başka eski değer bildirirse çıkış 1', async () => {
    const s = kur()
    s.ayar.eski = (kuru, c, eski) => (!kuru && c === 'kisa_ad_en' ? 'Araya giren' : eski)
    expect(await s.yaz()).toBe(1)
    expect(hatalar.join('\n')).toMatch(/DOLU DEĞER EZİLDİ \(katalog_aile\).*kisa_ad_en/)
  })
})
