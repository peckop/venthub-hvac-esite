// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { takipBaglantisiNormal } from '../../../supabase/functions/_shared/kargo_webhook_gecis'

/**
 * INV-ADMIN-KARGO-IZLEME-1 (ALT-396): yönetici kargo yazımı izleme bağlantısını webhook yoluyla (ALT-138) AYNI kuralla doğrular.
 *
 * Kural davranışı `takipBaglantisiNormal` testindedir (kargo-webhook-monoton.test.ts); bu dosya yönetici ucunun o kuralı KULLANDIĞINI
 * ve sırasını kilitler: geçersiz bağlantı yazılmaz, sessizce düşürülmez (400), yazılan ve bildirime giden değer normalleşmiş adrestir.
 * Uç `Deno.serve`/uzak içe aktarma kullandığı için kaynak üzerinden ölçülür (çalışma zamanı kanıtı: uç eğrisi cetvel curl protokolü).
 */

const KOK = path.resolve(__dirname, '../../..')
const UC = fs.readFileSync(path.join(KOK, 'supabase/functions/admin-update-shipping/index.ts'), 'utf8')

describe('INV-ADMIN-KARGO-IZLEME-1: yönetici kargo yazımı izleme adresini doğrular', () => {
  it('paylaşılan doğrulayıcıyı içe alır (webhook ile aynı kural, kopya yok)', () => {
    expect(UC).toMatch(/import \{ takipBaglantisiNormal \} from '\.\.\/_shared\/kargo_webhook_gecis\.ts'/)
  })

  it('geçersiz adres 400 invalid_tracking_url ile reddedilir ve bu, yazımdan (patchBody) ÖNCE gelir', () => {
    const ret = UC.indexOf("jsonHata(400, 'invalid_tracking_url'")
    const yazim = UC.indexOf('const patchBody')
    expect(ret).toBeGreaterThan(-1)
    expect(yazim).toBeGreaterThan(-1)
    expect(ret).toBeLessThan(yazim)
    expect(UC).toMatch(/if \(tracking_url && takipUrl === null\)/)
  })

  it('siparişe yazılan ve bildirim ucuna giden değer ham metin değil, normalleşmiş adrestir', () => {
    expect(UC).toMatch(/tracking_url: takipUrl,/)
    expect(UC).toMatch(/JSON\.stringify\(\{ order_id, carrier, tracking_number, tracking_url: takipUrl,/)
    // Ham değer yazım ya da bildirim gövdesine GİRMEZ.
    expect(UC).not.toMatch(/tracking_url: tracking_url/)
    expect(UC).not.toMatch(/tracking_url \?\? null/)
  })

  it('adres boşsa (isteğe bağlı alan) hata değil: takip numarası bağlantısız yazılır', () => {
    expect(UC).toMatch(/const takipUrl: string \| null = tracking_url \? takipBaglantisiNormal\(tracking_url\) : null/)
  })

  it('doğrulayıcı kuralı (uç bunu kullanır): geçersizler null, geçerli normalleşir', () => {
    for (const kotu of ['javascript:alert(1)', 'http://www.yurticikargo.com/x', 'https://u:p@www.yurticikargo.com/x', 'https://www.yurticikargo.com:8443/x', 'https://kotu.example/x']) {
      expect(takipBaglantisiNormal(kotu)).toBeNull()
    }
    expect(takipBaglantisiNormal('  HTTPS://WWW.Yurticikargo.COM/x?code=1  ')).toBe('https://www.yurticikargo.com/x?code=1')
  })

  it('SABOTAJ (negatif çapa): doğrulama sökülmüş kopya bu kapıdan GEÇMEZ', () => {
    const sokulmus = UC.replace(/const takipUrl: string \| null = [^\n]+\n/, 'const takipUrl: string | null = tracking_url ?? null\n')
    expect(sokulmus).not.toBe(UC)
    expect(sokulmus).not.toMatch(/takipBaglantisiNormal\(tracking_url\)/)
  })
})
