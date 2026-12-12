// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { istemciDegerIcAktarmalari, kokIcAktarmalar } from './mimari-bekci'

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
  // Üç alanın tüm üretim dosyaları (testler ve test yardımcıları hariç): yeni dosya eklenince kendiliğinden kapsanır.
  const ALANLAR = ['hesap', 'odeme', 'teklif'].map((a) => path.join(BU_DIZIN, '..', a))
  const TEST_YARDIMCILARI = new Set(['mimari-bekci.ts', 'test-destek.ts'])
  const uretimDosyalari = ALANLAR.flatMap((dizin) =>
    fs
      .readdirSync(dizin)
      .filter((ad) => ad.endsWith('.ts') && !ad.endsWith('.test.ts') && !TEST_YARDIMCILARI.has(ad))
      .map((ad) => path.join(dizin, ad)),
  )

  it('dizinler taranabiliyor: en az bir üretim dosyası bulundu (boş küme yeşil sayılmaz)', () => {
    expect(uretimDosyalari.length).toBeGreaterThan(0)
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
      expect({ dosya: path.basename(dosya), sizan: /from\s*['"]\.\/(?:test-destek|mimari-bekci)['"]/.test(fs.readFileSync(dosya, 'utf8')) }).toEqual({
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
  })
})
