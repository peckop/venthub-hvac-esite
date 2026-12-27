import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-KIRACI-SUZGECI-1 (STS-124, kural 12): panel okuma dosyalarında `tenant_id` kolonu olan bir tabloya yapılan HER `.from('<tablo>')` sorgusu
 * zincirinde açık `.eq('tenant_id', ...)` bulunur. RLS ikinci kattır, tek kat değil: oturum belirtecindeki kiracı sorguya AÇIKÇA yazılır, süzgeçsiz
 * okuma RLS'in yanlış yapılandığı gün başka kiracının kişisel verisini (sipariş, iade, üye) ekrana taşırdı.
 *
 * Kolonlu tablolar ŞEMA TİPİNDEN okunur (`src/types/database.types.ts`, Tables ve Views `Row` blokları); tabloya elle liste tutulmaz, yeni tablo kendiliğinden
 * kapsanır. Zincir AST ile okunur (yorum ve dizge içindeki ad sayılmaz): `from` çağrısından başlayıp yalnız art arda gelen `.yöntem(...)` çağrıları izlenir.
 * SINIRLAR: sorgu bir değişkene bölünürse (`const q = supabase.from(..); q.eq(..)`) zincir kopar ve ihlal sayılır (güvenli yön; sorguyu tek zincirde yaz);
 * `.eq` yerine `.match({tenant_id})` ya da `.filter` kabul edilmez. `.rpc(...)` çağrılarında kiracı sunucudadır: RPC ADI aşağıda gerekçesiyle sayılır,
 * yeni bir RPC eklenirse bu testin RPC tablosuna açık gerekçe yazılmadan geçmez.
 *
 * KAPSAM: her `lib/panel/<dizin>/okuma.ts` ve `<dizin>/*-okuma.ts` dosyasının (yalnız bir dizin derinliği) dizini ya KAPSAM'dadır (süzgeç ZORUNLU) ya BEKLEYEN'dedir (bilinen açık, gerekçesiyle).
 * Listede olmayan yeni bir okuma dizini testi kırar. BEKLEYEN bayat kalamaz: bir dizin artık ihlalsizse test "KAPSAM'a al" diyerek kırılır.
 * Bekçi sahte kaynakla da sınanır (pozitif ve negatif çapa).
 */
const kok = path.dirname(fileURLToPath(import.meta.url))
const TIP_DOSYASI = path.resolve(kok, '../../../../src/types/database.types.ts')

/** Süzgeci ZORUNLU dizinler (köke göre `lib/panel/<dizin>`). */
const KAPSAM: readonly string[] = ['iadeler', 'site-siparisleri', 'kuponlar', 'uyeler', 'kullanicilar', 'gorseller', 'olcu-birimleri', 'urun-iliskileri', 'ayar', 'menuler', 'sayfalar', 'fiyatlar', 'markalar', 'teknik-alanlar', 'urunler', 'katalog-icerigi', 'yazilar', 'site-seo', 'satis-talep', 'teklifler']

/**
 * Bilinen AÇIK dizinler: şu an BOŞ (bütün okuma dizinleri süzgeçli; URN-397 #3856 son üçünü KAPSAM'a getirdi). Yeni bir okuma dizini süzgeçsiz
 * eklenecekse buraya gerekçesiyle yazılır; süzgeç gelince KAPSAM'a taşınır (bayatlık testi hatırlatır). Bekçiyi gevşetmek için kullanılmaz.
 */
const BEKLEYEN: Readonly<Record<string, string>> = {}

/** `.rpc(...)` çağrıları: kiracı sunucuda. Her ad gerekçelidir; yeni ad buraya yazılmadan test kırılır. */
const RPC_GEREKCESI: Readonly<Record<string, string>> = {
  admin_iade_listesi: 'SECURITY DEFINER; kiracıyı canlı profilden alır, yönetici değilse 42501; işlevin kiracı parametresi yok',
  admin_kupon_gecmisi: 'SECURITY DEFINER; kiracıyı canlı profilden alır, yönetici değilse 42501; yalnız coupons denetim satırları',
  admin_list_all_users: 'SECURITY DEFINER; çağıranın yönetici olduğunu canlı profilden doğrular (değilse hata) ve satırları belirteç kiracısıyla süzer (up.tenant_id = jwt_tenant_id()); kiracı parametresi yok. E-posta yalnız buradan gelir; yalnız id ve email okunur, telefon atılır',
  erp_yetki_alan_k: 'yalnız evet/hayır yetki kararı döner (satır ya da kiracı verisi yok); kararı çağıranın oturumu belirler, boş sonucun nedenini ayırt etmek için sorulur',
  katalog_panel_model_liste: 'kiracı p_tenant olarak belirteçten verilir, işlev belirteçle karşılaştırır (42501)',
  katalog_panel_model_oku: 'kiracı p_tenant olarak belirteçten verilir, işlev belirteçle karşılaştırır (42501)',
  katalog_panel_kategori_agaci: 'kiracı p_tenant olarak belirteçten verilir, işlev belirteçle karşılaştırır (42501)',
}

const SITE = path.resolve(kok, '../..')
const PANEL = path.join(SITE, 'lib/panel')
const OKUMA = /(?:^|-)okuma\.ts$/

/** Şema tipinden `tenant_id` kolonu olan tablo ve görünüm adları. */
function kolonluTablolar(tipMetni: string): Set<string> {
  const metin = tipMetni.replaceAll('\r\n', '\n')
  const kume = new Set<string>()
  for (const m of metin.matchAll(/^ {6}(\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/gm)) {
    if (/^\s*tenant_id\??:/m.test(m[2] ?? '')) kume.add(m[1] ?? '')
  }
  return kume
}

const YAPRAK_ATLANAN = new Set(['Array', 'Object', 'Buffer', 'Uint8Array', 'Promise', 'Map', 'Set'])

interface Bulgu {
  satir: number
  tablo: string
}

const dizgeMi = (d: ts.Node | undefined): d is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral => d !== undefined && (ts.isStringLiteral(d) || ts.isNoSubstitutionTemplateLiteral(d))

/** Bir kaynaktaki süzgeçsiz sorgular ve gerekçesiz RPC adları. Dinamik tablo adı süzgeçsiz sayılır (denetlenemez). */
function tara(metin: string, kolonlu: ReadonlySet<string>, ad = 'x.ts'): { suzgecsiz: Bulgu[]; rpc: string[] } {
  const kaynak = ts.createSourceFile(ad, metin, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const suzgecsiz: Bulgu[] = []
  const rpc: string[] = []
  const sabitler = new Map<string, string>()
  for (const ifade of kaynak.statements) {
    if (!ts.isVariableStatement(ifade)) continue
    for (const b of ifade.declarationList.declarations) if (ts.isIdentifier(b.name) && dizgeMi(b.initializer)) sabitler.set(b.name.text, b.initializer.text)
  }
  const gez = (d: ts.Node): void => {
    if (ts.isCallExpression(d) && ts.isPropertyAccessExpression(d.expression)) {
      const yontem = d.expression.name.text
      const alici = d.expression.expression
      if (yontem === 'rpc') {
        const a0 = d.arguments[0]
        // Dosyanın en üstündeki `const ADI = '...'` sabitleri çözülür (IADE_RPC gibi); başka her şey dinamiktir.
        rpc.push(dizgeMi(a0) ? a0.text : a0 !== undefined && ts.isIdentifier(a0) && sabitler.has(a0.text) ? (sabitler.get(a0.text) ?? '<dinamik>') : '<dinamik>')
      }
      if (yontem === 'from' && !(ts.isIdentifier(alici) && YAPRAK_ATLANAN.has(alici.text))) {
        const ilk = d.arguments[0]
        const tablo = dizgeMi(ilk) ? ilk.text : '<dinamik>'
        if (tablo === '<dinamik>' || kolonlu.has(tablo)) {
          let dugum: ts.Node = d
          let bulundu = false
          for (;;) {
            const ust: ts.Node | undefined = dugum.parent
            const cagri: ts.Node | undefined = ust?.parent
            if (ust === undefined || cagri === undefined || !ts.isPropertyAccessExpression(ust) || ust.expression !== dugum || !ts.isCallExpression(cagri) || cagri.expression !== ust) break
            if (ust.name.text === 'eq') {
              const a0 = cagri.arguments[0]
              if (dizgeMi(a0) && a0.text === 'tenant_id') bulundu = true
            }
            dugum = cagri
          }
          if (!bulundu) suzgecsiz.push({ satir: kaynak.getLineAndCharacterOfPosition(d.getStart(kaynak)).line + 1, tablo })
        }
      }
    }
    ts.forEachChild(d, gez)
  }
  gez(kaynak)
  return { suzgecsiz, rpc }
}

function okumaDosyalari(): string[] {
  return readdirSync(PANEL, { withFileTypes: true }).flatMap((girdi) => {
    if (!girdi.isDirectory()) return []
    const dizin = path.join(PANEL, girdi.name)
    return readdirSync(dizin, { withFileTypes: true })
      .filter((f) => f.isFile() && OKUMA.test(f.name))
      .map((f) => `${girdi.name}/${f.name}`)
  })
}

const kolonlu = kolonluTablolar(readFileSync(TIP_DOSYASI, 'utf8'))
/** `lib/panel` dışındaki panel okuma dosyaları (STS-127): `lib/panel`e göreli yol, KAPSAM adı. Süzgeç kuralı aynıdır. */
const DIS_OKUMALAR: Readonly<Record<string, string>> = { '../satis-talep/okuma.ts': 'satis-talep' }
const dosyalar = [...okumaDosyalari(), ...Object.keys(DIS_OKUMALAR)]
const sonuclar = dosyalar.map((g) => ({ goreli: g, dizin: DIS_OKUMALAR[g] ?? g.split('/')[0] ?? '', ...tara(readFileSync(path.join(PANEL, g), 'utf8'), kolonlu, g) }))

describe('INV-YENI-SITE-KIRACI-SUZGECI-1: panel okumaları kiracıyı açıkça süzer', () => {
  it('şema tipinden okunan kolonlu tablolar bu işin tablolarını içerir (okuyucu kör değil)', () => {
    for (const t of ['venthub_orders', 'venthub_order_items', 'order_notes', 'order_refund_events', 'admin_audit_log', 'coupons', 'user_profiles']) expect(kolonlu.has(t), t).toBe(true)
    expect(kolonlu.size).toBeGreaterThan(50)
  })

  it('her okuma dizini KAPSAM ya da BEKLEYEN listesindedir; iki listede birden yoktur; tarama boş değil', () => {
    const dizinler = [...new Set(sonuclar.map((s) => s.dizin))]
    expect(dizinler.length).toBeGreaterThan(10)
    for (const d of dizinler) expect(KAPSAM.includes(d) || d in BEKLEYEN, `${d}: KAPSAM ya da BEKLEYEN'e yaz`).toBe(true)
    for (const d of KAPSAM) expect(d in BEKLEYEN, d).toBe(false)
  })

  it('KAPSAM dizinlerinde süzgeçsiz sorgu yok', () => {
    const ihlal = sonuclar.filter((s) => KAPSAM.includes(s.dizin)).flatMap((s) => s.suzgecsiz.map((b) => `${s.goreli}:${b.satir} ${b.tablo}`))
    expect(ihlal).toEqual([])
  })

  it('KAPSAM tarama kapsamı: dört iş alanı dosyası taranır ve kolonlu tablolara en az 8 sorgu bulunur', () => {
    for (const g of ['iadeler/okuma.ts', 'site-siparisleri/okuma.ts', 'kuponlar/okuma.ts', 'uyeler/okuma.ts', '../satis-talep/okuma.ts']) expect(dosyalar.includes(g), g).toBe(true)
    // lib/satis-talep/okuma.ts kolonlu iki tabloyu okur (satis_talep, satis_talep_imha_gunlugu): okuyucu bu dosyada kör değil.
    for (const t of ['satis_talep', 'satis_talep_imha_gunlugu']) expect(kolonlu.has(t), t).toBe(true)
    const sorgu = (metin: string): number => (metin.match(/\.from\(/g) ?? []).length
    const toplam = ['iadeler', 'site-siparisleri', 'kuponlar', 'uyeler'].flatMap((d) => dosyalar.filter((g) => g.startsWith(`${d}/`))).reduce((n, g) => n + sorgu(readFileSync(path.join(PANEL, g), 'utf8')), 0)
    expect(toplam).toBeGreaterThanOrEqual(8)
  })

  it('BEKLEYEN bayat kalamaz: listedeki her dizinde hâlâ süzgeçsiz sorgu vardır (yoksa KAPSAM\'a taşı)', () => {
    for (const d of Object.keys(BEKLEYEN)) {
      const bulundu = sonuclar.some((s) => s.dizin === d && s.suzgecsiz.length > 0)
      const dosyaVar = sonuclar.some((s) => s.dizin === d)
      expect(dosyaVar && bulundu, `${d}: artık ihlalsiz ya da dosyasız; BEKLEYEN'den çıkar, KAPSAM'a al`).toBe(true)
    }
  })

  it('her .rpc çağrısı gerekçeli RPC listesindedir (kiracı sunucuda; yeni RPC gerekçesiz geçmez)', () => {
    const gerekcesiz = sonuclar.flatMap((s) => s.rpc.filter((r) => !(r in RPC_GEREKCESI)).map((r) => `${s.goreli}: ${r}`))
    expect(gerekcesiz).toEqual([])
    const kullanilan = new Set(sonuclar.flatMap((s) => s.rpc))
    for (const r of Object.keys(RPC_GEREKCESI)) expect(kullanilan.has(r), `${r}: kullanılmıyor, listeden çıkar`).toBe(true)
  })

  describe('bekçi sahte kaynakla sınanır', () => {
    const K = new Set(['venthub_orders', 'coupons'])
    const sabit = (s: string) => tara(s, K).suzgecsiz.map((b) => b.tablo)

    it('negatif çapa: süzgeçli zincir (araya yöntem girse de, çok satırlı) temiz', () => {
      expect(sabit("const a = supabase.from('venthub_orders').select('id').eq('tenant_id', k).order('id')")).toEqual([])
      expect(sabit("const a = supabase\n  .from('coupons')\n  .select('id')\n  .eq('is_active', true)\n  .eq('tenant_id', k)\n  .limit(5)")).toEqual([])
      expect(sabit("grupluOku(x, (g) => supabase.from('venthub_orders').select('id').eq('tenant_id', k).in('id', g))")).toEqual([])
    })

    it('pozitif çapa: süzgeçsiz ya da yanlış kolonlu zincir yakalanır', () => {
      expect(sabit("const a = supabase.from('venthub_orders').select('id')")).toEqual(['venthub_orders'])
      expect(sabit("const a = supabase.from('coupons').select('id').eq('is_active', true)")).toEqual(['coupons'])
      expect(sabit("const a = supabase.from('coupons').select('id').eq('tenant', k)")).toEqual(['coupons'])
      expect(sabit("const a = supabase.from('coupons').select('id').in('tenant_id', [k])")).toEqual(['coupons'])
    })

    it('yorum ve dizge içindeki .eq(\'tenant_id\') süzgeç sayılmaz; kolonsuz tablo ve Array.from yok sayılır', () => {
      expect(sabit("// .eq('tenant_id', k)\nconst a = supabase.from('coupons').select('id')")).toEqual(['coupons'])
      expect(sabit("const m = \".eq('tenant_id', k)\"; const a = supabase.from('coupons').select('id')")).toEqual(['coupons'])
      expect(sabit("const a = supabase.from('kolonsuz_tablo').select('id')")).toEqual([])
      expect(sabit('const a = Array.from({ length: 3 })')).toEqual([])
    })

    it('zincir değişkene bölünürse ihlal sayılır (güvenli yön); dinamik tablo adı ihlal sayılır', () => {
      expect(sabit("const q = supabase.from('coupons').select('id')\nq.eq('tenant_id', k)")).toEqual(['coupons'])
      expect(sabit('const a = supabase.from(ad).select(1)')).toEqual(['<dinamik>'])
    })

    it('RPC adı toplanır (dizge ve dinamik)', () => {
      expect(tara("supabase.rpc('a_b', {})", K).rpc).toEqual(['a_b'])
      expect(tara('supabase.rpc(ad, {})', K).rpc).toEqual(['<dinamik>'])
      expect(tara("const AD = 'a_b'\nsupabase.rpc(AD, {})", K).rpc).toEqual(['a_b'])
    })

    it('şema okuyucusu: tenant_id olan tablo girer, olmayan girmez, CRLF dayanır', () => {
      const tip = '    Tables: {\n      a: {\n        Row: {\n          id: string\n          tenant_id: string\n        }\n        Insert: {\n        }\n      }\n      b: {\n        Row: {\n          id: string\n        }\n      }\n'
      expect([...kolonluTablolar(tip)]).toEqual(['a'])
      expect([...kolonluTablolar(tip.replaceAll('\n', '\r\n'))]).toEqual(['a'])
    })
  })
})
