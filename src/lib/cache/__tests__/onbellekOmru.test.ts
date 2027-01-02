/**
 * INV-ONBELLEK-OMUR-1 — sayfa ağacının önbellek ömrü 86400'ün ALTINA inemez (ALT-460).
 *
 * Next, bir sayfanın ömrünü o sayfanın okuduğu EN KISA iç önbellek süresine indirir (ALT-187: 300 sn'lik satış kipi
 * önbelleği ana sayfayı 5 dakikada bir yeniden ürettiriyordu). `unstable_cache(..., { revalidate: N })` ya da rota
 * `export const revalidate = N` değeri N < 86400 ise sayfa günde 1 yerine daha sık üretilir ve okuma AZALIRKEN artar.
 * Bu ikinci kez oluyor (ALT-187, ALT-460 E2'nin ilk hâli 3600), bu yüzden kapı:
 *
 *  - `src` içindeki (test hariç) her `revalidate` değeri taranır; sabit bir tanıma (`const X = N`) çözülür;
 *  - N < 86400 olan her yer aşağıdaki İZİN LİSTESİNDE gerekçesiyle durmak zorunda, yoksa KIRMIZI;
 *  - listede olup artık kısa olmayan satır da KIRMIZI (liste bayatlamaz);
 *  - çözülemeyen (dinamik) değer KIRMIZI.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = process.cwd()
const SRC = join(KOK, 'src')
const SAYFA_OMRU = 86400

/** Kısa ömre izin verilen yerler. Anahtar: `dosya::ifade`. Her biri sayfa ağacının DIŞINDADIR. */
const IZINLI: Readonly<Record<string, string>> = {
  'src/app/sitemap.ts::export const revalidate = 21600':
    'Site haritası bir XML rotasıdır, vitrin sayfa ağacında değildir; 6 saatlik ömür bilinçli (lastmod tazeliği) ve hiçbir sayfa onu okumaz.',
}

function dosyalar(dizin: string, cikti: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    if (ad === 'node_modules' || ad === '__tests__') continue
    const yol = join(dizin, ad)
    if (statSync(yol).isDirectory()) dosyalar(yol, cikti)
    else if (/\.(ts|tsx)$/.test(ad) && !/\.test\.(ts|tsx)$/.test(ad)) cikti.push(yol)
  }
  return cikti
}

interface Bulgu {
  anahtar: string
  deger: number | null
}

function tara(): Bulgu[] {
  const kaynaklar = dosyalar(SRC).map((yol) => ({
    goreli: relative(KOK, yol).split('\\').join('/'),
    kod: readFileSync(yol, 'utf8')
      .split('\n')
      .filter((satir) => !/^\s*(\*|\/\/|\/\*)/.test(satir))
      .join('\n'),
  }))
  const sabitler = new Map<string, number>()
  for (const { kod } of kaynaklar) {
    for (const m of kod.matchAll(/\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*([\d_]+)\b/g)) sabitler.set(m[1], Number(m[2].replace(/_/g, '')))
  }
  const bulgular: Bulgu[] = []
  for (const { goreli, kod } of kaynaklar) {
    for (const m of kod.matchAll(/\brevalidate\s*(?::|=)\s*([\w.]+)/g)) {
      const ham = m[1]
      // `revalidatePath` vb. `\b` + `\s*(:|=)` ile eşleşmez; `revalidate: false` ömür sınırı değildir.
      if (ham === 'false' || ham === 'undefined') continue
      const deger = /^[\d_]+$/.test(ham) ? Number(ham.replace(/_/g, '')) : (sabitler.get(ham) ?? null)
      const ifade = kod.slice(m.index, m.index! + m[0].length).startsWith('revalidate =') ? `export const revalidate = ${ham}` : `revalidate: ${ham}`
      bulgular.push({ anahtar: `${goreli}::${ifade}`, deger })
    }
  }
  return bulgular
}

describe('INV-ONBELLEK-OMUR-1 · önbellek ömrü sayfa ömrünün (86400) altına inemez', () => {
  const bulgular = tara()

  it('taramanın gerçekten bir şey bulduğu kanıtlanır (kapı sessiz kalmaz)', () => {
    expect(bulgular.length).toBeGreaterThan(10)
    expect(bulgular.some((b) => b.deger === SAYFA_OMRU)).toBe(true)
  })

  it('çözülemeyen (dinamik) revalidate değeri yok', () => {
    expect(bulgular.filter((b) => b.deger === null).map((b) => b.anahtar)).toEqual([])
  })

  it('86400\'ten KISA her önbellek ömrü izin listesinde gerekçesiyle durur (yeni ekleme KIRMIZI)', () => {
    const kisalar = [...new Set(bulgular.filter((b) => b.deger !== null && b.deger < SAYFA_OMRU).map((b) => b.anahtar))]
    const izinsiz = kisalar.filter((k) => !(k in IZINLI))
    expect(izinsiz, 'sayfa ağacında 86400 altı ömür: ya 86400 yap ya da gerekçeyle IZINLI listesine ekle').toEqual([])
  })

  it('izin listesi bayatlamaz: listedeki her satır kodda hâlâ kısa ömürle bulunur ve gerekçesi yazılıdır', () => {
    for (const [anahtar, gerekce] of Object.entries(IZINLI)) {
      const b = bulgular.find((x) => x.anahtar === anahtar)
      expect(b, `${anahtar} kodda yok`).toBeDefined()
      expect(b!.deger! < SAYFA_OMRU, `${anahtar} artık kısa değil`).toBe(true)
      expect(gerekce.length).toBeGreaterThan(30)
    }
  })
})
