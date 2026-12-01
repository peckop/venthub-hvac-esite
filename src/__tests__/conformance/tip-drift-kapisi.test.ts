/**
 * INV-TIP-DRIFT-1'in DÜZENEĞİNİ korur (REC-121 — CI'ya bağlama adımı).
 *
 * NİÇİN VAR: kapı #1125 ile geldi ve **hiçbir iş onu çağırmıyordu**. Bu, kardeşi
 * INV-RLS-COVERAGE-1'in bire bir tekrarıydı — o kapı da #712 ile gelmiş, çağıran olmadığı
 * için yakaladığı kusur 2026-06-02'den 2026-08-20'ye kadar kimsenin görmediği bir boşluk
 * olarak yaşamıştı. **Elle koşulan kapı, koşulmadığı her gün YOKTUR.** Bu paket, bağın
 * kendisini korur: bağlamak bir commit, bağlı KALMAK bir koldur.
 *
 * Kapı canlı Supabase API'si ister; bu paket ağsız koşar. O yüzden burada ölçülen şey
 * kapının SONUCU değil, KOŞABİLİRLİĞİ ve DÜZENEĞİ.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { beforeAll, describe, expect, it } from 'vitest'

function repoKoku(): string {
  return execFileSync('git', ['rev-parse', '--path-format=absolute', '--show-toplevel'], {
    encoding: 'utf8',
  }).trim()
}
const KOK = repoKoku()
const oku = (p: string): string => fs.readFileSync(path.join(KOK, p), 'utf8')

const BETIK = 'scripts/db/checks/tip-drift.mjs'
const WF = '.github/workflows/db-advisor.yml'

/**
 * Satır başı `#` yorumlarını atar — kardeş kilitte ödenmiş ders: bu workflow kararlarının
 * gerekçesini yorumda taşır ve o yorumlar aranan dizeleri kelimesi kelimesine içerir.
 * Yorumu saymak, gerçek adım silinse bile yeşil kalan bir kapı üretir.
 */
function yorumsuz(metin: string): string {
  return metin
    .split('\n')
    .filter((s) => !/^\s*#/.test(s))
    .join('\n')
}

describe('INV-TIP-DRIFT-1 · kapı CI’a BAĞLI ve doğru kimlikle koşuyor', () => {
  it('⭐CI GERÇEKTEN ÇAĞIRIYOR (yorumda değil, ADIMDA)', () => {
    const wf = yorumsuz(oku(WF))
    expect(
      wf,
      'db-advisor tip-drift betiğini çağırmıyor — kapı yine yalnız elle koşuluyor demektir',
    ).toContain('node scripts/db/checks/tip-drift.mjs')
    expect(wf, 'tip-drift işi yok').toMatch(/^ {2}tip-drift:/m)
    expect(wf, 'ön-yoklama işi yok').toMatch(/^ {2}tip-drift-precheck:/m)
  })

  it('⭐DOĞRU SIR: adım SUPABASE_ACCESS_TOKEN alır, SUPABASE_DB_URL ALMAZ', () => {
    /**
     * Bu kolun ölçtüğü şey bir KOPYALAMA HATASIdır. Kardeş kapılar hep aynı bloğu
     * (SUPABASE_DB_URL + PGSSLROOTCERT) taşıyor; bu iş o bloğu kopyalarsa kapı yanlış
     * kimlikle koşar ve `supabase gen types` oturum açamadığı için, DRIFT'le ilgisi
     * olmayan bir sebeple kırmızı döner — yani kapı, ölçtüğünü sandığı şeyi ölçmez.
     */
    const wf = yorumsuz(oku(WF))
    const isBlogu = wf.slice(wf.indexOf('  tip-drift:'))
    expect(isBlogu.length, 'tip-drift iş bloğu bulunamadı — ölçüm evreni boş').toBeGreaterThan(200)
    expect(isBlogu, 'adım SUPABASE_ACCESS_TOKEN almıyor').toContain('SUPABASE_ACCESS_TOKEN')
    expect(
      /SUPABASE_DB_URL/.test(isBlogu),
      'tip-drift işine SUPABASE_DB_URL kopyalanmış — bu betik DB’ye hiç bağlanmaz; ' +
        'alakasız bir sır, kapının koşabilirliğini alakasız bir koşula bağlar',
    ).toBe(false)
    expect(
      /PGSSLROOTCERT|pg@8/.test(isBlogu),
      'kök sertifika ya da pg sürücüsü kopyalanmış — bu kapı ikisini de kullanmaz; ' +
        'gereksiz kurulum, kapının kırmızısını kendi bağımlılığıyla kirletir',
    ).toBe(false)
  })

  it('ATLANMIŞ İŞ YEŞİL DEĞİLDİR: sır yoksa ön-yoklama bunu SÖYLER (sessiz atlama yok)', () => {
    const wf = yorumsuz(oku(WF))
    const on = wf.slice(wf.indexOf('  tip-drift-precheck:'), wf.indexOf('  tip-drift:'))
    expect(on, 'ön-yoklama bloğu bulunamadı').toContain('ready=false')
    expect(
      on,
      'sır yokken uyarı basılmıyor — fork PR’ında kapı sessizce atlanır ve yeşil sanılır',
    ).toMatch(/::warning[\s\S]{0,200}ATLANMIS IS YESIL DEGILDIR/)
  })

  it('⛔BETİK ÜRETİLMİŞ ARTEFAKTA YAZMAZ (AXIOM 3 — dosya URUN’un mülkü)', () => {
    const s = oku(BETIK)
    expect(
      /writeFileSync\(\s*TIP_DOSYASI|writeFileSync\(\s*VARSAYILAN_TIP_DOSYASI/.test(s),
      'betik tip dosyasına YAZIYOR — kapı ölçer, onarımı sahibi yapar',
    ).toBe(false)
    expect(s, 'onarım komutu çıktıda söylenmiyor; kırmızıyı gören ne yapacağını bilemez').toContain(
      'pnpm supabase:gen',
    )
  })

  /**
   * ⭐DAVRANIŞSAL VE AĞSIZ: `--tip-dosyasi` yol almadan verilirse betik daha ağa çıkmadan
   * çıkış 2 verir. Bu kol iki şeyi birden sabitler: (1) bayrak yaşıyor — CI kırmızısını
   * URUN’un artefaktına dokunmadan gösterebilmenin tek yolu odur, (2) "ölçemedim" ile
   * "temiz" ayrı çıkış kodlarıdır.
   */
  it('FAIL-CLOSED: --tip-dosyasi yolsuz verilirse ÇIKIŞ 2 (ölçemedim ≠ temiz)', () => {
    let kod = 0
    let cikti = ''
    try {
      cikti = execFileSync(process.execPath, [path.join(KOK, BETIK), '--tip-dosyasi'], {
        encoding: 'utf8',
        stdio: 'pipe',
      })
    } catch (e) {
      const err = e as { status?: number; stdout?: string; stderr?: string }
      kod = err.status ?? 1
      cikti = `${err.stdout ?? ''}${err.stderr ?? ''}`
    }
    expect(kod, 'yolsuz bayrak sessizce yutuldu — ölçemediğini geçmiş sayan kapı').toBe(2)
    expect(cikti).toMatch(/YOL YOK/)
  })

  it('ENVANTER SATIRI GÜNCEL: çağıran sütunu artık "CI’a bağlı DEĞİL" demiyor', () => {
    /**
     * Envanter, kapının kim tarafından çağrıldığını taşıyan tek yerdir; bağ kurulup satır
     * güncellenmezse envanter YANLIŞ bilgi yayar — ve yanlış envanter, envantersizlikten
     * kötüdür (okuyan ona güvenip ikinci kez bağlamaya kalkar ya da kapıyı yok sayar).
     */
    const dizin = path.join(KOK, 'docs', 'audits')
    const adlar = fs
      .readdirSync(dizin)
      .filter((a) => /^arac-envanteri-\d{4}-\d{2}-\d{2}\.md$/.test(a))
      .sort()
    expect(adlar.length, 'araç envanteri bulunamadı').toBeGreaterThan(0)
    const envanter = fs.readFileSync(path.join(dizin, adlar[adlar.length - 1]), 'utf8')
    const satir = envanter.split('\n').find((s) => s.includes('tip-drift.mjs')) ?? ''
    expect(satir, 'envanterde tip-drift satırı yok').toContain('tip-drift.mjs')
    expect(
      /CI'A BAGLI DEGIL|CI'a bağlı değil|ÇAĞIRAN YOK/i.test(satir),
      'envanter hâlâ "çağıran yok" diyor — bağ kuruldu ama kayıt bayat kaldı',
    ).toBe(false)
    expect(satir, 'envanter satırı çağıranı CI olarak yazmıyor').toMatch(/CI[^|]*db-advisor/)
  })
})

/**
 * ALT-159 (2026-11-06): BEKLEYEN MIGRATION İSTİSNASI. "Tiplerde var, canlıda yok" kalemi yalnız canlı
 * defterde kaydı OLMAYAN bir migration onu YARATIYORSA kırmızı sayılmaz. Saha: #2283 (webhook_olaylari).
 * Uçtan uca canlı ölçüm PR gövdesinde (defter okundu, 4 kalem açıklandı; migration dosyası çıkarılınca çıkış 1).
 */
type TipDriftModulu = {
  yuzeyCikar(metin: string): Set<string>
  migrationNesneleri(metinler: string[]): Set<string>
  fazlaAyir(fazla: string[], nesneler: Set<string>): { aciklanan: string[]; kalan: string[] }
  bekleyenDosyalar(dosyalar: string[], kayitli: Set<string> | null): string[] | null
}

describe('INV-TIP-DRIFT-1 · bekleyen migration istisnası dar (ALT-159)', () => {
  let m: TipDriftModulu
  beforeAll(async () => {
    m = (await import(pathToFileURL(path.join(KOK, BETIK)).href)) as TipDriftModulu
  })

  const MIG = [
    '-- yorum: create table public.yorumdaki (x int);',
    'create table if not exists public.webhook_olaylari (',
    '  olay_kimligi uuid primary key,',
    '  alindi timestamptz not null default now(),',
    '  constraint ck check (true)',
    ');',
    'alter table public.siparis add column if not exists iz text;',
    'create or replace function public.webhook_olay_tuket(p text) returns boolean language plpgsql as $$',
    'begin create table public.govdedeki (x int); return true; end $$;',
  ].join('\n')

  it('migration metninden tablo, kolon, eklenen kolon ve fonksiyon çıkar; yorum ve gövde sayılmaz', () => {
    const n = m.migrationNesneleri([MIG])
    expect([...n].sort()).toEqual([
      'fonksiyon:public.webhook_olay_tuket',
      'kolon:public.siparis.iz',
      'kolon:public.webhook_olaylari.alindi',
      'kolon:public.webhook_olaylari.olay_kimligi',
      'tablo:public.webhook_olaylari',
    ])
  })

  it('SABOTAJ: bekleyen migration\'ın yaratmadığı fazla kalem KIRMIZI kalır', () => {
    const n = m.migrationNesneleri([MIG])
    const r = m.fazlaAyir(['tablo:public.webhook_olaylari', 'kolon:public.baska.uydurma'], n)
    expect(r.aciklanan).toEqual(['tablo:public.webhook_olaylari'])
    expect(r.kalan).toEqual(['kolon:public.baska.uydurma'])
  })

  it('SABOTAJ: defterde KAYITLI (uygulanmış) migration istisna vermez; defter boşsa ölçülemez', () => {
    const kayitli = new Set(['20261101000000_eski.sql'])
    expect(m.bekleyenDosyalar(['20261101000000_eski.sql', '20261105090000_yeni.sql'], kayitli)).toEqual([
      '20261105090000_yeni.sql',
    ])
    expect(m.bekleyenDosyalar(['20261105090000_yeni.sql'], new Set())).toBeNull()
    expect(m.bekleyenDosyalar(['20261105090000_yeni.sql'], null)).toBeNull()
  })

  it('istisna yalnız fazla kalem varken devreye girer ve defter okunamazsa çıkış 2 (fail-closed)', () => {
    const k = oku(BETIK)
    expect(k).toMatch(/if \(fazla\.length\) \{[\s\S]*?defterOku\(PROJE\)/)
    expect(k).toMatch(/migration defteri okunamadi/)
    expect(k).toMatch(/select name from public\._migration_ledger/)
    expect(k, 'defter sorgusu salt okuma olmalı').not.toMatch(/(insert|update|delete)\s+(into|from)?\s*public\._migration_ledger/i)
  })
})

/**
 * ALT-238 (2026-12-01): HESAPLANAN ALAN KOLON SAYILMAZ. Barındırılan üretici (supabase/sdk#243) tablo satırı
 * alan işlevleri `Row` içine de yazmaya başladı; şema değişmeden kapı iki "yeni kolon" ile kırmızı verdi.
 */
describe('INV-TIP-DRIFT-1 · hesaplanan alan kolon sayılmaz, istisna dar (ALT-238)', () => {
  let m: TipDriftModulu
  beforeAll(async () => {
    m = (await import(pathToFileURL(path.join(KOK, BETIK)).href)) as TipDriftModulu
  })

  const FONK = '      vitrin_fiyati: {\n        Args: { p: string }\n        Returns: number\n      }'
  /** Üretilmiş dosyanın girintisini birebir taşıyan iki tablolu örnek (`urun` ve `kategori`). */
  const uret = (o: { urunRow?: string[]; hesap?: string; kategoriRow?: string[]; fonksiyon?: string }): string =>
    [
      'export type Database = {',
      '  public: {',
      '    Tables: {',
      '      urun: {',
      '        Row: {',
      '          id: string',
      ...(o.urunRow ?? []).map((k) => `          ${k}: number | null`),
      '        }',
      ...(o.hesap === undefined ? [] : [`        ComputedFields:${o.hesap}`]),
      '        Insert: {',
      '          id?: string',
      '        }',
      '        Relationships: []',
      '      }',
      '      kategori: {',
      '        Row: {',
      '          id: string',
      ...(o.kategoriRow ?? []).map((k) => `          ${k}: number | null`),
      '        }',
      '        ComputedFields: never',
      '        Insert: {',
      '          id?: string',
      '        }',
      '      }',
      '    }',
      '    Views: {',
      '      [_ in never]: never',
      '    }',
      '    Functions: {',
      o.fonksiyon ?? FONK,
      '    }',
      '  }',
      '}',
    ].join('\n')
  const fark = (a: string, b: string): string[] => {
    const x = m.yuzeyCikar(a)
    return [...m.yuzeyCikar(b)].filter((k) => !x.has(k)).sort()
  }
  const ESKI = (): string => uret({})

  it('eski biçim ile yeni biçim aynı yüzeyi verir (iki yönde de fark yok)', () => {
    const yeni = uret({ urunRow: ['vitrin_fiyati'], hesap: ' "vitrin_fiyati"' })
    expect(fark(ESKI(), yeni)).toEqual([])
    expect(fark(yeni, ESKI())).toEqual([])
    expect(m.yuzeyCikar(yeni).has('kolon:public.urun.id'), 'evren boş: kolon ayrıştırılmadı').toBe(true)
    expect(m.yuzeyCikar(yeni).has('kolon:public.kategori.id')).toBe(true)
    expect(m.yuzeyCikar(yeni).has('fonksiyon:public.vitrin_fiyati')).toBe(true)
  })

  it('alt satırlara bölünmüş birleşim de okunur', () => {
    const iki = FONK + '\n' + FONK.replace('vitrin_fiyati', 'kdv_dahil')
    const eski = uret({ fonksiyon: iki })
    const yeni = uret({
      urunRow: ['vitrin_fiyati', 'kdv_dahil'],
      hesap: '\n          | "vitrin_fiyati"\n          | "kdv_dahil"',
      fonksiyon: iki,
    })
    expect(fark(eski, yeni)).toEqual([])
  })

  it('SABOTAJ: ComputedFields listesinde OLMAYAN yeni kolon KIRMIZI kalır', () => {
    const yeni = uret({ urunRow: ['vitrin_fiyati', 'gercek_kolon'], hesap: ' "vitrin_fiyati"' })
    expect(fark(ESKI(), yeni)).toEqual(['kolon:public.urun.gercek_kolon'])
  })

  it('SABOTAJ: adı listede ama FONKSİYONU yoksa kolon sayılır', () => {
    const yeni = uret({ urunRow: ['hayalet'], hesap: ' "hayalet"' })
    expect(fark(ESKI(), yeni)).toEqual(['kolon:public.urun.hayalet'])
  })

  it('SABOTAJ: fonksiyonu var ama listede yoksa kolon sayılır (never ya da satır yok)', () => {
    for (const hesap of [' never', undefined]) {
      expect(fark(ESKI(), uret({ urunRow: ['vitrin_fiyati'], hesap }))).toEqual(['kolon:public.urun.vitrin_fiyati'])
    }
  })

  it('SABOTAJ: bir tablonun listesi BAŞKA tablonun aynı adlı kolonunu düşürmez', () => {
    const yeni = uret({ urunRow: ['vitrin_fiyati'], hesap: ' "vitrin_fiyati"', kategoriRow: ['vitrin_fiyati'] })
    expect(fark(ESKI(), yeni)).toEqual(['kolon:public.kategori.vitrin_fiyati'])
  })

  it('SABOTAJ: yeni hesaplanan alan işlevi sessizce geçmez, fonksiyon farkı olarak KIRMIZI', () => {
    const yeni = uret({
      urunRow: ['vitrin_fiyati', 'kdv_dahil'],
      hesap: ' "vitrin_fiyati" | "kdv_dahil"',
      fonksiyon: FONK + '\n' + FONK.replace('vitrin_fiyati', 'kdv_dahil'),
    })
    expect(fark(ESKI(), yeni)).toEqual(['fonksiyon:public.kdv_dahil'])
  })

  /** İki şemalı örnek: `app.urun` hesaplanan alan listeler; işlevin hangi şemada durduğu parametredir. */
  const ikiSema = (fonksiyonSemasi: 'app' | 'public', kolonlu: boolean): string => {
    const sema = (ad: string, tablolu: boolean): string[] => [
      `  ${ad}: {`,
      '    Tables: {',
      ...(tablolu
        ? [
            '      urun: {',
            '        Row: {',
            '          id: string',
            ...(kolonlu ? ['          vitrin_fiyati: number | null'] : []),
            '        }',
            `        ComputedFields: ${kolonlu ? '"vitrin_fiyati"' : 'never'}`,
            '      }',
          ]
        : ['      [_ in never]: never']),
      '    }',
      '    Functions: {',
      ...(fonksiyonSemasi === ad ? [FONK] : ['      [_ in never]: never']),
      '    }',
      '  }',
    ]
    return ['export type Database = {', ...sema('app', true), ...sema('public', false), '}'].join('\n')
  }

  it('public dışı şemada da aynı şemadaki işlevle düşer', () => {
    expect(m.yuzeyCikar(ikiSema('app', true)).has('kolon:app.urun.id'), 'evren boş').toBe(true)
    expect(fark(ikiSema('app', false), ikiSema('app', true))).toEqual([])
  })

  it('SABOTAJ: işlev BAŞKA şemadaysa kolon sayılır', () => {
    expect(fark(ikiSema('public', false), ikiSema('public', true))).toEqual(['kolon:app.urun.vitrin_fiyati'])
  })

  /** Görünüm (Views) örneği; üretici hesaplanan alanı görünüme de yazar. */
  const gorunumlu = (kolon: string | null): string =>
    [
      'export type Database = {',
      '  public: {',
      '    Tables: {',
      '      [_ in never]: never',
      '    }',
      '    Views: {',
      '      vitrin: {',
      '        Row: {',
      '          id: string | null',
      ...(kolon ? [`          ${kolon}: number | null`] : []),
      '        }',
      `        ComputedFields: ${kolon ? `"${kolon}"` : 'never'}`,
      '        Relationships: []',
      '      }',
      '    }',
      '    Functions: {',
      FONK,
      '    }',
      '  }',
      '}',
    ].join('\n')

  it('görünümde de düşer; işlevi yoksa kolon sayılır', () => {
    expect(m.yuzeyCikar(gorunumlu(null)).has('kolon:public.vitrin.id'), 'evren boş').toBe(true)
    expect(fark(gorunumlu(null), gorunumlu('vitrin_fiyati'))).toEqual([])
    expect(fark(gorunumlu(null), gorunumlu('hayalet'))).toEqual(['kolon:public.vitrin.hayalet'])
  })
})
