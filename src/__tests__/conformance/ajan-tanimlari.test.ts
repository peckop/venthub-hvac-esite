/**
 * INV-AJAN-TANIM-1 — çalışan tanımları kart üreticisinin ikinci çıktısıdır (REC-530 hattı, OPS emri 2026-09-30).
 *
 * NİÇİN VAR: YETENEK departmanı 15 departman × 4 çalışan türü için ön yükleme setlerini ölçtü
 * (`docs/audits/skill-departman-setleri-2026-09-30.json`); `.claude/agents/<departman>-<tur>.md` dosyaları bu tablonun
 * makine çıktısıdır ve ELLE düzenlenmez. Bu paket iki şeyi ölçer:
 *   1. MANDAL — diskteki tanımlar üreticinin çıktısıyla bire bir aynı, öksüz (tablodan düşmüş) tanım yok.
 *   2. AYIRT EDİCİLİK — üretim kuralı ihlalleri (boş ön yükleme, bütçe aşımı, bilinmeyen skill, yazmayan türe yazma izni,
 *      `adiylaCagir`'ın `skills:` alanına sızması, modelsiz tanım) bilerek bozulmuş girdide yakalanır; yakalamazsa kapı kördür.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

type Skill = { ad: string; kb: number; kaynak?: string }
type Satir = {
  dept: string
  tur: string
  uret: boolean
  onYukle: Skill[]
  adiylaCagir: { ad: string; kb?: number; uyari?: string }[]
  bekleyen: { ad: string; neden: string }[]
}
type Setler = { kural: { enFazlaOnYukle: number; onYuklemeButceKB: number }; setler: Satir[] }
/** rol-karti-uret.cjs ROLLER: pencere tanımının görev ve dosya alanı buradan gelir (rol kartıyla aynı veri). */
type Roller = Record<string, { gorev: string; dosyalar: string }>
type Uretici = {
  uret: (s: Setler) => Record<string, string>
  tanim: (s: Satir) => string
  sorunlar: (s: Setler, etkinMi: (ad: string) => boolean, kd: Set<string>, diskKB?: (ad: string) => number | null) => string[]
  diskBoyutuKB: (kok: string, ad: string) => number | null
  dosyaAdi: (d: string, t: string) => string
  uretPencere: (s: Setler, roller: Roller) => Record<string, string>
  PENCERE_DEPARTMANLARI: string[]
  TUR_MODEL: Record<string, string>
  ISTISNA_MODEL: Record<string, string>
  KULLANICI_DUZEYI: Set<string>
  AD_CAKISMASI: Set<string>
  SETLER_YOLU: string
}

const kok = path.resolve(__dirname, '..', '..', '..')
const uretici = createRequire(import.meta.url)(path.join(kok, 'scripts', 'belge', 'ajan-tanimi-uret.cjs')) as Uretici
const roller = (createRequire(import.meta.url)(path.join(kok, 'scripts', 'belge', 'rol-karti-uret.cjs')) as { ROLLER: Roller }).ROLLER
const setler = JSON.parse(fs.readFileSync(path.join(kok, uretici.SETLER_YOLU), 'utf8')) as Setler
const etkinMi = (ad: string) => fs.existsSync(path.join(kok, '.claude', 'skills', ad, 'SKILL.md'))
const kopya = (): Setler => JSON.parse(JSON.stringify(setler)) as Setler
/**
 * KARAR 314 (Recep, 2026-10-08; ALT-45) — çalışan türü → dosyadaki `model:` değeri. Üretici sabiti (`TUR_MODEL`), diskteki tanımlar ve
 * execution-method-standard.md §10.3 "Rol → model tablosu" AYNI olmak zorundadır. Bu nesne bilerek elle yazılıdır: üreticiden
 * okunsaydı, sabiti değiştiren her PR kapıyı da kendiliğinden yeşil tutardı (totoloji).
 */
const KARAR_314_MODEL: Record<string, string> = {
  arastirmaci: 'claude-haiku-5-5',
  uygulayici: 'sonnet',
  curutucu: 'sonnet',
  dogrulayici: 'sonnet',
}
/** HRT-145 (OPS kararı 2026-12-04): tek istisna, elle yazılı (üreticiden okunmaz). Dosya adı → model. */
const ISTISNA_DOSYA_MODEL: Record<string, string> = { 'muhasebe-arastirmaci.md': 'sonnet' }
const ornek = (tur: string): Satir => {
  const s = setler.setler.find((x) => x.uret && x.tur === tur && x.adiylaCagir.length > 0) ?? setler.setler.find((x) => x.uret && x.tur === tur)
  if (!s) throw new Error(`örnek satır yok: ${tur}`)
  return JSON.parse(JSON.stringify(s)) as Satir
}

describe('INV-AJAN-TANIM-1 — mandal', () => {
  const uretim = uretici.uret(setler)

  it('tabloda uret:true olan her satır için tam bir dosya üretilir (50 beklenen; sayı tablodan okunur)', () => {
    const beklenen = setler.setler.filter((s) => s.uret).length
    expect(Object.keys(uretim)).toHaveLength(beklenen)
    expect(beklenen).toBeGreaterThan(0)
  })

  it('diskteki .claude/agents tanımları üreticinin çıktısıyla bire bir aynı (CRLF normalize)', () => {
    const farkli: string[] = []
    for (const [ad, metin] of Object.entries(uretim)) {
      const yol = path.join(kok, '.claude', 'agents', ad)
      if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n') !== metin) farkli.push(ad)
    }
    expect(farkli, `üretim çalıştırılmalı: node scripts/belge/ajan-tanimi-uret.cjs --yaz (${farkli.join(', ')})`).toEqual([])
  })

  it('öksüz tanım yok: <departman>-<tur>.md kalıbındaki her dosya tabloda uret:true', () => {
    const dizin = path.join(kok, '.claude', 'agents')
    const depts = new Set(setler.setler.map((s) => s.dept.toLowerCase()))
    const kalip = /^(.+)-(arastirmaci|uygulayici|curutucu|dogrulayici)\.md$/
    const oksuz = fs.readdirSync(dizin).filter((f) => {
      const m = kalip.exec(f)
      return !!m && depts.has(m[1]) && !(f in uretim)
    })
    expect(oksuz).toEqual([])
  })

  it('tablonun kendisi üretim kurallarına uyuyor (boş ön yükleme yok, bütçe ve sayı sınırı, bilinen skill)', () => {
    expect(uretici.sorunlar(setler, etkinMi, uretici.KULLANICI_DUZEYI, (ad) => uretici.diskBoyutuKB(kok, ad))).toEqual([])
  })
})

/**
 * DEPARTMAN PENCERE TANIMLARI (HRT-49): `.claude/agents/<departman>-pencere.md` aynı üreticinin üçüncü çıktısıdır; müdür penceresi
 * settings'teki `"agent"` anahtarıyla bu tanımla açılır. Burada yalnız MANDAL ölçülür (disk = üretici çıktısı, öksüz yok); varlık,
 * `memory: user`, model ve araç kısıtının yokluğu hazir-ozellik-kurulumu.test.ts'te sınanır.
 */
describe('INV-AJAN-TANIM-1 — departman pencere tanımları', () => {
  const pencere = uretici.uretPencere(setler, roller)

  it('listedeki her departman için tam bir pencere dosyası üretilir (sayı listeden okunur, boş küme geçmez)', () => {
    expect(uretici.PENCERE_DEPARTMANLARI.length).toBeGreaterThan(0)
    expect(Object.keys(pencere).sort()).toEqual(uretici.PENCERE_DEPARTMANLARI.map((d) => `${d.toLowerCase()}-pencere.md`).sort())
  })

  it('diskteki pencere tanımları üreticinin çıktısıyla bire bir aynı (CRLF normalize)', () => {
    const farkli: string[] = []
    for (const [ad, metin] of Object.entries(pencere)) {
      const yol = path.join(kok, '.claude', 'agents', ad)
      if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n') !== metin) farkli.push(ad)
    }
    expect(farkli, `üretim çalıştırılmalı: node scripts/belge/ajan-tanimi-uret.cjs --yaz (${farkli.join(', ')})`).toEqual([])
  })

  it('öksüz pencere tanımı yok: diskteki her *-pencere.md üreticinin listesindeki bir departmandan gelir', () => {
    const oksuz = fs.readdirSync(path.join(kok, '.claude', 'agents')).filter((f) => f.endsWith('-pencere.md') && !(f in pencere))
    expect(oksuz).toEqual([])
  })

  it('listedeki her departmanın ROLLER kaydı vardır (görev ve dosya alanı boş değil); kaydı olmayan departman üretimi durdurur', () => {
    for (const d of uretici.PENCERE_DEPARTMANLARI) {
      expect(roller[d]?.gorev?.trim(), `${d}: ROLLER.gorev`).toBeTruthy()
      expect(roller[d]?.dosyalar?.trim(), `${d}: ROLLER.dosyalar`).toBeTruthy()
    }
    const eksik = { ...roller }
    delete eksik[uretici.PENCERE_DEPARTMANLARI[0]]
    expect(() => uretici.uretPencere(setler, eksik)).toThrow(/ROLLER içinde/)
  })

  it('HRT-152: omitClaudeMd yalnız araştırmacı tanımlarında; diğer türlerde ve pencerelerde yok', () => {
    const onBolum = (t: string): string => t.replace(/\r\n/g, '\n').split('---')[1] ?? ''
    const cikti = { ...uretici.uret(setler), ...pencere }
    const isaretli = Object.keys(cikti).filter((f) => onBolum(cikti[f]).split('\n').includes('omitClaudeMd: true'))
    const arastirmacilar = Object.keys(cikti).filter((f) => f.endsWith('-arastirmaci.md'))
    expect(arastirmacilar.length).toBeGreaterThan(0)
    expect(isaretli.sort()).toEqual(arastirmacilar.sort())
    for (const f of isaretli) expect(onBolum(cikti[f]), f).toContain('disallowedTools: Edit, Write, NotebookEdit')
    const ek = uretici as unknown as { CLAUDE_MD_SIGORTA: string[]; turDenetle: (k: Iterable<string>) => void }
    // Talimat dosyası düşünce çalışan kuralları gövdede kalır (sigorta); işaretsiz tanımda sigorta satırı yok.
    for (const f of isaretli) for (const s of ek.CLAUDE_MD_SIGORTA) expect(cikti[f].replace(/\r\n/g, '\n'), f).toContain(s)
    expect(cikti['harita-curutucu.md']).not.toContain(ek.CLAUDE_MD_SIGORTA[0])
    expect(ek.CLAUDE_MD_SIGORTA[0]).toContain('açık PR dalına push yok')
    expect(cikti['harita-dogrulayici.md']).not.toContain(ek.CLAUDE_MD_SIGORTA[0])
    // Hata yolu: uygulayıcı reddedilir, okuma türleri kabul edilir.
    expect(() => ek.turDenetle(['uygulayici'])).toThrow(/yalnız okuma türüne/)
    expect(() => ek.turDenetle(['arastirmaci', 'curutucu'])).not.toThrow()
  })

  it('ALT-268: dört ALTYAPI çalışanı push, compact ve yerel komut yasağını taşır; commit cümlesi yalnız uygulayıcıda', () => {
    const cikti = uretici.uret(setler)
    for (const tur of ['arastirmaci', 'curutucu', 'dogrulayici', 'uygulayici']) {
      const t = (cikti[`altyapi-${tur}.md`] ?? '').replace(/\r\n/g, '\n')
      expect(t, tur).not.toBe('')
      expect(t, tur).toContain('açık PR dalına push yok')
      expect(t, tur).toContain('compact notu üretme')
      expect(t, tur).toContain('tam vitest, tsc ve build koşma')
      expect(t, tur).not.toMatch(/apps\/site paket komutları serbest/)
      if (tur === 'uygulayici') expect(t).toContain('commit atarsın, iten müdürdür')
      else expect(t, tur).not.toContain('commit atarsın')
    }
  })

  it('HRT-151 pilot: açılış istemi (initialPrompt) yalnız OPS ve HARITA pencere ön bölümünde, çalışan tanımlarında yok', () => {
    const onBolum = (t: string): string => t.replace(/\r\n/g, '\n').split('---')[1] ?? ''
    const istem = (uretici as unknown as { ACILIS_ISTEMI: string }).ACILIS_ISTEMI
    expect(istem).toMatch(/^Açılış: durum dosyanın yalnız SON bloğunu oku/)
    expect(istem, 'YAML çift tırnak içinde kaçışsız gömülür').not.toMatch(/["\\\r\n]/)
    const satir = `initialPrompt: "${istem}"`
    const istemli = Object.keys(pencere).filter((f) => onBolum(pencere[f]).split('\n').includes(satir))
    expect(istemli.sort()).toEqual(['harita-pencere.md', 'ops-pencere.md'])
    for (const f of Object.keys(pencere)) if (!istemli.includes(f)) expect(onBolum(pencere[f]), f).not.toContain('initialPrompt')
    for (const [f, t] of Object.entries(uretici.uret(setler))) expect(onBolum(t), f).not.toContain('initialPrompt')
  })
})

describe('INV-AJAN-TANIM-1 — tanımın içeriği', () => {
  it('model AÇIK yazılır ve tür tablosundan gelir (modelsiz tanım sessizce Sonnet\'e düşerdi)', () => {
    for (const tur of ['arastirmaci', 'uygulayici', 'curutucu', 'dogrulayici']) {
      const t = uretici.tanim(ornek(tur))
      expect(t).toMatch(new RegExp(`^model: ${uretici.TUR_MODEL[tur]}$`, 'm'))
    }
  })

  it('yazmayan türlerde disallowedTools var, uygulayıcıda YOK (ayırt edici çift)', () => {
    for (const tur of ['arastirmaci', 'curutucu', 'dogrulayici']) {
      expect(uretici.tanim(ornek(tur))).toMatch(/^disallowedTools: Edit, Write, NotebookEdit$/m)
    }
    expect(uretici.tanim(ornek('uygulayici'))).not.toMatch(/disallowedTools/)
  })

  it('HRT-13 (YTN-8 ölçümü): hiçbir türün disallowedTools alanında ToolSearch YOK (Haiku çalışan ~329 bin jetonla hiç açılmıyor)', () => {
    for (const tur of ['arastirmaci', 'uygulayici', 'curutucu', 'dogrulayici']) {
      expect(uretici.tanim(ornek(tur)), tur).not.toMatch(/^disallowedTools:.*ToolSearch/m)
    }
  })

  it('HRT-13: KULLANICI_DUZEYI bayat eklenti skill adı taşımaz (supabase eklentisi bu makinede etkin değil)', () => {
    expect([...uretici.KULLANICI_DUZEYI]).not.toContain('supabase-postgres-best-practices')
  })

  it('skills: alanına YALNIZ onYukle girer; adiylaCagir ve bekleyen girmez', () => {
    const s = ornek('uygulayici')
    expect(s.adiylaCagir.length).toBeGreaterThan(0)
    const t = uretici.tanim(s)
    const fm = t.split('---')[1]
    for (const o of s.onYukle) expect(fm).toContain(`  - ${o.ad}`)
    for (const a of s.adiylaCagir) expect(fm).not.toContain(a.ad)
    // adıyla çağır katmanı gövdede tek satırdır
    for (const a of s.adiylaCagir) expect(t.split('---')[2]).toContain(a.ad)
  })

  it('bekleyen skill adı frontmatter\'a da gövdeye de girmez (ayırt edici: bekleyeni dolu satır)', () => {
    const s = ornek('uygulayici')
    s.bekleyen = [{ ad: 'bekleyen-skill-x', neden: 'REC-514 kapanınca' }]
    expect(uretici.tanim(s)).not.toContain('bekleyen-skill-x')
  })

  it('model değerleri sabit ve beklenen (totoloji değil): karar 314 rol→model tablosu, ne eksik ne fazla tür', () => {
    expect(uretici.TUR_MODEL).toEqual(KARAR_314_MODEL)
    for (const [tur, model] of Object.entries(KARAR_314_MODEL)) {
      expect(uretici.tanim(ornek(tur)), tur).toMatch(new RegExp(`^model: ${model}$`, 'm'))
    }
  })

  it('name dosya adıyla aynıdır ve description boş değildir (50 üretilmiş dosya)', () => {
    for (const [dosya, metin] of Object.entries(uretici.uret(setler))) {
      expect(metin).toMatch(new RegExp(`^name: ${dosya.replace(/\.md$/, '')}$`, 'm'))
      expect(metin).toMatch(/^description: \S.{20,}$/m)
    }
  })

  it('yazmayan türlerin gövdesi rapor yazma/dosya yazma çelişkisi taşımaz: "dosya yazmazsın" der, scratchpad\'e yazdırmaz', () => {
    for (const tur of ['arastirmaci', 'curutucu', 'dogrulayici']) {
      const t = uretici.tanim(ornek(tur))
      expect(t).toMatch(/[Dd]osya yazmazsın/)
      expect(t).not.toMatch(/scratchpad/)
    }
  })

  it('ad çakışması uyarısı olan adıyla-çağır skill\'i gövdeye de girmez', () => {
    const s = ornek('uygulayici')
    s.adiylaCagir.push({ ad: 'cakisan-skill', uyari: 'ad çakışması' })
    expect(uretici.tanim(s)).not.toContain('cakisan-skill')
  })

  it('adiylaCagir boşsa gövdede yalnız rol cümlesi vardır (skill satırı yok)', () => {
    const s = ornek('uygulayici')
    s.adiylaCagir = []
    expect(uretici.tanim(s)).not.toMatch(/adıyla çağır/)
  })
})

describe('INV-AJAN-TANIM-1 — ayırt edicilik (sorunlar bilerek bozulmuş girdide kırmızı verir)', () => {
  const bozuk = (degistir: (s: Setler) => void) => {
    const k = kopya()
    degistir(k)
    return uretici.sorunlar(k, etkinMi, uretici.KULLANICI_DUZEYI)
  }

  it('uret:true satırın onYukle\'si boşalırsa yakalar', () => {
    const s = bozuk((k) => {
      const x = k.setler.find((r) => r.uret)
      if (x) x.onYukle = []
    })
    expect(s.some((x) => /onYukle boş/.test(x))).toBe(true)
  })

  it('uret:false satıra onYukle konursa yakalar', () => {
    const s = bozuk((k) => {
      const x = k.setler.find((r) => !r.uret)
      if (x) x.onYukle = [{ ad: 'codegraph', kb: 1 }]
    })
    expect(s.some((x) => /uret:false ama onYukle dolu/.test(x))).toBe(true)
  })

  it('sayı sınırı aşılırsa yakalar', () => {
    const s = bozuk((k) => {
      const x = k.setler.find((r) => r.uret)
      if (x) x.onYukle = Array.from({ length: k.kural.enFazlaOnYukle + 1 }, () => ({ ad: 'codegraph', kb: 0.1 }))
    })
    expect(s.some((x) => /skill >/.test(x))).toBe(true)
  })

  it('KB bütçesi aşılırsa yakalar', () => {
    const s = bozuk((k) => {
      const x = k.setler.find((r) => r.uret)
      if (x) x.onYukle = [{ ad: 'codegraph', kb: k.kural.onYuklemeButceKB + 5 }]
    })
    expect(s.some((x) => /KB >/.test(x))).toBe(true)
  })

  it('ARC-407: bütçe JSON kb yerine diskten ölçülür (JSON eskirse aşım gizlenmez); diskte yoksa JSON kb esas', () => {
    const k = kopya()
    const x = k.setler.find((r) => r.uret)
    if (x) x.onYukle = [{ ad: 'codegraph', kb: 1 }] // JSON 1 KB diyor
    const hep = (kb: number | null) => () => kb
    expect(uretici.sorunlar(k, etkinMi, uretici.KULLANICI_DUZEYI, hep(k.kural.onYuklemeButceKB + 5)).some((s) => /KB >/.test(s))).toBe(true)
    expect(uretici.sorunlar(k, etkinMi, uretici.KULLANICI_DUZEYI, hep(null)).some((s) => /KB >/.test(s))).toBe(false)
    expect(uretici.sorunlar(k, etkinMi, uretici.KULLANICI_DUZEYI, hep(1)).some((s) => /KB >/.test(s))).toBe(false)
  })

  it('ARC-407: toplamKB onYukle kb toplamıyla tutmazsa yakalar; tutuyorsa sessiz', () => {
    const s = bozuk((k) => {
      const x = k.setler.find((r) => r.uret && r.onYukle.length > 0)
      if (x) (x as Satir & { toplamKB: number }).toplamKB = x.onYukle.reduce((t, o) => t + o.kb, 0) + 3
    })
    expect(s.some((x) => /toplamKB .* ≠ onYukle kb toplamı/.test(x))).toBe(true)
  })

  it('ARC-407: diskBoyutuKB var olan skill için sayı, olmayan için null verir; CRLF sayılmaz', () => {
    expect(uretici.diskBoyutuKB(kok, 'codegraph')).toBeGreaterThan(0)
    expect(uretici.diskBoyutuKB(kok, 'yok-boyle-bir-skill')).toBeNull()
    const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'arc407-'))
    try {
      fs.mkdirSync(path.join(gecici, '.claude', 'skills', 'crlf'), { recursive: true })
      fs.writeFileSync(path.join(gecici, '.claude', 'skills', 'crlf', 'SKILL.md'), 'a\r\nb\r\n')
      expect(uretici.diskBoyutuKB(gecici, 'crlf')! * 1024).toBe(4)
    } finally {
      fs.rmSync(gecici, { recursive: true, force: true })
    }
  })

  it('ARC-407: boş SKILL.md JSON kb\'yi yok saymaz (0 KB sayılıp aşım gizlenmez)', () => {
    const k = kopya()
    const x = k.setler.find((r) => r.uret)
    if (x) x.onYukle = [{ ad: 'codegraph', kb: k.kural.onYuklemeButceKB + 5 }]
    expect(uretici.sorunlar(k, etkinMi, uretici.KULLANICI_DUZEYI, () => 0).some((s) => /KB >/.test(s))).toBe(true)
  })

  it('ARC-407: CLI yolu (main) bütçeyi diskten bağlar: gerçek depoda çıkış 0, SORUN yok', () => {
    const r = spawnSync(process.execPath, [path.join(kok, 'scripts', 'belge', 'ajan-tanimi-uret.cjs')], { encoding: 'utf8' })
    expect(r.stderr).not.toMatch(/SORUN:/)
    const kaynak = fs.readFileSync(path.join(kok, 'scripts', 'belge', 'ajan-tanimi-uret.cjs'), 'utf8')
    expect(kaynak).toMatch(/sorunlar\(setler, etkinMi, KULLANICI_DUZEYI, \(ad\) => diskBoyutuKB\(kok, ad\)\)/)
  })

  it('etkin ağaçta ve bilinen kullanıcı düzeyi listesinde olmayan skill adını yakalar (yazım hatası)', () => {
    const s = bozuk((k) => {
      const x = k.setler.find((r) => r.uret)
      if (x) x.onYukle = [{ ad: 'codegrph-yazim-hatasi', kb: 1 }]
    })
    expect(s.some((x) => /etkin ağaçta/.test(x))).toBe(true)
  })

  it('ad çakışması olan skill (supabase, scrape) ön yüklenirse yakalar', () => {
    for (const ad of ['supabase', 'scrape']) {
      const s = bozuk((k) => {
        const x = k.setler.find((r) => r.uret)
        if (x) x.onYukle = [{ ad, kb: 1 }]
      })
      expect(s.some((x) => /ad çakışması/.test(x))).toBe(true)
    }
  })

  it('yinelenen ajan adını ve bilinmeyen türü yakalar', () => {
    const yinelenen = bozuk((k) => {
      k.setler.push(JSON.parse(JSON.stringify(k.setler[0])) as Satir)
    })
    expect(yinelenen.some((x) => /yinelenen/.test(x))).toBe(true)
    const tur = bozuk((k) => {
      k.setler[0].tur = 'baska'
    })
    expect(tur.some((x) => /bilinmeyen tür/.test(x))).toBe(true)
  })
})

/**
 * BAĞLAM MALİYETİ — her tanım Agent aracının açıklamasına girer, yani HER oturumun ve HER alt ajanın ilk çağrısında bir kez
 * ödenir (önbellekten sonra ucuzlar). ÖLÇÜM 2026-10-01 (claude -p, tek tur, kancalar kapalı, iki tekrar): 50 tanım Sonnet 5.5
 * ilk çağrı girişini +4.794, Haiku 4.5'i +4.087 jeton büyüttü (tanım başına ~96); Haiku'da skill listesi kırpması DEĞİŞMEDİ.
 * OPS tavanı 6.000 jeton; yeni çalışan türü eklemek bu sayıyı büyütür, tavanı aşan ekleme OPS'a gider. Kapı jetonu doğrudan
 * ölçemez: ölçüm anındaki ad+açıklama karakter toplamı (7.282) ile jeton farkı (4.794) orantılanır, tavan karaktere çevrilir.
 */
const OLCUM_KARAKTER = 7282
const OLCUM_JETON = 4794
const TAVAN_JETON = 6000
const TAVAN_KARAKTER = Math.round((OLCUM_KARAKTER * TAVAN_JETON) / OLCUM_JETON)

const maliyetKarakter = (cikti: Record<string, string>): number =>
  Object.values(cikti).reduce((t, metin) => {
    const fm = metin.replace(/\r/g, '').split('---')[1] ?? ''
    const ad = /^name:\s*(.*)$/m.exec(fm)?.[1] ?? ''
    const aciklama = /^description:\s*(.*)$/m.exec(fm)?.[1] ?? ''
    return t + ad.length + aciklama.length
  }, 0)

describe('INV-AJAN-TANIM-1 — bağlam maliyeti tavanı', () => {
  it('üretilen tanımların ad+açıklama toplamı OPS tavanının (6k jeton) karakter karşılığını aşmaz', () => {
    expect(maliyetKarakter(uretici.uret(setler))).toBeLessThanOrEqual(TAVAN_KARAKTER)
  })

  it('çalışan + departman pencere tanımları BİRLİKTE tavanı aşmaz (hepsi Agent aracının açıklamasına girer; HRT-49 payı dahil)', () => {
    const hepsi = { ...uretici.uret(setler), ...uretici.uretPencere(setler, roller) }
    expect(Object.keys(hepsi).length).toBeGreaterThan(Object.keys(uretici.uret(setler)).length)
    expect(maliyetKarakter(hepsi)).toBeLessThanOrEqual(TAVAN_KARAKTER)
  })

  it('ayırt edici: şişirilmiş pencere açıklaması birleşik tavanı aşırır ve kapı kırmızı verir', () => {
    const cikti = { ...uretici.uret(setler), ...uretici.uretPencere(setler, roller) }
    const pencereAdi = Object.keys(cikti).find((f) => f.endsWith('-pencere.md'))
    if (!pencereAdi) throw new Error('pencere tanımı yok')
    cikti[pencereAdi] = cikti[pencereAdi].replace(/^description:\s*(.*)$/m, (_m, d: string) => `description: ${d}${' x'.repeat(2000)}`)
    expect(maliyetKarakter(cikti)).toBeGreaterThan(TAVAN_KARAKTER)
  })

  it('ayırt edici: tek bir tanımın açıklaması şişirilirse tavan aşılır ve kapı kırmızı verir', () => {
    const k = kopya()
    const satir = k.setler.find((x) => x.uret)
    if (!satir) throw new Error('üretilen satır yok')
    const cikti = uretici.uret(k)
    const [ilkDosya] = Object.keys(cikti)
    cikti[ilkDosya] = cikti[ilkDosya].replace(/^description:\s*(.*)$/m, (_m, d: string) => `description: ${d}${' x'.repeat(2000)}`)
    expect(maliyetKarakter(cikti)).toBeGreaterThan(TAVAN_KARAKTER)
  })
})

/**
 * MODEL KAYDI (karar 314, ALT-45): "açacağımız her departman bu plana uysun ama kayıtlı olsun" (Recep, 2026-10-08).
 * Üç yüzey AYNI olmak zorundadır; biri değişince diğerleri kırmızı verir:
 *   1. ÜRETİCİ sabiti `TUR_MODEL` (tek kaynak; yeni departman buradan geçer, kendiliğinden uyar),
 *   2. DİSKTEKİ `.claude/agents/*.md` dosyalarının `model:` satırı (üretici çıktısıyla mandal zaten var; bu kol model satırını ADIYLA ölçer),
 *   3. KAYIT: execution-method-standard.md §10.3 "Rol → model tablosu".
 * Üretilmeyen iki tanım (`denetim-opus`, `security-reviewer`) `opus` KALIR (karar 314: değişmez).
 */
const TR_TUR_ADI: Record<string, string> = { araştırmacı: 'arastirmaci', uygulayıcı: 'uygulayici', çürütücü: 'curutucu', doğrulayıcı: 'dogrulayici' }

/** Cetveldeki "Rol → model tablosu"nu okur: `| **Tür** | `model` | ... |` satırları, bir sonraki başlığa kadar. */
function belgeModelTablosu(metin: string): Record<string, string> {
  const satirlar = metin.replace(/\r/g, '').split('\n')
  const bas = satirlar.findIndex((s) => /^#{3,4} .*Rol → model tablosu/.test(s))
  if (bas === -1) throw new Error('execution-method-standard.md: "Rol → model tablosu" başlığı yok')
  const tablo: Record<string, string> = {}
  for (const s of satirlar.slice(bas + 1)) {
    if (/^#{1,4} /.test(s)) break
    const m = /^\|\s*\*\*([^*|]+)\*\*\s*\|\s*`([^`|]+)`\s*\|/.exec(s)
    if (!m) continue
    const tur = TR_TUR_ADI[m[1].trim().toLocaleLowerCase('tr-TR')]
    if (!tur) throw new Error(`tabloda bilinmeyen tür adı: ${m[1]}`)
    tablo[tur] = m[2]
  }
  return tablo
}

describe('INV-AJAN-TANIM-1 — model kaydı (karar 314): üretici sabiti = diskteki tanımlar = cetvel tablosu', () => {
  const dizin = path.join(kok, '.claude', 'agents')
  const diskModel = (ad: string): string | undefined => {
    const fm = fs.readFileSync(path.join(dizin, ad), 'utf8').replace(/\r/g, '').split('---')[1] ?? ''
    return /^model:\s*(\S+)\s*$/m.exec(fm)?.[1]
  }
  const turOku = (ad: string): string | undefined => /-(arastirmaci|uygulayici|curutucu|dogrulayici)\.md$/.exec(ad)?.[1]

  it('diskteki her üretilmiş çalışan tanımının model satırı TUR_MODEL[tür] ile aynıdır (model satırı ADIYLA ölçülür)', () => {
    const dosyalar = Object.keys(uretici.uret(setler))
    expect(dosyalar.length).toBeGreaterThan(40)
    const farkli: string[] = []
    for (const ad of dosyalar) {
      const tur = turOku(ad)
      const beklenen = ISTISNA_DOSYA_MODEL[ad] ?? (tur ? uretici.TUR_MODEL[tur] : undefined)
      if (!tur || diskModel(ad) !== beklenen) farkli.push(`${ad}: ${diskModel(ad) ?? 'model yok'} ≠ ${beklenen ?? '?'}`)
    }
    expect(farkli, `node scripts/belge/ajan-tanimi-uret.cjs --yaz (${farkli.join('; ')})`).toEqual([])
  })

  it('her araştırmacı dosyası claude-haiku-5-5, her öteki üretilmiş tür sonnet (tabloyla sabitlenmiş, üreticiden okunmaz)', () => {
    const dosyalar = Object.keys(uretici.uret(setler))
    expect(dosyalar.filter((a) => a.endsWith('-arastirmaci.md')).length).toBeGreaterThanOrEqual(14)
    for (const ad of dosyalar) expect(diskModel(ad), ad).toBe(ISTISNA_DOSYA_MODEL[ad] ?? KARAR_314_MODEL[turOku(ad) ?? '?'])
  })

  it('model istisnası tek ve sabit: yalnız MUHASEBE araştırmacısı sonnet (HRT-145, OPS kararı); cetvelde de yazılı', () => {
    expect(uretici.ISTISNA_MODEL).toEqual({ 'MUHASEBE/arastirmaci': 'sonnet' })
    expect(diskModel('muhasebe-arastirmaci.md')).toBe('sonnet')
    const cetvel = fs.readFileSync(path.join(kok, 'docs', 'standards', 'execution-method-standard.md'), 'utf8')
    expect(cetvel).toContain('MUHASEBE araştırmacısı `sonnet`')
  })

  it('üretilmeyen tanımlar değişmedi: denetim-opus ve security-reviewer opus KALIR', () => {
    expect(diskModel('denetim-opus.md')).toBe('opus')
    expect(diskModel('security-reviewer.md')).toBe('opus')
  })

  // HRT-82 (YTN-23, karar 416): agency-agents ekleri. Kaynak satırı ve açıklamanın değişmemesi (maliyet tavanı) ölçülür.
  it('HRT-82: security-reviewer madde 14-16 ve geo-seo-curutucu kanibalizasyon kontrolü kaynak satırıyla yazılı; açıklama değişmedi', () => {
    const oku = (ad: string) => fs.readFileSync(path.join(kok, '.claude', 'agents', ad), 'utf8').replace(/\r\n/g, '\n')
    const guvenlik = oku('security-reviewer.md')
    for (const parca of ['14. **İstemciye açık önekli sır ve rotasyon', '15. **Görünüşte açık RLS', '16. **Yanlış alarm disiplini', 'agency-agents security-ai-generated-code-auditor @b37b5bb3 (MIT)']) {
      expect(guvenlik, parca).toContain(parca)
    }
    expect(guvenlik, 'belirsiz akış PLAUSIBLE işaretlenir, sessiz geçilmez').toMatch(/bulguyu PLAUSIBLE işaretle/)
    expect(guvenlik, 'anahtar değeri bulguya yazılmaz').toMatch(/anahtarın\s+değeri asla yazılmaz/)
    const curutucu = oku('geo-seo-curutucu.md')
    for (const parca of ['Kanibalizasyon kontrolü', 'Başlık ve H1 kopyasızlığı', 'veri depoya GİRMEZ', 'agency-agents marketing-seo-specialist @b37b5bb3 (MIT)']) {
      expect(curutucu, parca).toContain(parca)
    }
    expect(curutucu).toContain('description: GEO-SEO departmanının çürütücü çalışanı. Müdür konu başına açar; sonucu yalnız açana döner.')
    expect(oku('security-reviewer.md')).toMatch(/^description: VentHub'a özel güvenlik gözden geçirici\./m)
  })

  // HRT-86 (YTN-24 madde 11): addyosmani çürütme disiplini YALNIZ ops-curutucu için; başka çürütücüye taşınmaz.
  it('HRT-86: ops-curutucu çürütme disiplini bölümü kaynak satırıyla yazılı; başka çürütücüde yok; açıklama değişmedi', () => {
    const oku = (ad: string) => fs.readFileSync(path.join(kok, '.claude', 'agents', ad), 'utf8').replace(/\r\n/g, '\n')
    const ops = oku('ops-curutucu.md')
    for (const parca of ['Çürütme disiplini', 'Yalnız bulgu yaz', 'İddiayı ayıkla', 'Bulguyu sınıfla', 'Şüphe tiyatrosu yapma', 'Emin olmadığını söyle', 'addyosmani/agent-skills doubt-driven-development @f3400940f6 (MIT)']) {
      expect(ops, parca).toContain(parca)
    }
    expect(ops).toContain('description: OPS departmanının çürütücü çalışanı. Müdür konu başına açar; sonucu yalnız açana döner.')
    for (const ad of fs.readdirSync(path.join(kok, '.claude', 'agents')).filter((f) => f.endsWith('-curutucu.md') && f !== 'ops-curutucu.md')) {
      expect(oku(ad), `${ad} çürütme disiplini taşımaz`).not.toContain('Çürütme disiplini')
    }
  })

  it('cetveldeki "Rol → model tablosu" TUR_MODEL ile birebir aynıdır (kayıt: yeni departman bu plana uyar)', () => {
    const cetvel = fs.readFileSync(path.join(kok, 'docs', 'standards', 'execution-method-standard.md'), 'utf8')
    expect(belgeModelTablosu(cetvel)).toEqual(uretici.TUR_MODEL)
  })

  it('ayırt edici: tablo ayrıştırıcısı bozulmuş cetvelde farkı yakalar (yanlış model, eksik satır) ve sağlam metni doğru okur', () => {
    const saglam = [
      '### 10.3 x',
      '#### Rol → model tablosu (karar 314)',
      '| Tür | Model | Gerekçe |',
      '|---|---|---|',
      '| **Araştırmacı** | `claude-haiku-5-5` | a |',
      '| **Uygulayıcı** | `sonnet` | b |',
      '| **Çürütücü** | `sonnet` | c |',
      '| **Doğrulayıcı** | `sonnet` | d |',
      '#### Sonraki başlık',
      '| **Doğrulayıcı** | `haiku` | tablonun DIŞINDA, okunmamalı |',
    ].join('\n')
    expect(belgeModelTablosu(saglam)).toEqual(KARAR_314_MODEL)
    expect(belgeModelTablosu(saglam.replace('`claude-haiku-5-5`', '`sonnet`'))).not.toEqual(KARAR_314_MODEL)
    expect(belgeModelTablosu(saglam.replace('| **Çürütücü** | `sonnet` | c |\n', ''))).not.toEqual(KARAR_314_MODEL)
    expect(() => belgeModelTablosu('başlık yok')).toThrow(/başlığı yok/)
  })
})
