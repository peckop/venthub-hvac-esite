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
    expect(yml).toContain('"${GITHUB_REF}" != "refs/heads/master"')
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
    expect(yml).not.toMatch(/set\s+-[A-Za-z]*x|set -o xtrace/)
    expect(yml).not.toContain('actions/checkout') // depo dosyası kullanılmaz; gereksiz kimlik bilgisi yüzeyi
    expect(yml).toContain('--output json') // kısa -o bayrağı bu CLI sürümünde ölçülemedi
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

  it('kiracı uuid biçimi bash regex ile TÜM dizide doğrulanır (gömülü satır sonu env-dosyasına değişken sokamaz) ve yazım adımında tekrarlanır', () => {
    expect(yml).not.toMatch(/grep -Eq '\^\[0-9a-fA-F\]/)
    expect(yml.match(/\[\[ "\$\{TENANT_ID\}" =~ \$uuid_re \]\]/g)?.length).toBeGreaterThanOrEqual(2)
    const girdiKullanan = yml.split('\n').filter((s) => s.includes('${{ inputs.tenant_id }}'))
    for (const s of girdiKullanan) expect(s).toMatch(/^\s+TENANT_ID: /)
    // Gerçek bash: tek satırlık geçerli uuid geçer; ikinci satıra değişken gömülmüş değer REDDEDİLİR.
    const re = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    const gecerli = '123e4567-e89b-12d3-a456-426614174000'
    expect(re.test(gecerli)).toBe(true)
    expect(re.test(`${gecerli}\nEVIL=1`)).toBe(false)
  })

  it('"ad var mı" denetimi borusuz saf bash eşleşmesidir (grep -q + pipefail erken kapanışta "yok" sanılıp üzerine yazılırdı) ve boş liste yazımı durdurur', () => {
    const kod = yml.split('\n').filter((s) => !s.trim().startsWith('#')).join('\n')
    expect(kod).not.toMatch(/\|\s*grep -[A-Za-z]*q/)
    expect(yml).toContain(`var_mi() { [[ $'\\n'"$mevcut"$'\\n' == *$'\\n'"$1"$'\\n'* ]]; }`)
    expect(yml).toContain('if [ -z "$mevcut" ]; then')
  })
})
