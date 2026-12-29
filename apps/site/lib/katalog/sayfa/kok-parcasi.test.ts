// @vitest-environment node
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { kokParcasiBilinirMi } from './tablo-kaydi'

/**
 * INV-YENI-SITE-404-KOK-1 (ALT-375): proxy `/<dil>/<ad>` adresinde ilk parça bilinmiyorsa sayfa çizilmeden 404 verir. Gerçek bir kök klasör
 * (`app/[lang]/(vitrin)/<ad>`, `(panel)/<ad>`) bu bilgide eksik kalırsa canlı sayfa yanlışlıkla 404 olurdu: bu test klasörleri tek tek tarar.
 */
const UYGULAMA = join(__dirname, '../../../app/[lang]')

function sabitKokKlasorleri(): string[] {
  const adlar: string[] = []
  for (const grup of ['(vitrin)', '(panel)', '(panel-olcum)', '(hesap-olcum)', '(teklif-onay)']) {
    const dizin = join(UYGULAMA, grup)
    if (!existsSync(dizin)) continue
    for (const kayit of readdirSync(dizin, { withFileTypes: true })) {
      if (!kayit.isDirectory() || /^[[_(]/.test(kayit.name)) continue
      adlar.push(kayit.name)
    }
  }
  return adlar
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('kokParcasiBilinirMi', () => {
  it('uygulamadaki her sabit kök klasörün adı (TR) bilinir', () => {
    expect(existsSync(UYGULAMA)).toBe(true)
    const klasorler = sabitKokKlasorleri()
    expect(klasorler.length).toBeGreaterThan(5)
    for (const ad of klasorler) expect(kokParcasiBilinirMi('tr', ad), ad).toBe(true)
  })

  it('ölçüm kökleri (panel-olcum, hesap-olcum) yalnız üretim dışında bilinir; üretimde kapalıdır (STS-58)', async () => {
    expect(kokParcasiBilinirMi('tr', 'hesap-olcum')).toBe(true)
    expect(kokParcasiBilinirMi('en', 'hesap-olcum')).toBe(true)
    vi.stubEnv('NODE_ENV', 'production')
    vi.resetModules()
    const uretim = await import('./tablo-kaydi')
    for (const dil of ['tr', 'en'] as const) {
      expect(uretim.kokParcasiBilinirMi(dil, 'hesap-olcum'), `${dil} hesap-olcum`).toBe(false)
      expect(uretim.kokParcasiBilinirMi(dil, 'panel-olcum'), `${dil} panel-olcum`).toBe(false)
    }
    // Gerçek panel kökü üretimde de bilinir (yalnız ölçüm kökleri kapanır).
    expect(uretim.kokParcasiBilinirMi('tr', 'panel')).toBe(true)
  })

  it('başka dilin adı ve rastgele ad bilinmez; prototip adları da', () => {
    for (const ad of ['rastgele', 'products', '__proto__', 'constructor', '']) expect(kokParcasiBilinirMi('tr', ad), ad).toBe(false)
    expect(kokParcasiBilinirMi('en', 'urunler')).toBe(false)
    expect(kokParcasiBilinirMi('en', 'products')).toBe(true)
  })
})
