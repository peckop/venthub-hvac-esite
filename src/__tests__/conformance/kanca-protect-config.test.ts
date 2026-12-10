import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-KANCA-PROTECT-CONFIG-1 · `protect-config` kancasının KARARI ölçülür.
 *
 * ÖLÇÜLMÜŞ KUSUR (REC-306, 2026-09-12): `.claude/hooks` altındaki 19 betikten beşinin
 * davranışını ölçen HİÇBİR test yoktu; `protect-config` bunlardan biriydi. Adı üç test
 * dosyasında geçiyordu ama üçünde de **yorum içinde** — yani "grep eşleşti" ile "davranış
 * ölçüldü" arasındaki fark. Bu kapı işi DURDURMA yetkisine sahip: yanlış pozitifte filo
 * durur, yanlış negatifte kural sessizce delinir. İkisini de yalnız test görür.
 *
 * ⚠ASIL KOL YANLIŞ-POZİTİF KOLUDUR. "Her şeyi reddet" diyen bozuk bir uygulama, yalnızca
 * "yasak girdi bloklandı" kolu olan bir suite'i GEÇER. Bu yüzden aşağıda masum yazımlar,
 * `.claude/` muafiyeti ve kod-dışı dosya kolları var.
 *
 * ⭐BU DOSYA KENDİ ÖLÇTÜĞÜ KAPIYA TAKILIR — desen parçalardan kurulur. Kanca, yasak kalıbı
 * İÇEREN her yazımı (yorum dahi olsa) reddediyor; bir DEDEKTÖRÜN o kalıbı taşıması ise
 * zorunludur. Aynı çözüm `auth-role-source.test.ts`te de kullanıldı.
 *
 * Cetvel: `docs/standards/fleet-mechanism-standard.md` (exit 0/2 sözleşmesi) ·
 * `execution-method-standard.md` §8.1 (test aynı PR'da).
 */

const KANCA = path.resolve(__dirname, '../../../.claude/hooks/protect-config.cjs')

interface Sonuc {
  kod: number | null
  stderr: string
}

/** Kancayı gerçek bir süreç olarak koşar: stdin JSON → çıkış kodu + stderr. */
function kos(girdi: unknown, secenek: { cwd?: string; hamGirdi?: string; kanca?: string } = {}): Sonuc {
  const r = spawnSync(process.execPath, [secenek.kanca ?? KANCA], {
    input: secenek.hamGirdi ?? JSON.stringify(girdi),
    encoding: 'utf8',
    cwd: secenek.cwd ?? process.cwd(),
  })
  return { kod: r.status, stderr: r.stderr ?? '' }
}

const yazma = (file_path: string, content: string) => ({
  tool_name: 'Write',
  tool_input: { file_path, content },
})

/** Yasak kalıplar PARÇALARDAN kurulur — bu dosyanın kendisi kancaya takılmasın diye. */
const yasak = {
  anyCast: ['as', 'any'].join(' '),
  tsSustur: ['@ts', 'ignore'].join('-'),
  lintSustur: ['eslint', 'disable'].join('-'),
  hamMeta: ['raw', 'user', 'meta', 'data'].join('_'),
  golge: 'PCFSoft' + 'ShadowMap',
}

describe('INV-KANCA-PROTECT-CONFIG-1 · katman A: lint/TS zorlayan config', () => {
  it('tsconfig ve eslint config düzenlemesi BLOKLANIR ve mesaj dosyayı ADIYLA söyler', () => {
    for (const dosya of ['tsconfig.json', 'tsconfig.build.json', 'eslint.config.cjs', '.lintstagedrc.json']) {
      const r = kos(yazma(`C:/repo/${dosya}`, 'x'))
      expect(r.kod, `bloklanmadı: ${dosya}`).toBe(2)
      expect(r.stderr, `mesaj dosya adını söylemiyor: ${dosya}`).toContain(dosya)
    }
  })

  it('YANLIŞ-POZİTİF KOLU: adı benzeyen masum dosyalar serbest', () => {
    // "tsconfig" kelimesini İÇEREN ama o dosya OLMAYAN yollar bloklanmamalı.
    for (const dosya of ['src/lib/tsconfigOkuyucu.ts', 'docs/tsconfig-notlari.md', 'eslint.config.md']) {
      const r = kos(yazma(`C:/repo/${dosya}`, 'export const x = 1\n'))
      expect(r.kod, `masum dosya bloklandı: ${dosya}`).toBe(0)
    }
  })
})

describe('INV-KANCA-PROTECT-CONFIG-1 · katman B: kod içeriği taraması', () => {
  it('yasak kalıp yazımı BLOKLANIR ve mesaj SEBEBİ söyler (kalıp adı geçer)', () => {
    const vakalar: Array<[string, string]> = [
      ['tip kestirmesi', `const x = veri ${yasak.anyCast}\n`],
      ['tip hatasını susturma', `// ${yasak.tsSustur}\nconst x = 1\n`],
      ['lint susturma', `/* ${yasak.lintSustur} */\nconst x = 1\n`],
      ['yetki alanı', `select('${yasak.hamMeta}')\n`],
      ['3D gölge', `renderer.shadowMap.type = ${yasak.golge}\n`],
    ]
    for (const [ad, icerik] of vakalar) {
      const r = kos(yazma('C:/repo/src/lib/deneme.ts', icerik))
      expect(r.kod, `bloklanmadı: ${ad}`).toBe(2)
      expect(r.stderr.length, `mesaj boş: ${ad}`).toBeGreaterThan(20)
      expect(r.stderr, `mesaj dosyayı söylemiyor: ${ad}`).toContain('deneme.ts')
    }
  })

  it('MUAFİYET KOLU: kod olmayan dosya ve `.claude/` altı taranmaz', () => {
    // Bu muafiyet bilinçli: kancaların ve cetvellerin kendisi yasak kalıbı ANLATMAK
    // zorundadır; taranırsa kapı kendi belgesini yazdırmaz.
    const kirli = `ornek: ${yasak.anyCast}\n`
    expect(kos(yazma('C:/repo/docs/standards/ornek.md', kirli)).kod, 'md dosyası bloklandı').toBe(0)
    expect(kos(yazma('C:/repo/.claude/hooks/ornek.cjs', kirli)).kod, '.claude altı bloklandı').toBe(0)
  })

  it('YANLIŞ-POZİTİF KOLU: temiz kod yazımı ve boş içerik serbest', () => {
    expect(kos(yazma('C:/repo/src/lib/temiz.ts', 'export const topla = (a: number, b: number) => a + b\n')).kod).toBe(0)
    expect(kos(yazma('C:/repo/src/lib/temiz.ts', '   ')).kod, 'boş içerik bloklandı').toBe(0)
  })

  it('Edit ve MultiEdit yükleri de taranır — yalnız `content` değil', () => {
    const kirli = `const x = veri ${yasak.anyCast}\n`
    const edit = kos({ tool_name: 'Edit', tool_input: { file_path: 'C:/repo/src/a.ts', new_string: kirli } })
    expect(edit.kod, 'Edit yükü taranmadı').toBe(2)
    const multi = kos({
      tool_name: 'MultiEdit',
      tool_input: { file_path: 'C:/repo/src/a.ts', edits: [{ new_string: 'temiz\n' }, { new_string: kirli }] },
    })
    expect(multi.kod, 'MultiEdit yükü taranmadı').toBe(2)
  })
})

describe('INV-KANCA-PROTECT-CONFIG-1 · sözleşme sınırları', () => {
  it('bozuk / boş / dosyasız girdi KARIŞMAZ (exit 0) — fail-open, kancanın yazılı sözleşmesi', () => {
    expect(kos(null, { hamGirdi: 'bu JSON degil' }).kod, 'bozuk JSON bloklandı').toBe(0)
    expect(kos(null, { hamGirdi: '' }).kod, 'boş girdi bloklandı').toBe(0)
    expect(kos({ tool_name: 'Write', tool_input: {} }).kod, 'dosya yolu yokken bloklandı').toBe(0)
  })

  it('⭐bozuk / boş girdide SESSİZ KALMAZ — stderr tek satır (cetvel §9.7)', () => {
    // Tek başına "exit 0" kolu bu kuralı ÖLÇMEZ: sessizlik tam orada saklanır. Sessiz
    // fail-open, kapının çalışmış gibi görünüp hiçbir şey ölçmediği hâldir.
    expect(kos(null, { hamGirdi: 'bu JSON degil' }).stderr, 'bozuk girdi sessizce yutuldu').toContain('stdin okunamadi')
    expect(kos(null, { hamGirdi: '' }).stderr, 'boş girdi sessizce yutuldu').toContain('stdin okunamadi')
    // Geçerli JSON ama dosya yolu yok: bu NORMAL hâl, uyarı üretmemeli (gürültü kapısı).
    expect(kos({ tool_name: 'Write', tool_input: {} }).stderr, 'normal hâlde gürültü üretti').toBe('')
  })

  it('KARAR CWD\'DEN BAĞIMSIZ — depo dışından koşarken de aynı sonucu verir', () => {
    // 2026-09-12 vakası: göreli yol sınıfı yüzünden bir kanca depo dışı bir klasörde
    // MODULE_NOT_FOUND ile düştü ve kapı "çalışmış gibi" göründü. Bu kol o sınıfı ölçer.
    const disari = os.tmpdir()
    expect(kos(yazma('C:/repo/tsconfig.json', 'x'), { cwd: disari }).kod, 'dışarıdan blok kayboldu').toBe(2)
    expect(kos(yazma('C:/repo/src/lib/temiz.ts', 'const x = 1\n'), { cwd: disari }).kod).toBe(0)
  })
})

/**
 * INV-KANCA-PROTECT-CONFIG-2 · OPS-682 / ALT-261 dar istisnası, İKİ YÖNLÜ.
 *
 * Yeni site aynı depoda `apps/site` altında yazılır. Kanca iki yolu açar: (1) `apps/site/**`
 * altındaki ayar dosyaları; (2) kök `tsconfig.json`'da yalnız `exclude`'a `"apps"`, kök
 * `eslint.config.cjs`'te yalnız bir `ignores` dizisine `"apps/**"` eklemek. Bu dosya hem
 * izinli satırın GEÇTİĞİNİ hem de aynı yükün içine gizlenmiş başka her değişikliğin
 * BLOKLANDIĞINI ölçer. Yalnız "geçer" kolu olsaydı "her şeyi geçir" diyen bozuk istisna da
 * yeşil olurdu; yalnız "bloklanır" kolu olsaydı istisna hiç çalışmasa da yeşil olurdu.
 *
 * Sahte depo: geçici klasör + `.git` klasörü + GERÇEK kök ayar dosyalarının kopyası
 * (kanca depo kökünü `.git` girdisine yürüyerek bulur; içerik diskteki hâlle karşılaştırılır).
 */
describe('INV-KANCA-PROTECT-CONFIG-2 · apps/site dar istisnası (iki yönlü)', () => {
  const DEPO_KOKU = path.resolve(__dirname, '../../..')
  let sahte = ''
  let gitsiz = ''
  let agac = '' // worktree düzeni: `.git` DOSYA, ayarlar CRLF (Windows çalışma kopyası)
  const yol = (...p: string[]) => path.join(sahte, ...p).replace(/\\/g, '/')
  const agacYol = (...p: string[]) => path.join(agac, ...p).replace(/\\/g, '/')

  let baska = '' // ayrı depo: kendi .git'i var, kancanın deposuyla ortak dizini farklı
  let sahteKanca = ''
  /**
   * Kanca istisnayı yalnız KENDİ deposunun (ana ağaç ya da worktree) dosyalarına uygular
   * (OPS denetimi madde 4). Bu yüzden kancanın kopyası sahte deponun içinden koşturulur.
   */
  const ks = (girdi: unknown) => kos(girdi, { kanca: sahteKanca })

  beforeAll(() => {
    sahte = fs.mkdtempSync(path.join(os.tmpdir(), 'protect-config-'))
    fs.mkdirSync(path.join(sahte, '.git', 'worktrees', 'x'), { recursive: true })
    fs.writeFileSync(path.join(sahte, '.git', 'worktrees', 'x', 'commondir'), '../..\n')
    fs.mkdirSync(path.join(sahte, '.claude', 'hooks'), { recursive: true })
    sahteKanca = path.join(sahte, '.claude', 'hooks', 'protect-config.cjs')
    fs.copyFileSync(KANCA, sahteKanca)
    agac = fs.mkdtempSync(path.join(os.tmpdir(), 'protect-config-agac-'))
    fs.writeFileSync(path.join(agac, '.git'), `gitdir: ${path.join(sahte, '.git', 'worktrees', 'x')}\n`)
    baska = fs.mkdtempSync(path.join(os.tmpdir(), 'protect-config-baska-'))
    fs.mkdirSync(path.join(baska, '.git'))
    for (const d of ['tsconfig.json', 'eslint.config.cjs']) {
      // Kopyalar LF'ye indirilir: test girdileri \n ile yazılır, çalışma kopyası CRLF olabilir.
      // Fikstür "ayrımdan önceki" kökü temsil eder: gerçek kök ayrımı içeriyorsa (ALT-261 sonrası)
      // eklenmiş "apps" / "apps/**" satırları çıkarılır; yoksa ekleme vakaları ikinci eklemeye döner.
      const lf = fs
        .readFileSync(path.join(DEPO_KOKU, d), 'utf8')
        .replace(/\r\n/g, '\n')
        .replace(/,\s*"apps"(?=\s*\])/, '')
        .replace(/,\s*"apps\/\*\*"(?=\s*\])/, '')
      fs.writeFileSync(path.join(sahte, d), lf)
      fs.writeFileSync(path.join(agac, d), lf.replace(/\n/g, '\r\n'))
    }
    gitsiz = fs.mkdtempSync(path.join(os.tmpdir(), 'protect-config-gitsiz-'))
  })
  afterAll(() => {
    fs.rmSync(sahte, { recursive: true, force: true })
    fs.rmSync(gitsiz, { recursive: true, force: true })
    fs.rmSync(agac, { recursive: true, force: true })
    fs.rmSync(baska, { recursive: true, force: true })
  })

  /**
   * Önkoşul (denetçi B3): old_string diskte TAM BİR KEZ geçmeli. Yoksa "bloklandı" sonucu
   * karşılaştırmanın reddinden değil eşleşmenin bulunamamasından gelir ve kol sessizce boşalır.
   */
  const duzenle = (file_path: string, old_string: string, new_string: string) => {
    if (fs.existsSync(file_path)) {
      const disk = fs.readFileSync(file_path, 'utf8').replace(/\r\n/g, '\n')
      expect(disk.split(old_string).length - 1, `önkoşul: ${old_string}`).toBe(1)
    }
    return { tool_name: 'Edit', tool_input: { file_path, old_string, new_string } }
  }
  const SON_EXCLUDE = '"src/lib/__tests__/diSignature.test.ts"'
  const SON_IGNORE = '"tests/**"]'

  describe('GEÇER kolu', () => {
    it('kök tsconfig: exclude dizisine yalnız "apps" eklemek serbest', () => {
      const r = ks(duzenle(yol('tsconfig.json'), SON_EXCLUDE, `${SON_EXCLUDE},\n    "apps"`))
      expect(r.kod, r.stderr).toBe(0)
      expect(r.stderr).toContain('dar istisna')
    })

    it('kök tsconfig: aynı ekleme Write ile tüm dosya olarak da serbest', () => {
      const eski = JSON.parse(fs.readFileSync(yol('tsconfig.json'), 'utf8')) as { exclude: string[] }
      const yeni = { ...eski, exclude: [...eski.exclude, 'apps'] }
      expect(ks(yazma(yol('tsconfig.json'), JSON.stringify(yeni, null, 2))).kod).toBe(0)
    })

    it('kök eslint: global ignores dizisine yalnız "apps/**" eklemek serbest', () => {
      const r = ks(duzenle(yol('eslint.config.cjs'), SON_IGNORE, '"tests/**", "apps/**"]'))
      expect(r.kod, r.stderr).toBe(0)
    })

    it('worktree düzeni (.git DOSYA) ve CRLF diskte çok satırlı old_string ile de serbest', () => {
      const r = ks(duzenle(agacYol('tsconfig.json'), `${SON_EXCLUDE}\n  ]`, `${SON_EXCLUDE},\n    "apps"\n  ]`))
      expect(r.kod, r.stderr).toBe(0)
      expect(ks(yazma(agacYol('apps/site/tsconfig.json'), '{}\n')).kod, '.git dosyalı ağaçta apps/site bloklandı').toBe(0)
      expect(ks(duzenle(agacYol('eslint.config.cjs'), SON_IGNORE, '"tests/**", "apps/**"]')).kod).toBe(0)
    })

    it('apps/site altındaki ayar dosyaları serbest (tsconfig, eslint, lint-staged)', () => {
      for (const d of ['apps/site/tsconfig.json', 'apps/site/tsconfig.build.json', 'apps/site/eslint.config.cjs', 'apps/site/.lintstagedrc.json']) {
        const r = ks(yazma(yol(d), '{}\n'))
        expect(r.kod, `apps/site ayarı bloklandı: ${d}`).toBe(0)
      }
    })
  })

  describe('BLOKLANIR kolu', () => {
    it('kök tsconfig: "apps" ile birlikte gizlenmiş başka değişiklik bloklanır', () => {
      const yuk = {
        tool_name: 'MultiEdit',
        tool_input: {
          file_path: yol('tsconfig.json'),
          edits: [
            { old_string: SON_EXCLUDE, new_string: `${SON_EXCLUDE},\n    "apps"` },
            { old_string: '"strict": true', new_string: '"strict": false' },
          ],
        },
      }
      expect(ks(yuk).kod, 'strict gevşetmesi istisnayla geçti').toBe(2)
    })

    it('kök tsconfig: "apps" dışında bir dışlama ya da dışlama silme bloklanır', () => {
      expect(ks(duzenle(yol('tsconfig.json'), SON_EXCLUDE, `${SON_EXCLUDE},\n    "src"`)).kod).toBe(2)
      expect(ks(duzenle(yol('tsconfig.json'), `"supabase",\n`, `"apps",\n`)).kod, 'silme+ekleme geçti').toBe(2)
      expect(ks(duzenle(yol('tsconfig.json'), SON_EXCLUDE, `${SON_EXCLUDE},\n    "apps",\n    "apps"`)).kod).toBe(2)
    })

    it('kök tsconfig: "apps"ı include dizisine eklemek bloklanır', () => {
      expect(ks(duzenle(yol('tsconfig.json'), '"**/*.tsx"', '"**/*.tsx",\n    "apps"')).kod).toBe(2)
    })

    it('kök eslint: "apps/**" ile birlikte kural gevşetmesi bloklanır', () => {
      const yuk = {
        tool_name: 'MultiEdit',
        tool_input: {
          file_path: yol('eslint.config.cjs'),
          edits: [
            { old_string: SON_IGNORE, new_string: '"tests/**", "apps/**"]' },
            { old_string: '"tailwindcss/no-arbitrary-value": "error"', new_string: '"tailwindcss/no-arbitrary-value": "off"' },
          ],
        },
      }
      expect(ks(yuk).kod, 'kural gevşetmesi istisnayla geçti').toBe(2)
    })

    it('kök eslint: başka bir yol eklemek ya da "apps/**"ı files dizisine koymak bloklanır', () => {
      expect(ks(duzenle(yol('eslint.config.cjs'), SON_IGNORE, '"tests/**", "src/**"]')).kod).toBe(2)
      expect(ks(duzenle(yol('eslint.config.cjs'), 'files: ["**/*.cjs"]', 'files: ["**/*.cjs", "apps/**"]')).kod).toBe(2)
    })

    it('kökteki diğer ayarlar ve alt klasör ayarları yine bloklu', () => {
      expect(ks(yazma(yol('tsconfig.build.json'), '{}')).kod).toBe(2)
      expect(ks(yazma(yol('.lintstagedrc.json'), '{}')).kod).toBe(2)
      expect(ks(yazma(yol('packages/x/tsconfig.json'), '{}')).kod).toBe(2)
      expect(ks(yazma(yol('apps/admin/tsconfig.json'), '{}')).kod, 'apps/site dışı apps altı geçti').toBe(2)
      expect(ks(yazma(yol('apps/sitex/tsconfig.json'), '{}')).kod, 'apps/sitex geçti').toBe(2)
      expect(ks(yazma(yol('apps/site-kopya/eslint.config.cjs'), '{}')).kod, 'apps/site-kopya geçti').toBe(2)
      expect(ks(yazma(yol('packages/y/apps/site/tsconfig.json'), '{}')).kod, 'iç içe apps/site geçti').toBe(2)
    })

    it('kök eslint: kural taşıyan bloğun ignores dizisine "apps/**" bloklanır (yalnız global ignores)', () => {
      const admin = '"src/views/admin/AdminInventoryReportPage.tsx"]'
      expect(ks(duzenle(yol('eslint.config.cjs'), admin, '"src/views/admin/AdminInventoryReportPage.tsx", "apps/**"]')).kod).toBe(2)
    })

    it('başka bir depodaki apps/site ve kök ayarlar istisnadan yararlanamaz', () => {
      const b = (p: string) => path.join(baska, p).replace(/\\/g, '/')
      expect(ks(yazma(b('apps/site/tsconfig.json'), '{}\n')).kod, 'başka depoda apps/site geçti').toBe(2)
      fs.copyFileSync(path.join(sahte, 'tsconfig.json'), path.join(baska, 'tsconfig.json'))
      const r = ks(duzenle(b('tsconfig.json'), SON_EXCLUDE, `${SON_EXCLUDE},\n    "apps"`))
      expect(r.kod, 'başka depoda kök tsconfig geçti').toBe(2)
    })

    it('apps/site bağlantı (junction/symlink) ile başka klasöre takılırsa istisna uygulanmaz', () => {
      const hedef = path.join(sahte, 'src', 'baglanti-hedefi')
      fs.mkdirSync(hedef, { recursive: true })
      fs.mkdirSync(path.join(sahte, 'apps'), { recursive: true })
      const bag = path.join(sahte, 'apps', 'site')
      try {
        fs.symlinkSync(hedef, bag, 'junction')
        expect(ks(yazma(yol('apps/site/tsconfig.json'), '{}\n')).kod, 'bağlantı üzerinden src altına yazım geçti').toBe(2)
      } finally {
        // Yalnız bağlantı kaldırılır, özyinelemeli silme bağlantıdan geçmez (karar 88 dersi).
        try { fs.unlinkSync(bag) } catch { fs.rmdirSync(bag) }
      }
    })

    it('global ignores şartının İKİ yarısı da ayrı ayrı ölçülür (sentetik config)', () => {
      // Gerçek dosyada iki şart (nesne `{ ignores` ile başlar, dizi kapanınca nesne biter)
      // birbirini örter; mutant ölçümünde ikisi de tek başına yaşadı. Bu kol her birini
      // tek başına öldürür.
      const sentetik = fs.mkdtempSync(path.join(os.tmpdir(), 'protect-config-sentetik-'))
      try {
        // Sahte deponun worktree'si: istisna yalnız kancanın kendi deposuna uygulanır.
        fs.writeFileSync(path.join(sentetik, '.git'), `gitdir: ${path.join(sahte, '.git', 'worktrees', 'x')}\n`)
        const dosya = path.join(sentetik, 'eslint.config.cjs').replace(/\\/g, '/')
        fs.writeFileSync(dosya, [
          'module.exports = [',
          '  { ignores: ["a/**"], rules: { "x": "error" } },',
          '  { files: ["b/**"], ignores: ["c/**"] },',
          '  { ignores: ["d/**"] },',
          ']',
          '',
        ].join('\n'))
        expect(ks(duzenle(dosya, '"a/**"]', '"a/**", "apps/**"]')).kod, 'kurallı nesnenin başındaki ignores geçti').toBe(2)
        expect(ks(duzenle(dosya, '"c/**"]', '"c/**", "apps/**"]')).kod, 'files taşıyan nesnenin sonundaki ignores geçti').toBe(2)
        expect(ks(duzenle(dosya, '"d/**"]', '"d/**", "apps/**"]')).kod, 'tek anahtarlı global ignores bloklandı').toBe(0)
      } finally {
        fs.rmSync(sentetik, { recursive: true, force: true })
      }
    })

    it('istisna yolunda beklenmeyen hata bloka düşer (aşırı iç içe JSON)', () => {
      const eski = JSON.parse(fs.readFileSync(yol('tsconfig.json'), 'utf8')) as { exclude: string[] }
      const govde = JSON.stringify({ ...eski, exclude: [...eski.exclude, 'apps'] })
      const derin = govde.slice(0, -1) + ',"x":' + '['.repeat(5000) + ']'.repeat(5000) + '}'
      expect(ks(yazma(yol('tsconfig.json'), derin)).kod).toBe(2)
    })

    it('yol hilesi ve depo kökü bulunamayan yer istisnadan yararlanamaz', () => {
      expect(ks(yazma(`${sahte.replace(/\\/g, '/')}/apps/site/../../tsconfig.json`, '{}')).kod, '.. ile köke çıkış geçti').toBe(2)
      const r = ks(yazma(path.join(gitsiz, 'apps/site/tsconfig.json').replace(/\\/g, '/'), '{}'))
      expect(r.kod, '.git olmayan yerde istisna uygulandı').toBe(2)
    })

    it('apps/site ayar dosyası da katman B taramasından geçer', () => {
      const r = ks(yazma(yol('apps/site/eslint.config.cjs'), `/* ${yasak.lintSustur} */\nmodule.exports = []\n`))
      expect(r.kod, 'apps/site içinde yasak kalıp geçti').toBe(2)
    })
  })
})
