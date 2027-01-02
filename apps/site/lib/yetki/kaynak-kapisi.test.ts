import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Kaynak taraması (ALT-261 Dalga 0 parça G): kimlik ve istemci kodunda kural 12 ve §2.10'un yasak saydığı adlar
 * geçmemeli. Yorumlar ayıklanır (yorum yasağı anlatabilir); davranış testleri `roller.test.ts` / `oturum.test.ts`'dedir,
 * bu tarama onları tamamlar: yeni bir okuma yolu eklenirse (ör. `getSession`) davranış testi görmese de burada kırmızı olur.
 */
const kok = path.dirname(fileURLToPath(import.meta.url))
const KLASORLER = [kok, path.resolve(kok, '../supabase')]

function kaynaklar(): Array<{ ad: string; metin: string }> {
  return KLASORLER.flatMap((klasor) =>
    readdirSync(klasor)
      .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
      .map((ad) => ({
        ad: `${path.basename(klasor)}/${ad}`,
        metin: readFileSync(path.join(klasor, ad), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'),
      })),
  )
}

describe('kimlik ve istemci kaynağı', () => {
  const dosyalar = kaynaklar()

  it('taranan dosya kümesi boş değil (tarama kendini boşa geçemez)', () => {
    expect(dosyalar.map((d) => d.ad)).toEqual(
      expect.arrayContaining(['yetki/roller.ts', 'yetki/oturum.ts', 'yetki/index.ts', 'supabase/ortam.ts', 'supabase/sunucu.ts', 'supabase/tarayici.ts']),
    )
  })

  /** `getSession` yasağının tek istisnası (ALT-371): proxy'deki yenileme yalnız yan etkisi için çağırır; aşağıdaki test sonucun okunmadığını kilitler. */
  const GETSESSION_ISTISNASI = 'yetki/oturum-yenile.ts'

  it.each([
    ['getSession çağrısı (çerezden okur, güvenilmez)', /getSession\s*\(/, [GETSESSION_ISTISNASI]],
    ['kullanıcının yazabildiği meta alanı (user_metadata)', /user_metadata/, []],
    ['kullanıcının yazabildiği meta alanı (raw_user_meta_data)', /raw_user_meta_data/, []],
    ['service_role ortam değişkeni adı (büyük harf)', /SERVICE_ROLE|SUPABASE_SERVICE_/, []],
  ])('hiçbir dosyada geçmez: %s', (_ad, desen, muaf) => {
    const ihlal = dosyalar.filter((d) => !muaf.includes(d.ad) && desen.test(d.metin)).map((d) => d.ad)
    expect(ihlal).toEqual([])
  })

  it('getSession istisnası dar: oturum yenileme dosyası sonucu OKUMAZ (yalnız `.error` ve yan etki; kimlik/yetki kararı yok)', () => {
    const d = dosyalar.find((o) => o.ad === GETSESSION_ISTISNASI)
    expect(d, 'istisna dosyası taranan kümede').toBeDefined()
    const metin = d?.metin ?? ''
    expect(metin.match(/getSession\s*\(/g)).toHaveLength(1)
    // Sonuçtan `error` dışında bir alan okunmaz; kullanıcı/oturum nesnesi yetki kararına girmez.
    expect(metin).not.toMatch(/\.data\b|session\.user|\.user\b|claims|getUser|getClaims/)
    expect(metin).toMatch(/sonuc\.error/)
  })

  it('service_role sözcüğü yalnız ortam.ts içinde, reddedilen değer olarak geçer', () => {
    const gecenler = dosyalar.filter((d) => /service_role/.test(d.metin)).map((d) => d.ad)
    expect(gecenler).toEqual(['supabase/ortam.ts'])
  })

  it('modül düzeyinde istemci kurulmaz: create*Client çağrıları yalnız işlev gövdesinde', () => {
    for (const d of dosyalar) {
      const satirlar = d.metin.split('\n')
      satirlar.forEach((satir, i) => {
        if (/create(Server|Browser)Client\s*[<(]/.test(satir) && /^(export\s+)?(const|let|var)\s/.test(satir.trim())) {
          throw new Error(`${d.ad}:${i + 1} modül düzeyinde istemci: ${satir.trim()}`)
        }
      })
    }
  })
})
