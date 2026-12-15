// @vitest-environment node
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KTL148-DURUM-1 · KTL-148 migration'ının (paket kaynağı `durum` yazabilsin) METİN değişmezleri (veritabanı gerektirmez).
 *
 * Davranış (gölge Postgres): migration K19 uygulanmış şemada iki kez uygulandı (idempotent), paket kaynağıyla marka satırı taslak → yayinda oldu, 4691 satırlık
 * gerçek paketle `--yayinla` adımı 956 modeli hatasız yayına aldı; geri alma script'i K19 gövdesine md5 ile döndü. Bu dosya o davranışın dayandığı METİN bağlarını sabitler:
 *   1) Yeni gövde K19 gövdesinden YALNIZ iki şeyle ayrılır: işaret yorumu ve 19 tablonun P (paket) kolon listesinin sonuna `,durum`. Y (panel) listeleri aynıdır.
 *   2) Ön-guard'daki md5, K19 gövdesinin (LF) md5'idir; geri alma dosyası K19 gövdesini BİREBİR taşır.
 *   3) Yıkıcı ifade, GRANT ya da başka fonksiyon yeniden tanımı yok; ACL kapalı kalır.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261215120000'
const AD = `${DAMGA}_katalog_durum_paket_yazici`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const K19 = path.join(KOK, 'supabase/migrations/20261214114500_k19_stok_adedi_panel_kapali.sql')

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const md5 = (s: string): string => createHash('md5').update(s, 'utf8').digest('hex')

function govde(sql: string, ad: string): string {
  const bas = sql.indexOf(`create or replace function public.${ad}(`)
  if (bas < 0) throw new Error(`fonksiyon yok: ${ad}`)
  const ac = sql.indexOf('$f$', bas)
  const kapa = sql.indexOf('$f$', ac + 3)
  return sql.slice(ac + 3, kapa)
}
const yorumsuz = (g: string): string[] => g.split('\n').filter((s) => !s.trim().startsWith('--'))
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const K19_SQL = lf(K19)
const K19_GOVDE = govde(K19_SQL, 'katalog_tablo_kurali')
const YENI_GOVDE = govde(MIG, 'katalog_tablo_kurali')

/** Kural gövdesindeki `('tablo', 'anahtar', 'p', 'y', 'kimse')` satırlarını okur. */
function kurallar(g: string): Map<string, { p: string[]; y: string[] }> {
  const s = new Map<string, { p: string[]; y: string[] }>()
  for (const m of g.matchAll(/\('(\w+)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)'\)/g)) {
    s.set(m[1], { p: m[3] ? m[3].split(',') : [], y: m[4] ? m[4].split(',') : [] })
  }
  return s
}

const DURUM_P_EKLENEN = [
  'katalog_kategori', 'katalog_kategori_baglanti', 'katalog_kategori_aile_baglanti', 'katalog_marka', 'katalog_ust_aile', 'katalog_aile', 'katalog_model',
  'katalog_model_gorsel', 'katalog_model_kademe', 'katalog_ozellik_grup', 'katalog_ozellik', 'katalog_ozellik_deger', 'uygulama_kumesi', 'uygulama_alani',
  'uygulama_bolumu', 'uygulama_bolum_kalemi', 'katalog_aile_uygulama', 'uygulama_mahal', 'uygulama_mahal_parca',
]

describe('INV-KTL148-DURUM-1 · migration dosyası ve geri alma', () => {
  it('dosya adı 14 haneli damga, geri alma dosyası aynı damgayla var, damga tek', () => {
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('INV-MIGRATION kalıbı: zaman aşımları işlemden önce, tek begin/commit, ön-guard ve bekçi var', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(kod).toContain('$guard_on$')
    expect(kod).toContain('$guard$')
    expect(kod).toContain('KTL-148 guard: stok_adedi kimse kümesinden çıkmış')
  })

  it('yıkıcı ifade, GRANT ve başka fonksiyon yeniden tanımı yok; ACL kapalı kalır', () => {
    const kod = kodMetni(MIG)
    expect(kod).not.toMatch(/\b(insert\s+into|delete\s+from|truncate|alter\s+table)\b/i)
    expect(kod).not.toMatch(/\bdrop\s+(table|column|function|schema)\b/i)
    expect(kod).not.toMatch(/\bgrant\b/i)
    const tanimlar = [...kod.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.(\w+)\s*\(/gi)].map((m) => m[1])
    expect(tanimlar).toEqual(['katalog_tablo_kurali'])
    expect(kod).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })

  it('ön-guard md5 sabiti K19 gövdesinin md5\'idir; geri alma dosyası K19 gövdesini birebir taşır', () => {
    const k19Md5 = md5(K19_GOVDE)
    expect(MIG).toContain(`'${k19Md5}'`)
    expect(GERI).toContain(`'${k19Md5}'`)
    expect(govde(GERI, 'katalog_tablo_kurali')).toBe(K19_GOVDE)
  })

  it('yeni gövde K19 gövdesinden yalnız işaret yorumu ve 19 tablonun P listesine `durum` eklenmesiyle ayrılır', () => {
    const eski = yorumsuz(K19_GOVDE)
    const yeni = yorumsuz(YENI_GOVDE)
    expect(yeni).toHaveLength(eski.length)
    const farkli = eski.map((s, i) => [s, yeni[i]] as const).filter(([a, b]) => a !== b)
    // Çok satırlı tuple'larda P listesi ayrı satırdadır: fark satırı sayısı 19'dan az olamaz ve her fark yalnız ',durum' eklemektir.
    expect(farkli.length).toBeGreaterThanOrEqual(10)
    for (const [a, b] of farkli) {
      const ek = b.replace(a.replace(/'\s*,\s*$/, ''), '')
      expect(ek.length).toBeGreaterThan(0)
      expect(b.replace(/,durum/, '')).toBe(a)
    }
    const eskiK = kurallar(K19_GOVDE)
    const yeniK = kurallar(YENI_GOVDE)
    expect([...yeniK.keys()]).toEqual([...eskiK.keys()])
    for (const [tablo, e] of eskiK) {
      const y = yeniK.get(tablo)!
      expect(y.y, `${tablo} panel listesi değişmemeli`).toEqual(e.y)
      if (DURUM_P_EKLENEN.includes(tablo)) expect(y.p).toEqual([...e.p, 'durum'])
      else expect(y.p, `${tablo} paket listesi değişmemeli`).toEqual(e.p)
    }
    expect(YENI_GOVDE).toContain('KTL-148 (durum paket yazıcısı)')
  })

  it('dışarıda kalanlar: fiyat listesi, vitrin ayarı ve stok paket kümesine durum almaz; SSS durumu zaten paketteydi', () => {
    const yeniK = kurallar(YENI_GOVDE)
    for (const t of ['katalog_fiyat_listesi', 'vitrin_ayari', 'katalog_model_stok']) expect(yeniK.get(t)!.p).not.toContain('durum')
    expect(yeniK.get('katalog_kategori_sss')!.p).toContain('durum')
    expect(yeniK.get('katalog_model')!.y).toEqual(['teklif_modu', 'kdv_orani', 'durum'])
  })
})
