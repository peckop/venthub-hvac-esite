import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * `panelKarari` TEK işlevdir (ALT-471; şartname §2 madde 4): hesap listesi, seçim ve giriş yolu "panel yetkisi var mı" sorusunu yalnız
 * `lib/yetki/kapi.ts`'teki `panelKarari`'ndan sorar; ikinci bir rol okuması (`rolOku`, `panelErisimi`, `PANEL_ROLLERI`, `user_role`) bu dosyalarda
 * bulunmaz. Kaynak taraması: yorumlar ayıklanır. Kapsam: giriş ve hesap seçimi yolundaki dosyalar (`lib/yetki`, `app/auth`, vitrin `auth` rotası);
 * panel modüllerinin kendi okumaları (`lib/panel/*`) ayrı sahibin işidir ve burada değildir.
 */
const burasi = path.dirname(fileURLToPath(import.meta.url))
const siteKok = path.resolve(burasi, '../..')
const KLASORLER = [burasi, path.join(siteKok, 'app/auth'), path.join(siteKok, 'app/[lang]/(vitrin)/auth')]
/** Rol kararının sahibi olan iki dosya: sözlük ve karar (`roller.ts`), kapı (`kapi.ts`). */
const SAHIP = ['roller.ts', 'kapi.ts']

function dosyalar(klasor: string): string[] {
  return readdirSync(klasor).flatMap((ad) => {
    const tam = path.join(klasor, ad)
    if (statSync(tam).isDirectory()) return ad === 'test-destegi' ? [] : dosyalar(tam)
    return /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad) ? [tam] : []
  })
}

const kaynaklar = KLASORLER.flatMap(dosyalar).map((tam) => ({
  ad: path.relative(siteKok, tam).replaceAll('\\', '/'),
  taban: path.basename(tam),
  metin: readFileSync(tam, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'),
}))

describe('panelKarari tek işlev', () => {
  it('taranan küme boş değil ve bilinen dosyaları içerir (tarama kendini boşa geçemez)', () => {
    const adlar = kaynaklar.map((k) => k.ad)
    expect(adlar).toEqual(
      expect.arrayContaining([
        'lib/yetki/kapi.ts',
        'lib/yetki/roller.ts',
        'lib/yetki/hesap-listesi.ts',
        'lib/yetki/hesap-okuma.ts',
        'lib/yetki/hesap-secimi.ts',
        'app/auth/signout/route.ts',
      ]),
    )
    expect(adlar.some((a) => a.startsWith('app/[lang]/(vitrin)/auth/'))).toBe(true)
  })

  it.each([
    ['rolOku çağrısı', /\brolOku\s*\(/],
    ['panelErisimi çağrısı', /\bpanelErisimi\s*\(/],
    ['PANEL_ROLLERI kullanımı', /\bPANEL_ROLLERI\b/],
    ['user_role alanı', /\buser_role\b/],
  ])('rol kararının sahibi dışında hiçbir dosyada geçmez: %s', (_ad, desen) => {
    const ihlal = kaynaklar.filter((k) => !SAHIP.includes(k.taban) && desen.test(k.metin)).map((k) => k.ad)
    // `oturum.ts` yalnız kimliği çıkarır (`rolOku` çağırmaz); sahip listesi dar tutulur.
    expect(ihlal).toEqual([])
  })

  it("hesap okuması `panelKarari`'nı çağırır ve onu `kapi.ts`'ten alır", () => {
    const okuma = kaynaklar.find((k) => k.ad === 'lib/yetki/hesap-okuma.ts')
    expect(okuma?.metin).toMatch(/\bpanelKarari\s*\(/)
    expect(okuma?.metin).toMatch(/from '\.\/kapi'/)
  })

  it('hesap listesi saf kalır: panel kararı DIŞARIDAN gelir, bu dosya rol ya da kimlik modüllerini içe almaz', () => {
    const liste = kaynaklar.find((k) => k.ad === 'lib/yetki/hesap-listesi.ts')
    expect(liste?.metin).not.toMatch(/^import (?!type)[^\n]*from '\.\/(oturum|roller|kapi)'/m)
    expect(liste?.metin).toMatch(/ErisimKarari/)
  })
})
