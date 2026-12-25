import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-441: firma_ayar denetim izi migration'ının metin bekçisi (gölge davranış sınaması: scripts/db/alt441-golge-sinama.sql).
const ADI = '20261225100000_firma_ayar_denetim_izi'
const kok = process.cwd()
const sql = fs.readFileSync(path.join(kok, 'supabase/migrations', `${ADI}.sql`), 'utf8')
const geri = fs.readFileSync(path.join(kok, 'scripts/db/geri-alma', `${ADI}.geri-al.sql`), 'utf8')

const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')
const govde = yorumsuz(sql)

describe('INV-FIRMA-AYAR-DENETIM-1: firma_ayar denetim izi migration (ALT-441)', () => {
  it('tetik INSERT, UPDATE ve DELETE sonrası, satır düzeyinde', () => {
    expect(
      /create trigger denetim_izi_firma_ayar after insert or update or delete on public\.firma_ayar\s+for each row execute function public\.firma_ayar_denetim_yaz\(\)/i.test(govde),
    ).toBe(true)
  })

  it('iki işlev de search_path boş ve dış rollere kapalı', () => {
    expect((govde.match(/set search_path = ''/gi) ?? []).length).toBe(2)
    expect(/revoke all on function public\.firma_ayar_denetim_maskele\(text, jsonb\) from public, anon, authenticated, service_role;/i.test(govde)).toBe(true)
    expect(/revoke all on function public\.firma_ayar_denetim_yaz\(\) from public, anon, authenticated, service_role;/i.test(govde)).toBe(true)
  })

  it('tetik işlevi SECURITY DEFINER ve hata yakalayıcı yok (fail-closed)', () => {
    expect(/security definer/i.test(govde)).toBe(true)
    expect(/\bexception\s+when\b/i.test(govde)).toBe(false)
  })

  it('hassas anahtarlar maskelenir, tanınmayan alanda her değer gizlenir', () => {
    for (const a of ['tckn', 'vkn', 'iban', 'belge_banka_hesaplari']) expect(govde.includes(`'${a}'`) || govde.includes(`{${a}}`), a).toBe(true)
    expect(govde.includes('erp_maske_son4') && govde.includes('erp_maske_ilk4_son4')).toBe(true)
    expect(/p_alan not in \('firma', 'magaza', 'bayi'\)/.test(govde)).toBe(true)
  })

  it('geri alma tetiği ve iki işlevi düşürür, denetim satırlarına dokunmaz', () => {
    const g = yorumsuz(geri)
    expect(/drop trigger if exists denetim_izi_firma_ayar on public\.firma_ayar;/i.test(g)).toBe(true)
    expect(/drop function if exists public\.firma_ayar_denetim_yaz\(\);/i.test(g)).toBe(true)
    expect(/drop function if exists public\.firma_ayar_denetim_maskele\(text, jsonb\);/i.test(g)).toBe(true)
    expect(/admin_audit_log/i.test(g)).toBe(false)
  })
})
