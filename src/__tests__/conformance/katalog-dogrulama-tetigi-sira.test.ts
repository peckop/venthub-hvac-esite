// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KATALOG-TETIK-SIRA-1 — katalog tablolarında doğrulama tetiği, INSERT/UPDATE BEFORE satır tetikleri arasında SON koşar.
 *
 * ⭐NİÇİN VAR (ALT-245 M2, security-reviewer 8 Aralık): `katalog_dogrulama_tetik` etiket kapısını ve iş kuralı doğrulamasını yapar. PostgreSQL BEFORE
 * tetiklerini AD sırasıyla (bayt sırası) çalıştırır; kendisinden SONRA koşan bir BEFORE tetiği NEW'i değiştirirse, doğrulanmamış değer tabloya yazılır.
 * M2 tetiği bu yüzden `zz_<tablo>_dogrula_tg` diye adlandırır ve migration'ın bekçi bloğu "son BEFORE tetiği mi" diye ölçer, AMA yalnız migration
 * uygulandığı anda. Sonraki bir migration'da adı `zz_<tablo>_dogrula_tg`den sonra sıralanan bir BEFORE tetiği eklenirse bekçi bir daha koşmaz.
 * Bu kapı migration zincirini okur ve o kaymayı CI'da kırmızıya çevirir.
 *
 * ⭐KAPSAM VE SINIR (metin kolu): zincirde LİTERAL adla yazılmış `create trigger`, `drop trigger`, `alter trigger ... rename`, `alter table ... disable trigger`
 * ifadelerini okur. `execute format('create trigger %I ...')` gibi dinamik adlar metinden okunamaz (M2'nin kendi tetik döngüsü böyledir ve bilerek hariçtir);
 * asıl kanıt migration bekçisi ve merge sonrası canlı ölçümdür: `pg_trigger` üstünde son BEFORE tetiğinin `zz_<tablo>_dogrula_tg` olması.
 */
const KOK = process.cwd()
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')

type Mig = { ad: string; sql: string }

/** Yorumları siler, tırnaklı tanımlayıcıları açar, küçük harfe indirir, boşlukları tekler. */
function normalize(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\n]*/g, '')
    .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function gercekZincir(): Mig[] {
  return fs
    .readdirSync(MIG_DIZIN)
    .filter((a) => a.endsWith('.sql'))
    .sort()
    .map((ad) => ({ ad, sql: fs.readFileSync(path.join(MIG_DIZIN, ad), 'utf8') }))
}

/** Zincirdeki SON `katalog_tablolar()` tanımının dizi elemanları. Boşsa kapı kördür (boşluk muhafızı bunu yakalar). */
function katalogTablolari(zincir: Mig[]): string[] {
  let son: string[] = []
  for (const m of zincir) {
    const n = normalize(m.sql)
    for (const e of n.matchAll(/create (?:or replace )?function (?:public\.)?katalog_tablolar\(\)[^$]*\$[a-z0-9_]*\$ ?select array\[([^\]]*)\]/g)) {
      son = [...e[1].matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1])
    }
  }
  return son
}

const dogrulamaAdi = (tablo: string) => `zz_${tablo}_dogrula_tg`
const TABLO = '(?:public\\.)?([a-z0-9_]+)'

/** İhlal listesi: boş = zincir temiz. Her ihlal "migration: açıklama" biçimindedir. */
function ihlaller(zincir: Mig[]): string[] {
  const tablolar = new Set(katalogTablolari(zincir))
  const sonuc: string[] = []
  for (const m of zincir) {
    const n = normalize(m.sql)
    // (1) Doğrulama tetiğinden SONRA sıralanan BEFORE INSERT/UPDATE satır tetiği.
    const olus = new RegExp(`create (?:or replace )?(?:constraint )?trigger ([a-z0-9_]+) (before|after|instead of) ([a-z0-9_, ]+?) on ${TABLO}([^;]*)`, 'g')
    for (const e of n.matchAll(olus)) {
      const [, ad, zaman, olaylar, tablo, kalan] = e
      if (!tablolar.has(tablo) || zaman !== 'before') continue
      if (!/\b(?:insert|update)\b/.test(olaylar) || !/\bfor each row\b/.test(kalan)) continue
      if (ad > dogrulamaAdi(tablo)) sonuc.push(`${m.ad}: ${ad} (${tablo}) doğrulama tetiğinden sonra sıralanıyor`)
    }
    // (2) Doğrulama tetiği düşürülemez ya da yeniden adlandırılamaz.
    for (const e of n.matchAll(new RegExp(`drop trigger (?:if exists )?(zz_[a-z0-9_]+_dogrula_tg) on ${TABLO}`, 'g'))) {
      if (tablolar.has(e[2]) && e[1] === dogrulamaAdi(e[2])) sonuc.push(`${m.ad}: ${e[1]} düşürülüyor`)
    }
    for (const e of n.matchAll(new RegExp(`alter trigger (zz_[a-z0-9_]+_dogrula_tg) on ${TABLO} rename to`, 'g'))) {
      if (tablolar.has(e[2]) && e[1] === dogrulamaAdi(e[2])) sonuc.push(`${m.ad}: ${e[1]} yeniden adlandırılıyor`)
    }
    // (3) Tetik kapatılamaz: `disable trigger all|user|<ad>` doğrulamayı atlatır.
    for (const e of n.matchAll(new RegExp(`alter table (?:only )?${TABLO} disable trigger ([a-z0-9_]+)`, 'g'))) {
      if (tablolar.has(e[1]) && (e[2] === 'all' || e[2] === 'user' || e[2] === dogrulamaAdi(e[1]))) {
        sonuc.push(`${m.ad}: ${e[1]} tablosunda ${e[2]} tetiği kapatılıyor`)
      }
    }
  }
  return sonuc
}

const zincirIle = (sql: string): Mig[] => [...gercekZincir(), { ad: '99999999999999_sabotaj.sql', sql }]

describe('INV-KATALOG-TETIK-SIRA-1 · katalog doğrulama tetiği son BEFORE tetiğidir', () => {
  it('BOŞLUK MUHAFIZI — katalog_tablolar() zincirden okunuyor (27 tablo) ve ad kuralı beklendiği gibi', () => {
    const t = katalogTablolari(gercekZincir())
    expect(t.length, 'katalog_tablolar() tanımı zincirde okunamadı — kapı kör').toBeGreaterThanOrEqual(27)
    for (const gerekli of ['katalog_marka', 'katalog_model', 'katalog_kategori_sss', 'vitrin_ayari', 'katalog_model_fiyat']) expect(t, gerekli).toContain(gerekli)
    expect(dogrulamaAdi('katalog_marka')).toBe('zz_katalog_marka_dogrula_tg')
  })

  it('⭐gerçek migration zinciri temiz: hiçbir sonraki tetik doğrulama tetiğinden sonra koşmuyor, tetik düşürülmüyor ya da kapatılmıyor', () => {
    expect(ihlaller(gercekZincir())).toEqual([])
  })

  describe('sabotaj ve kontrol kolları (sentetik zincir; kapı gerçekten kırmızı verir)', () => {
    const KIRMIZI: Array<[string, string, RegExp]> = [
      ['adca sonra gelen BEFORE INSERT satır tetiği', 'create trigger zzz_sonra_tg before insert on public.katalog_marka for each row execute function public.f();', /zzz_sonra_tg \(katalog_marka\)/],
      ['doğrulama adının uzantısı da sonra sıralanır', 'create trigger zz_katalog_marka_dogrula_tgx before update on public.katalog_marka for each row execute function public.f();', /zz_katalog_marka_dogrula_tgx/],
      ['UPDATE OF kolon listesi ve OR REPLACE', 'create or replace trigger zzz_t before update of ad, slug on public.katalog_model for each row execute function public.f();', /zzz_t \(katalog_model\)/],
      ['tırnaklı ad ve şema, çok satırlı ifade', 'create trigger "zzz_Tirnakli"\n  before insert or update\n  on "public"."katalog_aile"\n  for each row execute function public.f();', /zzz_tirnakli \(katalog_aile\)/],
      ['M2 dışı katalog tablosu (vitrin_ayari)', 'create trigger zzz_v before insert on public.vitrin_ayari for each row execute function public.f();', /zzz_v \(vitrin_ayari\)/],
      ['doğrulama tetiği düşürülüyor', 'drop trigger if exists zz_katalog_marka_dogrula_tg on public.katalog_marka;', /zz_katalog_marka_dogrula_tg düşürülüyor/],
      ['doğrulama tetiği yeniden adlandırılıyor', 'alter trigger zz_katalog_marka_dogrula_tg on public.katalog_marka rename to aaa_x;', /yeniden adlandırılıyor/],
      ['tetik kapatılıyor (all)', 'alter table public.katalog_marka disable trigger all;', /katalog_marka tablosunda all tetiği kapatılıyor/],
      ['tetik kapatılıyor (user)', 'alter table only public.katalog_model disable trigger user;', /katalog_model tablosunda user/],
      ['tetik kapatılıyor (doğrudan ad)', 'alter table public.katalog_marka disable trigger zz_katalog_marka_dogrula_tg;', /zz_katalog_marka_dogrula_tg tetiği kapatılıyor/],
    ]
    it.each(KIRMIZI)('KIRMIZI: %s', (_ad, sql, beklenen) => {
      const sonuc = ihlaller(zincirIle(sql))
      expect(sonuc.length, `ihlal bulunamadı: kapı kör ("${sql}")`).toBe(1)
      expect(sonuc[0]).toMatch(beklenen)
      expect(sonuc[0]).toContain('99999999999999_sabotaj.sql')
    })

    const YESIL: Array<[string, string]> = [
      ['doğrulama tetiğinden ÖNCE sıralanan BEFORE tetiği', 'create trigger aaa_once_tg before insert on public.katalog_marka for each row execute function public.f();'],
      ['doğrulama tetiğinin kendisi (aynı ad)', 'create trigger zz_katalog_marka_dogrula_tg before insert or update on public.katalog_marka for each row execute function public.f();'],
      ['AFTER tetik, adı sonra gelse de', 'create trigger zzz_sonra_tg after insert on public.katalog_marka for each row execute function public.f();'],
      ['BEFORE DELETE tetiği', 'create trigger zzz_sil_tg before delete on public.katalog_marka for each row execute function public.f();'],
      ['ifade düzeyi (for each row yok) BEFORE tetiği NEW değiştiremez', 'create trigger zzz_ifade_tg before insert on public.katalog_marka for each statement execute function public.f();'],
      ['katalog dışı tablo', 'create trigger zzz_t before insert on public.orders for each row execute function public.f();'],
      ['yorumda kalan tetik', '-- create trigger zzz_t before insert on public.katalog_marka for each row execute function public.f();\n/* create trigger zzz_u before insert on public.katalog_marka for each row execute function public.f(); */'],
      ['başka tabloda aynı adlı tetiği düşürmek', 'drop trigger if exists zz_orders_dogrula_tg on public.orders;'],
      ['başka tetiği kapatmak (katalog dışı tablo)', 'alter table public.orders disable trigger all;'],
      ['katalog tablosunda ilgisiz tetiği kapatmak', 'alter table public.katalog_marka disable trigger katalog_marka_updated_at_tg;'],
    ]
    it.each(YESIL)('YEŞİL kontrol: %s', (_ad, sql) => {
      expect(ihlaller(zincirIle(sql))).toEqual([])
    })
  })
})
