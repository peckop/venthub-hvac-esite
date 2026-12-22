// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-1 · STS-46 PR-A: siteden gelen talep tablosu (satis_talep) ve alan düzeyi yetki kararı (erp_yetki_alan_k).
 *
 * Migration METNİNİ okur (davranış testi: `sts46-satis-talep-pg.test.ts`). Korunan kararlar:
 *   - anonim ve istemci YAZAMAZ (RESTRICTIVE false: insert/update/delete), anon tabloya hiç yetki almaz, authenticated yalnız SELECT.
 *   - okuma kiracı + erp_yetki_alan_k('teklif','gor'); yetki fonksiyonu anon'a kapalı, SECURITY DEFINER, search_path sabit, fail-closed.
 *   - telefon isteğe bağlı ama "telefon/whatsapp dönüşü" ve geri aramada ZORUNLU; B yolu ihtiyaç metni zorunlu (DB CHECK).
 *   - venthub_quotes, mevcut erp_* fonksiyonları, sayaç ve cron'a DOKUNULMAZ (OPS kararı 22 Aralık 2026).
 *   - saklama süresi sabit değil firma_ayar ayarıdır.
 * Sabotaj kolu: her denetim, korunan satırı silinmiş bir kopyada KIRMIZI vermelidir (aşağıda `sabote`).
 */

const KOK = path.resolve(__dirname, '../../..')
const MIG = fs.readFileSync(path.join(KOK, 'supabase/migrations/20261222100000_sts46_satis_talep.sql'), 'utf8')
const GERI = fs.readFileSync(path.join(KOK, 'scripts/db/geri-alma/20261222100000_sts46_satis_talep.geri-al.sql'), 'utf8')

/** Yorum satırları atılmış çalıştırılabilir metin. */
function kod(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
}
const M = kod(MIG)

const KONTROLLER: Record<string, (m: string) => boolean> = {
  'RLS açık': (m) => /alter table public\.satis_talep enable row level security/.test(m),
  'anon ve authenticated yetkileri alınır': (m) => /revoke all on table public\.satis_talep from public, anon, authenticated/.test(m),
  'authenticated yalnız SELECT': (m) => /grant select on table public\.satis_talep to authenticated/.test(m) && !/grant (insert|update|delete|all)[^;]*on table public\.satis_talep to authenticated/.test(m),
  'service_role tam yetki': (m) => /grant all on table public\.satis_talep to service_role/.test(m),
  'insert RESTRICTIVE false': (m) => /create policy satis_talep_yazma_yasak_ekle[\s\S]*?as restrictive for insert to anon, authenticated[\s\S]*?with check \(false\)/.test(m),
  'update RESTRICTIVE false': (m) => /create policy satis_talep_yazma_yasak_guncelle[\s\S]*?as restrictive for update to anon, authenticated[\s\S]*?using \(false\) with check \(false\)/.test(m),
  'delete RESTRICTIVE false': (m) => /create policy satis_talep_yazma_yasak_sil[\s\S]*?as restrictive for delete to anon, authenticated[\s\S]*?using \(false\)/.test(m),
  'SELECT kiracı ve alan yetkisi': (m) => /create policy satis_talep_yonetici_okur[\s\S]*?for select to authenticated[\s\S]*?tenant_id = \(select public\.erp_kiracim\(\)\)[\s\S]*?\(select public\.erp_yetki_alan_k\('teklif', 'gor'\)\)/.test(m),
  'yetki fonksiyonu DEFINER + sabit search_path': (m) => /function public\.erp_yetki_alan_k[\s\S]*?security definer\s+set search_path = ''/.test(m),
  'yetki fonksiyonu anon\'a kapalı': (m) => /revoke all on function public\.erp_yetki_alan_k\(text, text\) from public, anon, authenticated/.test(m) && /grant execute on function public\.erp_yetki_alan_k\(text, text\) to authenticated/.test(m),
  'panelsiz profil reddedilir': (m) => /v_profil_rol = 'user'/.test(m),
  'satis paketi kapısı': (m) => /tm\.modul = 'satis'/.test(m),
  'telefon/whatsapp dönüşünde telefon zorunlu': (m) => /satis_talep_kanal_tel_ck[\s\S]*?donus_kanallari && array\['telefon', 'whatsapp'\][\s\S]*?telefon is not null/.test(m),
  'geri aramada telefon zorunlu': (m) => /satis_talep_geri_arama_tel_ck[\s\S]*?tur <> 'geri-arama'/.test(m),
  'B yolu ihtiyaç metni zorunlu': (m) => /satis_talep_b_ihtiyac_ck[\s\S]*?yol is distinct from 'b'/.test(m),
  'A yolu 1..50 ürün': (m) => /satis_talep_a_urun_ck[\s\S]*?between 1 and 50/.test(m),
  'KVKK sürüm ve zaman zorunlu': (m) => /kvkk_aydinlatma_surumu\s+text not null/.test(m) && /kvkk_onay_zamani\s+timestamptz not null/.test(m),
  'saklama süresi ayardan': (m) => /talep_saklama_ay/.test(m) && /saklama_bitis\s+timestamptz not null/.test(m),
  'uzunluk sınırı tabloda': (m) => /satis_talep_uzunluk_ck/.test(m) && /satis_talep_urunler_ck/.test(m),
  'venthub_quotes ve mevcut fonksiyonlara dokunulmaz': (m) =>
    !/(alter|drop|create or replace function|create trigger|update|insert into)\s+(table\s+)?(public\.)?venthub_quote/.test(m) &&
    !/create or replace function public\.(erp_yetki_ic|erp_yetki_k|erp_eylem_k|erp_sayac_al|anonymize_user_personal_data)\b/.test(m) &&
    !/cron\.schedule/.test(m),
}

describe('INV-SATIS-TALEP-1 · satis_talep migration (STS-46 PR-A)', () => {
  for (const [ad, denetim] of Object.entries(KONTROLLER)) {
    it(ad, () => {
      expect(denetim(M), ad).toBe(true)
    })
  }

  it('sabotaj: korunan satırlar silinince denetimler KIRMIZI olur (kapı kör değil)', () => {
    const sabote: Array<[string, (m: string) => string]> = [
      ['insert RESTRICTIVE false', (m) => m.replace(/create policy satis_talep_yazma_yasak_ekle[\s\S]*?with check \(false\);/, '')],
      ['update RESTRICTIVE false', (m) => m.replace(/create policy satis_talep_yazma_yasak_guncelle[\s\S]*?with check \(false\);/, '')],
      ['delete RESTRICTIVE false', (m) => m.replace(/create policy satis_talep_yazma_yasak_sil[\s\S]*?using \(false\);/, '')],
      ['anon ve authenticated yetkileri alınır', (m) => m.replace(/revoke all on table public\.satis_talep from public, anon, authenticated;/, '')],
      ['SELECT kiracı ve alan yetkisi', (m) => m.replace(/and \(select public\.erp_yetki_alan_k\('teklif', 'gor'\)\)/, '')],
      ['yetki fonksiyonu anon\'a kapalı', (m) => m.replace(/revoke all on function public\.erp_yetki_alan_k\(text, text\) from public, anon, authenticated;/, '')],
      ['panelsiz profil reddedilir', (m) => m.replace(/ or v_profil_rol = 'user'/, '')],
      ['satis paketi kapısı', (m) => m.replace(/tm\.modul = 'satis'/, "tm.modul = 'cari'")],
      ['telefon/whatsapp dönüşünde telefon zorunlu', (m) => m.replace(/constraint satis_talep_kanal_tel_ck[^\n]*\n/, '')],
      ['geri aramada telefon zorunlu', (m) => m.replace(/constraint satis_talep_geri_arama_tel_ck[^\n]*\n/, '')],
      ['authenticated yalnız SELECT', (m) => m + '\ngrant all on table public.satis_talep to authenticated;'],
      ['venthub_quotes ve mevcut fonksiyonlara dokunulmaz', (m) => m + '\nalter table public.venthub_quotes alter column contact_phone drop not null;'],
    ]
    for (const [ad, boz] of sabote) {
      const denetim = KONTROLLER[ad]
      expect(denetim, `bilinmeyen denetim ${ad}`).toBeTypeOf('function')
      const bozuk = kod(boz(MIG))
      expect(bozuk, `sabotaj etkisiz: ${ad}`).not.toBe(M)
      expect(denetim(bozuk), `kör kapı: ${ad}`).toBe(false)
    }
  })

  it('migration atomik (begin/commit) ve zaman aşımı koyar', () => {
    expect(M).toMatch(/\nbegin;/)
    expect(M).toMatch(/\ncommit;\s*$/)
    expect(MIG).toMatch(/set lock_timeout = '5s'/)
  })

  it('geri alma: veri varken onaysız reddeder; tablo, fonksiyon ve ayar anahtarını kaldırır', () => {
    const g = kod(GERI)
    expect(g).toMatch(/sts46\.geri_alma_veri_silme_onayi/)
    expect(g).toMatch(/raise exception 'STS-46 geri alma: satis_talep tablosunda/)
    expect(g).toMatch(/drop table if exists public\.satis_talep/)
    expect(g).toMatch(/drop function if exists public\.erp_yetki_alan_k\(text, text\)/)
    expect(g).toMatch(/deger - 'talep_saklama_ay'/)
  })
})
