// @vitest-environment node
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { describe, expect, it } from 'vitest'

/**
 * INV-KTL151-SOSYAL-1 · KTL-151 migration'ı (vitrin_ayari.sosyal jsonb) için değişmezler.
 *
 * Metin kapıları (veritabanı gerektirmez): damga tekliği, yalnız vitrin_ayari'na dokunma, tablo düzeyi yetki YOK (yalnız `grant select (sosyal)`), yeni gövde md5 zinciri
 * (KTL-148 gövdesi → tek dize değişir → 66a0302c…), geri alma aynı dizeyi tersine çevirir.
 * Davranış kapısı (`VENTHUB_TEST_PG_URL` varsa): migration'daki iki CHECK ifadesi OLDUĞU GİBİ geçici tabloya konur ve https, kullanıcı bilgisi, anahtar listesi, tür
 * kuralları satır satır sınanır. Tam zincir (M1 + M2 + KTL-148 + bu migration) gölge Postgres'te iki kez uygulanıp geri alındı (15 Aralık).
 * ⚠SINIR: bu davranış kolu yalnız `VENTHUB_TEST_PG_URL` varken koşar; o adres bugün yalnız `siparis-tetik-pg.yml` iş akışında tanımlı ve o iş akışı bu dosyayı koşmaz.
 * Yani CI bu dosyanın yalnız METİN kapılarını ölçer; CHECK davranışı gölge ölçümüne (PR gövdesi) dayanır. ATLANMIŞ KOL YEŞİL DEĞİLDİR.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261215130000'
const AD = `${DAMGA}_vitrin_ayari_sosyal`
const lf = (yol: string): string => fs.readFileSync(path.join(KOK, yol), 'utf8').replace(/\r/g, '')
const md5 = (s: string): string => createHash('md5').update(s, 'utf8').digest('hex')
const kod = (s: string): string => s.replace(/--[^\n]*/g, '')

const MIG = lf(`supabase/migrations/${AD}.sql`)
const GERI = lf(`scripts/db/geri-alma/${AD}.geri-al.sql`)
const DURUM_MIG = lf('supabase/migrations/20261215120000_katalog_durum_paket_yazici.sql')

const ESKI = "('vitrin_ayari', '', '', 'garanti_yil,stok_gosterimi,sirket,yasal_deger,durum', 'kaynak,satis_kipi')"
const YENI = "('vitrin_ayari', '', '', 'garanti_yil,stok_gosterimi,sirket,yasal_deger,durum,sosyal', 'kaynak,satis_kipi')"

function govde(sql: string): string {
  const bas = sql.indexOf('create or replace function public.katalog_tablo_kurali(')
  const ac = sql.indexOf('$f$', bas)
  return sql.slice(ac + 3, sql.indexOf('$f$', ac + 3))
}

describe('INV-KTL151-SOSYAL-1 · metin değişmezleri', () => {
  it('damga 14 hane, tek ve KTL-148 migration\'larından sonra gelir', () => {
    const adlar = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(DAMGA))
    expect(adlar).toEqual([`${AD}.sql`])
    expect(DAMGA > '20261215120100').toBe(true)
  })

  it('yalnız vitrin_ayari\'na dokunur; yeni tablo, tetik, politika, fonksiyon tanımı ya da veri yazımı yok', () => {
    const k = kod(MIG)
    expect(k).not.toMatch(/create\s+(table|trigger|policy|function|or replace function)\b/i)
    expect(k).not.toMatch(/\b(drop\s+(table|column|policy|trigger|function)|truncate|delete\s+from|insert\s+into)\b/i)
    expect(k).not.toMatch(/\bupdate\s+public\./i)
  })

  it('tabloya yeni yetki verilmez: yalnız kolon düzeyi SELECT(sosyal); tablo düzeyi grant ve yazma yetkisi yok', () => {
    const grants = [...kod(MIG).matchAll(/\bgrant\b[^;]*;/gi)].map((m) => m[0].replace(/\s+/g, ' ').trim())
    expect(grants).toEqual(['grant select (sosyal) on table public.vitrin_ayari to anon, authenticated;'])
    expect(kod(MIG)).not.toMatch(/\bgrant\b[^;]*\b(insert|update|delete|all)\b/i)
    // bekçi tablo ACL'inin değişmediğini ve iç kolonların kapalı kaldığını ölçer
    expect(MIG).toContain('vitrin_ayari tablo ACL')
    expect(MIG).toContain("has_column_privilege('anon', 'public.vitrin_ayari', 'sirket', 'select')")
  })

  it('iki CHECK: yalnız instagram ve linkedin anahtarı; strict yol ile her değer https (kullanıcı bilgisi yok)', () => {
    expect(MIG).toContain("(sosyal - 'instagram' - 'linkedin') = '{}'::jsonb")
    expect(MIG).toContain("jsonb_typeof(sosyal) = 'object'")
    expect(MIG).toContain("'strict $.* ?")
    expect(MIG).toContain('^https://[^/@?#[:space:][:cntrl:]]+')
  })

  it('gövde zinciri: KTL-148 gövdesi (md5 7e0a8d23…) tek dize değişince 66a0302c… olur; ön-guard ve geri alma bu sabitleri taşır', () => {
    const g = govde(DURUM_MIG)
    expect(md5(g)).toBe('7e0a8d236b958bde8d64f2ce86cd0c2b')
    expect(g.split(ESKI).length - 1).toBe(1)
    expect(md5(g.replace(ESKI, YENI))).toBe('66a0302cbc1b50eee05c871cc605b3e5')
    expect(MIG).toContain('7e0a8d236b958bde8d64f2ce86cd0c2b')
  })

  it('sınıflama: sosyal yalnız panel (Y) listesine girer; bekçi P/Y çakışmasını ve sınıflanmamış kolonu ölçer', () => {
    expect(YENI).toContain('sirket,yasal_deger,durum,sosyal')
    expect(MIG).toContain(ESKI.replace(/'/g, "''"))
    expect(MIG).toContain("not (v_kural -> 'p' ? a.attname::text) and not (v_kural -> 'y' ? a.attname::text)")
    expect(MIG).toContain("sosyal paket (P) listesinde olmamalı")
  })

  it('geri alma: kısıtları, kolon yetkisini ve kolonu düşürür, kuralı eski dizeye çevirir; idempotent', () => {
    const k = kod(GERI)
    expect(k).toContain('drop constraint if exists vitrin_ayari_sosyal_https_ck')
    expect(k).toContain('drop constraint if exists vitrin_ayari_sosyal_nesne_ck')
    expect(k).toContain('drop column if exists sosyal')
    expect(GERI).toContain(ESKI.replace(/'/g, "''"))
    expect(GERI).toContain('zaten geri alınmış')
    expect(k).not.toMatch(/\b(truncate|delete\s+from|insert\s+into)\b/i)
  })
})

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()

describe.skipIf(!URL_)('INV-KTL151-SOSYAL-1 · CHECK davranışı gerçek Postgres\'te (geçici tablo)', () => {
  const ifade = (ad: string): string => {
    const m = new RegExp(`add constraint ${ad}\\s+check \\((.*?)\\) not valid;\\n`, 's').exec(MIG)
    if (!m) throw new Error(`kısıt bulunamadı: ${ad}`)
    return m[1]
  }

  async function dene(c: Client, deger: unknown): Promise<boolean> {
    await c.query('savepoint s')
    try {
      await c.query('insert into pg_temp.ktl151_sosyal (sosyal) values ($1::jsonb)', [JSON.stringify(deger)])
      return true
    } catch (e) {
      expect((e as { code?: string }).code, 'kısıt dışında hata').toBe('23514')
      return false
    } finally {
      await c.query('rollback to savepoint s')
    }
  }

  it('geçerli değerler geçer, geçersizler reddedilir', async () => {
    const c = new Client({ connectionString: URL_ })
    await c.connect()
    try {
      await c.query('begin')
      await c.query(`create temp table ktl151_sosyal (sosyal jsonb not null default '{}',
        constraint nesne_ck check (${ifade('vitrin_ayari_sosyal_nesne_ck')}), constraint https_ck check (${ifade('vitrin_ayari_sosyal_https_ck')}))`)
      const gecer: unknown[] = [
        {},
        { instagram: 'https://www.instagram.com/venthub' },
        { instagram: 'https://instagram.com/v', linkedin: 'https://www.linkedin.com/company/venthub/' },
        { instagram: 'https://instagram.com/@venthub' },
        { linkedin: 'https://linkedin.com/in/ad?x=1#y' },
      ]
      const reddedilir: unknown[] = [
        { instagram: 'http://instagram.com/v' },
        { instagram: 'HTTPS://instagram.com/v' },
        { instagram: 'https://kullanici:parola@instagram.com/v' },
        { instagram: 'https://kullanici@instagram.com' },
        { instagram: 'https:///v' },
        { instagram: 'https://' },
        { instagram: '' },
        { instagram: 'https://insta gram.com/v' },
        { instagram: 'https://instagram.com/v\nx' },
        { instagram: 'https://a.com/</script><script>alert(1)</script>' },
        { instagram: 'https://a.com/x?y="z"' },
        { instagram: "https://a.com/'x" },
        { instagram: 'https://a.com/​x' },
        { instagram: 'https://a.com/‮x' },
        { instagram: `https://a.com/${'x'.repeat(1100)}` },
        { facebook: 'https://facebook.com/v' },
        { instagram: 5 },
        { instagram: null },
        { instagram: ['https://a.com'] },
        { instagram: { u: 'https://a.com' } },
        ['https://a.com'],
        'https://a.com',
      ]
      for (const d of gecer) expect(await dene(c, d), `geçmeliydi: ${JSON.stringify(d)}`).toBe(true)
      for (const d of reddedilir) expect(await dene(c, d), `reddedilmeliydi: ${JSON.stringify(d)}`).toBe(false)
    } finally {
      await c.query('rollback').catch(() => undefined)
      await c.end()
    }
  })
})
