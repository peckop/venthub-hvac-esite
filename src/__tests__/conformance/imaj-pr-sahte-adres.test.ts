// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-IMAJ-PR-SAHTE-ADRES-1 (ALT-361): imaj derlemeleri PR'da canlı veritabanına GİTMEZ. Yayın imajı ve yeni site imajı PR'da (`pull_request`)
 * sahte adresle derlenir, master/elle koşuda `vars.IMAJ_SUPABASE_*` ile canlı veriye karşı. Gerekçe: 22 Aralık'ta canlı veritabanı derleme yükünden
 * zaman aşımına düştü (saatte ~33 bin istek, PR'daki imaj derlemeleri master'dakilerin 2 katıydı). Sahte adresle `next build` yeni-site.yml ve ci.yml'de
 * zaten PR'da koşar (127.0.0.1:54321 / dummy.supabase.co), yani derleme/tip/Dockerfile hataları yine PR'da görünür.
 */
const oku = (yol: string) => fs.readFileSync(path.join(process.cwd(), yol), 'utf8').replace(/\r\n/g, '\n')

const DOSYALAR = [
  { yol: '.github/workflows/yayin-imaji.yml', sahteUrl: 'https://dummy.supabase.co' },
  { yol: '.github/workflows/yeni-site-imaj.yml', sahteUrl: 'http://127.0.0.1:54321' },
]

const urlSatiri = (sahte: string) =>
  `NEXT_PUBLIC_SUPABASE_URL=\${{ github.event_name == 'pull_request' && '${sahte}' || vars.IMAJ_SUPABASE_URL }}`
const anahtarSatiri = "NEXT_PUBLIC_SUPABASE_ANON_KEY=${{ github.event_name == 'pull_request' && 'ci-sahte-anon-anahtar' || vars.IMAJ_SUPABASE_ANON_KEY }}"

describe('INV-IMAJ-PR-SAHTE-ADRES-1', () => {
  it.each(DOSYALAR)('$yol: PR sahte adres ve anahtar, diğer olaylar canlı değişkenler', ({ yol, sahteUrl }) => {
    const yaml = oku(yol)
    expect(yaml).toContain(urlSatiri(sahteUrl))
    expect(yaml).toContain(anahtarSatiri)
  })

  it.each(DOSYALAR)('$yol sabotaj: sahte koşul kalkarsa ya da canlı değişken PR\'a sızarsa kırmızı', ({ yol, sahteUrl }) => {
    const yaml = oku(yol)
    expect(yaml.replace(urlSatiri(sahteUrl), 'NEXT_PUBLIC_SUPABASE_URL=${{ vars.IMAJ_SUPABASE_URL }}')).not.toContain(urlSatiri(sahteUrl))
    expect(yaml.replace(anahtarSatiri, 'NEXT_PUBLIC_SUPABASE_ANON_KEY=${{ vars.IMAJ_SUPABASE_ANON_KEY }}')).not.toContain(anahtarSatiri)
    expect(yaml.replace("github.event_name == 'pull_request' && '", "github.event_name == 'push' && '")).not.toContain(urlSatiri(sahteUrl))
  })

  it('sahte adresle derleme PR kapısında zaten koşuyor (hata görünürlüğü kaybolmaz)', () => {
    expect(oku('.github/workflows/yeni-site.yml')).toContain('NEXT_PUBLIC_SUPABASE_URL: http://127.0.0.1:54321')
    expect(oku('.github/workflows/ci.yml')).toContain('https://dummy.supabase.co')
  })
})
