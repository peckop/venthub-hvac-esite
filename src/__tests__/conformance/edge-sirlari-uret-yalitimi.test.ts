import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-EDGE-SIR-URET-1 · Edge sırlarını üreten iş akışı güvenli kalır (ALT-413).
 *
 * NİÇİN: iş akışı canlı Edge değişkenlerine YAZAR. Beş ayağı ölçülür: yalnız elle tetik + onay kilidi + master,
 * üretilen değer maskelenir ve basılmaz, var olan ad üzerine yazılmaz, `secrets list` çıktısı (özet değerleri taşır)
 * ekrana basılmaz, `permissions: contents: read` korunur (repo PUBLIC).
 */

const KOK = path.resolve(__dirname, '../../..')
const IS_AKISI = '.github/workflows/edge-sirlari-uret.yml'
const yml = fs.readFileSync(path.join(KOK, IS_AKISI), 'utf8').replace(/\r\n/g, '\n')

function tetikler(metin: string): string[] {
  const satirlar = metin.split('\n')
  const bas = satirlar.findIndex((s) => /^on:\s*$/.test(s))
  if (bas < 0) return []
  const out: string[] = []
  for (const s of satirlar.slice(bas + 1)) {
    if (/^\S/.test(s)) break
    const m = /^ {2}([a-z_]+):/.exec(s)
    if (m) out.push(m[1])
  }
  return out
}

describe('INV-EDGE-SIR-URET-1 · Edge sırları iş akışı', () => {
  it('yalnız elle tetiklenir; push/PR/zamanlama yok', () => {
    expect(tetikler(yml)).toEqual(['workflow_dispatch'])
  })

  it('onay kilidi birebir ve yalnız master; contents: read korunur', () => {
    expect(yml).toContain('"$ONAY" != "edge-sirlari-yaz"')
    expect(yml).toContain('"${GITHUB_REF_NAME}" != "master"')
    expect(yml).toMatch(/permissions:\n {2}contents: read\n/)
  })

  it('üretilen sır maskelenir ve hiçbir yere basılmaz', () => {
    expect(yml).toContain('openssl rand -hex 32')
    expect(yml).toMatch(/::add-mask::\$\{sir\}/)
    // Değeri taşıyan değişken yalnız maske ve env-dosyasına yazım satırlarında geçer.
    const sirGecen = yml.split('\n').filter((s) => /\$\{?sir\b/.test(s))
    for (const s of sirGecen) {
      expect(s).toMatch(/add-mask|printf '%s\\n'|printf 'SATIS_TALEP_HMAC_SIRRI=%s\\n'/)
      expect(s).not.toMatch(/\becho\b(?!.*add-mask)/)
    }
    expect(yml).not.toMatch(/set -x|set -o xtrace/)
    expect(yml).toContain('chmod 600')
    expect(yml).toContain("trap 'rm -f \"$dosya\"' EXIT")
  })

  it('var olan ad üzerine yazılmaz: yazmadan önce ad karşılaştırılır', () => {
    expect(yml).toContain('var_mi SATIS_TALEP_HMAC_SIRRI')
    expect(yml).toContain('var_mi DEFAULT_TENANT_ID')
    expect(yml).toContain('DOKUNULMADI')
    expect(yml).toContain('supabase secrets set --env-file "$dosya"')
  })

  it('secrets list çıktısı ekrana basılmaz: yalnız ad ayıklanır (özet değerleri taşır)', () => {
    const listeSatirlari = yml.split('\n').filter((s) => s.includes('supabase secrets list') && !s.trim().startsWith('#'))
    expect(listeSatirlari.length).toBeGreaterThan(0)
    for (const s of listeSatirlari) expect(s).toContain('| node -e')
  })

  it('kiracı uuid biçimi doğrulanır ve girdi yalnız env üzerinden kullanılır', () => {
    expect(yml).toContain("grep -Eq '^[0-9a-fA-F]{8}-")
    const girdiKullanan = yml.split('\n').filter((s) => s.includes('${{ inputs.tenant_id }}'))
    for (const s of girdiKullanan) expect(s).toMatch(/^\s+TENANT_ID: /)
  })
})
