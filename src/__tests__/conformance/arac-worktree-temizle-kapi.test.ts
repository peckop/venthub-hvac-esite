import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ARAC-WT-KAPI-1 · tools/worktree-temizle.cjs silmeden önce silme kapısının (agac-silme-kapisi.cjs) kararını okur (ARC-456).
 *
 * Neden: araç kendi denetimlerini (status, rev-list, yerel-özgün dosya) yapıyordu ama kapının K1 (kimlik), K4 (ilan + itiraz
 * penceresi) ve K5 koşullarını bilmiyordu; kapıdan geçmemiş bir listeyle silebilirdi. Karar kapıdan alınır, araç yeniden hesaplamaz.
 * Test kaynağı okur: aracın gerçek koşusu `claude agents`, git geçmişi ve gerçek silme ister (yerelde koşturulmaz). Her kol için
 * sabotaj: aynı ölçüt bozuk kaynakta KIRMIZI olmalı, yoksa test sahte yeşildir.
 */

const KOK = path.resolve(__dirname, '../../..')
const TEMIZLE = fs.readFileSync(path.join(KOK, 'tools/worktree-temizle.cjs'), 'utf8')

/** Ölçütler: kapı çağrısı var, fail-closed, silmeden ÖNCE iki kez, `SILINEBILIR` dışı her şey durdurur. */
function olc(k: string): string[] {
  const hata: string[] = []
  const f = k.indexOf('function kapiKarari(')
  if (f < 0 || !/agac-silme-kapisi\.cjs/.test(k)) return ['kapı çağrısı yok']
  const govde = k.slice(f, k.indexOf('\nlet gecmis', f))
  if (!/'--agac', yol, '--json'/.test(govde)) hata.push('kapı --agac <yol> --json ile çağrılmıyor')
  if (!/karar === 'SILINEBILIR'\) return \{ ok: true \}/.test(govde)) hata.push('yalnız SILINEBILIR kabul edilmiyor')
  if (!/sonuclar\.length !== 1 \|\| norm\(sonuclar\[0\]\.agac\) !== norm\(yol\)/.test(govde)) hata.push('karar hedefe bağlı değil')
  if (!/r\.status === 2 \|\| !r\.stdout\) return \{ ok: false/.test(govde)) hata.push('ölçüm hatası kapalı değil')
  if (!/catch \{\s*return \{ ok: false/.test(govde)) hata.push('bozuk çıktı kapalı değil')
  const remove = k.indexOf("'worktree', 'remove'")
  const ilk = k.indexOf('const kapiK = kapiKarari(yol)')
  const ikinci = k.indexOf('const kapiK2 = kapiKarari(yol)')
  if (ilk < 0 || ikinci < 0) hata.push('kapı iki yerde sorulmuyor')
  else {
    if (!(ilk < k.indexOf('const baglantilar = tumBaglantilar(yol)'))) hata.push('ilk sorgu bağlantı kaldırmadan önce değil')
    if (!(ikinci < remove)) hata.push('ikinci sorgu worktree remove öncesi değil')
    if (!/if \(!kapiK\.ok\) \{ atla\(/.test(k)) hata.push('ilk sorgu reddi atlamıyor')
    if (!/if \(!kapiK2\.ok\) throw/.test(k)) hata.push('ikinci sorgu reddi silmeyi durdurmuyor')
  }
  return hata
}

describe('INV-ARAC-WT-KAPI-1 · worktree-temizle silme kapısının kararını okur', () => {
  it('gerçek kaynak tüm ölçütleri sağlar', () => {
    expect(olc(TEMIZLE)).toEqual([])
  })

  it('kapı yolu aracın kendi kopyasına göredir ve dosya vardır', () => {
    expect(TEMIZLE).toMatch(/path\.join\(__dirname, '\.\.', 'scripts', 'hijyen', 'agac-silme-kapisi\.cjs'\)/)
    expect(fs.existsSync(path.join(KOK, 'scripts/hijyen/agac-silme-kapisi.cjs'))).toBe(true)
  })

  describe('davranış: kapiKarari gövdesi sahte kapı çıktılarıyla koşar (kaynak okumak davranış yerine geçmez)', () => {
    const bas = TEMIZLE.indexOf('function kapiKarari(')
    const govde = TEMIZLE.slice(bas, TEMIZLE.indexOf('\nlet gecmis', bas))
    const YOL = path.resolve('C:/tmp/vh-ornek')
    const norm = (y: string) => path.resolve(String(y)).replace(/\\/g, '/').toLowerCase()
    type R = { status?: number | null; stdout?: string; error?: unknown }
    type K = { ok: boolean; sebep?: string }
    const calistir = (r: R): K =>
      new Function('spawnSync', 'process', 'KAPI', 'ana', 'norm', `${govde}; return kapiKarari`)(() => r, process, 'kapi.cjs', 'C:/ana', norm)(YOL) as K
    const json = (sonuclar: unknown) => JSON.stringify({ sonuclar })
    const sonuc = (karar: string, agac = YOL.replace(/\\/g, '/')) => ({ agac, karar, engeller: karar === 'SILINEBILIR' ? [] : ['K4: ilan yok'] })

    it('yalnız hedefle eşleşen TEK SILINEBILIR sonuç ok:true (çıkış 0 ve 1 fark etmez)', () => {
      expect(calistir({ status: 0, stdout: json([sonuc('SILINEBILIR')]) }).ok).toBe(true)
      expect(calistir({ status: 1, stdout: json([sonuc('SILINEBILIR')]) }).ok).toBe(true)
    })

    it('SILINEMEZ, çıkış 2, boş çıktı, zaman aşımı/hata, bozuk JSON, eksik/boş/çoklu sonuç, başka yol: hepsi ok:false', () => {
      const kapali: Array<[string, R]> = [
        ['SILINEMEZ', { status: 1, stdout: json([sonuc('SILINEMEZ')]) }],
        ['çıkış 2', { status: 2, stdout: json([sonuc('SILINEBILIR')]) }],
        ['boş stdout', { status: 1, stdout: '' }],
        ['zaman aşımı', { status: null, stdout: '', error: { code: 'ETIMEDOUT' } }],
        ['bozuk JSON', { status: 0, stdout: '{bozuk' }],
        ['sonuclar yok', { status: 0, stdout: '{}' }],
        ['sonuclar boş', { status: 0, stdout: json([]) }],
        ['iki sonuç (aynı adlı kopya)', { status: 0, stdout: json([sonuc('SILINEBILIR'), sonuc('SILINEBILIR', 'C:/baska/vh-ornek')]) }],
        ['başka yolun kararı', { status: 0, stdout: json([sonuc('SILINEBILIR', 'C:/baska/vh-ornek')]) }],
        ['karar alanı yok', { status: 0, stdout: json([{ agac: YOL.replace(/\\/g, '/') }]) }],
      ]
      for (const [ad, r] of kapali) expect(calistir(r).ok, ad).toBe(false)
    })

    it('SILINEMEZ sebebi engelleri taşır (atlama kaydında görünür)', () => {
      const k = calistir({ status: 1, stdout: json([sonuc('SILINEMEZ')]) })
      expect(k.sebep).toMatch(/SILINEMEZ.*K4: ilan yok/)
    })
  })

  const sabotajlar: Array<[string, (k: string) => string, RegExp]> = [
    ['kapı çağrısı silinirse', (k) => k.replace('const kapiK = kapiKarari(yol)', 'const kapiK = { ok: true }'), /iki yerde|bağlantı kaldırmadan/],
    ['yalnız SILINEBILIR yerine her karar kabul edilirse', (k) => k.replace("karar === 'SILINEBILIR'", "karar !== ''"), /SILINEBILIR kabul/],
    ['karar hedefe bağlanmazsa (ilk sonuç alınır)', (k) => k.replace('sonuclar.length !== 1 || norm(sonuclar[0].agac) !== norm(yol)', 'false'), /hedefe bağlı değil/],
    ['ölçüm hatası açık bırakılırsa', (k) => k.replace('r.status === 2 || !r.stdout', 'false'), /ölçüm hatası/],
    ['bozuk çıktı açık bırakılırsa', (k) => k.replace("return { ok: false, sebep: 'kapı çıktısı okunamadı' }", 'return { ok: true }'), /bozuk çıktı/],
    ['ikinci sorgu kaldırılırsa', (k) => k.replace('const kapiK2 = kapiKarari(yol)', 'const kapiK2 = { ok: true }'), /iki yerde|worktree remove/],
    ['ilk sorgu reddi atlamazsa', (k) => k.replace('if (!kapiK.ok) { atla(', 'if (false) { atla('), /reddi atlamıyor/],
  ]
  for (const [ad, boz, beklenen] of sabotajlar) {
    it(`sabotaj: ${ad} → ölçüt KIRMIZI`, () => {
      const bozuk = boz(TEMIZLE)
      expect(bozuk, 'sabotaj hedef metni bulamadı (araç değişmiş olabilir)').not.toBe(TEMIZLE)
      const hata = olc(bozuk)
      expect(hata.length, 'bozuk kaynakta ölçüt yeşil kaldı: test sahte yeşil').toBeGreaterThan(0)
      expect(hata.join(' | ')).toMatch(beklenen)
    })
  }
})
