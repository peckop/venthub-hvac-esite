// KTL-306 D1a-1: genel yazıcıda ONAY SIRASI. Ağ istemcisi sahte verilir; gerçek betik koşmaz, ağa çıkmaz, canlıya dokunmaz.
// Kanıtlanan: onay reddedilirse (ya da özet/yedek kapıları tutmazsa) hiçbir ağ isteği atılmaz; onay verilirse istek atılır (test boş geçmez).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { argumanlar, calis, paketOzeti, paketYolu } from '../veri-paketi-yaz.mjs'
import { readFileSync } from 'node:fs'

interface Cagri { url: string; yontem: string; govde: string }
interface Onay { izin: boolean; sebep: string; yol?: string }
interface SahteSecenek { method?: string; body?: string }

const ENV: NodeJS.ProcessEnv = { SUPABASE_URL: 'http://sahte.test', SUPABASE_SERVICE_ROLE_KEY: 'sahte-anahtar' }
const yol = paketYolu('ktl305-guc-akim-besleme')
const paket = JSON.parse(readFileSync(yol, 'utf8'))
const ozet = paketOzeti(yol)

function sahteAg(olaylar: string[] = []) {
  const cagrilar: Cagri[] = []
  const ag = async (url: string, secenek: SahteSecenek = {}) => {
    olaylar.push('ag')
    cagrilar.push({ url, yontem: secenek.method ?? 'GET', govde: secenek.body ?? '' })
    const govde = url.includes('rpc/katalog_yukle') ? { ok: true, ozet: { toplam: 0 }, satirlar: [] } : []
    return { ok: true, status: 200, json: async () => govde }
  }
  return { ag, cagrilar }
}

describe('veri-paketi-yaz.mjs · onay sırası (sahte ağ istemcisi)', () => {
  let gecici = ''
  beforeAll(() => {
    gecici = mkdtempSync(join(tmpdir(), 'vp-sira-'))
  })
  afterAll(() => {
    rmSync(gecici, { recursive: true, force: true })
  })
  const arg = (...ek: string[]) => argumanlar(['--paket', 'x', '--cikti', gecici, ...ek])
  const red = (): Onay => ({ izin: false, sebep: 'sahte red' })
  const izin = (): Onay => ({ izin: true, sebep: 'sahte izin', yol: 'anahtar' })

  it('onay reddeder: hata verir, HİÇ ağ isteği atılmaz', async () => {
    const { ag, cagrilar } = sahteAg()
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol, { env: ENV, fetch: ag, onay: red })).rejects.toThrow(/YAZIM ONAYI YOK \(sahte red\)/)
    expect(cagrilar).toHaveLength(0)
  })

  it('--beklenen-ozet yok: onay izin verse bile hiçbir ağ isteği atılmaz', async () => {
    const { ag, cagrilar } = sahteAg()
    await expect(calis(arg('--apply'), paket, yol, { env: ENV, fetch: ag, onay: izin })).rejects.toThrow(/beklenen-ozet/)
    expect(cagrilar).toHaveLength(0)
  })

  it('--beklenen-ozet yanlış: hiçbir ağ isteği atılmaz', async () => {
    const { ag, cagrilar } = sahteAg()
    await expect(calis(arg('--apply', '--beklenen-ozet', 'a'.repeat(64)), paket, yol, { env: ENV, fetch: ag, onay: izin })).rejects.toThrow(/eşleşmiyor/)
    expect(cagrilar).toHaveLength(0)
  })

  it('geri alma: yedek paketle uyuşmuyorsa hiçbir ağ isteği atılmaz', async () => {
    const yedek = join(gecici, 'yedek-uyumsuz.json')
    writeFileSync(yedek, JSON.stringify({ hucreler: [{ tablo: 'katalog_model', anahtar: 'PAKETTE-YOK', hucre: 'teknik.rated_power_w' }] }))
    const { ag, cagrilar } = sahteAg()
    await expect(calis(arg('--rollback', yedek, '--beklenen-ozet', ozet), paket, yol, { env: ENV, fetch: ag, onay: izin })).rejects.toThrow(/yedek paketle uyuşmuyor/)
    expect(cagrilar).toHaveLength(0)
  })

  it('başlık numarası paketle uyuşmuyorsa onay çağrılmadan durur, ağ isteği atılmaz', async () => {
    const olaylar: string[] = []
    const { ag, cagrilar } = sahteAg(olaylar)
    const onay = (): Onay => { olaylar.push('onay'); return izin() }
    await expect(calis(arg('--apply', '--beklenen-ozet', ozet), { ...paket, onay_no: '909' }, yol, { env: ENV, fetch: ag, onay })).rejects.toThrow(/UYUŞMUYOR/)
    expect(cagrilar).toHaveLength(0)
    expect(olaylar).toEqual([])
  })

  it('sahte onay + gerçek fetch: ilk satırda reddedilir, hiçbir istek atılmaz (onaysız canlı yazım yolu yok)', async () => {
    const gercek = globalThis.fetch
    const istekler: string[] = []
    globalThis.fetch = (async (url: string) => { istekler.push(String(url)); throw new Error('ağ kapalı') }) as typeof fetch
    try {
      await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol, { env: ENV, onay: izin })).rejects.toThrow(/ENJEKSİYON REDDEDİLDİ/)
      await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol, { onay: izin, fetch: globalThis.fetch })).rejects.toThrow(/ENJEKSİYON REDDEDİLDİ/)
      await expect(calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol, { env: ENV })).rejects.toThrow(/ENJEKSİYON REDDEDİLDİ/)
    } finally {
      globalThis.fetch = gercek
    }
    expect(istekler).toEqual([])
  })

  it('OLUMLU KONTROL: onay verilince ağ isteği atılır ve onay İLK olaydır (test boş geçmiyor)', async () => {
    const olaylar: string[] = []
    const { ag, cagrilar } = sahteAg(olaylar)
    const onay = (): Onay => { olaylar.push('onay'); return izin() }
    await calis(arg('--apply', '--beklenen-ozet', ozet), paket, yol, { env: ENV, fetch: ag, onay })
    expect(olaylar[0]).toBe('onay')
    expect(cagrilar.length).toBeGreaterThan(0)
  })

  it('kuru koşu (bayraksız): onay sorulmaz ve hiçbir yazma çağrısı (p_kuru_kosu: false) atılmaz', async () => {
    const olaylar: string[] = []
    const { ag, cagrilar } = sahteAg(olaylar)
    const onay = (): Onay => { olaylar.push('onay'); return red() }
    // Sahte canlıda sözlük boş döner: akış sözlük kapısında durur (çıkış 3). Boş geçmemesi için ağ istemcisinin gerçekten çağrıldığı da doğrulanır.
    await calis(arg(), paket, yol, { env: ENV, fetch: ag, onay })
    expect(cagrilar.length).toBeGreaterThan(0)
    expect(cagrilar.every((c) => c.yontem === 'GET')).toBe(true)
    expect(olaylar).not.toContain('onay')
    expect(cagrilar.filter((c) => c.yontem === 'POST' && c.govde.includes('"p_kuru_kosu":false'))).toEqual([])
  })
})
