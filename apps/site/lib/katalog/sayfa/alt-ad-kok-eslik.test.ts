// @vitest-environment node
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ALT_ADI_ACIK_KOKLER, altAdiBilinirMi, kokParcasiBilinirMi } from './tablo-kaydi'

/**
 * INV-YENI-SITE-404-ALTAD-1 (ALT-467): proxy `/<dil>/<bilinen kök>/<ad>` adresinde alt ad rota tablosunda yoksa sayfa çizilmeden 404 verir
 * (aksi halde her rastgele ad ISR önbelleğine kalıcı 404 kaydı bırakırdı). Gerçek bir alt sayfa tabloda eksik kalırsa canlı sayfa yanlışlıkla
 * 404 olurdu: bu test rota klasörleriyle tabloyu birebir ölçer. Yeni sayfa klasörü tabloya eklenmezse ya da parametreli klasör
 * `ALT_ADI_ACIK_KOKLER`e eklenmezse kırmızı verir; elle liste yok.
 */
const UYGULAMA = join(__dirname, '../../../app/[lang]')
const GRUPLAR = ['(vitrin)', '(teklif-onay)']

function sayfaVarMi(dizin: string): boolean {
  if (existsSync(join(dizin, 'page.tsx'))) return true
  return readdirSync(dizin, { withFileTypes: true }).some((k) => k.isDirectory() && !k.name.startsWith('_') && sayfaVarMi(join(dizin, k.name)))
}

/** Kök klasör adı -> altındaki doğrudan alt klasörler (sayfa içerenler). */
function koklerVeAltlar(): Map<string, string[]> {
  const sonuc = new Map<string, string[]>()
  for (const grup of GRUPLAR) {
    const dizin = join(UYGULAMA, grup)
    if (!existsSync(dizin)) continue
    for (const kok of readdirSync(dizin, { withFileTypes: true })) {
      if (!kok.isDirectory() || /^[[_(]/.test(kok.name)) continue
      const kokDizin = join(dizin, kok.name)
      const altlar = readdirSync(kokDizin, { withFileTypes: true })
        .filter((a) => a.isDirectory() && !a.name.startsWith('_') && sayfaVarMi(join(kokDizin, a.name)))
        .map((a) => a.name)
      sonuc.set(kok.name, [...(sonuc.get(kok.name) ?? []), ...altlar])
    }
  }
  return sonuc
}

describe('altAdiBilinirMi (klasör ↔ tablo eşliği)', () => {
  it('her kök klasörün sabit alt sayfası tabloda vardır; parametreli alt sayfa taşıyan kök açık listededir', () => {
    const kokler = koklerVeAltlar()
    expect(kokler.size).toBeGreaterThan(5)
    for (const [kok, altlar] of kokler) {
      if (ALT_ADI_ACIK_KOKLER.has(kok)) continue
      // teklif-iste/[alt]: sayfa alt adı geçerli adlara karşı doğrular (dile uymazsa 404); geçerli adlar tabloda (tesekkurler / thank-you).
      if (kok === 'teklif-iste') continue
      // hesapla/[arac] (TSR-331): sayfa yol parçasını araç kaydına çözer, bilinmeyen parça 404 verir; geçerli parçalar tabloda (/tr/hesapla/oda-icin-fan, /en/calculate/room-fan) ve aşağıda ölçülür.
      if (kok === 'hesapla') continue
      for (const alt of altlar) {
        expect(alt.startsWith('['), `${kok}/${alt}: parametreli alt klasör ALT_ADI_ACIK_KOKLER'e eklenmeli`).toBe(false)
        expect(altAdiBilinirMi('tr', kok, alt), `${kok}/${alt}: sayfa var ama rota tablosunda yok`).toBe(true)
      }
    }
  })

  it('tersi: sayfası olmayan alt ad (yasal/yok, hesap/yok) bilinmez; açık kökte her ad bilinir', () => {
    expect(altAdiBilinirMi('tr', 'hesapla', 'yok')).toBe(false)
    expect(altAdiBilinirMi('tr', 'hesapla', 'otopark')).toBe(false) // kapalı araç (TSR-332 yayına girene dek): adres yok
    expect(altAdiBilinirMi('en', 'calculate', 'car-park')).toBe(false)
    for (const [kok, ad] of [['yasal', 'yok'], ['hesap', 'yok'], ['sepet', 'yok'], ['odeme', 'yok'], ['auth', 'yok'], ['arama', 'yok']] as const) {
      expect(kokParcasiBilinirMi('tr', kok), kok).toBe(true)
      expect(altAdiBilinirMi('tr', kok, ad), `${kok}/${ad}`).toBe(false)
    }
    expect(altAdiBilinirMi('tr', 'teklif', 'herhangi')).toBe(true)
    expect(altAdiBilinirMi('tr', 'panel', 'herhangi')).toBe(true)
    // İngilizce dış adlar aynı kayıtlardan türetilir (açık kök dile göre).
    for (const kok of ['quote', 'panel']) expect(altAdiBilinirMi('en', kok, 'herhangi'), `en/${kok}`).toBe(true)
  })

  it('gerçek adresler iki dilde bilinir', () => {
    for (const [dil, kok, ad] of [['tr', 'yasal', 'kvkk'], ['en', 'legal', 'cookies'], ['tr', 'auth', 'login'], ['tr', 'sepet', 'vazgec'], ['tr', 'odeme', 'sonuc'], ['tr', 'hesapla', 'oda-icin-fan'], ['en', 'calculate', 'room-fan'], ['en', 'calculate', 'air-curtain']] as const) {
      expect(altAdiBilinirMi(dil, kok, ad), `${dil}/${kok}/${ad}`).toBe(true)
    }
  })
})
