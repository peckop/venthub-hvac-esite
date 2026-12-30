/**
 * INV-KATALOG-SERI-EKLE-2 (URN-409 eki): katalog_seri_ekle genişlemesi (yeni marka, açıklama, kapak) + panel markasının paket sahipliği.
 *
 * YALNIZ metin eşlemesi: migration, geri alma ve ölçüm dosyasının birbirine uyduğunu ve güvenlik değişmezlerinin yerinde olduğunu sabitler.
 * Davranış kanıtı: scripts/db/urn409-seri-genisle-golge-olcum.sql (prod şema tabanlı PG17 kümesinde, authenticated rolü + JWT claim; sonuçlar PR gövdesinde).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20261229170000_katalog_seri_ekle_marka_aciklama_kapak'
const oku = (...p: string[]): string => readFileSync(join(KOK, ...p), 'utf8').replace(/\r\n/g, '\n')
const MIG = oku('supabase', 'migrations', `${AD}.sql`)
const GERI = oku('scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`)
const OLCUM = oku('scripts', 'db', 'urn409-seri-genisle-golge-olcum.sql')
const KOD = MIG.split('\n').filter((s) => !s.trim().startsWith('--')).join('\n')

const IMZA11 = 'uuid, uuid, uuid, text, text, uuid, text, text, text, text, text'
const IMZA7 = 'uuid, uuid, uuid, text, text, uuid, text'

function seriGovde(): string {
  const bas = KOD.indexOf('create or replace function public.katalog_seri_ekle(')
  expect(bas, 'katalog_seri_ekle tanımı yok').toBeGreaterThanOrEqual(0)
  const bit = KOD.indexOf('\n$$;', bas)
  expect(bit).toBeGreaterThan(bas)
  return KOD.slice(bas, bit)
}

describe('INV-KATALOG-SERI-EKLE-2 · genişlemiş katalog_seri_ekle', () => {
  const SERI = seriGovde()

  it('tek işlem: begin/commit; eski 7 parametreli imza düşer, yeni imza aynı adlı parametreleri korur', () => {
    expect(KOD).toMatch(/^\s*begin;/m)
    expect(KOD).toMatch(/^\s*commit;/m)
    expect(KOD).toContain(`drop function if exists public.katalog_seri_ekle(${IMZA7});`)
    for (const p of ['p_tenant_id uuid', 'p_marka_id uuid', 'p_kategori_id uuid', 'p_ad_tr text', 'p_ad_en text default null', 'p_ust_aile_id uuid default null', 'p_seri_kodu text default null']) {
      expect(SERI, p).toContain(p)
    }
    for (const p of ['p_aciklama_tr text default null', 'p_aciklama_en text default null', 'p_kapak_gorsel_yol text default null', 'p_marka_ad text default null']) {
      expect(SERI, `yeni parametre ${p} varsayılanlı olmalı (geriye uyum)`).toContain(p)
    }
  })

  it('SECURITY DEFINER, search_path boş, ilk ifade katalog_yetki_coz(…, \'panel\')', () => {
    expect(SERI).toMatch(/security definer/)
    expect(SERI).toMatch(/set search_path = ''/)
    const ilk = SERI.slice(SERI.indexOf('begin') + 5).trim().split('\n').find((s) => s.trim() && !s.trim().startsWith('--')) ?? ''
    expect(ilk).toMatch(/perform public\.katalog_yetki_coz\(p_tenant_id, 'panel'\)/)
    expect(KOD).not.toMatch(/jwt_tenant_id/)
  })

  it('marka: id ile ad birlikte verilemez, ikisi de boşsa hata; yeni marka seriyle AYNI işlemde, panel etiketiyle, taslak/panel sabit', () => {
    expect(SERI).toMatch(/p_marka_id is not null and v_marka_ad is not null/)
    expect(SERI).toMatch(/p_marka_id is null and v_marka_ad is null/)
    expect(SERI).toMatch(/insert into public\.katalog_marka \(tenant_id, kod, ad, slug, sira, durum, kaynak\)/)
    expect(SERI).toMatch(/values \(p_tenant_id, v_marka_kod, v_marka_ad, v_marka_kod, 0, 'taslak', 'panel'\)/)
    // Etiket her yazımdan önce kurulup sonra sıfırlanır (marka INSERT + aile INSERT).
    expect((SERI.match(/set_config\('katalog\.cagiran', 'panel', true\)/g) ?? []).length).toBe(2)
    expect((SERI.match(/set_config\('katalog\.cagiran', '', true\)/g) ?? []).length).toBe(2)
    // Marka eklemesi aile eklemesinden ÖNCE gelir (aynı işlem; aile hatasında marka da geri sarılır).
    expect(SERI.indexOf('insert into public.katalog_marka')).toBeLessThan(SERI.indexOf('insert into public.katalog_aile'))
  })

  it('aynı adlı marka yeniden açılmaz (var), arşivdeki 23505; kiracı kapsamı her aramada', () => {
    expect(SERI).toMatch(/v_marka_islem := 'var'/)
    expect(SERI).toMatch(/aynı adlı marka arşivde/)
    expect(SERI).toMatch(/from public\.katalog_marka k\s+where k\.tenant_id = p_tenant_id\s+and lower\(translate\(/)
    expect(SERI).toMatch(/k\.tenant_id = p_tenant_id and \(k\.kod = v_marka_kod or k\.slug = v_marka_kod\)/)
  })

  it('açıklama ve kapak: kapalı alan listesi; kapak adresi tablo kısıtıyla aynı kalıpta önceden doğrulanır', () => {
    expect(SERI).toMatch(/aciklama_tr, aciklama_en, kapak_gorsel_yol, sira, durum, kaynak\)/)
    expect(SERI).toMatch(/v_kapak !~ '\^https:\/\/medya\\\.venthub\\\.com\\\.tr\//)
    expect(SERI).toMatch(/4000/)
  })

  it('dönüş marka_id ve marka_islem taşır; her yolda (var dahil)', () => {
    expect((SERI.match(/'marka_id', v_marka_id, 'marka_islem', v_marka_islem/g) ?? []).length).toBe(2)
  })

  it('ACL: public/anon/service_role kapalı, authenticated açık, yeni imzada', () => {
    expect(KOD).toContain(`revoke all on function public.katalog_seri_ekle(${IMZA11}) from public, anon, service_role;`)
    expect(KOD).toContain(`grant execute on function public.katalog_seri_ekle(${IMZA11}) to authenticated;`)
    expect(KOD).not.toMatch(/grant execute[^;]*to (anon|public|service_role)/)
  })
})

describe('INV-KATALOG-SERI-EKLE-2 · panel markasının paket sahipliği', () => {
  it('tetik BEFORE UPDATE; paket etiketleri 42501; fonksiyon kimseye açık değil', () => {
    expect(KOD).toMatch(/create trigger katalog_marka_panel_sahiplik_tg before update on public\.katalog_marka/)
    expect(KOD).toMatch(/old\.kaynak = 'panel'[\s\S]*in \('katalog_betigi', 'unopim_paketi'\)/)
    expect(KOD).toMatch(/errcode = '42501'/)
    expect(KOD).toContain('revoke all on function public.katalog_marka_panel_sahiplik() from public, anon, authenticated, service_role;')
  })
})

describe('INV-KATALOG-SERI-EKLE-2 · geri alma ve ölçüm dosyaları', () => {
  it('geri alma: yeni imzayı düşürür, 7 parametreli imzayı yeniden kurar ve yetkilendirir, tetiği ve fonksiyonu düşürür', () => {
    expect(GERI).toContain(`drop function if exists public.katalog_seri_ekle(${IMZA11});`)
    expect(GERI).toMatch(/create or replace function public\.katalog_seri_ekle\(\s+p_tenant_id uuid,[\s\S]*p_seri_kodu text default null\s*\)/)
    expect(GERI).not.toMatch(/p_marka_ad/)
    expect(GERI).toContain(`grant execute on function public.katalog_seri_ekle(${IMZA7}) to authenticated;`)
    expect(GERI).toMatch(/drop trigger if exists katalog_marka_panel_sahiplik_tg/)
    expect(GERI).toMatch(/drop function if exists public\.katalog_marka_panel_sahiplik\(\)/)
  })

  it('ölçüm betiği işlem sonunda rollback yapar ve e-posta/gerçek kimlik içermez', () => {
    expect(OLCUM).toMatch(/^rollback;/m)
    expect(OLCUM).not.toMatch(/email|@[a-z0-9-]+\.[a-z]{2,}/i)
  })
})
