import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { geriAlKarari, hedefKarari, manifestIhlalleri, slugAsamasi, slugGeriAsamasi } from '../ktl245-kurallar.mjs'
import { manifestOzeti } from '../ktl245-yaz.mjs'

const KOK = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(KOK, 'ktl245-manifest.json'), 'utf8'))
const betik = readFileSync(join(KOK, 'ktl245-yaz.mjs'), 'utf8')
const kopya = () => JSON.parse(JSON.stringify(manifest))

const eski = { slug_tr: 'avens-qe-b-i-k90-s-2r-banyo-aspiratoru', slug_en: 'avens-qe-b-i-k90-s-2r-bathroom-fan' }
const yeni = { slug_tr: 'avens-qe-b-i-k90-s-2l-banyo-aspiratoru', slug_en: 'avens-qe-b-i-k90-s-2l-bathroom-fan' }

describe('KTL-245 (OPS-854) paketi', () => {
  it('manifest temiz ve başlıktaki özet ve onay numarasıyla eşleşir', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(betik).toMatch(/OPS-ONAY-NO: 854\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(betik)?.[1]).toBe(manifestOzeti())
  })

  it('yalnız dört Extra EU model taslağa çekilir; ErP uyumlu kardeş kodlar pakette yok', () => {
    const t = manifest.satirlar.filter((s: { adim: string }) => s.adim === 'taslak')
    expect(t.map((s: { sku: string }) => s.sku)).toEqual(['VRT-16034', 'VRT-16044', 'VRT-16054', 'VRT-16064'])
    for (const kardes of ['VRT-16008', 'VRT-16018', 'VRT-16028', 'VRT-16035']) expect(manifest.satirlar.map((s: { sku: string }) => s.sku)).not.toContain(kardes)
  })

  it('slug adımı yalnız AVE-11569 ve 2R → 2L; AVE-11568 dokunulmaz', () => {
    const s = manifest.satirlar.filter((x: { adim: string }) => x.adim === 'slug')
    expect(s.map((x: { sku: string; alan: string; yeni: string }) => [x.sku, x.alan, x.yeni])).toEqual([
      ['AVE-11569', 'slug_tr', yeni.slug_tr],
      ['AVE-11569', 'slug_en', yeni.slug_en],
    ])
  })

  it('ihlal yakalanır: başka sku, durum yönü, eski=yeni, eksik satır, yanlış kiracı', () => {
    const a = kopya(); a.satirlar[0].sku = 'VRT-16008'
    expect(manifestIhlalleri(a).join(' ')).toMatch(/bu sku yazılamaz/)
    const b = kopya(); b.satirlar[0].yeni = 'arsiv'
    expect(manifestIhlalleri(b).join(' ')).toMatch(/yalnız yayinda → taslak/)
    const c = kopya(); c.satirlar[4].yeni = c.satirlar[4].eski
    expect(manifestIhlalleri(c).join(' ')).toMatch(/eskiyle aynı/)
    const d = kopya(); d.satirlar.pop()
    expect(manifestIhlalleri(d).join(' ')).toMatch(/slug: 1 satır, beklenen 2/)
    const e = kopya(); e.kiraci = 'x'
    expect(manifestIhlalleri(e).join(' ')).toMatch(/onaylı kiracı değil/)
  })

  it('eski değer kilidi: yalnız yayinda iken yazılır, başka hâlde durdurur', () => {
    const s = { eski: 'yayinda', yeni: 'taslak' }
    expect(hedefKarari('yayinda', s).durum).toBe('yazilacak')
    expect(hedefKarari('taslak', s).durum).toBe('zaten-yeni')
    expect(hedefKarari('arsiv', s).durum).toBe('beklenmeyen')
    expect(geriAlKarari('taslak', s).eylem).toBe('geri')
    expect(geriAlKarari('yayinda', s).eylem).toBe('atla')
  })

  it('slug geçişi üç aşamadır ve yarıda kesilince kaldığı yerden sürer; bilinmeyen hâl durdurur', () => {
    expect(slugAsamasi({ durum: 'yayinda', ...eski }, eski, yeni)).toBe('taslak-yap')
    expect(slugAsamasi({ durum: 'taslak', ...eski }, eski, yeni)).toBe('slug-yaz')
    expect(slugAsamasi({ durum: 'taslak', ...yeni }, eski, yeni)).toBe('yayina-al')
    expect(slugAsamasi({ durum: 'yayinda', ...yeni }, eski, yeni)).toBe('bitti')
    expect(slugAsamasi({ durum: 'yayinda', slug_tr: eski.slug_tr, slug_en: yeni.slug_en }, eski, yeni)).toBe('hata')
    expect(slugAsamasi(undefined, eski, yeni)).toBe('hata')
    expect(slugGeriAsamasi({ durum: 'yayinda', ...yeni }, eski, yeni)).toBe('taslak-yap')
    expect(slugGeriAsamasi({ durum: 'taslak', ...yeni }, eski, yeni)).toBe('slug-eski')
    expect(slugGeriAsamasi({ durum: 'taslak', ...eski }, eski, yeni)).toBe('yayina-al')
    expect(slugGeriAsamasi({ durum: 'yayinda', ...eski }, eski, yeni)).toBe('bitti')
  })

  it('ara adım hatasında slug geçişi eski hâle döner (her ara durumdan), bilinmeyen hâlde yazmaz', async () => {
    const { slugGeriDon } = await import('../ktl245-yaz.mjs')
    const kos = async (bas: Record<string, string>) => {
      const depo = { sku: 'AVE-11569', ...bas } as Record<string, string>
      const yazilan: Record<string, string>[] = []
      const son = await slugGeriDon({
        sku: 'AVE-11569', eski, yeni,
        oku: async () => ({ ...depo }),
        yaz: async (s: Record<string, string>) => { yazilan.push(s); Object.assign(depo, s) },
      })
      return { son, depo, yazilan }
    }
    // aşama 1 yazıldı (taslak, eski slug) → yayına al
    const a = await kos({ durum: 'taslak', ...eski })
    expect([a.son, a.depo.durum, a.depo.slug_tr]).toEqual(['bitti', 'yayinda', eski.slug_tr])
    // aşama 2 yazıldı (taslak, yeni slug) → eski slug, sonra yayına al
    const b = await kos({ durum: 'taslak', ...yeni })
    expect([b.son, b.depo.durum, b.depo.slug_tr, b.depo.slug_en, b.yazilan.length]).toEqual(['bitti', 'yayinda', eski.slug_tr, eski.slug_en, 2])
    // aşama 3 yazıldı (yayında, yeni slug) → baştan geri
    const c = await kos({ durum: 'yayinda', ...yeni })
    expect([c.son, c.depo.durum, c.depo.slug_tr, c.yazilan.length]).toEqual(['bitti', 'yayinda', eski.slug_tr, 3])
    // zaten eski hâl: hiçbir şey yazılmaz
    const d = await kos({ durum: 'yayinda', ...eski })
    expect([d.son, d.yazilan.length]).toEqual(['bitti', 0])
    // ne eski ne yeni: DURUR
    const e = await kos({ durum: 'yayinda', slug_tr: 'baska', slug_en: 'baska' })
    expect([e.son, e.yazilan.length]).toEqual(['hata', 0])
  })

  it('onaysız yazım reddedilir (--apply ve --rollback özet ve onay ister)', async () => {
    const { yazimOnayi } = await import('../ktl245-yaz.mjs')
    expect(() => yazimOnayi({ apply: true }, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, "beklenen-ozet": "a".repeat(64) }, {} as NodeJS.ProcessEnv)).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ apply: false }, {} as NodeJS.ProcessEnv)).not.toThrow()
  })
})
