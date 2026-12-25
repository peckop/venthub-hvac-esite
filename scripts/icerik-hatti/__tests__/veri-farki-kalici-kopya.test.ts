/**
 * KTL-321 · Kalıcı prototip kopyasıyla kilit: "bugün A1 = 0"ın prototip tarafı. Kopya (venthub-pdf-ingestor/icerik-kaynak/prototip) yoksa testler ATLANIR
 * ve atlama nedeni yazılır ("ingestor klasörü yok"), sessiz yeşil sayılmaz. Konum: KATALOG_PROTOTIP_KLASORU ya da ~/venthub-pdf-ingestor/icerik-kaynak/prototip.
 *
 * Kapsam sınırı (dürüst): canlı ve UnoPIM değerleri bu testte yok; yani "109 hücre sitede zaten görünür" yarısı (canlıda nominal_* dolu) çevrimdışı kilitlenemez.
 * Burada kilitlenen yarı: GOSTERILMIYOR sınıfındaki 113 hücrenin prototip kopyasında GÖSTERİLMEDİĞİ. Biri gösterilir olursa A1'e döner, test kırmızı verir.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gosterilenKume } from '../veri-farki-kurallar.mjs'

const KOPYA = process.env.KATALOG_PROTOTIP_KLASORU || join(homedir(), 'venthub-pdf-ingestor', 'icerik-kaynak', 'prototip')
const VAR = existsSync(join(KOPYA, 'KAYNAK.json'))
const NEDEN = `ingestor klasörü yok: ${KOPYA} (KAYNAK.json bulunamadı); kalıcı kopya gelince bu test koşar`
const json = (yol: string) => JSON.parse(readFileSync(yol, 'utf8').replace(/^\uFEFF/, ''))
const sha = (yol: string) => createHash('sha256').update(readFileSync(yol)).digest('hex')

describe('kalıcı prototip kopyası ile A1 kilidi', () => {
  it('KAYNAK.json: her dosyanın özeti diskteki dosyayla aynı; sürüm ve kaynak yazılı; eski döküm yok', (ctx) => {
    if (!VAR) return ctx.skip(NEDEN)
    const k = json(join(KOPYA, 'KAYNAK.json'))
    expect(k.prototip_surumu).toMatch(/^\d{10}-[0-9a-f]{4}/)
    expect(k.kaynak_yolu).toBeTruthy()
    const yollar = Object.keys(k.dosyalar)
    expect(yollar.length).toBe(k.dosya_sayisi)
    for (const rel of yollar) expect(sha(join(KOPYA, rel)), rel).toBe(k.dosyalar[rel])
    expect(yollar.some((r) => /katalog-(grup-)?2026|katalog-dizini|ozellik-sozlugu/.test(r))).toBe(false)
  })
  it('GOSTERILMIYOR 113 hücre: prototip kopyasında (föy + kart-dili satırı) hiçbiri gösterilmiyor, yani A1 değil', (ctx) => {
    if (!VAR) return ctx.skip(NEDEN)
    const f = json(join(__dirname, '..', 'veri', 'gosterilmiyor-hucreler-2026-12-25.json'))
    expect(f.hucreler).toHaveLength(f.sayi)
    expect(f.sayi).toBe(113)
    const veri = join(KOPYA, 'veri')
    const bul = (onek: string) => {
      const ad = readdirSync(veri).filter((a: string) => a.startsWith(onek) && a.endsWith('.json')).sort().pop()
      if (!ad) throw new Error(`kopyada ${onek}*.json yok`)
      return json(join(veri, ad))
    }
    const gosterilen = gosterilenKume(bul('teknik-degerler-'), bul('kart-dili-modeller-'))
    const gosterilenler = f.hucreler.filter((h: { sku: string; kural: string }) => gosterilen.has(`${h.sku}|${h.kural}`))
    expect(gosterilenler, 'prototip bu hücreleri artık gösteriyor: A1 adayı, GOSTERILMIYOR listesi güncellenmeli').toEqual([])
  })
  it('kopya, seri dosyası eğrisi (eğri bölümü) için gereken girdileri taşır', (ctx) => {
    if (!VAR) return ctx.skip(NEDEN)
    expect(existsSync(join(KOPYA, 'veri', 'icerik', '_dizin.json'))).toBe(true)
    expect(existsSync(join(KOPYA, 'icerik', 'aile', '_aileler.json'))).toBe(true)
  })
})
