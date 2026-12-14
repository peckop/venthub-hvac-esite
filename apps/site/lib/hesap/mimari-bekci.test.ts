// @vitest-environment node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { istemciDegerIcAktarmalari, kokIcAktarmalar, uretimDosyalariniTopla } from './mimari-bekci'

/**
 * Mimari bekçinin kendi sınaması (STS-7 PR-2). Karar (Altyapı kararı A): yeni sitenin ÜRETİM kodu kök `src/` klasörünü
 * içe aktarmaz; ortak şemaya bağ yalnız testtedir. Eski bekçi satır başına tek bir `from '...'` kalıbına bakıyordu:
 * dinamik `import()`, `require()`, yan etkili `import '...'`, şablon dizgili belirteç ve `from` ile yolun ayrı satıra
 * düştüğü biçim kaçıyordu. Yeni bekçi belirteci YOLU ÇÖZEREK ölçer (`../a/../../../../src/x` de yakalanır).
 */

const BU_DIZIN = path.dirname(fileURLToPath(import.meta.url))
const SANAL_DOSYA = path.join(BU_DIZIN, 'sanal-uretim-dosyasi.ts')
const KOK_SRC = '../../../../src/lib/sozlesme/edgeSozlesmeleri'

const bul = (kaynak: string) => kokIcAktarmalar(kaynak, SANAL_DOSYA)

describe('kokIcAktarmalar · kök src içe aktarmasının her biçimi yakalanır', () => {
  it.each([
    ['tek satır from', `import { a } from '${KOK_SRC}'`],
    ['tip içe aktarması', `import type { A } from '${KOK_SRC}'`],
    ['çok satırlı adlandırılmış içe aktarma', `import {\n  a,\n  b,\n} from '${KOK_SRC}'`],
    ['from ile yolun ayrı satıra düştüğü biçim', `import { a } from\n  '${KOK_SRC}'`],
    ['yan etkili içe aktarma', `import '${KOK_SRC}'`],
    ['dışa aktarma export * from', `export * from '${KOK_SRC}'`],
    ['adlandırılmış yeniden dışa aktarma', `export { a } from '${KOK_SRC}'`],
    ['dinamik import()', `const m = await import('${KOK_SRC}')`],
    ['dinamik import() boşluklu', `const m = await import (  "${KOK_SRC}" )`],
    ['require()', `const m = require('${KOK_SRC}')`],
    ['şablon dizgili dinamik import', 'const m = await import(`../../../../src/lib/${ad}`)'],
    ['dolambaçlı yol (çözülünce kök src)', `import { a } from '../hesap/../../../../src/lib/x'`],
    ['çift tırnak', `import { a } from "${KOK_SRC}"`],
  ])('%s', (_ad, kaynak) => {
    expect(bul(kaynak).length).toBe(1)
  })

  it('CRLF satır sonlarında da yakalar (Windows çalışma kopyası)', () => {
    expect(bul(`import a from './ortak'\r\nimport { b } from '${KOK_SRC}'\r\n`)).toEqual([KOK_SRC])
  })

  it('yakalanan belirteç ham yazıldığı gibi döner (rapor okunur olsun)', () => {
    expect(bul(`import { a } from '${KOK_SRC}'`)).toEqual([KOK_SRC])
  })
})

describe('kokIcAktarmalar · yanlış alarm yok', () => {
  it.each([
    ['yeni sitenin kendi takma adı @/', `import { a } from '@/lib/dil'`],
    ['yalnız tip için @db/ takma adı', `import type { Database } from '@db/database.types'`],
    ['aynı dizin', `import { a } from './ortak'`],
    ['kardeş dizin', `import { a } from '../odeme/odeme-istegi'`],
    ['apps/site içindeki src benzeri yol değil (lib/…)', `import { a } from '../../lib/dil'`],
    ['çıplak paket', `import { z } from 'zod'`],
    ['dinamik import, uygulama içi', `const m = await import('./ortak')`],
    ['require, paket', `const m = require('node:path')`],
    ['satır yorumu', `// from '${KOK_SRC}'`],
    ['satır sonu yorumu', `import a from './ortak' // from '${KOK_SRC}'`],
    ['blok yorum', `/* import x from '${KOK_SRC}' */`],
    ['çok satırlı blok yorum', `/*\n * import x from '${KOK_SRC}'\n */`],
    ['CRLF yorum', `// from '${KOK_SRC}'\r\nimport a from './ortak'\r\n`],
  ])('%s', (_ad, kaynak) => {
    expect(bul(kaynak)).toEqual([])
  })

  it('https:// içeren dizgi yorum sanılıp kalan satır yutulmaz (bekçi gövdeyi görür)', () => {
    expect(bul(`const u = 'https://example.com'; import { a } from '${KOK_SRC}'`)).toEqual([KOK_SRC])
  })
})

/**
 * STS-23 (STS-7 PR-2 doğrulayıcısının üç düşük bulgusundan biri): bekçinin dört kör noktası. Her biri önce KIRMIZI görüldü.
 *  1) Yorum sıyırma dizgeleri tanımıyordu: dizge içindeki `//` ya da `/*` aynı satırdaki gerçek içe aktarmayı yutuyordu.
 *  2) Birleştirilmiş ya da değişkenli dinamik `import(...)`/`require(...)` yol çözümünden kaçıyordu.
 *  3) `@/` takma adı `..` ile apps/site dışına (köke) çıkabiliyordu.
 *  4) `@db/` yalnız tip içindir (kök src/types); değer içe aktarması kök src'yi pakete sokar.
 */
const TERS = '`'

describe('kokIcAktarmalar · dizge içindeki yorum benzeri dizi gerçek içe aktarmayı gizleyemez', () => {
  it.each([
    ['tek tırnaklı dizgede // sonra aynı satırda içe aktarma', `const u = 'a//b'; import { a } from '${KOK_SRC}'`],
    ['çift tırnaklı dizgede //', `const u = "//"; import { a } from '${KOK_SRC}'`],
    ['şablon dizgisinde //', `const u = ${TERS}//${TERS}; import { a } from '${KOK_SRC}'`],
    ['dizgede /* açılışı, kapanış başka dizgede (arası yutulurdu)', `const g = 'x/*'\nimport { a } from '${KOK_SRC}'\nconst h = '*/'`],
    ['kaçışlı tırnak dizgeyi erken bitirmez', `const u = 'it\\'s // x'; import { a } from '${KOK_SRC}'`],
    ['yorumdaki kesme işareti dizge açmaz', `// it's a comment\nimport { a } from '${KOK_SRC}'`],
    ['blok yorumdaki kesme işareti dizge açmaz', `/* don't */ import { a } from '${KOK_SRC}'`],
    ['CRLF ile dizgede //', `const u = 'a//b'\r\nimport { a } from '${KOK_SRC}'\r\n`],
  ])('%s', (_ad, kaynak) => {
    expect(bul(kaynak)).toEqual([KOK_SRC])
  })

  it('yanlış alarm yok: aynı kalıp temiz içe aktarmayla bulgu üretmez; gerçek yorum yine sıyrılır', () => {
    expect(bul(`const u = 'a//b'; import { a } from './ortak'`)).toEqual([])
    expect(bul(`const u = 'a//b' // import x from '${KOK_SRC}'`)).toEqual([])
    expect(bul(`const g = 'x/*'\n/* import x from '${KOK_SRC}' */\nconst h = '*/'`)).toEqual([])
  })
})

describe('kokIcAktarmalar · dinamik import/require: değişkenli ya da birleştirilmiş belirteç ŞÜPHELİDİR', () => {
  it.each([
    ['birleştirilmiş dizge', `const m = await import('../../../../' + 'src/lib/x')`, `import('../../../../' + 'src/lib/x')`],
    ['değişkenli import', `const m = await import(yol)`, 'import(yol)'],
    ['değişkenli require', `const m = require(yol)`, 'require(yol)'],
    ['çağrı ifadesi argümanı (iç içe parantez)', `await import(join('a', b))`, `import(join('a', b))`],
    ['dizge + değişken', `await import('./a/' + ad)`, `import('./a/' + ad)`],
    ['şablon dizgisi öneksiz (tamamı değişken)', `await import(${TERS}\${yol}${TERS})`, `import(${TERS}\${yol}${TERS})`],
    ['şablon dizgisi, sabit önek kök src üstü dizin', `await import(${TERS}../../../../\${ad}${TERS})`, `import(${TERS}../../../../\${ad}${TERS})`],
    ['boşluklu çok satırlı argüman', `await import(\n  yol,\n)`, 'import(yol)'],
    ['import attributes ile birlikte değişkenli', `await import(yol, { with: { type: 'json' } })`, 'import(yol)'],
  ])('%s', (_ad, kaynak, beklenen) => {
    expect(bul(kaynak)).toEqual([beklenen])
  })

  it('yanlış alarm yok: düz dizge, sabit önekli şablon (apps/site içi) ve import.meta bulgu vermez', () => {
    expect(bul(`const m = await import('./ortak')`)).toEqual([])
    expect(bul(`const m = await import('./ortak', { with: { type: 'json' } })`)).toEqual([])
    expect(bul(`const m = await import(${TERS}./diller/\${dil}${TERS})`)).toEqual([])
    expect(bul(`const u = import.meta.url`)).toEqual([])
    expect(bul(`const m = await import(${TERS}../odeme/kupon${TERS})`)).toEqual([])
    expect(bul(`// const m = await import(yol)`)).toEqual([])
  })
})

describe('kokIcAktarmalar · @/ takma adı apps/site dışına (köke) çıkamaz', () => {
  it.each([
    ['@/ ile köke çıkış', `import { a } from '@/../../src/lib/sozlesme/edgeSozlesmeleri'`, '@/../../src/lib/sozlesme/edgeSozlesmeleri'],
    ['@/ ile bir üst dizine çıkış', `import { a } from '@/..'`, '@/..'],
    ['@/ dolambaçlı çıkış', `import { a } from '@/lib/../../x'`, '@/lib/../../x'],
    ['dinamik import ile', `await import('@/../../src/x')`, '@/../../src/x'],
    ['yan etkili import ile', `import '@/../../src/x'`, '@/../../src/x'],
    ['çok satırlı from ile', `import {\n  a,\n} from '@/../../src/x'`, '@/../../src/x'],
  ])('%s', (_ad, kaynak, beklenen) => {
    expect(bul(kaynak)).toEqual([beklenen])
  })

  it('yanlış alarm yok: apps/site içinde kalan @/ yolları (.. dahil) temiz', () => {
    expect(bul(`import { a } from '@/lib/dil'`)).toEqual([])
    expect(bul(`import { a } from '@/lib/hesap/../odeme/kupon'`)).toEqual([])
    expect(bul(`import { a } from '@/'`)).toEqual([])
  })
})

describe('kokIcAktarmalar · @db/ yalnız tip içindir: değer içe aktarması bulgudur', () => {
  it.each([
    ['adlandırılmış değer', `import { Constants } from '@db/database.types'`],
    ['satır içi type işareti (yazım yine değer içe aktarması)', `import { type Database } from '@db/database.types'`],
    ['varsayılan içe aktarma', `import Tipler from '@db/database.types'`],
    ['yan etkili', `import '@db/database.types'`],
    ['ad alanı', `import * as Db from '@db/database.types'`],
    ['çok satırlı değer', `import {\n  Constants,\n} from '@db/database.types'`],
    ['yeniden dışa aktarma (değer)', `export { Constants } from '@db/database.types'`],
    ['export *', `export * from '@db/database.types'`],
    ['dinamik import', `const m = await import('@db/database.types')`],
    ['require', `const m = require('@db/database.types')`],
    ['CRLF', `import { Constants } from '@db/database.types'\r\n`],
  ])('%s', (_ad, kaynak) => {
    expect(bul(kaynak)).toEqual(['@db/database.types'])
  })

  it('yanlış alarm yok: import type / export type / yorum', () => {
    for (const temiz of [
      `import type { Database } from '@db/database.types'`,
      `import type {\n  Database,\n} from '@db/database.types'`,
      `import type * as Db from '@db/database.types'`,
      `export type { Database } from '@db/database.types'`,
      `import type { Database } from '@db/database.types'\r\nimport { hata } from './ortak'\r\n`,
      `// import { Constants } from '@db/database.types'`,
      `/* import { Constants } from '@db/database.types' */`,
    ]) {
      expect(bul(temiz)).toEqual([])
    }
  })
})

describe('uretimDosyalariniTopla · tarama kapsamı alt dizinleri ve .tsx dosyalarını kapsar', () => {
  it('yinelemeli: alt dizinler ve .tsx dahil; test, test yardımcısı, node_modules ve .md hariç; sıralı', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'bekci-tarama-'))
    try {
      const yaz = (goreli: string) => {
        const yol = path.join(kok, goreli)
        fs.mkdirSync(path.dirname(yol), { recursive: true })
        fs.writeFileSync(yol, '// sahte\n')
      }
      for (const g of [
        'a/ortak.ts',
        'a/ortak.test.ts',
        'a/test-destek.ts',
        'a/mimari-bekci.ts',
        'a/not.md',
        'a/alt/derin/bilesen.tsx',
        'a/alt/yardimci.ts',
        'a/alt/yardimci.test.tsx',
        'a/node_modules/paket/index.ts',
        'b/kok.ts',
      ]) {
        yaz(g)
      }
      const bulunan = uretimDosyalariniTopla([path.join(kok, 'a'), path.join(kok, 'b')]).map((d) => path.relative(kok, d).split(path.sep).join('/'))
      expect(bulunan).toEqual(['a/alt/derin/bilesen.tsx', 'a/alt/yardimci.ts', 'a/ortak.ts', 'b/kok.ts'])
    } finally {
      fs.rmSync(kok, { recursive: true, force: true })
    }
  })

  it('olmayan dizin sessizce boş dönmez: fırlatır (boş küme yeşil sayılmaz)', () => {
    expect(() => uretimDosyalariniTopla([path.join(os.tmpdir(), 'bekci-yok-dizin-0b7e')])).toThrow()
  })
})

describe('istemciDegerIcAktarmalari · modül düzeyinde istemci yasağı (DI)', () => {
  it.each([
    ['değer içe aktarması: paket', `import { createClient } from '@supabase/supabase-js'`],
    ['değer içe aktarması: SSR paketi', `import { createServerClient } from '@supabase/ssr'`],
    ['yeni sitenin istemci fabrikası', `import { sunucuIstemcisi } from '@/lib/supabase/sunucu'`],
    ['çok satırlı değer içe aktarması', `import {\n  createClient,\n} from '@supabase/supabase-js'`],
    ['satır içi type işaretli ama değer içe aktarması', `import { type SupabaseClient } from '@supabase/supabase-js'`],
    ['yan etkili içe aktarma', `import '@supabase/supabase-js'`],
    ['dinamik import', `const m = await import('@supabase/supabase-js')`],
    ['require', `const m = require('@supabase/supabase-js')`],
    ['createClient çağrısı', `const db = createClient(url, anahtar)`],
  ])('%s yakalanır', (_ad, kaynak) => {
    expect(istemciDegerIcAktarmalari(kaynak).length).toBe(1)
  })

  it.each([
    ['import type (paket)', `import type { SupabaseClient } from '@supabase/supabase-js'`],
    ['import type (fabrika)', `import type { Fabrika } from '@/lib/supabase/sunucu'`],
    ['import type çok satırlı', `import type {\n  SupabaseClient,\n} from '@supabase/supabase-js'`],
    ['ilgisiz paket', `import { z } from 'zod'`],
    ['yorumdaki içe aktarma', `// import { createClient } from '@supabase/supabase-js'`],
    ['yorumdaki createClient çağrısı', `/* createClient(url, anahtar) */`],
    ['CRLF import type', `import type { SupabaseClient } from '@supabase/supabase-js'\r\nimport { hata } from './ortak'\r\n`],
  ])('%s yanlış alarm vermez', (_ad, kaynak) => {
    expect(istemciDegerIcAktarmalari(kaynak)).toEqual([])
  })
})

describe('kokIcAktarmalar · gerçek üretim dosyaları temiz; sabotajla KIRMIZI', () => {
  // Üç alanın tüm üretim dosyaları (.ts ve .tsx, alt dizinler dahil; testler ve test yardımcıları hariç): yeni dosya ya da alt
  // dizin eklenince kendiliğinden kapsanır.
  const ALANLAR = ['hesap', 'odeme', 'teklif'].map((a) => path.join(BU_DIZIN, '..', a))
  const uretimDosyalari = uretimDosyalariniTopla(ALANLAR)

  it('dizinler taranabiliyor: her alandan en az bir üretim dosyası bulundu (boş küme yeşil sayılmaz)', () => {
    expect(uretimDosyalari.length).toBeGreaterThan(0)
    for (const alan of ALANLAR) expect(uretimDosyalari.some((d) => d.startsWith(alan + path.sep))).toBe(true)
  })

  it('hiçbir üretim dosyası kök src içe aktarmaz', () => {
    for (const dosya of uretimDosyalari) {
      expect({ dosya: path.basename(dosya), bulunan: kokIcAktarmalar(fs.readFileSync(dosya, 'utf8'), dosya) }).toEqual({
        dosya: path.basename(dosya),
        bulunan: [],
      })
    }
  })

  it('üretim dosyaları test yardımcılarını (test-destek, mimari-bekci) içe aktarmaz: node:fs paketlenmesin', () => {
    for (const dosya of uretimDosyalari) {
      // Her dizin derinliği: `./x`, `../hesap/x`, `@/lib/hesap/x` hepsi yakalanır (alt dizindeki dosya `../test-destek` yazabilir).
      expect({ dosya: path.basename(dosya), sizan: /['"][^'"\r\n]*\/(?:test-destek|mimari-bekci)['"]/.test(fs.readFileSync(dosya, 'utf8')) }).toEqual({
        dosya: path.basename(dosya),
        sizan: false,
      })
    }
  })

  it('DI (kural 2): üretim dosyaları modül düzeyinde Supabase istemcisi içe aktarmaz (yalnız `import type` serbest)', () => {
    for (const dosya of uretimDosyalari) {
      expect({ dosya: path.basename(dosya), bulunan: istemciDegerIcAktarmalari(fs.readFileSync(dosya, 'utf8')) }).toEqual({
        dosya: path.basename(dosya),
        bulunan: [],
      })
    }
  })

  it('sabotaj: gerçek bir üretim dosyasının sonuna her biçimden kök src içe aktarması eklenince bekçi KIRMIZI görür', () => {
    const hedef = uretimDosyalari[0]
    if (hedef === undefined) throw new Error('üretim dosyası yok')
    const temiz = fs.readFileSync(hedef, 'utf8')
    expect(kokIcAktarmalar(temiz, hedef)).toEqual([])
    for (const ek of [`\nimport { a } from '${KOK_SRC}'\n`, `\nconst m = await import('${KOK_SRC}')\n`, `\nconst m = require('${KOK_SRC}')\n`]) {
      expect(kokIcAktarmalar(temiz + ek, hedef)).toEqual([KOK_SRC])
    }
    // STS-23 biçimleri: dizge içi // ile gizlenen, birleştirilmiş dinamik, @/ ile köke çıkan ve @db/ değer içe aktarması.
    const ekler: Array<[string, string]> = [
      [`\nconst u = 'a//b'; import { a } from '${KOK_SRC}'\n`, KOK_SRC],
      [`\nconst m = await import('../../../../' + 'src/x')\n`, `import('../../../../' + 'src/x')`],
      [`\nconst m = await import(yol)\n`, 'import(yol)'],
      [`\nimport { a } from '@/../../src/x'\n`, '@/../../src/x'],
      [`\nimport { Constants } from '@db/database.types'\n`, '@db/database.types'],
    ]
    for (const [ek, beklenen] of ekler) expect(kokIcAktarmalar(temiz + ek, hedef)).toEqual([beklenen])
  })
})
