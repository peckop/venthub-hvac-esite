/**
 * ktl241 — Nimus/Nimax ürün kodu düzeltmesi: manifest, aşama kararı, çizim anahtarı taşıma, onay başlığı ve
 * bellek içi sahte katalog üzerinde tam koşu, yarıda kesilen koşunun devamı ve geri alma.
 */
import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { calis } from '../ktl241-yaz.mjs'
import { manifestIhlalleri, modelAsamasi, olcuBirlestir, olcuGeriAl, olcuTemizle, yeniModelSatiri } from '../ktl241-kurallar.mjs'

const dizin = join(__dirname, '..')
const ham = readFileSync(join(dizin, 'ktl241-manifest.json'), 'utf8')
const manifest = JSON.parse(ham)
type Cift = { eski_sku: string; yeni_sku: string; ad: string }
const ciftler: Cift[] = manifest.modeller
const KIRACI = manifest.kiraci

describe('manifest', () => {
  it('temiz: 15 çift, iki baskıda aynı kod, sayfa ve satır var, yeni kod hiçbir eski kodla çakışmaz', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(ciftler).toHaveLength(15)
    expect(ciftler.find((c) => c.eski_sku === 'AVE-NX503490')?.yeni_sku).toBe('AVE-NX5044100')
  })
  it('ihlaller yakalanır: aynı kod, yinelenen yeni kod, seri öneki değişimi, baskı ayrışması, eksik satır', () => {
    const k = () => JSON.parse(ham)
    const a = k(); a.modeller[0].yeni_sku = a.modeller[0].eski_sku
    expect(manifestIhlalleri(a).join()).toMatch(/aynı/)
    const b = k(); b.modeller[1].yeni_sku = b.modeller[2].yeni_sku
    expect(manifestIhlalleri(b).join()).toMatch(/iki kez/)
    const c = k(); c.modeller[1].yeni_sku = 'AVE-NS314290'
    expect(manifestIhlalleri(c).join()).toMatch(/öneki/)
    const d = k(); d.modeller[0].iki_baski_ayrisan_alan = ['debi']
    expect(manifestIhlalleri(d).join()).toMatch(/ayrışan/)
    const e = k(); e.modeller.pop()
    expect(manifestIhlalleri(e).join()).toMatch(/14 model/)
  })
})

describe('aşama kararı', () => {
  const eski = { id: 'e', sku: 'AVE-A1', durum: 'yayinda', aile_id: 'f', ad_tr: 'x', slug_tr: 's', teknik: { a: 1 } }
  const yeni = { ...eski, id: 'y', sku: 'AVE-A2', durum: 'taslak' }
  const k = (no: number, durum = 'taslak') => ({ model_id: 'x', kademe_no: no, etiket_tr: 'e', durum })
  it('yeni yoksa ekle; çocuk eksikse cocuk; tam ise gecis', () => {
    expect(modelAsamasi({ eski }).asama).toBe('ekle')
    expect(modelAsamasi({ eski, yeni, eskiKademe: [k(1, 'yayinda')] }).asama).toBe('cocuk')
    expect(modelAsamasi({ eski, yeni, eskiKademe: [k(1, 'yayinda')], yeniKademe: [k(1)] }).asama).toBe('gecis')
  })
  it('geçiş sonrası: çocuk taslaksa cocuk-yayin, hepsi yayındaysa bitti; çift ve hiç hata verir', () => {
    const e2 = { ...eski, durum: 'taslak' }, y2 = { ...yeni, durum: 'yayinda' }
    expect(modelAsamasi({ eski: e2, yeni: y2, eskiKademe: [k(1, 'yayinda')], yeniKademe: [k(1)] }).asama).toBe('cocuk-yayin')
    expect(modelAsamasi({ eski: e2, yeni: y2, eskiKademe: [k(1, 'yayinda')], yeniKademe: [k(1, 'yayinda')] }).asama).toBe('bitti')
    expect(modelAsamasi({ eski, yeni: { ...yeni, durum: 'yayinda' } }).hata).toMatch(/çift/)
    expect(modelAsamasi({ eski: e2, yeni }).hata).toMatch(/hiç/)
  })
  it('yeni satır eskiden farklıysa (ör. teknik) hata verir; eskinin tekniğine dokunulmaz', () => {
    expect(modelAsamasi({ eski, yeni: { ...yeni, teknik: { a: 2 } } }).hata).toMatch(/teknik/)
    const satir = yeniModelSatiri(eski, 'AVE-A2', 'taslak')
    expect(satir.teknik).toEqual({ a: 1 })
    expect('id' in satir).toBe(false)
  })
})

describe('çizim anahtarı', () => {
  const harita: [string, string][] = [['AVE-A1', 'AVE-A2']]
  it('birleştir: yeni anahtar eklenir, eski kalır; temizle: eski kalkar; geri al: yeni kalkar', () => {
    const o = { harf: ['A'], olcu: { 'AVE-A1': { A: 1 }, 'AVE-B': { A: 2 } } }
    const b = olcuBirlestir(o, harita)
    expect(Object.keys(b!.olcu).sort()).toEqual(['AVE-A1', 'AVE-A2', 'AVE-B'])
    expect(b!.olcu['AVE-A2']).toEqual({ A: 1 })
    expect(olcuBirlestir(b, harita)).toBeNull()
    expect(Object.keys(olcuTemizle(b, harita)!.olcu).sort()).toEqual(['AVE-A2', 'AVE-B'])
    expect(Object.keys(olcuGeriAl(b, harita)!.olcu).sort()).toEqual(['AVE-A1', 'AVE-B'])
    expect(olcuTemizle(o, harita)).toBeNull()
  })
})

/* ───── bellek içi sahte katalog: katalog_yukle davranışını (anahtar eşleme, kısmi güncelleme, ebeveyn yayında kuralı, tek işlem) taklit eder ───── */
function sahteKatalog() {
  let sayac = 0
  const id = () => `id-${++sayac}`
  const modeller = new Map<string, Record<string, unknown>>()
  const kademe: Record<string, unknown>[] = []
  const gorsel: Record<string, unknown>[] = []
  const aile = new Map<string, Record<string, unknown>>()
  for (const c of ciftler) {
    const m = { id: id(), tenant_id: KIRACI, aile_id: c.eski_sku.startsWith('AVE-NS') ? 'a-nimus' : 'a-nimax', sku: c.eski_sku, model_kodu: null, ad_tr: c.ad, ad_en: c.ad, slug_tr: `casals-${c.ad}`, slug_en: `casals-${c.ad}`, teknik: { debi: 1, kod: c.eski_sku }, ekstra: null, kontrol: null, kaynak: 'unopim', durum: 'yayinda' }
    modeller.set(c.eski_sku, m)
    kademe.push({ id: id(), tenant_id: KIRACI, model_id: m.id, kademe_no: 1, etiket_tr: 'k', durum: 'yayinda' })
    gorsel.push({ id: id(), tenant_id: KIRACI, model_id: m.id, yol: `g-${c.eski_sku}.webp`, sira: 0, durum: 'yayinda' })
  }
  const olcu: Record<string, unknown> = {}
  for (const c of ciftler) olcu[c.eski_sku] = { D: 1 }
  aile.set('avens-nimax', { kod: 'avens-nimax', olcu_cizimi: { harf: ['D'], olcu: { ...olcu } } })
  aile.set('avens-nimus', { kod: 'avens-nimus', olcu_cizimi: { harf: ['D'], olcu: {} } })
  const durumuYayinda = (modelId: unknown) => [...modeller.values()].find((m) => m.id === modelId)?.durum === 'yayinda'
  let cagri = 0
  const ak = {
    arizaCagri: Infinity,
    cagrilar: [] as string[],
    modelOku: (skular: string[]) => skular.map((s) => modeller.get(s)).filter(Boolean).map((m) => structuredClone(m)),
    cocukOku: (tablo: string, idler: string[]) => (tablo === 'katalog_model_kademe' ? kademe : gorsel).filter((s) => idler.includes(s.model_id as string)).map((s) => structuredClone(s)),
    aileOku: (kodlar: string[]) => kodlar.map((k) => aile.get(k)).filter(Boolean).map((f) => structuredClone(f)),
    yukle: (tablo: string, satirlar: Record<string, unknown>[], kuru: boolean) => {
      cagri++
      if (!kuru && cagri > ak.arizaCagri) throw new Error('ağ koptu (sahte arıza)')
      ak.cagrilar.push(`${kuru ? 'kuru' : 'yaz'}:${tablo}:${satirlar.length}`)
      const anahtar = (s: Record<string, unknown>) => (tablo === 'katalog_model' ? s.sku : tablo === 'katalog_model_kademe' ? `${s.model_id}/${s.kademe_no}` : tablo === 'katalog_model_gorsel' ? `${s.model_id}/${s.yol}` : s.kod)
      const kaynakListe = tablo === 'katalog_model' ? [...modeller.values()] : tablo === 'katalog_model_kademe' ? kademe : tablo === 'katalog_model_gorsel' ? gorsel : [...aile.values()]
      const bul = (s: Record<string, unknown>) => kaynakListe.find((x) => anahtar(x) === anahtar(s))
      let ekle = 0, guncelle = 0
      const hatalar: string[] = []
      const dogrulanacak = satirlar.map((s) => ({ ...(bul(s) ?? {}), ...s }))
      // ebeveyn kuralı: yayındaki çocuk, yayında olmayan modelle olmaz (aynı çağrıdaki model değişimleri bu tabloda yok)
      for (const s of dogrulanacak) if ((tablo === 'katalog_model_kademe' || tablo === 'katalog_model_gorsel') && s.durum === 'yayinda' && !durumuYayinda(s.model_id)) hatalar.push('yayındaki satırın ebeveyni yayında değil')
      if (tablo === 'katalog_model') for (const s of satirlar) { const o = bul(s); if (o && s.slug_tr && s.slug_tr !== o.slug_tr && o.durum === 'yayinda') hatalar.push('slug değiştirilemez') }
      if (hatalar.length) return { ok: false, ozet: { toplam: satirlar.length, hata: hatalar.length }, satirlar: [{ sira: 1, hatalar }] }
      if (!kuru) for (const s of satirlar) {
        const o = bul(s)
        if (o) { Object.assign(o, s); guncelle++ } else {
          const yeni = { id: id(), tenant_id: KIRACI, ...s }
          if (tablo === 'katalog_model') modeller.set(String(s.sku), yeni)
          else if (tablo === 'katalog_model_kademe') kademe.push(yeni)
          else if (tablo === 'katalog_model_gorsel') gorsel.push(yeni)
          ekle++
        }
      } else for (const s of satirlar) bul(s) ? guncelle++ : ekle++
      return { ok: true, ozet: { toplam: satirlar.length, ekle, guncelle, degismez: 0, sil: 0, hata: 0 }, satirlar: [] }
    },
  }
  return { ak, modeller, kademe, gorsel, aile }
}
const golge = (cikti: string, ek: Record<string, unknown> = {}) => ({ hedef: 'golge', apply: true, cikti, konteyner: 'vh-golge-x', db: 'golge_x', ...ek })
const sessiz = { log: () => undefined }

describe('sahte katalog üzerinde koşu', () => {
  it('kuru koşu hiçbir şey yazmaz', async () => {
    const f = sahteKatalog()
    expect(await calis(golge(mkdtempSync(join(tmpdir(), 'k241-')), { apply: false }), manifest, { ...sessiz, ak: f.ak })).toBe(0)
    expect(f.ak.cagrilar.every((c) => c.startsWith('kuru:'))).toBe(true)
    expect(f.modeller.size).toBe(15)
  })
  it('tam koşu: 15 yeni yayında, 15 eski taslak (tekniğe dokunulmadı), çocuklar kopyalandı, çizim anahtarları taşındı; geçiş tek çağrıda 30 satır', async () => {
    const f = sahteKatalog()
    expect(await calis(golge(mkdtempSync(join(tmpdir(), 'k241-'))), manifest, { ...sessiz, ak: f.ak })).toBe(0)
    for (const c of ciftler) {
      const e = f.modeller.get(c.eski_sku)!, y = f.modeller.get(c.yeni_sku)!
      expect(e.durum).toBe('taslak')
      expect(e.teknik).toEqual({ debi: 1, kod: c.eski_sku })
      expect(y.durum).toBe('yayinda')
      expect(y.teknik).toEqual(e.teknik)
      expect(f.kademe.filter((k) => k.model_id === y.id).every((k) => k.durum === 'yayinda')).toBe(true)
      expect(f.kademe.filter((k) => k.model_id === y.id)).toHaveLength(1)
      expect(f.gorsel.filter((g) => g.model_id === y.id)).toHaveLength(1)
    }
    const olcu = (f.aile.get('avens-nimax')!.olcu_cizimi as { olcu: Record<string, unknown> }).olcu
    expect(Object.keys(olcu).sort()).toEqual(ciftler.map((c) => c.yeni_sku).sort())
    expect(f.ak.cagrilar).toContain('yaz:katalog_model:30')
  })
  it('yarıda kesilen koşu yeniden başlatılınca kaldığı yerden tamamlanır; yayında çift ya da hiç model oluşmaz', async () => {
    for (const ariza of [1, 2, 3, 4, 5, 6]) {
      const f = sahteKatalog()
      f.ak.arizaCagri = ariza
      await expect(calis(golge(mkdtempSync(join(tmpdir(), 'k241-'))), manifest, { ...sessiz, ak: f.ak })).rejects.toThrow()
      for (const c of ciftler) {
        const sayi = [f.modeller.get(c.eski_sku), f.modeller.get(c.yeni_sku)].filter((m) => m?.durum === 'yayinda').length
        expect(sayi, `arıza ${ariza} ${c.eski_sku}`).toBe(1)
      }
      f.ak.arizaCagri = Infinity
      expect(await calis(golge(mkdtempSync(join(tmpdir(), 'k241-'))), manifest, { ...sessiz, ak: f.ak })).toBe(0)
      for (const c of ciftler) expect(f.modeller.get(c.yeni_sku)!.durum).toBe('yayinda')
    }
  })
  it('ikinci tam koşu yeni bir şey yazmaz', async () => {
    const f = sahteKatalog()
    await calis(golge(mkdtempSync(join(tmpdir(), 'k241-'))), manifest, { ...sessiz, ak: f.ak })
    const once = f.ak.cagrilar.length
    expect(await calis(golge(mkdtempSync(join(tmpdir(), 'k241-'))), manifest, { ...sessiz, ak: f.ak })).toBe(0)
    expect(f.ak.cagrilar.slice(once).every((c) => c.startsWith('kuru:'))).toBe(true)
  })
  it('geri alma: eski yayında, yeni taslak, çizim ilk hâlinde; yeni satırlar silinmez', async () => {
    const f = sahteKatalog()
    const ilkCizim = structuredClone(f.aile.get('avens-nimax')!.olcu_cizimi)
    const cikti = mkdtempSync(join(tmpdir(), 'k241-'))
    await calis(golge(cikti), manifest, { ...sessiz, ak: f.ak })
    const yedekAdi = (await import('node:fs')).readdirSync(cikti).find((x) => x.startsWith('yedek-ktl241-'))!
    const ozet = createHash('sha256').update(ham.replace(/\r\n/g, '\n')).digest('hex')
    expect(await calis(golge(cikti, { apply: false, rollback: join(cikti, yedekAdi), 'beklenen-ozet': ozet }), manifest, { ...sessiz, ak: f.ak })).toBe(0)
    for (const c of ciftler) {
      expect(f.modeller.get(c.eski_sku)!.durum).toBe('yayinda')
      expect(f.modeller.get(c.yeni_sku)!.durum).toBe('taslak')
    }
    expect(f.aile.get('avens-nimax')!.olcu_cizimi).toEqual(ilkCizim)
  })
})

describe('yazım onayı başlığı', () => {
  it('OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özeti, onay numarası 844', () => {
    const kaynak = readFileSync(join(dizin, 'ktl241-yaz.mjs'), 'utf8')
    const ozet = createHash('sha256').update(ham.replace(/\r\n/g, '\n')).digest('hex')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet)
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('844')
  })
})
