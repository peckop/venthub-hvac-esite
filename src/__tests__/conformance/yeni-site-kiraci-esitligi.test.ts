/**
 * INV-YENI-SITE-KIRACI-1 (ALT-261, EDG-9): yeni sitenin tazeleme ucu `site_settings` olayında (tenant_id yok) vitrin
 * kiracısını sabitten alır. Bu sabit eski sitenin DEFAULT_TENANT_ID'siyle aynı olmalı; ayrışırsa satış kipi
 * değişimi yanlış kiracının etiketini tazeler ve vitrin sessizce bayatlar.
 *
 * NİÇİN KÖKTE: apps/site kökü içe aktaramaz (ayrı uygulama); kök test iki dosyayı metin olarak okur. Eski site
 * silindiğinde (Dalga 6) bu test de A sınıfıdır ve onunla gider; o zamana kadar yeni site tek kiracı sabitine
 * bağlanmış olmalıdır (Dalga 1 işi).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const UUID = /'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'/

function sabitOku(goreliYol: string, ad: string): string {
  const metin = readFileSync(path.join(KOK, goreliYol), 'utf8')
  const satir = metin.split(/\r?\n/).find((s) => s.includes(`export const ${ad}`))
  expect(satir, `${goreliYol} içinde ${ad} bulunamadı`).toBeDefined()
  const eslesme = UUID.exec(satir ?? '')
  expect(eslesme, `${ad} bir UUID dizgesi değil`).not.toBeNull()
  return eslesme?.[1] ?? ''
}

describe('INV-YENI-SITE-KIRACI-1: yeni site vitrin kiracısı = eski site varsayılan kiracısı', () => {
  it('iki sabit aynı UUID', () => {
    const eski = sabitOku('src/utils/tenantConstants.ts', 'DEFAULT_TENANT_ID')
    const yeni = sabitOku('apps/site/lib/tazeleme/kiraci.ts', 'VITRIN_KIRACI_ID')
    expect(yeni).toBe(eski)
  })
})
