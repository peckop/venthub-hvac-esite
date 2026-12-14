// @vitest-environment node
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-K19-STOK-1 · K19 Adım A (ALT-301) migration METNİNİN değişmezleri (veritabanı gerektirmez).
 *
 * ⭐NİÇİN METİN KOLU: davranışı `k19-stok-adedi-pg.test.ts` gerçek Postgres'te ölçer (CI postgres:16 hattı). Bu dosya o hatta ulaşmadan da kırılabilecek,
 * yalnız metinden okunabilen bağları sabitler:
 *   1) İki fonksiyon (`katalog_tablo_kurali`, `katalog_dogrulama_tetik`) M2 gövdesinin KOPYASIDIR (create or replace gövdeyi bütünüyle yeniden yazar). Kopya kayarsa
 *      (başka satırlarda sessiz değişiklik) kapı bir şeyi yanlış ezer. Test iki gövdeyi satır satır karşılaştırır: kurali için TEK satır farkı, kapı için yalnız etiket
 *      dizisi + K19 bloğu.
 *   2) Migration'ın ön-guard'ındaki md5 sabitleri M2 gövdelerinin md5'idir (canlıda 14 Aralık'ta ölçülen değerlerle aynı): sabit elle değil metinden doğrulanır.
 *   3) Migration katalog_yetki_coz / katalog_yukle / katalog_isle / denetim_izi_yaz gövdelerine DOKUNMAZ (etiketin RPC'den alınamaması ve denetim gövdesinin sabitliği).
 *   4) Yıkıcı/veri değiştiren ifade yok; ALL daraltması yok; geri alma dosyası M2 gövdelerini BİREBİR taşır.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261214114500'
const AD = `${DAMGA}_k19_stok_adedi_panel_kapali`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const M2 = path.join(KOK, 'supabase/migrations/20261208120000_katalog_yukle_m2.sql')

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const md5 = (s: string): string => createHash('md5').update(s, 'utf8').digest('hex')

/** Canlıda 14 Aralık 2026'da ölçülen pg_proc.prosrc md5 değerleri (aynı değerler M2 dosyası gölgede olduğu gibi uygulanınca da çıktı). */
const CANLI_MD5 = {
  katalog_tablo_kurali: '070ea9a287ac7cf692b399dff2329bf1',
  katalog_dogrulama_tetik: '544533919fd86c4762ee584d4ed8a8c1',
} as const

/** `create or replace function public.<ad>(` başlığından gövde sınırlayıcısına kadar: PostgreSQL'in pg_proc.prosrc'si (iki `$f$` arası, tam metin). */
function govde(sql: string, ad: string): string {
  const bas = sql.indexOf(`create or replace function public.${ad}(`)
  if (bas < 0) throw new Error(`fonksiyon yok: ${ad}`)
  const ac = sql.indexOf('$f$', bas)
  const kapa = sql.indexOf('$f$', ac + 3)
  if (ac < 0 || kapa < 0) throw new Error(`govde sinirlayicisi yok: ${ad}`)
  return sql.slice(ac + 3, kapa)
}

/** Yorum satırlarını (yalnız `--` ile başlayanlar) at; satırlar kırpılmaz (girinti ayrıca korunur). */
const yorumsuz = (g: string): string[] => g.split('\n').filter((s) => !s.trim().startsWith('--'))

/** `--` yorumlarını ve satır içi yorum kuyruklarını siler (kod metni ölçümleri için). */
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const M2_SQL = lf(M2)

describe('INV-K19-STOK-1 · migration dosyası ve geri alma', () => {
  it('dosya adı 14 haneli UTC damga, geri alma dosyası aynı damgayla var', () => {
    expect(DAMGA).toMatch(/^\d{14}$/)
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA), 'geri alma dosyasi yok').toBe(true)
    // Yalnız bu damganın başka dosyayla çakışmaması: aynı 14 haneyi paylaşan tek migration.
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('INV-MIGRATION kalıbı: zaman aşımları işlemden ÖNCE, tek begin/commit, kendi bekçisi var', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(kod).toContain('$guard_on$')
    expect(kod).toContain('$guard$')
    expect(kod).toContain('$guard2$')
    for (const ileti of ['K19 guard: service_role hâlâ TRUNCATE yetkili', 'K19 guard: denetim tetiği atla:stok_adedi taşımıyor', 'K19 guard: stok_adedi yalnız kimse kümesinde olmalı']) {
      expect(kod, `bekci iletisi yok: ${ileti}`).toContain(ileti)
    }
  })

  it('veri ya da şema yıkımı yok: insert/delete/truncate table/drop table|column|function, ALL daraltması yok', () => {
    const kod = kodMetni(MIG)
    // `$guard$` blokları içinde `raise exception` metinleri geçer; ifade biçimlerini ararız.
    expect(kod).not.toMatch(/\binsert\s+into\b/i)
    expect(kod).not.toMatch(/\bdelete\s+from\b/i)
    expect(kod).not.toMatch(/\btruncate\s+table\b/i)
    expect(kod).not.toMatch(/\bdrop\s+(table|column|function|schema)\b/i)
    expect(kod).not.toMatch(/\balter\s+table\b/i)
    // service_role yalnız TRUNCATE kaybeder: katalog_model_stok'tan service_role'e başka REVOKE yok.
    const revokeler = [...kod.matchAll(/revoke\s+([^;]*?)\s+on\s+(?:table\s+)?public\.katalog_model_stok\s+from\s+([^;]+);/gi)].map((m) => `${m[1].trim()}|${m[2].trim()}`)
    expect(revokeler).toEqual(['truncate|service_role'])
    // Hiçbir yeni GRANT yok (yetki genişlemez): tablo GRANT'i ve fonksiyon GRANT'i.
    expect(kod).not.toMatch(/\bgrant\b/i)
  })

  it('katalog_yetki_coz, katalog_yukle, katalog_onizle, katalog_isle, katalog_satir_dogrula, katalog_silme_engeli, denetim_izi_yaz DEĞİŞMEZ', () => {
    const kod = kodMetni(MIG)
    for (const ad of ['katalog_yetki_coz', 'katalog_yukle', 'katalog_onizle', 'katalog_isle', 'katalog_satir_dogrula', 'katalog_silme_engeli', 'denetim_izi_yaz', 'katalog_ic_kolon', 'katalog_tablolar']) {
      expect(kod, `${ad} yeniden tanimlanmis`).not.toMatch(new RegExp(`create\\s+(or\\s+replace\\s+)?function\\s+public\\.${ad}\\s*\\(`, 'i'))
    }
    // Yeni fonksiyon yalnız iki: kural ve kapı.
    const tanimlar = [...kod.matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)\s*\(/gi)].map((m) => m[1])
    expect(tanimlar).toEqual(['katalog_tablo_kurali', 'katalog_dogrulama_tetik'])
    // Yeni etiket p_kaynak listelerine EKLENMEZ: M2'nin katalog_yetki_coz gövdesi stok_hareket içermez (migration ona dokunmaz).
    expect(govde(M2_SQL, 'katalog_yetki_coz')).not.toContain('stok_hareket')
    expect(M2_SQL).not.toContain('stok_hareket')
  })

  it('iki fonksiyon için açık REVOKE (public, anon, authenticated, service_role) migration ve geri almada var', () => {
    for (const metin of [MIG, GERI]) {
      const kod = kodMetni(metin)
      expect(kod).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
      expect(kod).toContain('revoke all on function public.katalog_dogrulama_tetik() from public, anon, authenticated, service_role;')
    }
  })

  it('iki fonksiyonda search_path boş; kapı DEFINER, kural fonksiyonu INVOKER + immutable (M2 ile aynı)', () => {
    const baslik = (sql: string, ad: string): string => sql.slice(sql.indexOf(`create or replace function public.${ad}(`), sql.indexOf('$f$', sql.indexOf(`create or replace function public.${ad}(`)))
    const kural = baslik(MIG, 'katalog_tablo_kurali')
    const kapi = baslik(MIG, 'katalog_dogrulama_tetik')
    expect(kural).toMatch(/language sql\s+immutable\s+set search_path = ''/)
    expect(kural).not.toMatch(/security definer/)
    expect(kapi).toMatch(/language plpgsql\s+security definer\s+set search_path = ''/)
    // Başlıklar M2 ile aynı (boşluk farkı yok).
    expect(kural).toBe(baslik(M2_SQL, 'katalog_tablo_kurali'))
    expect(kapi).toBe(baslik(M2_SQL, 'katalog_dogrulama_tetik'))
  })
})

describe('INV-K19-STOK-1 · gövdeler M2 ile aynı, yalnız beklenen fark', () => {
  it('ön-guard md5 sabitleri M2 gövdelerinin md5\'i ve canlıda ölçülen değerlerle aynı', () => {
    for (const ad of ['katalog_tablo_kurali', 'katalog_dogrulama_tetik'] as const) {
      const sabit = new RegExp(`'public\\.${ad}\\([^)]*\\)', '([0-9a-f]{32})'`).exec(MIG)?.[1]
      expect(sabit, `${ad} icin on-guard md5 sabiti bulunamadi`).toBeDefined()
      expect(md5(govde(M2_SQL, ad)), `M2 govdesi (${ad}) canlida olculen md5 ile ayni degil: M2 dosyasi ya da olcum kaydi`).toBe(CANLI_MD5[ad])
      expect(sabit, `${ad} on-guard sabiti M2 govdesinin md5'i degil`).toBe(CANLI_MD5[ad])
    }
  })

  it('katalog_tablo_kurali: M2 gövdesinden TEK satır farkla ayrılır (katalog_model_stok satırı; yorumlar sayılmaz)', () => {
    const m2 = yorumsuz(govde(M2_SQL, 'katalog_tablo_kurali'))
    const k19 = yorumsuz(govde(MIG, 'katalog_tablo_kurali'))
    const eski = "      ('katalog_model_stok', 'model_id', '', 'stok_adedi,dusuk_stok_esigi,depo_yeri,barkod', ''),"
    const yeni = "      ('katalog_model_stok', 'model_id', '', 'dusuk_stok_esigi,depo_yeri,barkod', 'stok_adedi'),"
    expect(m2.filter((s) => s === eski), 'M2 gövdesinde beklenen eski satir bulunamadi').toHaveLength(1)
    const beklenen = m2.map((s) => (s === eski ? yeni : s))
    expect(k19).toEqual(beklenen)
    // Farkı sayısal olarak da sabitle: tam bir satır farklı.
    expect(k19.filter((s, i) => s !== m2[i])).toEqual([yeni])
  })

  it("katalog_dogrulama_tetik: M2 gövdesine yalnız dördüncü etiket + `if v_tag = 'stok_hareket'` bloğu eklenir", () => {
    const m2 = yorumsuz(govde(M2_SQL, 'katalog_dogrulama_tetik'))
    const k19 = yorumsuz(govde(MIG, 'katalog_dogrulama_tetik'))
    const eskiDizi = "    if v_tag is null or v_tag <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then"
    const yeniDizi = "    if v_tag is null or v_tag <> all (array['panel', 'katalog_betigi', 'unopim_paketi', 'stok_hareket']) then"
    expect(m2.filter((s) => s === eskiDizi)).toHaveLength(1)
    // K19 bloğu: `if v_tag = 'stok_hareket' then` satırından, kiracı kilidinden (perform pg_advisory_xact_lock) hemen önceki satıra kadar.
    const bas = k19.findIndex((s) => s.trim() === "if v_tag = 'stok_hareket' then")
    const kilit = k19.findIndex((s) => s.trim().startsWith('perform pg_advisory_xact_lock('))
    expect(bas, 'K19 blogu yok').toBeGreaterThan(0)
    expect(kilit).toBeGreaterThan(bas)
    const blok = k19.slice(bas, kilit)
    const blokKalansiz = [...k19.slice(0, bas), ...k19.slice(kilit)]
    expect(blokKalansiz).toEqual(m2.map((s) => (s === eskiDizi ? yeniDizi : s)))
    // Blok yalnız beklenen üç kısıtı taşır ve yalnız 42501 ile reddeder.
    const blokMetni = blok.join('\n')
    expect(blokMetni).toContain("tg_table_name <> 'katalog_model_stok'")
    expect(blokMetni).toContain("(to_jsonb(new) - 'stok_adedi' - 'updated_at') is distinct from (to_jsonb(old) - 'stok_adedi' - 'updated_at')")
    expect(blokMetni).toContain("to_jsonb(new) - 'model_id' - 'tenant_id' - 'stok_adedi' - 'created_at' - 'updated_at'")
    const hatalar = [...blokMetni.matchAll(/using errcode = '(\w+)'/g)].map((m) => m[1])
    expect(hatalar).toEqual(['42501', '42501', '42501'])
  })

  it("bloğun dışında `stok_hareket` yalnız etiket dizisinde geçer (başka bir yerde kabul listesi açılmamış)", () => {
    const kod = yorumsuz(govde(MIG, 'katalog_dogrulama_tetik')).join('\n')
    const gecisler = [...kod.matchAll(/'stok_hareket'/g)].length
    // dizi (1) + `v_tag = 'stok_hareket'` (1) = 2
    expect(gecisler).toBe(2)
  })
})

describe('INV-K19-STOK-1 · denetim ve yetki satırları', () => {
  it('denetim tetiği yeniden kurulur ve atla:stok_adedi taşır (TG_ARGV sözleşmesi: denetim_izi_yaz gövdesi değişmez)', () => {
    const kod = kodMetni(MIG)
    expect(kod).toContain('drop trigger if exists denetim_izi_katalog_model_stok on public.katalog_model_stok;')
    expect(kod).toMatch(/create trigger denetim_izi_katalog_model_stok after insert or update or delete on public\.katalog_model_stok\s+for each row execute function public\.denetim_izi_yaz\('atla:stok_adedi'\);/)
    // Mekanizma mevcut: M2 gövdesi `atla:` argümanını tanır (yeni mekanizma uydurulmadı) ve UPDATE farkından eler; anlamlı fark yoksa satır yazmaz.
    expect(M2_SQL).toContain("if v_arg like 'atla:%' then")
    expect(M2_SQL).toContain('v_atla := v_atla || substr(v_arg, 6);')
    expect(M2_SQL).toContain('if v_anahtar <> all (v_atla) and (v_yeni->v_anahtar) is distinct from (v_eski->v_anahtar) then')
    expect(M2_SQL).toContain("if v_after = '{}'::jsonb then")
    // Emsal: ikinci kullanıcı (fiyat günlüğü) aynı argümanı bu biçimde geçer.
    expect(lf(path.join(KOK, 'supabase/migrations/20260929110000_fiyat_degisiklik_gunlugu.sql'))).toContain("execute function public.denetim_izi_yaz('yontem:iste', 'atla:computed_at');")
  })
})

describe('INV-K19-STOK-1 · geri alma dosyası M2 gövdelerini BİREBİR taşır', () => {
  it('geri almadaki iki gövde M2 gövdesiyle aynı (md5) ve canlıda ölçülen değerlerle aynı', () => {
    for (const ad of ['katalog_tablo_kurali', 'katalog_dogrulama_tetik'] as const) {
      expect(md5(govde(GERI, ad)), `geri alma govdesi (${ad}) M2 govdesi degil`).toBe(CANLI_MD5[ad])
      expect(GERI, `geri alma son-guard'i ${ad} md5'ini ister`).toContain(CANLI_MD5[ad])
    }
  })

  it('geri alma: ön-guard (Adım B inmişse düşer), argümansız denetim tetiği, TRUNCATE geri, tek işlem, veri yok', () => {
    const kod = kodMetni(GERI)
    expect(kod).toContain("to_regclass('public.stok_hareket') is not null")
    expect(kod).toMatch(/create trigger denetim_izi_katalog_model_stok after insert or update or delete on public\.katalog_model_stok\s+for each row execute function public\.denetim_izi_yaz\(\);/)
    expect(kod).toContain('grant truncate on public.katalog_model_stok to service_role;')
    expect(kod).toContain('comment on column public.katalog_model_stok.stok_adedi is null;')
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(kod).not.toMatch(/\binsert\s+into\b|\bdelete\s+from\b|\btruncate\s+table\b|\bdrop\s+(table|column|function)\b/i)
    // Etiket kapısı M2 dizisine döner: stok_hareket geri almada YOK.
    expect(govde(GERI, 'katalog_dogrulama_tetik')).not.toContain('stok_hareket')
  })
})
