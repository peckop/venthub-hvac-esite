// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * URN-193 (ALTYAPI isteği): KİRACI KAYNAK BEKÇİSİ. Katalog yükleyicilerinin kalıcı önbellek anahtarı ve etiketleri kiracıyı
 * taşır (CLAUDE.md kural 12); kiracı TEK yerden gelir: `lib/tazeleme/kiraci.ts` `VITRIN_KIRACI_ID`. `kiraci.ts` notu "RLS
 * `jwt_tenant_id()` ile eşitliğini ölçen kapı yok" der; ikinci bir kiracı kaynağı (sabit UUID, ortam değişkeni, oturum,
 * başka modül) o ayrışmayı sessizce çoğaltırdı. Bu kapı ayrışmanın kapısını kapatır, eşitliği ölçmez.
 *
 * Kapsam: `yukleyici.ts` ve `onbellek.ts`. Ölçüm AST'tir: yorum ve belge metni (burada çok UUID örneği geçer) sayılmaz.
 *  - dizgilerde (şablon dahil) UUID biçimi yok;
 *  - `process.env`, `import.meta.env`, `app_metadata`, `jwt`, `tenant` adlı kimlik yok; `kiraci` içeren kimlik yalnız
 *    `kiraciId` ve `VITRIN_KIRACI_ID`;
 *  - `kiraci`/`tenant` içeren modül yalnız yükleyicide ve yalnız `@/lib/tazeleme/kiraci` (yalnız `VITRIN_KIRACI_ID`); `onbellek.ts`
 *    hiçbir kiracı modülü almaz, kiracıyı çağıranından parametre olarak alır;
 *  - yükleyicide her `kiraciId:` ataması `VITRIN_KIRACI_ID`'dir; `onbellek.ts` hiçbir `kiraciId:` ataması yapmaz.
 * Dedektör hem temiz hem kirli fikstürle sınanır: yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi.
 */
const KLASOR = path.dirname(fileURLToPath(import.meta.url))
const KIRACI_MODULU = '@/lib/tazeleme/kiraci'
const KIRACI_SABITI = 'VITRIN_KIRACI_ID'
const IZINLI_KIMLIKLER = new Set(['kiraciId', KIRACI_SABITI])
const UUID_BICIMI = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const BASKA_KAYNAK_KIMLIGI = /tenant|app_metadata|jwt/i
const KIRACI_ADI = /kiraci/i

type Dosya = 'yukleyici' | 'onbellek'

function dizgiMetni(dugum: ts.Node): string | undefined {
  if (ts.isStringLiteral(dugum) || ts.isNoSubstitutionTemplateLiteral(dugum)) return dugum.text
  if (ts.isTemplateHead(dugum) || ts.isTemplateMiddle(dugum) || ts.isTemplateTail(dugum)) return dugum.text
  return undefined
}

/** Kiracının TEK kaynaktan geldiği kuralını ihlal eden her bulguyu döndürür (boş dizi = temiz). */
export function kiraciKaynagiIhlalleri(kaynak: string, dosya: Dosya): string[] {
  const kok = ts.createSourceFile(`${dosya}.ts`, kaynak, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const bulgular: string[] = []

  const gez = (dugum: ts.Node): void => {
    if (ts.isImportDeclaration(dugum) && ts.isStringLiteral(dugum.moduleSpecifier)) {
      const modul = dugum.moduleSpecifier.text
      if (/kiraci|tenant/i.test(modul)) {
        const adlar = (dugum.importClause?.namedBindings !== undefined && ts.isNamedImports(dugum.importClause.namedBindings)
          ? dugum.importClause.namedBindings.elements.map((e) => e.name.text + (e.propertyName === undefined ? '' : `<-${e.propertyName.text}`))
          : [])
        const izinli = dosya === 'yukleyici' && modul === KIRACI_MODULU && adlar.length === 1 && adlar[0] === KIRACI_SABITI
        if (!izinli) bulgular.push(`kiraci-modulu: ${modul} {${adlar.join(',')}}`)
      }
      // Modül adı dizgisi aşağıdaki dizgi taramasına girmez (yukarıda ölçüldü); içe alınan adlar kimlik taramasına girer.
      for (const cocuk of dugum.getChildren()) {
        if (cocuk !== dugum.moduleSpecifier) gez(cocuk)
      }
      return
    }

    const metin = dizgiMetni(dugum)
    if (metin !== undefined) {
      if (UUID_BICIMI.test(metin)) bulgular.push(`uuid-literal: ${metin}`)
      if (/tenant|kiraci/i.test(metin)) bulgular.push(`kiraci-dizgisi: ${metin}`)
    }

    if (ts.isIdentifier(dugum)) {
      const ad = dugum.text
      if (BASKA_KAYNAK_KIMLIGI.test(ad)) bulgular.push(`baska-kiraci-kaynagi: ${ad}`)
      else if (KIRACI_ADI.test(ad) && !IZINLI_KIMLIKLER.has(ad)) bulgular.push(`kiraci-kimligi: ${ad}`)
    }

    if (ts.isPropertyAccessExpression(dugum)) {
      const ifade = dugum.expression.getText(kok)
      if ((ifade === 'process' && dugum.name.text === 'env') || (ifade === 'import.meta' && dugum.name.text === 'env')) {
        bulgular.push(`ortam-degiskeni: ${ifade}.env`)
      }
    }

    if (ts.isPropertyAssignment(dugum) && dugum.name.getText(kok) === 'kiraciId') {
      const deger = dugum.initializer.getText(kok)
      if (dosya === 'onbellek') bulgular.push(`onbellek-kiraci-atamasi: kiraciId: ${deger}`)
      else if (deger !== KIRACI_SABITI) bulgular.push(`kiraci-atamasi: kiraciId: ${deger}`)
    }
    if (ts.isShorthandPropertyAssignment(dugum) && dugum.name.text === 'kiraciId') {
      bulgular.push('kiraci-atamasi: kiraciId (kısa yazım)')
    }

    ts.forEachChild(dugum, gez)
  }
  gez(kok)
  return bulgular
}

describe('kiraciKaynagiIhlalleri: dedektör (temiz ve kirli fikstür)', () => {
  const TEMIZ_YUKLEYICI = `
    import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
    import { katalogOnbellegi } from './onbellek'
    // Eski kiracı d3b07384-d113-495f-a558-8c38634e0000 yorumda geçer; yorum sayılmaz.
    /** Belgede de: process.env, app_metadata, tenant_id. */
    export const yukle = () => katalogOnbellegi({ ad: 'a', kiraciId: VITRIN_KIRACI_ID, etiketler: (kiraciId, dil) => [kiraciId + dil] })
  `

  it('temiz yükleyici: yorum ve belgedeki UUID, process.env, tenant sözcükleri bulgu değildir', () => {
    expect(kiraciKaynagiIhlalleri(TEMIZ_YUKLEYICI, 'yukleyici')).toEqual([])
  })

  it('temiz onbellek: kiracıyı parametreden alır (g.kiraciId), atama ve kiracı modülü yok', () => {
    const temiz = `
      import { unstable_cache } from 'next/cache'
      export interface Girdi { kiraciId: string; etiketler: (kiraciId: string, dil: string) => string[] }
      export async function f(g: Girdi) { return g.etiketler(g.kiraciId, 'tr') }
    `
    expect(kiraciKaynagiIhlalleri(temiz, 'onbellek')).toEqual([])
  })

  it.each([
    ['sabit UUID (dizgi)', `const K = 'd3b07384-d113-495f-a558-8c38634e0000'`, 'yukleyici', 'uuid-literal'],
    ['sabit UUID (şablon)', 'const K = `d3b07384-d113-495f-a558-8c38634e0000`', 'yukleyici', 'uuid-literal'],
    ['sabit UUID (şablon, ifadeli)', 'const K = `x-${a}-d3b07384-d113-495f-a558-8c38634e0000`', 'onbellek', 'uuid-literal'],
    ['büyük harfli UUID', `const K = 'D3B07384-D113-495F-A558-8C38634E0000'`, 'yukleyici', 'uuid-literal'],
    ['ortam değişkeni', 'const K = process.env.KIRACI', 'yukleyici', 'ortam-degiskeni'],
    ['import.meta.env', 'const K = import.meta.env.KIRACI', 'onbellek', 'ortam-degiskeni'],
    ['oturum kaynağı', 'const K = session.user.app_metadata.tenant_id', 'yukleyici', 'baska-kiraci-kaynagi'],
    ['jwt kaynağı', 'const K = jwt.claims', 'onbellek', 'baska-kiraci-kaynagi'],
    ['başka kiracı kimliği', 'const K = baskaKiraciBul()', 'yukleyici', 'kiraci-kimligi'],
    ['tenant dizgisi', `const ad = 'tenant'`, 'yukleyici', 'kiraci-dizgisi'],
    ['başka modülden kiracı', `import { DEFAULT_TENANT_ID } from '@/utils/tenantConstants'`, 'yukleyici', 'kiraci-modulu'],
    ['kiracı modülünden fazladan ad', `import { VITRIN_KIRACI_ID, baska } from '${KIRACI_MODULU}'`, 'yukleyici', 'kiraci-modulu'],
    ['kiracı modülü eşleme adıyla', `import { VITRIN_KIRACI_ID as K } from '${KIRACI_MODULU}'`, 'yukleyici', 'kiraci-modulu'],
    ['onbellek kiracı modülü alamaz', `import { VITRIN_KIRACI_ID } from '${KIRACI_MODULU}'`, 'onbellek', 'kiraci-modulu'],
    ['kiracı ataması sabit dizgi', `x({ kiraciId: 'kiraci-1' })`, 'yukleyici', 'kiraci-atamasi'],
    ['kiracı ataması başka değişken', `x({ kiraciId: K })`, 'yukleyici', 'kiraci-atamasi'],
    ['kiracı ataması kısa yazım', `x({ kiraciId })`, 'yukleyici', 'kiraci-atamasi'],
    ['onbellek kiracıyı kendisi atar', `x({ kiraciId: VITRIN_KIRACI_ID })`, 'onbellek', 'onbellek-kiraci-atamasi'],
  ] as const)('kirli: %s', (_ad, kaynak, dosya, beklenen) => {
    const bulgular = kiraciKaynagiIhlalleri(kaynak, dosya)
    expect(bulgular.length, kaynak).toBeGreaterThan(0)
    expect(bulgular.some((b) => b.startsWith(beklenen)), `${kaynak} -> ${bulgular.join(' | ')}`).toBe(true)
  })
})

describe('kiracı yalnız kiraci.ts VITRIN_KIRACI_ID kaynağından gelir (yukleyici.ts, onbellek.ts)', () => {
  const oku = (ad: string): string => readFileSync(path.join(KLASOR, ad), 'utf8')
  const yukleyici = oku('yukleyici.ts')
  const onbellek = oku('onbellek.ts')

  it('yukleyici.ts: sabit UUID, ortam, oturum ya da başka kiracı kaynağı yok', () => {
    expect(kiraciKaynagiIhlalleri(yukleyici, 'yukleyici')).toEqual([])
  })

  it('onbellek.ts: kiracı yalnız çağıranın parametresidir; sabit, ortam, oturum ya da kiracı modülü yok', () => {
    expect(kiraciKaynagiIhlalleri(onbellek, 'onbellek')).toEqual([])
  })

  it('yukleyici.ts VITRIN_KIRACI_ID\'yi tam olarak kiraci.ts\'ten alır ve her önbellekli okumada kullanır', () => {
    expect(yukleyici.match(/import \{ VITRIN_KIRACI_ID \} from '@\/lib\/tazeleme\/kiraci'/g) ?? []).toHaveLength(1)
    const okumaSayisi = yukleyici.match(/katalogOnbellegi\(/g) ?? []
    expect(okumaSayisi.length).toBeGreaterThan(0)
    expect(yukleyici.match(/kiraciId: VITRIN_KIRACI_ID,/g) ?? []).toHaveLength(okumaSayisi.length)
  })

  it('kaynak sabitinin kendisi kiraci.ts\'te tek tanımdır (başka dosyada ikinci UUID sabiti açılmaz)', () => {
    const sabit = readFileSync(path.join(KLASOR, '..', '..', 'tazeleme', 'kiraci.ts'), 'utf8')
    expect(sabit).toMatch(/export const VITRIN_KIRACI_ID = '[0-9a-f-]{36}'/)
  })
})
