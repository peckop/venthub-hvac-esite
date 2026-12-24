import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-PR-SARTNAME-1 — ARC-424 / OPS-786: yeni site sayfa kodu şartnamesiz birleşmez.
 *
 * Kapı: `scripts/board/pr-sartname-kapisi.cjs` (saf mantık) + `ci.yml` adımı "PR şartname kapısı (OPS-786)".
 * Kural: apps/site vitrin rotaları (app/[lang]/(vitrin)) ya da lib/katalog/sayfa altında ÜRETİM kodu değişen PR'ın gövdesinde
 * `Şartname: <ÖN EK>-<sayı>` yoksa kırmızı; yalnız test/belge değişen PR muaf; liste okunamazsa kırmızı (ölçülemedi yeşil değildir).
 * Bu dosya hem mantığı (iyi + kötü fikstür + sabotaj) hem ci.yml bağlantısını (yalnız PR, gövde yalnız env) korur.
 */
const KOK = path.resolve(__dirname, '../../..')
const BETIK = path.join(KOK, 'scripts', 'board', 'pr-sartname-kapisi.cjs')
const CI_YOLU = path.join(KOK, '.github/workflows/ci.yml')
const ADIM_ADI = 'PR şartname kapısı (OPS-786)'

type Sonuc = { gecti: boolean; tur: string; sebep: string; kartlar: string[] }
type Kapi = {
  degerlendir: (g: { govde: string; dosyalar: string[] | null }) => Sonuc
  sartnameKartlari: (govde: string) => string[]
  kapsamdaMi: (yol: string) => boolean
  testVeyaBelgeMi: (yol: string) => boolean
  degisenDosyalar: (calistir: (...a: unknown[]) => string) => string[] | null
}
const kapi = createRequire(import.meta.url)(BETIK) as Kapi

const VITRIN = 'apps/site/app/[lang]/(vitrin)/[bolum]/[slug]/page.tsx'
const SAYFA_LIB = 'apps/site/lib/katalog/sayfa/anasayfa-bant.ts'

describe('INV-PR-SARTNAME-1 — mantık', () => {
  it('kapsamdaki üretim kodu + şartname satırı: geçer', () => {
    const s = kapi.degerlendir({ govde: 'Özet\n\nŞartname: TSR-149, satırlar: 1-40\nKanban: URN-1', dosyalar: [VITRIN] })
    expect(s).toMatchObject({ gecti: true, tur: 'sartname', kartlar: ['TSR-149'] })
  })

  it('kapsamdaki üretim kodu + şartname satırı YOK: kırmızı (iki kapsam yolu da)', () => {
    for (const d of [VITRIN, SAYFA_LIB]) {
      const s = kapi.degerlendir({ govde: 'Kanban: URN-1\nBir şeyler yaptım', dosyalar: [d] })
      expect(s).toMatchObject({ gecti: false, tur: 'sartname-yok' })
    }
  })

  it('panel (ERP) ekranları da kapsamda: üretim kodu şartnamesiz kırmızı, şartnameli geçer, test/belge muaf, önek tuzağı kapsam dışı', () => {
    const PANEL = 'apps/site/app/[lang]/(panel)/hesap/page.tsx'
    expect(kapi.degerlendir({ govde: 'Kanban: ERP-1', dosyalar: [PANEL] })).toMatchObject({ gecti: false, tur: 'sartname-yok' })
    expect(kapi.degerlendir({ govde: 'Şartname: ERP-9', dosyalar: [PANEL] })).toMatchObject({ gecti: true, tur: 'sartname' })
    expect(kapi.degerlendir({ govde: '', dosyalar: ['apps/site/app/[lang]/(panel)/hesap/page.test.tsx', 'apps/site/app/[lang]/(panel)/README.md'] }).gecti).toBe(true)
    expect(kapi.kapsamdaMi('apps/site/app/[lang]/(panelx)/a.tsx')).toBe(false)
  })

  it('kabuk ve teklif yolları kapsamda: şartnamesiz kırmızı, "Şartname: TSR-198" geçer, test muaf, önek tuzağı kapsam dışı', () => {
    for (const d of ['apps/site/components/kabuk/UstBant.tsx', 'apps/site/lib/teklif/sepet.ts']) {
      expect(kapi.degerlendir({ govde: 'Kanban: STS-51', dosyalar: [d] }), d).toMatchObject({ gecti: false, tur: 'sartname-yok' })
      expect(kapi.degerlendir({ govde: 'Şartname: TSR-198', dosyalar: [d] }), d).toMatchObject({ gecti: true, tur: 'sartname', kartlar: ['TSR-198'] })
    }
    expect(kapi.degerlendir({ govde: '', dosyalar: ['apps/site/components/kabuk/UstBant.test.tsx', 'apps/site/lib/teklif/a.md'] }).gecti).toBe(true)
    for (const d of ['apps/site/components/kabuk-x/a.tsx', 'apps/site/lib/teklifler/a.ts', 'apps/site/components/ds/a.tsx']) expect(kapi.kapsamdaMi(d), d).toBe(false)
  })

  it('"Şartname: yok", kart numarası olmayan ya da küçük harfli numara geçmez', () => {
    for (const govde of ['Şartname: yok', 'Şartname: sonra yazılacak', 'Şartname: tsr-149', 'Şartname:', 'şartnamesi var: TSR-149']) {
      expect(kapi.degerlendir({ govde, dosyalar: [VITRIN] }).gecti, govde).toBe(false)
    }
  })

  it('kod çiti ve HTML yorumu içindeki satır sayılmaz (PR şablonu örneği kapıyı geçirmesin)', () => {
    expect(kapi.degerlendir({ govde: '```\nŞartname: TSR-149\n```', dosyalar: [VITRIN] }).gecti).toBe(false)
    expect(kapi.degerlendir({ govde: '<!-- Şartname: TSR-149 -->', dosyalar: [VITRIN] }).gecti).toBe(false)
  })

  it('ASCII yazım ve birden çok kart kabul', () => {
    expect(kapi.sartnameKartlari('Sartname: TSR-149, URN-251')).toEqual(['TSR-149', 'URN-251'])
    expect(kapi.degerlendir({ govde: 'Şartname: TSR-149', dosyalar: [VITRIN] }).gecti).toBe(true)
  })

  it('MUAFİYET: kapsamda yalnız test ve belge değiştiyse şartname aranmaz', () => {
    const dosyalar = [
      'apps/site/lib/katalog/sayfa/kaynak-bekcisi.test.ts',
      'apps/site/lib/katalog/sayfa/anasayfa-sayfa.test.tsx',
      'apps/site/app/[lang]/(vitrin)/__tests__/x.test.ts',
      'apps/site/app/[lang]/(vitrin)/README.md',
      'apps/site/lib/katalog/sayfa/__snapshots__/a.snap',
    ]
    expect(kapi.degerlendir({ govde: '', dosyalar })).toMatchObject({ gecti: true, tur: 'muaf-test-belge' })
  })

  it('üretim yardımcısı test/snapshot klasöründe olsa da muaf değil (denetçi bulgusu 2)', () => {
    for (const d of ['apps/site/app/[lang]/(vitrin)/urun/__tests__/veri.ts', 'apps/site/app/[lang]/(vitrin)/__snapshots__/x.ts', 'apps/site/lib/katalog/sayfa/yardimci.test.helper.ts', 'apps/site/lib/katalog/sayfa/a.mdx']) {
      expect(kapi.degerlendir({ govde: '', dosyalar: [d] }).gecti, d).toBe(false)
    }
    expect(kapi.degerlendir({ govde: '', dosyalar: ['apps/site/lib/katalog/sayfa/__snapshots__/a.test.ts.snap'] }).gecti).toBe(true)
  })

  it('test ile ÜRETİM birlikte: üretim sayılır, şartname şart (test muafiyeti üretimi gizleyemez)', () => {
    const s = kapi.degerlendir({ govde: '', dosyalar: ['apps/site/lib/katalog/sayfa/a.test.ts', SAYFA_LIB] })
    expect(s).toMatchObject({ gecti: false, tur: 'sartname-yok' })
  })

  it('kapsam dışı dosyalar kapıyı ilgilendirmez; önek tuzakları kapsama girmez', () => {
    const disi = ['src/lib/a.ts', 'docs/a.md', 'apps/site/components/ds/button/Button.tsx', 'apps/site/lib/katalog/sayfa-x/a.ts', 'apps/site/app/[lang]/(yonetim)/a.tsx', 'apps/site/app/[lang]/(vitrin)x/a.tsx']
    expect(kapi.degerlendir({ govde: '', dosyalar: disi })).toMatchObject({ gecti: true, tur: 'kapsam-disi' })
    expect(kapi.kapsamdaMi('apps/site/lib/katalog/sayfa/')).toBe(false)
    expect(kapi.kapsamdaMi('apps\\site\\lib\\katalog\\sayfa\\a.ts')).toBe(true)
  })

  it('FAIL-CLOSED: dosya listesi okunamazsa (null) kırmızı ve ölçülemedi; git hata verirse de', () => {
    expect(kapi.degerlendir({ govde: 'Şartname: TSR-149', dosyalar: null })).toMatchObject({ gecti: false, tur: 'olculemedi' })
    expect(
      kapi.degisenDosyalar(() => {
        throw new Error('git yok')
      }),
    ).toBeNull()
    expect(kapi.degisenDosyalar(() => `${VITRIN}\0docs/a.md\0`)).toEqual([VITRIN, 'docs/a.md'])
  })
})

function baglantiIhlalleri(ciMetni: string): string[] {
  const ihlal: string[] = []
  const satirlar = ciMetni.replace(/\r\n/g, '\n').split('\n')
  const bas = satirlar.findIndex((s) => /^\s+- name:/.test(s) && s.includes(ADIM_ADI))
  if (bas < 0) return ['adım ci.yml içinde yok']
  const sonraki = satirlar.findIndex((s, i) => i > bas && /^\s+- name:/.test(s))
  const blok = satirlar.slice(bas, sonraki < 0 ? undefined : sonraki).filter((s) => !/^\s*#/.test(s))
  if (!blok.some((s) => /^\s+if:\s*github\.event_name == 'pull_request'\s*$/.test(s))) ihlal.push('pull_request koşulu yok')
  if (!blok.some((s) => s.includes('run: node scripts/board/pr-sartname-kapisi.cjs'))) ihlal.push('betik koşmuyor')
  if (blok.some((s) => /continue-on-error/.test(s))) ihlal.push('continue-on-error var')
  if (!blok.some((s) => /^\s+PR_GOVDE:\s*\$\{\{\s*github\.event\.pull_request\.body\s*\}\}\s*$/.test(s))) ihlal.push('gövde env altında değil')
  if (blok.some((s) => /^\s+run:.*\$\{\{/.test(s))) ihlal.push('gövde run satırına gömülü (enjeksiyon)')
  const kurulum = satirlar.findIndex((s) => /^\s+- name: Install dependencies/.test(s))
  if (kurulum >= 0 && bas > kurulum) ihlal.push('kurulumdan SONRA')
  return ihlal
}

describe('INV-PR-SARTNAME-1 — ci.yml bağlantısı', () => {
  const ci = readFileSync(CI_YOLU, 'utf8').replace(/\r\n/g, '\n')

  it('betik depoda var (iş akışı betikten önce girerse her PR kırmızı verir)', () => {
    expect(existsSync(BETIK)).toBe(true)
  })

  it('bugünkü ci.yml bağlantı kurallarına uyuyor', () => {
    expect(baglantiIhlalleri(ci)).toEqual([])
  })

  it('sabotaj 1: pull_request koşulu silinirse yakalanır', () => {
    const bozuk = ci.replace(/(- name: PR şartname kapısı \(OPS-786\)\n)\s+if: github\.event_name == 'pull_request'\n/, '$1')
    expect(bozuk).not.toBe(ci)
    expect(baglantiIhlalleri(bozuk).join('|')).toContain('pull_request koşulu yok')
  })

  it('sabotaj 2: gövde run satırına gömülürse yakalanır', () => {
    const bozuk = ci.replace('run: node scripts/board/pr-sartname-kapisi.cjs', 'run: echo "${{ github.event.pull_request.body }}" && node scripts/board/pr-sartname-kapisi.cjs')
    expect(bozuk).not.toBe(ci)
    expect(baglantiIhlalleri(bozuk).join('|')).toContain('enjeksiyon')
  })

  it('sabotaj 3: adım silinirse ve continue-on-error eklenirse yakalanır', () => {
    expect(baglantiIhlalleri(ci.replace('- name: PR şartname kapısı (OPS-786)', '- name: başka')).join('|')).toContain('yok')
    const bozuk = ci.replace('run: node scripts/board/pr-sartname-kapisi.cjs', 'continue-on-error: true\n        run: node scripts/board/pr-sartname-kapisi.cjs')
    expect(baglantiIhlalleri(bozuk).join('|')).toContain('continue-on-error')
  })
})
