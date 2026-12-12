import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Mimari bekçi (STS-7 PR-2; PR-1 dosyalarındaki satır tabanlı üç kopyanın yerine). YALNIZ testler içe alır; üretim kodu almaz.
 *
 * KURAL (Altyapı kararı A): yeni sitenin üretim kodu kök `src/` klasörünü içe aktarmaz (Next kök dışı içe alma riski);
 * ortak şemaya bağ yalnız testtedir. `@/...` yeni sitenin kendi takma adıdır, `@db/...` yalnız tip içindir: ikisi de çıplak
 * (nokta ile başlamayan) belirteçtir ve burada ölçülmez.
 *
 * YÖNTEM: yorumlar sıyrılır (CRLF güvenli), sonra `from`, `import(`, `require(` ve yan etkili `import` den sonra gelen her
 * dizgi belirteci bulunur; göreli olanlar DOSYANIN DİZİNİNE göre çözülür ve kök `src/` altına düşenler döner. Yol çözümü
 * dolambaçlı yazımı (`../x/../../../../src`) da yakalar; satır tabanlı eski kalıp çok satırlı `from`, dinamik import ve
 * require'ı kaçırıyordu.
 */

const DEPO_KOKU = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)))
const KOK_SRC = path.join(DEPO_KOKU, 'src')

/** Blok ve satır yorumlarını sıyırır; `https://` gibi iki nokta öncesi çift eğik çizgiye dokunmaz. */
function yorumsuz(kaynak: string): string {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/[^\r\n]*/g, '')
}

const BELIRTEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"`])([^'"`]*)\1/g

// DI yasağı (kural 2): istemci yalnız parametreyle gelir. `import type` serbest; paketten ya da istemci fabrikasından DEĞER
// içe aktarmak ve `createClient(` çağırmak yasak.
const ISTEMCI_BELIRTECI = '(@supabase\\/[^\'"`]*|@\\/lib\\/supabase\\/[^\'"`]*)'
const ISTEMCI_STATIK = new RegExp(`\\bimport\\s+(?!type\\b)(?:[^;'"\`]*?\\bfrom\\s*)?(['"\`])${ISTEMCI_BELIRTECI}\\1`, 'g')
const ISTEMCI_YENIDEN_DISA = new RegExp(`\\bexport\\s+(?!type\\b)[^;'"\`]*?\\bfrom\\s*(['"\`])${ISTEMCI_BELIRTECI}\\1`, 'g')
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

/** `kaynak` içindeki, kök `src/` altına çözülen göreli içe aktarma belirteçleri (yazıldığı gibi). Boş dizi = temiz. */
export function kokIcAktarmalar(kaynak: string, dosyaYolu: string): string[] {
  const bulunan: string[] = []
  for (const eslesme of yorumsuz(kaynak).matchAll(BELIRTEC)) {
    const belirtec = eslesme[2] ?? ''
    if (!belirtec.startsWith('.')) continue
    // Şablon dizgisindeki `${...}` kısmından önceki sabit önek çözülür.
    const sabitOnek = belirtec.split('${')[0] ?? belirtec
    const cozulen = path.resolve(path.dirname(dosyaYolu), sabitOnek)
    if (cozulen === KOK_SRC || cozulen.startsWith(KOK_SRC + path.sep)) bulunan.push(belirtec)
  }
  return bulunan
}
