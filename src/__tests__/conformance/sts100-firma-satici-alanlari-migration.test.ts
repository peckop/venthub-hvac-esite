/**
 * INV-STS100-FIRMA-1 — STS-100 migration'ı yalnız üç anahtar ekler; gövde 20261224170000'daki yardımcıyla
 * ve geri alma gövdesiyle aynı kalır. NE ÖLÇMEZ: davranış (gölge sınaması scripts/db/sts100-golge-sinama.sql, 21/21).
 */
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const OKU = (p: string): string => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')
const ESKI = OKU('supabase/migrations/20261224170000_firma_ayar_firma_magaza_bayi.sql')
const YENI = OKU('supabase/migrations/20261225010000_sts100_firma_satici_alanlari.sql')
const GERI = OKU('scripts/db/geri-alma/20261225010000_sts100_firma_satici_alanlari.geri-al.sql')

/** `create or replace function public.firma_ayar_bicim_gecerli ... $f$;` gövdesini döker. */
export function yardimci(sql: string): string {
  const bas = sql.indexOf('create or replace function public.firma_ayar_bicim_gecerli')
  const son = sql.indexOf('$f$;', bas)
  return bas < 0 || son < 0 ? '' : sql.slice(bas, son + 4)
}

const UC_ANAHTAR = '      "kep_adresi": "S~200", "iade_adresi": "S~500", "kargo_firmalari": "L~10"\n'

describe('INV-STS100-FIRMA-1', () => {
  it('yeni gövde = 170000 gövdesi + yalnız üç anahtar satırı', () => {
    const eski = yardimci(ESKI)
    const yeni = yardimci(YENI)
    expect(eski).not.toBe('')
    expect(yeni).not.toBe('')
    expect(yeni.includes(UC_ANAHTAR)).toBe(true)
    // üç satırı çıkar, önceki satırın virgülünü kaldır: eski gövde çıkmalı
    const kaldirildi = yeni.replace(',\n' + UC_ANAHTAR, '\n')
    expect(kaldirildi).toBe(eski)
  })

  it('geri alma gövdesi 170000 gövdesiyle aynı (yorumsuz karşılaştırma)', () => {
    const sade = (s: string): string => s.split('\n').map((x) => x.replace(/\s+--.*$/, '').trimEnd()).filter((x) => x.trim() !== '').join('\n')
    expect(sade(yardimci(GERI))).toBe(sade(yardimci(ESKI)))
  })

  it('imza, nitelik ve ACL korunur', () => {
    for (const s of [YENI, GERI]) {
      expect(s).toMatch(/returns boolean\s*language plpgsql\s*immutable\s*set search_path = ''/)
      expect(s).toContain('revoke all on function public.firma_ayar_bicim_gecerli(text, jsonb) from public, anon;')
      expect(s).toContain('grant execute on function public.firma_ayar_bicim_gecerli(text, jsonb) to authenticated, service_role;')
    }
  })

  it('migration yalnız bu işlevi değiştirir: tablo/kısıt/politika DDL yok', () => {
    const kod = YENI.split('\n').filter((s) => !/^\s*--/.test(s)).join('\n')
    expect(/\b(alter|drop|create)\s+(table|policy|trigger|index)\b/i.test(kod)).toBe(false)
    expect(/\balter\s+table\b/i.test(kod)).toBe(false)
  })

  it('zaman aşımları ve geri alma koruması var', () => {
    expect(YENI).toContain("set lock_timeout = '5s';")
    expect(YENI).toContain("set statement_timeout = '60s';")
    expect(GERI).toContain("deger ? 'kep_adresi' or deger ? 'iade_adresi' or deger ? 'kargo_firmalari'")
    expect(GERI).toContain('raise exception')
  })

  it('ayrıştırıcı sabotajı: üç satır eksilirse karşılaştırma başarısız olur', () => {
    const bozuk = yardimci(YENI).replace(UC_ANAHTAR, '')
    expect(bozuk.replace(',\n' + UC_ANAHTAR, '\n')).not.toBe(yardimci(ESKI))
  })
})
