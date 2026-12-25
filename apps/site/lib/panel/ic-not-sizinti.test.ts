import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-IC-NOT-SIZINTI-1 (STS-111, ALT-442): iade tutarı (`refund_amount`) ve yönetici notu (`admin_notes`) müşteriye ASLA gitmez.
 * Kolon izni bilerek kapalıdır (müşteri de `authenticated`; kendi iadesinin iç notunu okurdu); iki değer YALNIZ yönetici okuma işlevlerinden
 * (`admin_iade_listesi`, `admin_iade_detay`) ve yalnız panel iade okuma katmanından geçer.
 *
 * Kapı TERSTEN kurulur (izin listesi, yasak listesi değil): `apps/site` altındaki bütün test dışı kaynak dosyalar (`node_modules`, `.next`,
 * `*.test.*`, `*.spec.*`, `__tests__` hariç) taranır; yasak adlar yalnız izinli dosyalarda geçebilir: `lib/panel/iadeler/okuma.ts` ve
 * `app/[lang]/(panel)/panel/iadeler/` altındaki ekran dosyaları. Yeni bir müşteri dizini eklense bile otomatik kapsanır.
 * Yasak adlar: `admin_notes`, `refund_amount`, `admin_iade_`, `view_admin_returns`. Ayrıca `iadeler/okuma` içe aktarması, iade ekranı dizini
 * dışında YASAKTIR (dolaylı yol: okuma katmanını müşteri kodunun içe aktarması).
 *
 * Yorum ayrımı TypeScript ayrıştırıcısıyla yapılır (`ts.createSourceFile`, yaprak belirteçler): yorum kapsam dışıdır, dizge ve şablon metni
 * koddur (yani `'a//b'` ya da regex içindeki `/*` kodu gizlemez). SINIR: dinamik anahtar (`'admin_' + 'notes'`) metin taramasıyla
 * yakalanamaz. Asıl kapı veritabanındadır (kolon izni kapalı, `admin_*` işlevleri yalnız yönetici rolüne açık); bu test ikinci kattır.
 * Bekçi sahte dizinle de sınanır (pozitif ve negatif çapa).
 */
const YASAK: readonly { ad: string; desen: RegExp }[] = [
  { ad: 'admin_notes', desen: /admin_notes/i },
  { ad: 'refund_amount', desen: /refund_amount/i },
  { ad: 'admin_iade_', desen: /admin_iade_/i },
  { ad: 'view_admin_returns', desen: /view_admin_returns/i },
  { ad: 'iadeler/okuma içe aktarması', desen: /iadeler\/okuma/ },
]

const kok = path.dirname(fileURLToPath(import.meta.url))
const SITE = path.resolve(kok, '../..')

/** İzinli dosyalar (köke göre, / ayraçlı). Burada YASAK adlar geçebilir; genişletmek güvenlik kararıdır. */
const IZINLI = (goreli: string): boolean => goreli === 'lib/panel/iadeler/okuma.ts' || goreli.startsWith('app/[lang]/(panel)/panel/iadeler/')

const KAYNAK = /\.(?:[cm]?[jt]sx?)$/
const TEST_DOSYASI = /\.(?:test|spec)\.[cm]?[jt]sx?$/
const ATLANAN_DIZIN = new Set(['node_modules', '.next', '__tests__', '.turbo', 'coverage'])

function dosyalariTopla(klasor: string): string[] {
  return readdirSync(klasor, { withFileTypes: true }).flatMap((girdi) => {
    const yol = path.join(klasor, girdi.name)
    if (girdi.isDirectory()) return ATLANAN_DIZIN.has(girdi.name) ? [] : dosyalariTopla(yol)
    return KAYNAK.test(girdi.name) && !TEST_DOSYASI.test(girdi.name) ? [yol] : []
  })
}

/** Bir kaynak metindeki yaprak belirteçler (yorum hariç): metin ve 1 tabanlı satır. */
function belirtecler(metin: string, ad: string): { metin: string; satir: number }[] {
  const kaynak = ts.createSourceFile(ad, metin, ts.ScriptTarget.Latest, true, /\.[cm]?tsx$|\.[cm]?jsx$/.test(ad) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const sonuc: { metin: string; satir: number }[] = []
  const gez = (d: ts.Node): void => {
    if (d.kind >= ts.SyntaxKind.FirstJSDocNode && d.kind <= ts.SyntaxKind.LastJSDocNode) return
    const cocuklar = d.getChildren(kaynak)
    if (cocuklar.length === 0) {
      if (d.kind !== ts.SyntaxKind.EndOfFileToken) sonuc.push({ metin: d.getText(kaynak), satir: kaynak.getLineAndCharacterOfPosition(d.getStart(kaynak)).line + 1 })
      return
    }
    for (const c of cocuklar) gez(c)
  }
  gez(kaynak)
  return sonuc
}

/** Yasak ad taşıyan belirteçlerin satırları (ad: satır). JSDoc yorumları ayrıştırıcıda çocuk olarak gelmez; yorum dışı kalır. */
function ihlaller(metin: string, ad = 'x.ts'): string[] {
  return belirtecler(metin, ad).flatMap((b) => YASAK.filter((y) => y.desen.test(b.metin)).map((y) => `${b.satir}:${y.ad}`))
}

/**
 * Ham metin ön süzgeci (STS-121): yasak desenlerden hiçbiri ham metinde geçmiyorsa ayrıştırma ATLANIR. Süzgeç ihlal KAÇIRAMAZ: bir belirteç metni
 * dosyanın ardışık bir parçasıdır ve desenlerin hiçbiri çapa ya da öncül taşımaz, yani belirteçte eşleşen desen ham metinde de eşleşir (süzgeç
 * `ihlaller`in üst kümesidir). Ayrıştırma yalnız yorum-içi geçişleri ayıklamak için gerekir. Süre: temiz dosyada tek geçiş (CI'da her dosyayı AST'ye
 * çevirmek 5 sn sınırını aşıyordu, site büyüdükçe herkesi kırmızı yapardı).
 */
function onSuzgecGeciyor(metin: string): boolean {
  return YASAK.some((y) => y.desen.test(metin))
}

/** Ağacı tarar: izinli olmayan dosyalarda ihlal listesi. */
function agacTara(taban: string, izinli: (goreli: string) => boolean): { taranan: number; ihlal: string[] } {
  const dosyalar = dosyalariTopla(taban)
  const ihlal = dosyalar.flatMap((yol) => {
    const goreli = path.relative(taban, yol).replaceAll('\\', '/')
    if (izinli(goreli)) return []
    const metin = readFileSync(yol, 'utf8')
    return onSuzgecGeciyor(metin) ? ihlaller(metin, yol).map((i) => `${goreli}:${i}`) : []
  })
  return { taranan: dosyalar.length, ihlal }
}

describe('INV-YENI-SITE-IC-NOT-SIZINTI-1: iade tutarı ve yönetici notu yalnız panel iade katmanından geçer', () => {
  it('apps/site altındaki hiçbir test dışı kaynak (izinli dosyalar hariç) yasak ad taşımaz; tarama boş değil', () => {
    const { taranan, ihlal } = agacTara(SITE, IZINLI)
    expect(taranan).toBeGreaterThan(200)
    expect(ihlal).toEqual([])
  })

  it('pozitif çapa: bekçi gerçek panel iade okuma katmanında yasak adları görür (görmüyorsa tarama kördür)', () => {
    const bulunan = ihlaller(readFileSync(path.join(SITE, 'lib/panel/iadeler/okuma.ts'), 'utf8'), 'okuma.ts').map((i) => i.split(':')[1])
    expect(bulunan).toEqual(expect.arrayContaining(['admin_iade_', 'admin_notes', 'refund_amount']))
  })

  it('izin listesi dardır: yalnız okuma katmanı ve iade ekranı dizini', () => {
    expect(IZINLI('lib/panel/iadeler/okuma.ts')).toBe(true)
    expect(IZINLI('app/[lang]/(panel)/panel/iadeler/iade-karti.tsx')).toBe(true)
    for (const yol of ['lib/panel/iadeler/gorunum.ts', 'lib/hesap/iade.ts', 'app/[lang]/(vitrin)/hesap/page.tsx', 'app/[lang]/(panel)/panel/kuponlar/page.tsx']) expect(IZINLI(yol), yol).toBe(false)
  })

  it('ön süzgeç ihlal kaçırmaz: ayrıştırıcının bulduğu her örnekte ham metin süzgeci de geçer; yalnız yorumda geçen ad süzgeçten geçer ama ihlal sayılmaz', () => {
    const ihlalli = [
      "const k = 'admin_notes'\n",
      "const r = row.refund_amount\n",
      "from('view_admin_returns')\r\n",
      "rpc('admin_iade_detay')\n",
      "import x from '@/lib/panel/iadeler/okuma'\n",
      "const a = 'a//b'; const k = 'admin_notes'\n",
      "const k = `refund_amount // sablon`\n",
      "const k = 'ADMIN_NOTES'\n",
      'const j = <a title="admin_notes">x</a>\n',
    ]
    for (const metin of ihlalli) {
      expect(ihlaller(metin).length, metin).toBeGreaterThan(0)
      expect(onSuzgecGeciyor(metin), metin).toBe(true)
    }
    const yalnizYorum = '// admin_notes burada yalnız anılır\nexport const x = 1\n'
    expect(onSuzgecGeciyor(yalnizYorum)).toBe(true)
    expect(ihlaller(yalnizYorum)).toEqual([])
    expect(onSuzgecGeciyor("export const KOLON = 'id, status'\n")).toBe(false)
  })

  it('ön süzgeç her yasak ad için tek başına tetiklenir (ad ad), büyük harf ve CRLF dahil', () => {
    for (const ad of ['admin_notes', 'refund_amount', 'admin_iade_', 'view_admin_returns', 'iadeler/okuma']) {
      for (const metin of [`x('${ad}')\n`, `x('${ad.toUpperCase().replace('IADELER/OKUMA', 'iadeler/okuma')}')\r\n`]) expect(onSuzgecGeciyor(metin), metin).toBe(true)
    }
  })

  describe('sabotaj: sahte dizinde bekçi kırmızı verir', () => {
    function sahte(dosyalar: Record<string, string>, calis: (dizin: string) => void): void {
      const dizin = mkdtempSync(path.join(tmpdir(), 'ic-not-sizinti-'))
      try {
        for (const [ad, icerik] of Object.entries(dosyalar)) {
          const yol = path.join(dizin, ad)
          mkdirSync(path.dirname(yol), { recursive: true })
          writeFileSync(yol, icerik)
        }
        calis(dizin)
      } finally {
        rmSync(dizin, { recursive: true, force: true })
      }
    }

    it('her yasak ad ve dolaylı içe aktarma yakalanır (alt dizin, tsx, CRLF)', () => {
      sahte(
        {
          'temiz/a.ts': "export const KOLON = 'id, status'\n",
          'hesap/alt/iade.tsx': "const q = from('venthub_returns').select('id, admin_notes')\r\nexport {}\r\n",
          'teklif/b.ts': "const t = row.refund_amount\n",
          'odeme/c.ts': "const v = from('view_admin_returns')\n",
          'sepet/d.ts': "await supabase.rpc('admin_iade_detay', { p_id })\n",
          'hesap/e.ts': "import { iadeleriOku } from '@/lib/panel/iadeler/okuma'\n",
          'hesap/f.ts': "const m = await import('../panel/iadeler/okuma')\n",
        },
        (dizin) => {
          const { taranan, ihlal } = agacTara(dizin, () => false)
          expect(taranan).toBe(7)
          expect(ihlal.map((i) => i.replace(/:\d+:/, ':')).sort()).toEqual(
            [
              'hesap/alt/iade.tsx:admin_notes',
              'teklif/b.ts:refund_amount',
              'odeme/c.ts:view_admin_returns',
              'sepet/d.ts:admin_iade_',
              'hesap/e.ts:iadeler/okuma içe aktarması',
              'hesap/f.ts:iadeler/okuma içe aktarması',
            ].sort(),
          )
        },
      )
    })

    it('dizge içi //, regex içi /*, satır sonu yorumu ve şablon metniyle gizlenen ad yakalanır; yorum satırları ve izinli dosya serbest', () => {
      sahte(
        {
          'gizli1.ts': "const x = 'a//b'; const k = 'admin_notes'\n",
          'gizli2.ts': "const r = /\\/*/; const k = 'refund_amount'\n",
          'gizli3.ts': "const k = 'admin_notes' // yorum\n",
          'gizli4.ts': 'const k = `refund_amount // sablon`\n',
          'serbest1.ts': '// admin_notes burada yalnız anılır\n/*\n * admin_iade_listesi, refund_amount\n */\n/** view_admin_returns */\nexport const x = 1\n',
          'serbest.test.ts': "expect(x).not.toContain('admin_notes')\n",
          'node_modules/p/i.ts': "const k = 'admin_notes'\n",
          'izinli/okuma.ts': "const k = 'admin_notes'\n",
        },
        (dizin) => {
          const { ihlal } = agacTara(dizin, (g) => g === 'izinli/okuma.ts')
          expect(ihlal.map((i) => i.split(':')[0]).sort()).toEqual(['gizli1.ts', 'gizli2.ts', 'gizli3.ts', 'gizli4.ts'])
        },
      )
    })
  })
})
