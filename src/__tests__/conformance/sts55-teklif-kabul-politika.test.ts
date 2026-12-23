import fs from 'node:fs'
import path from 'node:path'

import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { decideQuote } from '../../lib/services/quoteService'
import type { Database } from '../../types/database.types'

/**
 * STS-55 · INV-QUOTE-KABUL-ISTEMCI-1 — müşteri istemciden doğrudan 'accepted' YAZAMAZ.
 *
 * KORUNAN DEĞİŞMEZ: venthub_quotes üzerinde `quotes_update` politikasının SON tanımının WITH CHECK bloğunda
 * yönetici dışı kol yalnız `rejected` yazdırır; `accepted` yalnız yönetici ya da sunucu (service_role) yolundan gelir.
 * Kabul kanıt üretir (quote-standard §7.1); istemciden gelen IP/beyan kanıt değil iddiadır.
 *
 * SINIR (yazılı): kaynak metni okur, canlı veritabanını değil; canlıdaki etkinlik migration uygulandıktan sonra
 * pg_policies ile ölçülür (kart STS-55 notu).
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261222170000_sts55_teklif_kabul_istemci_yolu_kapat'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const MIG_DIZINI = path.join(KOK, 'supabase/migrations')
const ALT142 = '20261103160000_alt142_perf_advisor_politika_dizin.sql'

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ').trim()

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)

/** Verilen metindeki İLK `with check (` bloğunun dengeli parantez içini döner. */
function withCheckGovdesi(sql: string): string {
  const kod = kodMetni(sql)
  const bas = kod.search(/with\s+check\s*\(/i)
  if (bas < 0) throw new Error('with check yok')
  const ac = kod.indexOf('(', bas)
  let derin = 0
  for (let i = ac; i < kod.length; i++) {
    if (kod[i] === '(') derin++
    else if (kod[i] === ')') {
      derin--
      if (derin === 0) return bosluksuz(kod.slice(ac + 1, i))
    }
  }
  throw new Error('with check parantezi kapanmıyor')
}

describe('INV-QUOTE-KABUL-ISTEMCI-1 · migration', () => {
  it('geri alma dosyası aynı damgayla var; damga tek migration', () => {
    expect(fs.existsSync(GERI_ALMA), 'geri alma dosyasi yok').toBe(true)
    const damga = AD.split('_')[0]
    expect(fs.readdirSync(MIG_DIZINI).filter((a) => a.startsWith(`${damga}_`))).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları işlemden önce, tek begin/commit, kendi doğrulaması var', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(kod).toContain('quotes_update WITH CHECK hala accepted iceriyor')
  })

  it('yalnız quotes_update politikasını değiştirir: GRANT/REVOKE/DROP/CREATE/tablo değişikliği yok', () => {
    const kod = kodMetni(MIG)
    expect(kod).not.toMatch(/\bgrant\b/i)
    expect(kod).not.toMatch(/\brevoke\b/i)
    expect(kod).not.toMatch(/\bcreate\s+(or\s+replace\s+)?(function|trigger)\b/i)
    expect(kod).not.toMatch(/\balter\s+(table|policy)\b/i)
    // alter policy FOR yazmaz ve INV-QUOTE-3 komutu FOR'dan okur: düşür + yeniden kur, ikisi de yalnız quotes_update.
    const dusenler = [...kod.matchAll(/drop\s+(\w+)\s+(\w+)\s+on\s+public\.(\w+)/gi)].map((m) => `${m[1]}|${m[2]}|${m[3]}`)
    expect(dusenler).toEqual(['policy|quotes_update|venthub_quotes'])
    const kurulanlar = [...kod.matchAll(/create\s+policy\s+(\w+)\s+on\s+public\.(\w+)\s+for\s+(\w+)/gi)].map((m) => `${m[1]}|${m[2]}|${m[3]}`)
    expect(kurulanlar).toEqual(['quotes_update|venthub_quotes|update'])
  })

  it('USING canlı (22 Aralık ölçümü) ve ALT-142 tanımıyla AYNI kalır', () => {
    const usingGovdesi = (sql: string): string => {
      const kod = kodMetni(sql)
      const bas = kod.search(/\busing\s*\(/i)
      const ac = kod.indexOf('(', bas)
      let derin = 0
      for (let i = ac; i < kod.length; i++) {
        if (kod[i] === '(') derin++
        else if (kod[i] === ')' && --derin === 0) return bosluksuz(kod.slice(ac + 1, i))
      }
      throw new Error('using parantezi kapanmıyor')
    }
    const onceki = lf(path.join(MIG_DIZINI, ALT142))
    const g = usingGovdesi(onceki.slice(onceki.indexOf('create policy quotes_update on public.venthub_quotes')))
    expect(usingGovdesi(MIG)).toBe(g)
    expect(usingGovdesi(GERI)).toBe(g)
  })

  it("WITH CHECK: kiracı + (yönetici ya da sahip ve status = 'rejected'); 'accepted' yok", () => {
    const g = withCheckGovdesi(MIG)
    expect(g).toContain('tenant_id = public.jwt_tenant_id()')
    expect(g).toContain('(select public.is_admin_user())')
    expect(g).toContain('user_id = (select auth.uid())')
    expect(g).toContain("status = 'rejected'::text")
    expect(g).not.toMatch(/accepted/)
    expect(g).not.toMatch(/accept_channel|accepted_revision_no|accept_recorded_by|superseded_by|valid_until/)
  })

  it("geri alma ALT-142 tanımına birebir döner ('accepted' dalı geri gelir)", () => {
    const g = withCheckGovdesi(GERI)
    expect(g).toContain("status = 'accepted'::text")
    expect(g).toContain("accept_channel = 'site'::text")
    expect(g).toContain('accepted_revision_no = revision_no')
    const onceki = lf(path.join(MIG_DIZINI, ALT142))
    const bas = onceki.indexOf('create policy quotes_update on public.venthub_quotes')
    expect(bas).toBeGreaterThan(-1)
    expect(withCheckGovdesi(onceki.slice(bas))).toBe(g)
  })
})

describe('INV-QUOTE-KABUL-ISTEMCI-1 · son tanım', () => {
  it("quotes_update WITH CHECK'ini yazan SON migration bu dosyadır ve 'accepted' içermez", () => {
    const adlar = fs.readdirSync(MIG_DIZINI).filter((a) => a.endsWith('.sql')).sort()
    let son: { ad: string; govde: string } | undefined
    for (const ad of adlar) {
      const kod = kodMetni(lf(path.join(MIG_DIZINI, ad)))
      const m = /(?:create\s+policy|alter\s+policy)\s+quotes_update\s+on\s+public\.venthub_quotes[^;]*?with\s+check/i.exec(kod)
      if (m) son = { ad, govde: withCheckGovdesi(kod.slice(m.index)) }
    }
    expect(son, 'quotes_update WITH CHECK tanimi bulunamadi (bos evren)').toBeDefined()
    expect(son?.ad).toBe(`${AD}.sql`)
    expect(son?.govde).not.toMatch(/accepted/)
  })

  it('kendi kendini doğrular: dedektör eski (ALT-142) tanımı GERÇEKTEN yakalar', () => {
    const eski = lf(path.join(MIG_DIZINI, ALT142))
    const bas = eski.indexOf('create policy quotes_update on public.venthub_quotes')
    expect(withCheckGovdesi(eski.slice(bas))).toMatch(/accepted/)
  })
})

describe('eski ekran hata yolu · decideQuote (gerçek istemci, taklit ağ katmanı)', () => {
  const teklif = { id: 'q1', status: 'quoted' as const, revision_no: 2 }

  const istemci = (yanit: Response) => {
    const fetchSahte = vi.fn(async (_girdi: RequestInfo | URL, _ayar?: RequestInit) => yanit)
    const client = createClient<Database>('http://yerel.invalid', 'anon-anahtar', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchSahte },
    })
    return { client, fetchSahte }
  }

  it('politika kabulü reddedince (42501) hata yutulmaz, çağırana fırlar (ekran toast gösterir)', async () => {
    const govde = JSON.stringify({ code: '42501', message: 'new row violates row-level security policy for table "venthub_quotes"' })
    const { client } = istemci(new Response(govde, { status: 403, headers: { 'Content-Type': 'application/json' } }))
    await expect(decideQuote(client, teklif, 'accepted')).rejects.toMatchObject({ code: '42501' })
  })

  it('ret yolu etkilenmez: yalnız status yazar ve başarılı döner', async () => {
    const { client, fetchSahte } = istemci(new Response(null, { status: 204 }))
    await expect(decideQuote(client, teklif, 'rejected')).resolves.toBeUndefined()
    const [, ayar] = fetchSahte.mock.calls[0]
    expect(ayar?.method).toBe('PATCH')
    expect(JSON.parse(String(ayar?.body))).toEqual({ status: 'rejected' })
  })

  it("geçişe uymayan karar (quoted dışı) DB'ye gitmeden reddedilir", async () => {
    const { client, fetchSahte } = istemci(new Response(null, { status: 204 }))
    await expect(decideQuote(client, { ...teklif, status: 'draft' }, 'accepted')).rejects.toThrow(/invalid customer quote transition/)
    expect(fetchSahte).not.toHaveBeenCalled()
  })
})
