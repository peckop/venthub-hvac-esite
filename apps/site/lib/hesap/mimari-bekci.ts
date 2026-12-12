import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Mimari bekçi (STS-7 PR-2; PR-1 dosyalarındaki satır tabanlı üç kopyanın yerine). YALNIZ testler içe alır; üretim kodu almaz.
 *
 * KURAL (Altyapı kararı A): yeni sitenin üretim kodu kök `src/` klasörünü içe aktarmaz (Next kök dışı içe alma riski);
 * ortak şemaya bağ yalnız testtedir. Dört biçim bulgudur (STS-23 son ikisini ve ilk ikisinin kör noktalarını ekledi):
 *  1. göreli belirteç (`./`, `../`) DOSYANIN DİZİNİNE göre çözülür ve kök `src/` altına düşerse;
 *  2. `@/...` (yeni sitenin kendi takma adı, kökü apps/site) `..` ile apps/site dışına çıkarsa;
 *  3. `@db/...` (kök `src/types` takma adı) DEĞER olarak içe aktarılırsa: yalnız `import type` / `export type` serbesttir;
 *  4. `import(...)` ya da `require(...)` ilk argümanı tek bir dizge değilse (birleştirme, değişken, çağrı) ŞÜPHELİDİR: hedef
 *     derleme zamanında bilinemez, kök `src/`ye gidip gitmediği ölçülemez. Sabit önekli şablon dizgisi (`./diller/${dil}`)
 *     önek çözülebildiği ve kök src ile üst dizinlerine düşmediği sürece serbesttir.
 *
 * YÖNTEM: yorumlar DİZGELERİ TANIYARAK sıyrılır (dizge içindeki `//` ya da `/*` yorum sayılmaz; yorum içindeki kesme işareti
 * dizge açmaz; CRLF güvenli), sonra `from`, yan etkili `import`, `import(` ve `require(` den sonra gelen belirteçler bulunur.
 * Yol çözümü dolambaçlı yazımı (`../x/../../../../src`) da yakalar; satır tabanlı eski kalıp çok satırlı `from`, dinamik import
 * ve require'ı kaçırıyordu. Bilinen sınır: düzenli ifade değişmezleri (`/'/`) ayrıştırılmaz; en kötü durumda aynı satırın
 * kalanı dizge sanılır, içe aktarma deyimleri ise satır başında durduğundan bulguyu gizleyemez.
 */

const DEPO_KOKU = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)))
const KOK_SRC = path.join(DEPO_KOKU, 'src')
const APPS_SITE = path.join(DEPO_KOKU, 'apps', 'site')

/** Test yardımcıları üretim kodu değildir (node:fs içerirler); üretim kodu bunları içe aktaramaz, tarama dışıdır. */
const TEST_YARDIMCILARI = new Set(['mimari-bekci.ts', 'test-destek.ts'])

/**
 * `bas` konumundaki açılış tırnağından başlayan dizgenin SONRASINDAKİ konumu verir. Tek satırlık dizge satır sonunda biter
 * (kapanmamış sayılır); şablon dizgisinde `${...}` ifadeleri (içindeki dizgelerle birlikte) atlanır.
 */
function dizgeSonu(kaynak: string, bas: number): number {
  const tirnak = kaynak.charAt(bas)
  let i = bas + 1
  while (i < kaynak.length) {
    const c = kaynak.charAt(i)
    if (c === '\\') {
      i += 2
      continue
    }
    if (tirnak !== '`' && (c === '\n' || c === '\r')) return i
    if (c === tirnak) return i + 1
    if (tirnak === '`' && c === '$' && kaynak.charAt(i + 1) === '{') {
      i = ifadeSonu(kaynak, i + 2)
      continue
    }
    i += 1
  }
  return kaynak.length
}

/** `${` sonrasından başlayıp eşleşen `}` in SONRASINDAKİ konumu verir (iç içe süslü parantez ve dizgeler atlanır). */
function ifadeSonu(kaynak: string, bas: number): number {
  let derinlik = 1
  let i = bas
  while (i < kaynak.length) {
    const c = kaynak.charAt(i)
    if (c === "'" || c === '"' || c === '`') {
      i = dizgeSonu(kaynak, i)
      continue
    }
    if (c === '{') derinlik += 1
    else if (c === '}') {
      derinlik -= 1
      if (derinlik === 0) return i + 1
    }
    i += 1
  }
  return kaynak.length
}

/** Blok ve satır yorumlarını sıyırır; dizgelerin içine (`'a//b'`, `'/*'`, `https://`) dokunmaz. Satır sonları korunur. */
function yorumsuz(kaynak: string): string {
  let cikti = ''
  let i = 0
  while (i < kaynak.length) {
    const c = kaynak.charAt(i)
    const sonraki = kaynak.charAt(i + 1)
    if (c === '/' && sonraki === '*') {
      const son = kaynak.indexOf('*/', i + 2)
      i = son === -1 ? kaynak.length : son + 2
      cikti += ' '
    } else if (c === '/' && sonraki === '/') {
      while (i < kaynak.length && kaynak.charAt(i) !== '\n' && kaynak.charAt(i) !== '\r') i += 1
    } else if (c === "'" || c === '"' || c === '`') {
      const son = dizgeSonu(kaynak, i)
      cikti += kaynak.slice(i, son)
      i = son
    } else {
      cikti += c
      i += 1
    }
  }
  return cikti
}

/** Çağrı parantezinden hemen sonra başlayan İLK argümanın metni (iç içe parantez, köşeli, süslü ve dizgeler atlanır). */
function ilkArguman(kaynak: string, bas: number): string {
  let derinlik = 0
  let i = bas
  while (i < kaynak.length) {
    const c = kaynak.charAt(i)
    if (c === "'" || c === '"' || c === '`') {
      i = dizgeSonu(kaynak, i)
      continue
    }
    if (c === '(' || c === '[' || c === '{') derinlik += 1
    else if (c === ')' || c === ']' || c === '}') {
      if (derinlik === 0) break
      derinlik -= 1
    } else if (c === ',' && derinlik === 0) break
    i += 1
  }
  return kaynak.slice(bas, i).trim()
}

const STATIK_BELIRTEC = /(?:\bfrom\s*|\bimport\s+)(['"`])([^'"`]*)\1/g
const DINAMIK_CAGRI = /\b(import|require)\s*\(/g

/**
 * Değer içe aktarması kalıpları (statik `import ... from`, yan etkili `import '...'`, `export ... from`). `import type` ve
 * `export type` bilerek dışarıda kalır (`(?!type\b)`); satır içi `{ type X }` yazımı DEĞER içe aktarması sayılır.
 * `belirtecDeseni` bir yakalama grubudur: eşleşmede 2. grup belirteçtir.
 */
function degerIcAktarmaKaliplari(belirtecDeseni: string): [RegExp, RegExp] {
  return [
    new RegExp(`\\bimport\\s+(?!type\\b)(?:[^;'"\`]*?\\bfrom\\s*)?(['"\`])${belirtecDeseni}\\1`, 'g'),
    new RegExp(`\\bexport\\s+(?!type\\b)[^;'"\`]*?\\bfrom\\s*(['"\`])${belirtecDeseni}\\1`, 'g'),
  ]
}

// DI yasağı (kural 2): istemci yalnız parametreyle gelir. `import type` serbest; paketten ya da istemci fabrikasından DEĞER
// içe aktarmak ve `createClient(` çağırmak yasak.
const ISTEMCI_BELIRTECI = '(@supabase\\/[^\'"`]*|@\\/lib\\/supabase\\/[^\'"`]*)'
const [ISTEMCI_STATIK, ISTEMCI_YENIDEN_DISA] = degerIcAktarmaKaliplari(ISTEMCI_BELIRTECI)
const ISTEMCI_DINAMIK = new RegExp(`\\b(?:import|require)\\s*\\(\\s*(['"\`])${ISTEMCI_BELIRTECI}\\1`, 'g')

/** Modül düzeyinde istemci edinen ifadeler (belirteç ya da `createClient(`). Boş dizi = temiz. */
export function istemciDegerIcAktarmalari(kaynak: string): string[] {
  const temiz = yorumsuz(kaynak)
  const bulunan: string[] = []
  for (const kalip of [ISTEMCI_STATIK, ISTEMCI_YENIDEN_DISA, ISTEMCI_DINAMIK]) {
    for (const eslesme of temiz.matchAll(kalip)) bulunan.push(eslesme[2] ?? '')
  }
  bulunan.push(...Array.from(temiz.matchAll(/\bcreateClient\s*\(/g), () => 'createClient('))
  return bulunan
}

// `@db/` = kök `src/types` (apps/site/tsconfig paths). Yalnız TİP için; değer içe aktarması kök src'yi pakete sokar.
const [DB_STATIK, DB_YENIDEN_DISA] = degerIcAktarmaKaliplari('(@db\\/[^\'"`]*)')

/** Belirteç (ya da şablon dizgisinin sabit öneki) kök `src/`ye ya da apps/site dışına çıkan `@/` yoluna düşüyor mu? */
function belirtecIhlalMi(belirtec: string, dosyaYolu: string): boolean {
  // Şablon dizgisindeki `${...}` kısmından önceki sabit önek çözülür.
  const sabitOnek = belirtec.split('${')[0] ?? belirtec
  if (sabitOnek.startsWith('.')) {
    const cozulen = path.resolve(path.dirname(dosyaYolu), sabitOnek)
    return cozulen === KOK_SRC || cozulen.startsWith(KOK_SRC + path.sep)
  }
  if (sabitOnek.startsWith('@/')) {
    const cozulen = path.resolve(APPS_SITE, sabitOnek.slice(2))
    return cozulen !== APPS_SITE && !cozulen.startsWith(APPS_SITE + path.sep)
  }
  return false
}

/** Şablon dizgisinin `${` öncesi sabit öneği hedefi belirlemeye yetmiyor mu (önek yok ya da kök src'yi barındıran üst dizin)? */
function sablonOnekiBelirsizMi(sabitOnek: string, dosyaYolu: string): boolean {
  if (sabitOnek === '') return true
  if (!sabitOnek.startsWith('.')) return false
  const dizin = sabitOnek.slice(0, sabitOnek.lastIndexOf('/') + 1) || '.'
  const cozulen = path.resolve(path.dirname(dosyaYolu), dizin)
  return KOK_SRC.startsWith(cozulen + path.sep)
}

/**
 * `kaynak` içindeki yasak içe aktarmalar (dört biçim: dosya başı notu). Boş dizi = temiz. Dönen metin: kök src ve `@` ihlallerinde
 * belirteç yazıldığı gibi; şüpheli dinamik çağrıda `import(<ilk argüman>)` / `require(<ilk argüman>)`.
 */
export function kokIcAktarmalar(kaynak: string, dosyaYolu: string): string[] {
  const temiz = yorumsuz(kaynak)
  const bulunan: string[] = []

  for (const eslesme of temiz.matchAll(STATIK_BELIRTEC)) {
    const belirtec = eslesme[2] ?? ''
    if (belirtecIhlalMi(belirtec, dosyaYolu)) bulunan.push(belirtec)
  }

  for (const eslesme of temiz.matchAll(DINAMIK_CAGRI)) {
    const ifade = ilkArguman(temiz, (eslesme.index ?? 0) + (eslesme[0] ?? '').length)
    const rapor = `${eslesme[1] ?? 'import'}(${ifade.replace(/\s+/g, ' ')})`
    const tirnak = ifade.charAt(0)
    const tekDizge = (tirnak === "'" || tirnak === '"' || tirnak === '`') && ifade.length >= 2 && dizgeSonu(ifade, 0) === ifade.length && ifade.endsWith(tirnak)
    if (!tekDizge) {
      bulunan.push(rapor)
      continue
    }
    const icerik = ifade.slice(1, -1)
    if (belirtecIhlalMi(icerik, dosyaYolu) || icerik.startsWith('@db/')) bulunan.push(icerik)
    else if (tirnak === '`' && icerik.includes('${') && sablonOnekiBelirsizMi(icerik.slice(0, icerik.indexOf('${')), dosyaYolu)) bulunan.push(rapor)
  }

  for (const kalip of [DB_STATIK, DB_YENIDEN_DISA]) {
    for (const eslesme of temiz.matchAll(kalip)) bulunan.push(eslesme[2] ?? '')
  }
  return bulunan
}

/**
 * Verilen dizinlerin (ve TÜM alt dizinlerinin) üretim dosyaları: `.ts` ve `.tsx`; `*.test.ts(x)`, test yardımcıları ve
 * `node_modules` hariç; sıralı. Olmayan dizin fırlatır (boş küme yeşil sayılmasın).
 */
export function uretimDosyalariniTopla(dizinler: readonly string[]): string[] {
  const bulunan: string[] = []
  const gez = (dizin: string): void => {
    for (const girdi of fs.readdirSync(dizin, { withFileTypes: true })) {
      const yol = path.join(dizin, girdi.name)
      if (girdi.isDirectory()) {
        if (girdi.name !== 'node_modules') gez(yol)
      } else if (/\.tsx?$/.test(girdi.name) && !/\.test\.tsx?$/.test(girdi.name) && !TEST_YARDIMCILARI.has(girdi.name)) {
        bulunan.push(yol)
      }
    }
  }
  for (const dizin of dizinler) gez(dizin)
  return bulunan.sort()
}
