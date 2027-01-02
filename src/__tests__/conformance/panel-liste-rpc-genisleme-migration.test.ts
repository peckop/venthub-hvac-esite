import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-442 A2/A3: panel ürün listesi RPC genişlemesi ve kategori ağacı migration'ının metin bekçisi
// (davranış ve süre sınaması: scripts/db/alt442b-golge-sinama.sql).
const ADI = '20261225120000_panel_liste_rpc_genisleme'
const kok = process.cwd()
const sql = fs.readFileSync(path.join(kok, 'supabase/migrations', `${ADI}.sql`), 'utf8')
const geri = fs.readFileSync(path.join(kok, 'scripts/db/geri-alma', `${ADI}.geri-al.sql`), 'utf8')
const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')
const govde = yorumsuz(sql)

const LISTE_IMZA = 'uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer, uuid, uuid, uuid, text'
const ESKI_IMZA = 'uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer'
const gövdeler = govde.split(/create or replace function /i).slice(1)
const [normGovde, listeGovde, agacGovde] = gövdeler
// Yetki kapısı ilk ifade olmalı: begin'den sonraki ilk anlamlı ifade katalog_yetki_coz.
const kapiIlkMi = (g: string) => /\bbegin\s+perform public\.katalog_yetki_coz\(p_tenant, 'panel'\);/.test(g)

describe('INV-PANEL-LISTE-RPC-1: liste RPC genişlemesi + kategori ağacı (ALT-442 A2/A3)', () => {
  it('üç işlev: arama normalleşmesi, liste, ağaç', () => {
    expect(gövdeler.length).toBe(3)
    expect(normGovde.startsWith('public.katalog_arama_norm(')).toBe(true)
    expect(listeGovde.startsWith('public.katalog_panel_model_liste(')).toBe(true)
    expect(agacGovde.startsWith('public.katalog_panel_kategori_agaci(')).toBe(true)
  })

  it('liste ve ağaç SECURITY DEFINER, boş search_path, yetki kapısı ilk ifade', () => {
    for (const g of [listeGovde, agacGovde]) {
      expect(/security definer/i.test(g), g.slice(0, 50)).toBe(true)
      expect(/set search_path = ''/i.test(g), g.slice(0, 50)).toBe(true)
      expect(kapiIlkMi(g), g.slice(0, 50)).toBe(true)
    }
  })

  it('arama normalleşmesi saf: immutable, tabloya dokunmaz', () => {
    expect(/\bimmutable\b/i.test(normGovde)).toBe(true)
    expect(/\bpublic\.katalog_(model|aile|marka|kategori)/.test(normGovde)).toBe(false)
  })

  it('eski 11 argümanlı imza düşer; yeni imza hem revoke hem grant ile yalnız authenticated + service_role', () => {
    expect(govde.includes(`drop function if exists public.katalog_panel_model_liste(${ESKI_IMZA});`)).toBe(true)
    expect(govde.includes(`revoke all on function public.katalog_panel_model_liste(${LISTE_IMZA}) from public, anon;`)).toBe(true)
    expect(govde.includes(`grant execute on function public.katalog_panel_model_liste(${LISTE_IMZA}) to authenticated, service_role;`)).toBe(true)
    expect(govde.includes('revoke all on function public.katalog_panel_kategori_agaci(uuid) from public, anon;')).toBe(true)
    expect(govde.includes('grant execute on function public.katalog_panel_kategori_agaci(uuid) to authenticated, service_role;')).toBe(true)
    // arama normalleşmesini yalnız DEFINER işlevler çağırır: istemci rollerine (authenticated dahil) kapalı, grant YOK
    expect(govde.includes('revoke all on function public.katalog_arama_norm(text) from public, anon, authenticated;')).toBe(true)
  })

  it('izin kümesi tam: yalnız iki grant execute (liste, ağaç); normalleşme işlevine grant, tablo grant\'i, anon ya da public yok', () => {
    const grants = govde.match(/\bgrant\b[^;]*;/gi) ?? []
    expect(grants.length).toBe(2)
    for (const g of grants) {
      expect(/^grant execute on function public\.(katalog_panel_model_liste|katalog_panel_kategori_agaci)\([^)]*\) to authenticated, service_role;$/i.test(g.trim()), g).toBe(true)
    }
    expect(/grant\s+select/i.test(govde)).toBe(false)
  })

  it('translate dizgeleri aynı uzunlukta (hizasız eşleme Ç→o gibi yanlış katlar)', () => {
    const m = normGovde.match(/translate\(coalesce\(p_metin, ''\), '([^']+)', '([^']+)'\)/)
    expect(m).not.toBeNull()
    expect([...m![1]].length).toBe([...m![2]].length)
    expect(m![2]).toBe('iissgguuooccaaiiuu')
  })

  it('arama sınırı: en çok 8 ayrı sözcük; yalnız simge araması hiçbir satırı eşleştirmeyen terime döner', () => {
    expect(/cardinality\(v_terimler\) > 8 then\s+raise exception[^;]*using errcode = '22023'/.test(listeGovde)).toBe(true)
    expect(/array_agg\(distinct t\)/.test(listeGovde)).toBe(true)
    expect(/v_terimler := array\['#'\]/.test(listeGovde)).toBe(true)
    expect(/as h offset 0\) x/.test(listeGovde)).toBe(true)
  })

  it('sıralama sütunu ve yönü yalnız beyaz listeden gelir (p_sirala/p_yon metne doğrudan girmez)', () => {
    expect(/v_sutun := case coalesce\(p_sirala, 'ad'\)(\s+when '[a-z_]+' then '[a-z_.]+')+\s+else null\s+end;/.test(listeGovde)).toBe(true)
    expect(/v_yon := case lower\(coalesce\(p_yon, 'asc'\)\) when 'asc' then 'asc' when 'desc' then 'desc' else null end;/.test(listeGovde)).toBe(true)
    expect(/v_sutun := p_sirala|v_yon := p_yon/.test(listeGovde)).toBe(false)
  })

  it('kiracı süzgeci: model sorgusu $1 (p_tenant) ile, kiracı değeri metne gömülmez', () => {
    expect(/where m\.tenant_id = \$1\b/.test(listeGovde)).toBe(true)
    expect(/using p_tenant,/.test(listeGovde)).toBe(true)
    // format() yalnız sıralama sütunu ve yönü gömer (beyaz listeden gelen v_sutun, v_yon); p_tenant ya da p_ara gömülmez
    expect(/\$q\$, v_sutun, v_yon\)/.test(listeGovde)).toBe(true)
    expect(/format\([^)]*p_(tenant|ara|grup|tur|marka|stok)/i.test(listeGovde)).toBe(false)
  })

  it('her ilişkili birleştirme kiracı koşulunu taşır (başka kiracı satırı sızmaz)', () => {
    // Her birleştirme BİREBİR metinle: kiracı koşulu ilk koşul (pencere kaydırma payı yok)
    for (const j of [
      'public.katalog_aile a on a.tenant_id = m.tenant_id and a.id = m.aile_id',
      'public.katalog_marka k on k.tenant_id = a.tenant_id and k.id = a.marka_id',
      'public.katalog_model_stok s on s.tenant_id = m.tenant_id and s.model_id = m.id',
      'public.katalog_kategori kc on kc.tenant_id = a.tenant_id and kc.id = a.kategori_id',
      'public.katalog_kategori kp on kp.tenant_id = kc.tenant_id and kp.id = kc.ust_id and kc.kademe = 2',
    ]) expect(listeGovde.includes(j), j).toBe(true)
    // Alt sorgular: görsel (url, sayı, fotoğrafsız süzgeci) ve fiyat
    expect((listeGovde.match(/g2?\.tenant_id = m\.tenant_id and g2?\.model_id = m\.id/g) ?? []).length).toBe(3)
    expect(listeGovde.includes('from public.katalog_model_fiyat f where f.tenant_id = $1 and f.model_id = sp.id')).toBe(true)
    // Ağaç: her kaynak p_tenant ya da üst satırın kiracısıyla bağlı
    for (const a of ['a.tenant_id = p_tenant', 'mk.tenant_id = p_tenant', 't.tenant_id = p_tenant', 't2.tenant_id = p_tenant', 'g.tenant_id = p_tenant', 'm on m.tenant_id = a.tenant_id and m.aile_id = a.id']) {
      expect(agacGovde.includes(a), a).toBe(true)
    }
  })

  it('kiracı süzgecine "or" eklenemez: where m.tenant_id = $1 sonrası ilk bağlaç and', () => {
    expect(/where m\.tenant_id = \$1\s+and /.test(listeGovde)).toBe(true)
  })

  it('maliyet alanı bu RPC\'lerde YOK (OPS kararı: yalnız yönetici, ayrı kalem)', () => {
    expect(/maliyet/i.test(listeGovde + agacGovde)).toBe(false)
  })

  it('satır alanları yalnız EKLENDİ: eski anahtarlar duruyor, yeni anahtarlar var', () => {
    for (const k of ['id', 'sku', 'model_kodu', 'ad_tr', 'ad_en', 'aile_id', 'aile_ad_tr', 'marka_ad', 'durum', 'teklif_modu', 'kdv_orani', 'kaynak', 'guncelleme', 'gorsel_sayisi', 'stok_adedi', 'fiyat']) {
      expect(listeGovde.includes(`'${k}',`), `eski alan ${k}`).toBe(true)
    }
    for (const k of ['marka_id', 'grup_id', 'grup_kod', 'grup_ad_tr', 'grup_ad_en', 'tur_id', 'tur_kod', 'tur_ad_tr', 'tur_ad_en', 'gorsel_url', 'barkod', 'dusuk_stok_esigi']) {
      expect(listeGovde.includes(`'${k}',`), `yeni alan ${k}`).toBe(true)
    }
  })

  it('doğrulamalar: stok yalnız var|yok (22023), arama en çok 100 karakter', () => {
    expect(/p_stok geçersiz \(var\|yok\)' using errcode = '22023'/.test(listeGovde)).toBe(true)
    expect(/arama en çok 100 karakter' using errcode = '22023'/.test(listeGovde)).toBe(true)
  })

  describe('sabotaj: kapı ve kiracı süzgeci bozulursa bekçi yakalar', () => {
    it('yetki kapısı ilk ifadeden çıkarılırsa', () => {
      expect(kapiIlkMi(listeGovde.replace("perform public.katalog_yetki_coz(p_tenant, 'panel');", 'null;'))).toBe(false)
      expect(kapiIlkMi(agacGovde.replace("perform public.katalog_yetki_coz(p_tenant, 'panel');", 'null;'))).toBe(false)
    })
    it('model sorgusunda kiracı süzgeci silinirse', () => {
      expect(/where m\.tenant_id = \$1\b/.test(listeGovde.replace('where m.tenant_id = $1', 'where true'))).toBe(false)
    })
    it('kiracı süzgecine or true eklenirse', () => {
      expect(/where m\.tenant_id = \$1\s+and /.test(listeGovde.replace('where m.tenant_id = $1', 'where m.tenant_id = $1 or true'))).toBe(false)
    })
    it('bir birleştirmeden kiracı koşulu düşerse', () => {
      expect(listeGovde.replace('a.tenant_id = m.tenant_id and ', '').includes('public.katalog_aile a on a.tenant_id = m.tenant_id and a.id = m.aile_id')).toBe(false)
    })
    it('sıralama beyaz listesi atlanırsa', () => {
      expect(/v_sutun := p_sirala|v_yon := p_yon/.test(listeGovde.replace(/v_sutun := case coalesce\(p_sirala, 'ad'\)/, 'v_sutun := p_sirala'))).toBe(true)
    })
  })

  it('geri alma yeni üç işlevi düşürür, eski imzayı geri kurar, tabloya dokunmaz', () => {
    const g = yorumsuz(geri)
    expect(g.includes('drop function if exists public.katalog_panel_kategori_agaci(uuid);')).toBe(true)
    expect(g.includes(`drop function if exists public.katalog_panel_model_liste(${LISTE_IMZA});`)).toBe(true)
    expect(g.includes('drop function if exists public.katalog_arama_norm(text);')).toBe(true)
    // yeni imza ya da arama normalleşmesi geri alma sonrası kalmaz; eski imza ACL'si geri kurulur
    expect(g.includes(`revoke all on function public.katalog_panel_model_liste(${ESKI_IMZA}) from public, anon;`)).toBe(true)
    expect(g.includes(`grant execute on function public.katalog_panel_model_liste(${ESKI_IMZA}) to authenticated, service_role;`)).toBe(true)
    expect(/drop table|alter table|delete from/i.test(g)).toBe(false)
  })
})
