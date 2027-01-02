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
  yuzeyCikar(metin: string, liste?: string[]): Set<string>
  listeKaybi(canli: Set<string>, liste?: string[]): string[]
  HESAPLANAN_LISTE: string[]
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
 * ALT-421 (24 Aralık 2026): geçici ağ hatasında iki yeniden deneme (20 ve 60 sn). Gerçek şema farkı asla yeniden
 * denenmez; üçü de düşerse hata olduğu gibi çıkar (çıkış 2).
 */
describe('INV-TIP-DRIFT-1 · geçici ağ hatasında yeniden deneme (ALT-421)', () => {
  interface YenidenModul {
    gecicimi(mesaj: string): boolean
    yenidenDene<T>(
      islev: () => Promise<T> | T,
      secenek?: { beklemeSn?: number[]; uyu?: (ms: number) => Promise<void>; yaz?: (t: string) => void },
    ): Promise<T>
    YENIDEN_DENEME_BEKLEME_SN: number[]
  }
  let m: YenidenModul
  beforeAll(async () => {
    m = (await import(pathToFileURL(path.join(KOK, BETIK)).href)) as YenidenModul
  })
  const uykular: number[] = []
  const secenek = () => {
    uykular.length = 0
    return {
      uyu: async (ms: number) => {
        uykular.push(ms)
      },
      yaz: () => {},
    }
  }

  it('bekleme 20 ve 60 sn; ağ, 5xx ve Cloudflare geçici, 401/403/404 kalıcı sayılır', () => {
    expect(m.YENIDEN_DENEME_BEKLEME_SN).toEqual([20, 60])
    for (const t of ['fetch failed', 'HTTP 502 Bad Gateway', 'Cloudflare error 1015 504', 'ETIMEDOUT', 'defter sorgusu HTTP 503']) {
      expect(m.gecicimi(t), t).toBe(true)
    }
    for (const t of ['defter sorgusu HTTP 401', '403 Forbidden', 'HTTP 404 not found', 'sözdizimi hatası', '']) {
      expect(m.gecicimi(t), t).toBe(false)
    }
  })

  it('bir geçici hatadan sonra başarır; 20 sn beklenir', async () => {
    let n = 0
    const r = await m.yenidenDene(() => {
      n++
      if (n === 1) throw new Error('fetch failed')
      return 'tamam'
    }, secenek())
    expect(r).toBe('tamam')
    expect(n).toBe(2)
    expect(uykular).toEqual([20_000])
  })

  it('iki hata üçüncüde başarır (20 ve 60 sn); üçü de düşerse son hata fırlar', async () => {
    let n = 0
    const r = await m.yenidenDene(() => {
      n++
      if (n < 3) throw new Error('HTTP 502')
      return 7
    }, secenek())
    expect(r).toBe(7)
    expect(uykular).toEqual([20_000, 60_000])

    let k = 0
    await expect(
      m.yenidenDene(() => {
        k++
        throw new Error('HTTP 503 Service Unavailable')
      }, secenek()),
    ).rejects.toThrow(/503/)
    expect(k).toBe(3)
  })

  it('SABOTAJ: kalıcı hata (401) hiç yeniden denenmez', async () => {
    let n = 0
    await expect(
      m.yenidenDene(() => {
        n++
        throw new Error('HTTP 401 Unauthorized')
      }, secenek()),
    ).rejects.toThrow(/401/)
    expect(n).toBe(1)
    expect(uykular).toEqual([])
  })

  it('yeniden deneme yalnız üretim ve defter okumada; karşılaştırma ve çıkış 1 yolu dışarıda', () => {
    const k = oku(BETIK)
    expect(k).toMatch(/await yenidenDene\(\(\) =>\s*execFileSync\(/)
    expect(k).toMatch(/await yenidenDene\(\(\) => defterOku\(PROJE\)\)/)
    expect(k.match(/yenidenDene\(/g)?.length, 'tanım + iki çağrı').toBe(3)
  })
})

/**
 * ALT-238 (2026-12-01): HESAPLANAN ALAN AÇIK LİSTESİ. Barındırılan üretici (supabase/sdk#243) satır argümanlı
 * işlevleri `Row` içine de yazmaya başladı. Muafiyet genel kural değil: yalnız listedeki tablo + ad çifti kolon
 * yerine `hesaplanan:` olarak ölçülür, kaybı kırmızıdır, liste dışı her ad eskisi gibi kolondur.
 */
describe('INV-TIP-DRIFT-1 · hesaplanan alan açık listeyle ölçülür (ALT-238)', () => {
  let m: TipDriftModulu
  beforeAll(async () => {
    m = (await import(pathToFileURL(path.join(KOK, BETIK)).href)) as TipDriftModulu
  })

  type Bicim = 'eski' | 'yeni'
  type Iliski = { ad: string; kolonlar?: string[]; hesap?: string }
  const LISTE = ['public.urun.fiyat', 'public.urun.vergi']
  const satir = (b: Bicim, t: string, sema = 'public', tur = 'Tables') => {
    const kok = 'Database["' + sema + '"]["' + tur + '"]["' + t + '"]'
    return b === 'eski'
      ? '{ p: ' + kok + '["Row"] }'
      : '{\n          p: Omit<\n            ' + kok + '["Row"],\n            ' + kok + '["ComputedFields"]\n          >\n        }'
  }
  const islev = (ad: string, args: string) => '      ' + ad + ': {\n        Args: ' + args + '\n        Returns: number\n      }'
  /** Aşırı yüklü: satır argümanlı sürüm + kimlik argümanlı sürüm (canlıdaki ilk adın biçimi). */
  const asiri = (ad: string, args: string) =>
    '      ' + ad + ':\n        | {\n            Args: ' + args + '\n            Returns: number\n          }\n        | { Args: { p_id: string }; Returns: number }'
  const kimlikli = (ad: string) => islev(ad, '{ p_id: string }')
  const iliski = (b: Bicim, x: Iliski) =>
    [
      '      ' + x.ad + ': {',
      '        Row: {',
      '          id: string',
      ...(x.kolonlar ?? []).map((k) => '          ' + k + ': number | null'),
      '        }',
      ...(b === 'yeni' ? ['        ComputedFields: ' + (x.hesap ?? 'never')] : []),
      '        Insert: {',
      '          id?: string',
      '        }',
      '      }',
    ].join('\n')
  const uret = (
    b: Bicim,
    o: { urun?: Omit<Iliski, 'ad'>; kategori?: Omit<Iliski, 'ad'>; vitrin?: Omit<Iliski, 'ad'>; islevler?: string[]; sema?: string },
  ) =>
    [
      'export type Database = {',
      '  ' + (o.sema ?? 'public') + ': {',
      '    Tables: {',
      iliski(b, { ad: 'urun', ...o.urun }),
      iliski(b, { ad: 'kategori', ...o.kategori }),
      '    }',
      '    Views: {',
      iliski(b, { ad: 'vitrin', ...o.vitrin }),
      '    }',
      '    Functions: {',
      ...(o.islevler ?? [asiri('fiyat', satir(b, 'urun')), islev('vergi', satir(b, 'urun'))]),
      '    }',
      '  }',
      '}',
    ].join('\n')
  const fark = (a: string, b: string, liste = LISTE): string[] => {
    const x = m.yuzeyCikar(a, liste)
    const y = m.yuzeyCikar(b, liste)
    return [...[...y].filter((k) => !x.has(k)).map((k) => '+' + k), ...[...x].filter((k) => !y.has(k)).map((k) => '-' + k)].sort()
  }
  const ESKI = () => uret('eski', {})
  const IKI = { kolonlar: ['fiyat', 'vergi'], hesap: '"fiyat" | "vergi"' }
  const YENI = () => uret('yeni', { urun: IKI })

  it('liste yalnız ölçülen iki çifttir', () => {
    expect(m.HESAPLANAN_LISTE).toEqual(['public.products.display_price', 'public.products.display_price_tax_included'])
  })

  it('eski ve yeni biçim aynı yüzeyi verir; listedeki adlar hesaplanan olarak ÖLÇÜLÜR', () => {
    expect(fark(ESKI(), YENI())).toEqual([])
    for (const b of [ESKI(), YENI()]) {
      const y = m.yuzeyCikar(b, LISTE)
      expect([...y].filter((k) => k.startsWith('hesaplanan:'))).toEqual(LISTE.map((k) => 'hesaplanan:' + k))
      expect(y.has('kolon:public.urun.id'), 'evren boş').toBe(true)
      expect(y.has('fonksiyon:public.fiyat')).toBe(true)
      expect(m.listeKaybi(y, LISTE)).toEqual([])
    }
  })

  it('alt satırlara bölünmüş birleşim de okunur', () => {
    const yeni = uret('yeni', { urun: { kolonlar: ['fiyat', 'vergi'], hesap: '\n          | "fiyat"\n          | "vergi"' } })
    expect(fark(ESKI(), yeni)).toEqual([])
  })

  it('SABOTAJ: satır argümanlı sürüm düşer, aynı adlı işlev kalır → KIRMIZI (eski ve yeni biçimde)', () => {
    const kalan = { urun: { kolonlar: ['vergi'], hesap: '"vergi"' }, islevler: [kimlikli('fiyat'), islev('vergi', satir('yeni', 'urun'))] }
    const dustu = uret('yeni', kalan)
    expect(fark(ESKI(), dustu)).toEqual(['-hesaplanan:public.urun.fiyat'])
    expect(fark(YENI(), dustu)).toEqual(['-hesaplanan:public.urun.fiyat'])
    expect(fark(dustu, YENI())).toEqual(['+hesaplanan:public.urun.fiyat'])
    const eskiDustu = uret('eski', { islevler: [kimlikli('fiyat'), islev('vergi', satir('eski', 'urun'))] })
    expect(fark(ESKI(), eskiDustu)).toEqual(['-hesaplanan:public.urun.fiyat'])
    expect(m.listeKaybi(m.yuzeyCikar(dustu, LISTE), LISTE)).toEqual(['public.urun.fiyat'])
  })

  it('SABOTAJ: tipler tazelense bile listedeki adın kaybı listeKaybi ile KIRMIZI', () => {
    const dustu = uret('yeni', { islevler: [] })
    expect(fark(dustu, dustu)).toEqual([])
    expect(m.listeKaybi(m.yuzeyCikar(dustu, LISTE), LISTE)).toEqual(LISTE)
  })

  it('SABOTAJ: liste DIŞI hesaplanan ad, işlevi ve ComputedFields kaydı olsa da kolon sayılır', () => {
    const islevler = [asiri('fiyat', satir('yeni', 'urun')), islev('vergi', satir('yeni', 'urun')), islev('stok', satir('yeni', 'urun'))]
    const yeni = uret('yeni', { urun: { kolonlar: ['fiyat', 'vergi', 'stok'], hesap: '"fiyat" | "vergi" | "stok"' }, islevler })
    expect(fark(ESKI(), yeni)).toEqual(['+fonksiyon:public.stok', '+kolon:public.urun.stok'])
    const stoksuz = uret('yeni', { urun: IKI, islevler })
    expect(fark(yeni, stoksuz)).toEqual(['-kolon:public.urun.stok'])
  })

  it('SABOTAJ: listedeki ad GERÇEK kolon olursa (ComputedFields listesinde değil) KIRMIZI', () => {
    const yeni = uret('yeni', { urun: { kolonlar: ['fiyat', 'vergi'], hesap: '"vergi"' } })
    for (const c of [ESKI(), YENI()]) expect(fark(c, yeni)).toEqual(['+kolon:public.urun.fiyat', '-hesaplanan:public.urun.fiyat'])
  })

  it('SABOTAJ: listedeki ad Row ya da ComputedFields dışına düşerse KIRMIZI', () => {
    const rowsuz = uret('yeni', { urun: { kolonlar: ['vergi'], hesap: '"fiyat" | "vergi"' } })
    const ikisiz = uret('yeni', { urun: { kolonlar: ['vergi'], hesap: '"vergi"' } })
    for (const y of [rowsuz, ikisiz]) expect(fark(YENI(), y)).toEqual(['-hesaplanan:public.urun.fiyat'])
  })

  it('SABOTAJ: ikinci argüman ya da isteğe bağlı argüman satır sürümü sayılmaz', () => {
    const kok = 'Database["public"]["Tables"]["urun"]["Row"]'
    for (const args of ['{ p: ' + kok + '; x: string }', '{ p?: ' + kok + ' }']) {
      const b = uret('eski', { islevler: [islev('fiyat', args), islev('vergi', satir('eski', 'urun'))] })
      expect(fark(ESKI(), b)).toEqual(['-hesaplanan:public.urun.fiyat'])
    }
  })

  it('SABOTAJ: satır BAŞKA tablonunsa ya da dönüş tipindeyse sayılmaz', () => {
    const kok = 'Database["public"]["Tables"]["urun"]["Row"]'
    const donus = '      fiyat: {\n        Args: { p_id: string }\n        Returns: ' + kok + '\n      }'
    for (const f of [islev('fiyat', satir('eski', 'kategori')), donus]) {
      const b = uret('eski', { islevler: [f, islev('vergi', satir('eski', 'urun'))] })
      expect(fark(ESKI(), b)).toEqual(['-hesaplanan:public.urun.fiyat'])
    }
  })

  it('SABOTAJ: BAŞKA tablonun ve görünümün aynı adlı kolonu listeden yararlanmaz', () => {
    const x = { kolonlar: ['fiyat'], hesap: '"fiyat"' }
    expect(fark(ESKI(), uret('yeni', { urun: IKI, kategori: x }))).toEqual(['+kolon:public.kategori.fiyat'])
    expect(fark(ESKI(), uret('yeni', { urun: IKI, vitrin: x }))).toEqual(['+kolon:public.vitrin.fiyat'])
  })

  it('görünüm çifti listedeyse görünümde de ölçülür, kaybı KIRMIZI', () => {
    const l = ['public.vitrin.fiyat']
    const e = uret('eski', { islevler: [islev('fiyat', satir('eski', 'vitrin', 'public', 'Views'))] })
    const y = uret('yeni', { vitrin: { kolonlar: ['fiyat'], hesap: '"fiyat"' }, islevler: [islev('fiyat', satir('yeni', 'vitrin', 'public', 'Views'))] })
    expect(fark(e, y, l)).toEqual([])
    expect(fark(e, uret('yeni', { islevler: [kimlikli('fiyat')] }), l)).toEqual(['-hesaplanan:public.vitrin.fiyat'])
  })

  it('public dışı şema: çift kendi şemasıyla eşleşir, başka şemanın satırı sayılmaz', () => {
    const l = ['app.urun.fiyat']
    const x = { kolonlar: ['fiyat'], hesap: '"fiyat"' }
    const app = (b: Bicim, s: string) => uret(b, { sema: 'app', urun: b === 'yeni' ? x : {}, islevler: [islev('fiyat', satir(b, 'urun', s))] })
    expect(fark(app('eski', 'app'), app('yeni', 'app'), l)).toEqual([])
    expect(m.yuzeyCikar(app('yeni', 'app'), l).has('hesaplanan:app.urun.fiyat')).toBe(true)
    expect(m.yuzeyCikar(app('yeni', 'public'), l).has('kolon:app.urun.fiyat')).toBe(true)
    expect(m.yuzeyCikar(app('yeni', 'app'), ['public.urun.fiyat']).has('kolon:app.urun.fiyat')).toBe(true)
  })

  it('commit\'li gerçek tip dosyası listedeki iki çifti taşır (vakum bekçisi)', () => {
    const y = m.yuzeyCikar(oku('src/types/database.types.ts'))
    expect(m.listeKaybi(y)).toEqual([])
  })

  /** Akış kolu: `ana()` ağ ister; çağrı yeri ve çıkışlar kaynak metninden sınanır (çürütücü: exit(0) mutantı yeşildi). */
  it('ana akış: kayıp canlıdan ölçülür, yeşil yalnız üç küme de boşken verilir, sonrası çıkış 1', () => {
    const kaynak = oku(BETIK).replace(/\r\n/g, '\n')
    const i = kaynak.indexOf('  const kayip = listeKaybi(canli)\n')
    expect(i, 'listeKaybi çağrısı yok').toBeGreaterThan(0)
    const son = kaynak.slice(i, kaynak.indexOf('\n}\n', i))
    const kapi = '  if (eksik.length === 0 && fazla.length === 0 && kayip.length === 0) {'
    expect(son.split(kapi).length - 1, 'yeşil koşulu değişti').toBe(1)
    expect(kaynak.slice(i).match(/listeKaybi\(/g)).toHaveLength(1)
    const cikislar = son.match(/process\.exit\(\d\)/g)
    expect(cikislar, 'kayıp çağrısından sonra tek yeşil, sonra tek kırmızı çıkış').toEqual(['process.exit(0)', 'process.exit(1)'])
    const yesil = son.slice(son.indexOf(kapi), son.indexOf('process.exit(0)'))
    expect(yesil, 'yeşil çıkış koşul bloğunun dışında').not.toContain('\n  }')
    expect(son.trimEnd().endsWith('process.exit(1)')).toBe(true)
  })
})
