import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-IC-NOT-SIZINTI-1 (STS-111, ALT-442): iade tutarı (`refund_amount`) ve yönetici notu (`admin_notes`) müşteriye ASLA gitmez.
 * Kolon izni bilerek kapalıdır (müşteri de `authenticated`; kendi iadesinin iç notunu okurdu); iki değer YALNIZ yönetici okuma işlevlerinden
 * (`admin_iade_listesi`, `admin_iade_detay`) ve yalnız panel iade okuma katmanından geçer. Bu kapı müşteri tarafı dizinlerde iç notun ve işlev
 * adlarının geçmediğini dosya taramasıyla ölçer: biri müşteri koduna `admin_notes` seçtirirse ya da işlevi çağırırsa test kırmızı olur.
 *
 * Tarama kuralı: test dosyaları taranmaz (olumsuz sınamalar adı anmak zorunda); kaynak dosyada yasak ad yalnız TAM YORUM SATIRINDA geçebilir
 * (`//`, `/*` ya da `*` ile başlayan satır). Aynı satırda kodla birlikte geçen ad, satır sonu yorumu bile olsa KIRMIZIDIR (muhafazakâr: dizge
 * içindeki `//` gerçek bir sızıntıyı yorum sanıp gizlemesin). Bekçi sahte dizinle de sınanır (pozitif ve negatif çapa).
 */
const YASAK = [/admin_notes/i, /admin_iade_/i]

const kok = path.dirname(fileURLToPath(import.meta.url))
const SITE = path.resolve(kok, '../..')

/** Müşteri tarafı dizinler (apps/site köküne göre). Panel ağacı ve lib/panel burada YOKTUR. */
const MUSTERI_DIZINLERI = [
  'app/[lang]/(vitrin)',
  'app/[lang]/(teklif-onay)',
  'components/hesap',
  'components/odeme',
  'components/sepet',
  'components/satis-talep',
  'components/teklif-onay',
  'lib/hesap',
  'lib/odeme',
  'lib/satis-talep',
  'lib/teklif',
] as const

const KAYNAK_UZANTISI = /\.(?:[cm]?[jt]sx?)$/

function dosyalariTopla(klasor: string): string[] {
  return readdirSync(klasor, { withFileTypes: true }).flatMap((girdi) => {
    const yol = path.join(klasor, girdi.name)
    return girdi.isDirectory() ? dosyalariTopla(yol) : [yol]
  })
}

/** Tam yorum satırı mı: boşluktan sonra `//`, `/*` ya da `*` ile başlar. */
const yorumSatiriMi = (satir: string): boolean => /^\s*(?:\/\/|\/\*|\*)/.test(satir)

/** Bir kaynak metindeki ihlalli satırlar (1 tabanlı no). CRLF ve LF aynı. */
function ihlalliSatirlar(metin: string): number[] {
  return metin
    .split(/\r?\n/)
    .flatMap((satir, i) => (!yorumSatiriMi(satir) && YASAK.some((d) => d.test(satir)) ? [i + 1] : []))
}

/** Dizin ağacını tarar: `{ taranan, ihlaller }`. Test dosyaları taranmaz. */
function dizinTara(klasor: string): { taranan: number; ihlaller: string[] } {
  const dosyalar = dosyalariTopla(klasor).filter((y) => KAYNAK_UZANTISI.test(y) && !/\.test\.[cm]?[jt]sx?$/.test(y))
  const ihlaller = dosyalar.flatMap((yol) => ihlalliSatirlar(readFileSync(yol, 'utf8')).map((no) => `${path.relative(klasor, yol).replaceAll('\\', '/')}:${no}`))
  return { taranan: dosyalar.length, ihlaller }
}

describe('INV-YENI-SITE-IC-NOT-SIZINTI-1: iade tutarı ve yönetici notu müşteri tarafına geçmez', () => {
  it.each(MUSTERI_DIZINLERI)('%s: admin_notes ve admin_iade_ geçmez, dizin boş değil', (goreli) => {
    const { taranan, ihlaller } = dizinTara(path.join(SITE, goreli))
    expect(taranan, `${goreli} taranan dosya`).toBeGreaterThan(0)
    expect(ihlaller).toEqual([])
  })

  it('pozitif çapa: bekçi gerçek panel iade okuma katmanında iki adı da görür (görmüyorsa tarama kördür)', () => {
    const metin = readFileSync(path.join(SITE, 'lib/panel/iadeler/okuma.ts'), 'utf8')
    const gorulen = metin.split(/\r?\n/).filter((s) => !yorumSatiriMi(s))
    expect(gorulen.some((s) => /admin_iade_/i.test(s))).toBe(true)
    expect(ihlalliSatirlar(metin).length).toBeGreaterThan(0)
  })

  describe('sabotaj: sahte dizinde bekçi kırmızı verir', () => {
    const gecici = mkdtempSync(path.join(tmpdir(), 'ic-not-sizinti-'))
    const yaz = (ad: string, icerik: string) => {
      const yol = path.join(gecici, ad)
      mkdirSync(path.dirname(yol), { recursive: true })
      writeFileSync(yol, icerik)
    }

    it('admin_notes seçen müşteri kodu yakalanır (alt dizin, tsx, CRLF)', () => {
      try {
        yaz('temiz/a.ts', "export const KOLON = 'id, status'\n")
        yaz('hesap/alt/derin/iade.tsx', "const q = supabase.from('venthub_returns').select('id, admin_notes')\r\nexport {}\r\n")
        const { taranan, ihlaller } = dizinTara(gecici)
        expect(taranan).toBe(2)
        expect(ihlaller).toEqual(['hesap/alt/derin/iade.tsx:1'])
      } finally {
        rmSync(gecici, { recursive: true, force: true })
      }
    })

    it('işlev adı, satır sonu yorumu ve dizge içi // ile gizlenen ad yakalanır; tam yorum satırı ve test dosyası serbest', () => {
      const ikinci = mkdtempSync(path.join(tmpdir(), 'ic-not-sizinti-'))
      try {
        const yazIkinci = (ad: string, icerik: string) => {
          const yol = path.join(ikinci, ad)
          mkdirSync(path.dirname(yol), { recursive: true })
          writeFileSync(yol, icerik)
        }
        yazIkinci('rpc.ts', "await supabase.rpc('admin_iade_listesi')\n")
        yazIkinci('gizli.ts', "const x = 'a//b'; const k = 'admin_notes'\n")
        yazIkinci('sonyorum.ts', "const k = 'admin_notes' // yorum\n")
        yazIkinci('serbest.ts', '// admin_notes burada yalnız anılır\n/*\n * admin_iade_listesi\n */\nexport const x = 1\n')
        yazIkinci('serbest.test.ts', "expect(x).not.toContain('admin_notes')\n")
        const { ihlaller } = dizinTara(ikinci)
        expect(ihlaller.sort()).toEqual(['gizli.ts:1', 'rpc.ts:1', 'sonyorum.ts:1'])
      } finally {
        rmSync(ikinci, { recursive: true, force: true })
      }
    })
  })
})
