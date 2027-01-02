import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/** INV-KANCA-PROTOTIP-1 (ARC-404): yeni site/ERP/VRP konusunda Recep'e bağlanan kart "PROTOTİP:" satırı olmadan açılmaz. */
const KANCA = path.resolve(__dirname, '../../../.claude/hooks/kart-prototip-kapisi.cjs')
const { karar, satirVar, kapsamda } = createRequire(import.meta.url)(KANCA) as {
  karar: (g: unknown) => string | null
  satirVar: (a: string) => boolean
  kapsamda: (e: unknown) => boolean
}

const KART = { action: 'add_task', title: 'URN-9 · adres sorusu', labels: ['defter:yeni-site-gecis', 'recep-bekliyor'] }

describe('INV-KANCA-PROTOTIP-1 · prototip satırı', () => {
  it('kapsamdaki kart satırsız reddedilir', () => {
    expect(karar({ ...KART, description: 'Ad: soru' })).toContain('PROTOTİP')
    expect(karar({ ...KART, description: undefined })).not.toBeNull()
    for (const konu of ['erp', 'vrp', 'yeni-site'])expect(karar({ ...KART, labels: [konu, 'karar-bekliyor'], description: 'x' })).not.toBeNull()
  })

  it('geçerli satır biçimleri açılır: dosya:satır, "yok — aranan: yer", büyük/küçük harf, ayraç sonrası', () => {
    for (const d of [
      'PROTOTİP: C:/tmp/ops653/site/adres.html:12',
      'Ad: x\nPROTOTIP: yok — aranan: IS-TAKIP ve site klasörü',
      'prototip: yok - aranan: IS-TAKIP',
      'Ne: x · PROTOTİP: a.html:3',
      '**PROTOTİP:** a.html:3',
    ]) {
      expect(satirVar(d), d).toBe(true)
      expect(karar({ ...KART, description: d }), d).toBeNull()
    }
  })

  it('geçersiz satır: boş değer, "yok" aranan olmadan, satır içinde geçen kelime', () => {
    for (const d of ['PROTOTİP:', 'PROTOTİP: ', 'PROTOTİP: yok', 'PROTOTİP: yok — aranan:', 'prototipe baktım, PROTOTİP', 'Bu prototip: sonra bakılır']) {
      expect(satirVar(d), d).toBe(false)
    }
  })

  it('SABOTAJ kolları: etiketsiz, tek etiket, başka eylem, bozuk girdi → izin', () => {
    expect(karar({ ...KART, labels: ['recep-bekliyor'], description: 'x' })).toBeNull()
    expect(karar({ ...KART, labels: ['erp'], description: 'x' })).toBeNull()
    expect(karar({ ...KART, labels: ['defter:yeni-site-gecis'], description: 'x' })).toBeNull()
    expect(karar({ ...KART, action: 'update_task', description: 'x' })).toBeNull()
    expect(karar(null)).toBeNull()
    expect(kapsamda('erp')).toBe(false)
    expect(kapsamda(['ERP', 'Karar-Bekliyor'])).toBe(true)
  })

  it('kanca süreci: reddi deny olarak basar; vana ve başka araç sessiz; bozuk girdi fail-open', () => {
    const girdi = (o: unknown) => JSON.stringify({ tool_name: 'mcp__wrongstack-kanban__kanban_manage', tool_input: o })
    const kos = (input: string, env: Record<string, string> = {}) => spawnSync('node', [KANCA], { input, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 20_000 })
    const ret = kos(girdi({ ...KART, description: 'x' }))
    expect(ret.status).toBe(0)
    expect(ret.stdout).toContain('"permissionDecision":"deny"')
    expect(kos(girdi({ ...KART, description: 'x' }), { VENTHUB_PROTOTIP_KAPISI_KAPAT: '1' }).stdout).toBe('')
    expect(kos(girdi({ ...KART, description: 'PROTOTİP: a.html:1' })).stdout).toBe('')
    expect(kos(JSON.stringify({ tool_name: 'Bash', tool_input: { ...KART } })).stdout).toBe('')
    const bozuk = kos('{bozuk')
    expect(bozuk.status).toBe(0)
    expect(bozuk.stdout).toBe('')
  })
})
