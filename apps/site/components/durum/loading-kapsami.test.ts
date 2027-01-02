// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-LOADING-1 (ALT-370, DR-11..13; CLAUDE.md kural 5): `loading.tsx` bir segmentin sayfasını Suspense'e sarar. Statik ya da ISR
 * sayfada bu, sunucu HTML'inin gövdesini gizli bir akış bloğuna iter (ölçüm emsali: kural 5'in hrv/hava-perdesi vakası, URN-25). Bu yüzden
 * `loading.tsx` YALNIZ dinamik, oturumlu segmentlerde bulunur ve bu liste kapıdır: yeni bir `loading.tsx` ancak aşağıdaki listeye, dinamik
 * olduğunu gösteren kanıtıyla eklenir. Statik vitrin segmentlerinde (`[bolum]`, `teklif-iste`, `yasal`, ana sayfa, `[lang]` kökü) yasaktır.
 * Dinamik sayılan ama listede olmayan `arama` bilerek dışarıdadır: sonuç sayfasının sunucu HTML'i (kelime sayımı) ölçülür, akış bloğu istemiyoruz.
 */
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../app')

/** `loading.tsx` bulunabilen segmentler (app köküne göre) ve o segmentin DİNAMİK olduğunu kanıtlayan dosya + dize. */
const IZINLI: Record<string, { dosya: string; kanit: string }> = {
  // `hesap` BİLEREK yok (ALT-375, 23 Aralık): hesap `loading.tsx` ile akarken 6 kartlık iskelet (alt bilgi y≈790) sayfa gelince yerini
  // kısa içeriğe bırakıyor, alt bilgi 790 → 421'e çıkıyordu (375 px'te CLS 0,162, canlıda ölçüldü). Sayfa `force-dynamic` ve veri okuması
  // kısa: iskelet yerine kabuk ve içerik birlikte gelir. Yeni bir `loading.tsx` ancak içeriğin yüksekliğini bozmayacağı ölçülerek eklenir.
  '[lang]/(panel)/panel': { dosya: 'layout.tsx', kanit: "export const dynamic = 'force-dynamic'" },
}

function loadingDizinleri(kok: string, goreli = ''): string[] {
  const bulunan: string[] = []
  for (const girdi of readdirSync(path.join(kok, goreli), { withFileTypes: true })) {
    if (girdi.isDirectory()) bulunan.push(...loadingDizinleri(kok, goreli === '' ? girdi.name : `${goreli}/${girdi.name}`))
    else if (/^loading\.(?:tsx|ts|jsx|js)$/.test(girdi.name)) bulunan.push(goreli)
  }
  return bulunan
}

describe('INV-YENI-SITE-LOADING-1: loading.tsx yalnız dinamik segmentlerde', () => {
  it('app içindeki her loading dosyası izinli listededir (statik vitrin ve [lang] kökünde yok)', () => {
    const bulunan = loadingDizinleri(APP).sort()
    expect(bulunan).toEqual(Object.keys(IZINLI).sort())
    expect(bulunan).not.toContain('')
    expect(bulunan).not.toContain('[lang]')
    expect(bulunan).not.toContain('[lang]/(vitrin)')
  })

  it.each(Object.entries(IZINLI))('%s dinamik olduğunu kanıtlar ve statik üretim işaretleri taşımaz', (dizin, { dosya, kanit }) => {
    const kaynak = readFileSync(path.join(APP, dizin, dosya), 'utf8')
    expect(kaynak).toContain(kanit)
    for (const ad of ['page.tsx', 'layout.tsx']) {
      const yol = path.join(APP, dizin, ad)
      if (!existsSync(yol)) continue
      const metin = readFileSync(yol, 'utf8')
      expect(metin, `${dizin}/${ad}`).not.toMatch(/export\s+(?:const|async\s+function|function)\s+(?:revalidate|generateStaticParams)\b/)
    }
  })
})
