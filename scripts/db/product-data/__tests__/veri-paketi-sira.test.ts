/**
 * KTL-306 D1a-1: genel yazıcıda ONAY SIRASI ve yazma davranışı. Üretim dosyasında enjeksiyon parametresi YOKTUR (OPS kararı, 24 Aralık):
 * onay modülü vitest modül taklidiyle, ağ `vi.stubGlobal('fetch', …)` ile değiştirilir; sahte onay yalnız test koşucusunda vardır.
 * Sahte Supabase durumludur (RPC yazınca "canlı" değişir); gerçek ağa, gerçek canlıya ve UnoPIM'e çıkmaz.
 * Kanıtlanan: onay reddederse (ya da özet/yedek/başlık kapıları tutmazsa) hiçbir ağ isteği atılmaz; onay verilirse önce kuru koşu RPC'si
 * (p_kuru_kosu: true), sonra yazma RPC'si (false) gelir; geri alma yazılan değer yerindeyse eski hâle çevirir, sonradan değişene dokunmaz.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { argumanlar, calis, paketOzeti, paketYolu } from '../veri-paketi-yaz.mjs'

interface Onay { izin: boolean; sebep: string; yol?: string }
interface Cagri { url: string; yontem: string; govde: string }
interface Satir { tablo: string; anahtar: string; hucre: string; yeni: unknown; beklenen_eski: unknown }
interface Paket { paket: string; onay_no: string; kiraci: string; satirlar: Satir[] }
interface Yukleme { p_satirlar: Array<Record<string, unknown>>; p_kuru_kosu: boolean }

const durum = vi.hoisted(() => ({
  onay: { izin: true, sebep: 'sahte izin', yol: 'anahtar' } as { izin: boolean; sebep: string; yol?: string },
  isaret: true,
  paketNo: '908' as string | null,
  olaylar: [] as string[],
  argumanlar: [] as Array<{ argv: string[]; isNo: string | undefined }>,
}))
vi.mock('../_ops-onay.mjs', () => ({
  betikIsaretiPaket: () => durum.isaret,
  paketOnayNo: (ad: string | undefined) => {
    durum.olaylar.push(`paketOnayNo:${ad}`)
    return durum.paketNo
  },
  onayDurumu: (argv: string[], _env: unknown, _dosya: unknown, secenek?: { isNo?: string }): Onay => {
    durum.olaylar.push('onay')
    durum.argumanlar.push({ argv, isNo: secenek?.isNo })
    return durum.onay
  },
}))

const yol = paketYolu('ktl305-guc-akim-besleme')
const paket = JSON.parse(readFileSync(yol, 'utf8')) as Paket
const ozet = paketOzeti(yol)
const alan = (hucre: string) => hucre.split('.')[1] ?? ''

/** Durumlu sahte Supabase: katalog_model satırları (yayında, teknik boş), sözlük ve katalog_yukle RPC'si. */
function sahteSupabase(eskiDolu?: (cagriNo: number, kuru: boolean) => boolean | 'baska-alan') {
  let rpcNo = 0
  const cagrilar: Cagri[] = []
  const canli = new Map<string, Record<string, unknown>>()
  for (const s of paket.satirlar) if (!canli.has(s.anahtar)) canli.set(s.anahtar, {})
  const anahtarlar = [...new Set(paket.satirlar.map((s) => alan(s.hucre)))]
  const yanit = (g: unknown) => ({ ok: true, status: 200, json: async () => g })
  const ag = async (girdi: string | URL | Request, secenek?: RequestInit) => {
    const url = String(girdi)
    const yontem = secenek?.method ?? 'GET'
    const govde = typeof secenek?.body === 'string' ? secenek.body : ''
    durum.olaylar.push('ag')
    cagrilar.push({ url, yontem, govde })
    if (url.includes('/rpc/katalog_yukle')) {
      const y = JSON.parse(govde) as Yukleme
      // gerçek RPC her giriş satırı için bir rapor satırı döner ve fark.eski bütün kolonu (yazımdan ÖNCEKİ değer) bildirir
      const onceki = new Map(y.p_satirlar.map((r) => [String(r.sku), { ...canli.get(String(r.sku)) }]))
      if (!y.p_kuru_kosu) for (const r of y.p_satirlar) canli.set(String(r.sku), { ...(r.teknik as Record<string, unknown>) })
      rpcNo += 1
      const dolu = eskiDolu?.(rpcNo, y.p_kuru_kosu)
      const satirlar = y.p_satirlar.map((r, sira) => {
        const eski = onceki.get(String(r.sku)) ?? {}
        if (dolu === true) Object.assign(eski, Object.fromEntries(paket.satirlar.filter((s) => s.anahtar === r.sku).map((s) => [alan(s.hucre), 1])))
        if (dolu === 'baska-alan') Object.assign(eski, { paket_disi_alan: 99 })
        return { sira: sira + 1, fark: { teknik: { eski, yeni: r.teknik } } }
      })
      return yanit({ ok: true, ozet: { toplam: y.p_satirlar.length }, satirlar })
    }
    if (url.includes('/rest/v1/katalog_ozellik')) return yanit(anahtarlar.map((anahtar) => ({ anahtar })))
    if (url.includes('/rest/v1/katalog_model')) {
      const liste = decodeURIComponent(url.split('sku=in.(')[1]?.split(')')[0] ?? '').split(',')
      return yanit(liste.filter((s) => canli.has(s)).map((sku) => ({ sku, durum: 'yayinda', teknik: canli.get(sku) })))
    }
    return yanit([])
  }
  return { ag, cagrilar, canli }
}
const yazmalar = (c: Cagri[], kuru: boolean) => c.filter((x) => x.yontem === 'POST' && (JSON.parse(x.govde) as Yukleme).p_kuru_kosu === kuru)
const sonYedek = (dizin: string) => readdirSync(dizin).filter((f: string) => f.startsWith('yedek-ktl305-guc-akim-besleme-')).sort().at(-1)

describe('veri-paketi-yaz.mjs · onay sırası ve yazma (sahte onay modülü + sahte ağ)', () => {
  let gecici = ''
  beforeAll(() => {
    gecici = mkdtempSync(join(tmpdir(), 'vp-sira-'))
  })
  afterAll(() => {
    rmSync(gecici, { recursive: true, force: true })
  })
  beforeEach(() => {
    vi.stubEnv('SUPABASE_URL', 'http://sahte.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sahte-anahtar')
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    durum.onay = { izin: true, sebep: 'sahte izin', yol: 'anahtar' }
    durum.isaret = true
    durum.paketNo = '908'
    durum.olaylar.length = 0
    durum.argumanlar.length = 0
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const arg = (...ek: string[]) => argumanlar(['--paket', 'ktl305-guc-akim-besleme', '--cikti', gecici, ...ek])

  it('onay reddeder: hata verir, HİÇ ağ isteği atılmaz', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    durum.onay = { izin: false, sebep: 'sahte red' }
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).rejects.toThrow(/YAZIM ONAYI YOK \(sahte red\)/)
    expect(s.cagrilar).toHaveLength(0)
    expect(durum.olaylar).toEqual(['paketOnayNo:ktl305-guc-akim-besleme', 'onay'])
  })

  it('--beklenen-ozet yok: onay izin verse bile hiçbir ağ isteği atılmaz', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    await expect(calis(arg('--apply'), paket, yol)).rejects.toThrow(/beklenen-ozet/)
    expect(s.cagrilar).toHaveLength(0)
  })

  it('--beklenen-ozet yanlış: hiçbir ağ isteği atılmaz', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    await expect(calis(arg('--apply', '--beklenen-ozet', 'a'.repeat(64)), paket, yol)).rejects.toThrow(/eşleşmiyor/)
    expect(s.cagrilar).toHaveLength(0)
  })

  it('geri alma: yedek paketle uyuşmuyorsa hiçbir ağ isteği atılmaz', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    const yedek = join(gecici, 'yedek-uyumsuz.json')
    writeFileSync(yedek, JSON.stringify({ hucreler: [{ tablo: 'katalog_model', anahtar: 'PAKETTE-YOK', hucre: 'teknik.rated_power_w' }] }))
    await expect(calis(arg('--rollback', yedek, '--beklenen-ozet', ozet), paket, yol)).rejects.toThrow(/yedek paketle uyuşmuyor/)
    expect(s.cagrilar).toHaveLength(0)
  })

  it('başlıkta `OPS-ONAY-NO: paket` işareti yoksa numara sorulmadan ve onay çağrılmadan durur, ağ isteği atılmaz', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    durum.isaret = false
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).rejects.toThrow(/BAŞLIK İŞARETİ YOK/)
    expect(s.cagrilar).toHaveLength(0)
    expect(durum.olaylar).toEqual([])
  })

  it('paketOnayNo null dönerse (master çifti doğrulanamadı) HİÇBİR yazım yapılmaz: anahtar yolu (YOL 1) dahil, onay modülüne bile gidilmez, ağ isteği atılmaz', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    durum.paketNo = null
    durum.onay = { izin: true, sebep: 'anahtar tamam', yol: 'anahtar' }
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).rejects.toThrow(/doğrulanamadı/)
    expect(durum.argumanlar).toEqual([])
    expect(s.cagrilar).toHaveLength(0)
  })

  it("paketOnayNo paketin onay_no değerinden farklı bir numara dönerse (YOL 1 anahtar geçerli olsa bile) hiçbir yazım yapılmaz", async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    durum.paketNo = '909'
    durum.onay = { izin: true, sebep: 'anahtar tamam', yol: 'anahtar' }
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).rejects.toThrow(/doğrulanamadı/)
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), { ...paket, onay_no: '909' }, yol)).resolves.toBe(0) // numara master ile tutuyorsa geçer (olumlu kontrol)
    expect(s.cagrilar.length).toBeGreaterThan(0)
  })

  it('kuru koşu (bayraksız): onay sorulmaz, en az bir okuma ve en az bir p_kuru_kosu:true isteği atılır, yazma (false) isteği yok, canlı değişmez', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    expect(await calis(arg(), paket, yol)).toBe(0)
    expect(durum.olaylar).not.toContain('onay')
    expect(s.cagrilar.length).toBeGreaterThan(0)
    expect(yazmalar(s.cagrilar, true).length).toBeGreaterThan(0)
    expect(yazmalar(s.cagrilar, false)).toEqual([])
    expect([...s.canli.values()].every((t) => Object.keys(t).length === 0)).toBe(true)
  })

  it("yazım: onay İLK olay, yazma RPC'sinden önce yalnız kuru koşular gelir, canlıya paket değerleri yazılır; geri alma yazılan değeri eski hâle (boş) çevirir", async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    expect(await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).toBe(0)
    expect(durum.olaylar.slice(0, 2)).toEqual(['paketOnayNo:ktl305-guc-akim-besleme', 'onay'])
    expect(durum.olaylar.indexOf('onay')).toBeLessThan(durum.olaylar.indexOf('ag'))
    expect(durum.argumanlar).toEqual([{ argv: ['--apply'], isNo: '908' }])
    const postlar = s.cagrilar.filter((c) => c.yontem === 'POST').map((c) => (JSON.parse(c.govde) as Yukleme).p_kuru_kosu)
    expect(postlar).toContain(true)
    expect(postlar).toContain(false)
    expect(postlar.slice(0, postlar.indexOf(false)).every((k) => k)).toBe(true)
    for (const sat of paket.satirlar) expect(s.canli.get(sat.anahtar)?.[alan(sat.hucre)]).toEqual(sat.yeni)

    const yedek = sonYedek(gecici)
    expect(yedek).toBeTruthy()
    s.cagrilar.length = 0
    durum.olaylar.length = 0
    durum.argumanlar.length = 0
    expect(await calis(arg('--rollback', join(gecici, String(yedek)), '--beklenen-ozet', ozet), paket, yol)).toBe(0)
    expect(durum.olaylar.slice(0, 2)).toEqual(['paketOnayNo:ktl305-guc-akim-besleme', 'onay'])
    expect(durum.olaylar.indexOf('onay')).toBeLessThan(durum.olaylar.indexOf('ag'))
    expect(durum.argumanlar).toEqual([{ argv: ['--rollback'], isNo: '908' }])
    expect(yazmalar(s.cagrilar, false).length).toBeGreaterThan(0)
    expect([...s.canli.values()].every((t) => Object.keys(t).length === 0)).toBe(true)
  })

  it('KTL-309 yarış 1: ilk kuru koşu temiz, onaydan ve yedekten sonra yazım öncesi kuru koşuda hücre dolmuş → yazma RPC hiç çağrılmaz, çıkış 3', async () => {
    const s = sahteSupabase((no, kuru) => kuru && no >= 3) // 51 model = 2 dilim: çağrı 1-2 plan kuru koşusu (temiz), 3-4 yazım öncesi yeniden kuru koşu (dolu)
    vi.stubGlobal('fetch', s.ag)
    expect(await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).toBe(3)
    expect(yazmalar(s.cagrilar, false)).toEqual([])
    expect([...s.canli.values()].every((t) => Object.keys(t).length === 0)).toBe(true)
  })

  it('KTL-309 yarış 2: kuru koşular temiz, yazımın kendi raporu dolu eski değer bildirir (son pencerede ezme) → çıkış 1 ve ezilen değerler dosyaya yazılır', async () => {
    const s = sahteSupabase((no, kuru) => !kuru && no === 5)
    vi.stubGlobal('fetch', s.ag)
    for (const f of readdirSync(gecici)) if (f.startsWith('ezilen-ktl305-guc-akim-besleme-')) rmSync(join(gecici, f))
    expect(await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).toBe(1)
    const ezilen = readdirSync(gecici).filter((f: string) => f.startsWith('ezilen-ktl305-guc-akim-besleme-'))
    expect(ezilen.length).toBeGreaterThan(0)
    // dosya içeriği: bütün kolonun ezilen eski hâli ve hangi hücre (denetçi F3/F6)
    const icerik = JSON.parse(readFileSync(join(gecici, String(ezilen.at(-1))), 'utf8')) as { tablo: string; ezilen: Array<{ anahtar: string; kolonEski: Record<string, unknown> }> }
    expect(icerik.tablo).toBe('katalog_model')
    expect(icerik.ezilen.length).toBeGreaterThan(0)
    expect(icerik.ezilen.every((e) => e.kolonEski !== null && typeof e.kolonEski === 'object' && Object.values(e.kolonEski).includes(1))).toBe(true)
    const hata = vi.mocked(console.error).mock.calls.map((c: unknown[]) => String(c[0])).join('\n')
    expect(hata).toMatch(/yazılan tablolar: katalog_model · YAZILMAYAN: yok/)
  })

  it('KTL-309 F1: paketin yazmadığı BAŞKA alana gelen yazım (bütün kolon değişmiş) plan kuru koşusunda yakalanır → çıkış 3, hiçbir şey yazılmaz', async () => {
    const s = sahteSupabase((no, kuru) => kuru && no === 1 ? 'baska-alan' : false)
    vi.stubGlobal('fetch', s.ag)
    expect(await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).toBe(3)
    expect(yazmalar(s.cagrilar, false)).toEqual([])
    expect([...s.canli.values()].every((t) => Object.keys(t).length === 0)).toBe(true)
  })

  it('KTL-309 F2: satırın bir hücresi zaten yeni hâlde (önceki kısmi koşu) ve ötekisi yazılacaksa yanlış alarm yok; yeniden koşu temiz biter', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    const cokHucreli = paket.satirlar.find((x) => paket.satirlar.filter((y) => y.anahtar === x.anahtar).length > 1)
    expect(cokHucreli).toBeTruthy()
    if (!cokHucreli) return
    s.canli.set(cokHucreli.anahtar, { [alan(cokHucreli.hucre)]: cokHucreli.yeni }) // bu hücre zaten yeni
    expect(await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).toBe(0)
    for (const sat of paket.satirlar) expect(s.canli.get(sat.anahtar)?.[alan(sat.hucre)]).toEqual(sat.yeni)
  })

  it('KTL-309 F5: RPC raporu gönderilenden az satır dönerse (eksik dilim) eski değer denetimi sessiz geçmez', async () => {
    const s = sahteSupabase()
    const gercek = s.ag
    vi.stubGlobal('fetch', async (g: string | URL | Request, o?: RequestInit) => {
      const r = await gercek(g, o)
      if (!String(g).includes('/rpc/katalog_yukle')) return r
      const govde = (await r.json()) as { satirlar: unknown[] }
      return { ok: true, status: 200, json: async () => ({ ...govde, satirlar: govde.satirlar.slice(1) }) }
    })
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).rejects.toThrow()
    expect(yazmalar(s.cagrilar, false)).toEqual([])
  })

  it('geri alma: yazıldıktan sonra canlıda değişen hücreye dokunulmaz, atlanan olduğu için çıkış 1 (KTL-334)', async () => {
    const s = sahteSupabase()
    vi.stubGlobal('fetch', s.ag)
    expect(await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol)).toBe(0)
    const ilk = paket.satirlar[0]
    s.canli.set(ilk.anahtar, { ...s.canli.get(ilk.anahtar), [alan(ilk.hucre)]: 'SONRADAN-DEGISTI' })
    expect(await calis(arg('--rollback', join(gecici, String(sonYedek(gecici))), '--beklenen-ozet', ozet), paket, yol)).toBe(1)
    expect(s.canli.get(ilk.anahtar)?.[alan(ilk.hucre)]).toBe('SONRADAN-DEGISTI')
    expect(vi.mocked(console.error).mock.calls.map((c: unknown[]) => String(c[0])).join('\n')).toMatch(/GERİ ALMA KISMİ: 1 satır atlandı/)
  })
})
