import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

/**
 * INV-CI-INSTALL-1 — ağdan indiren CI adımı SINIRSIZ olamaz.
 *
 * NİÇİN VAR (2026-08-19 · ölçüldü, varsayılmadı)
 *
 * Filo bir sabah kod kusuru olmadan kilitlendi. Belirti "iş kırmızı" DEĞİLDİ —
 * iş **asılı kaldı ve 25 dakikalık bütçesini yedi**. Üç bağımsız koşumda
 * (32225114226 · 32225609438 · 32224496574) `admin-smoke` işi tek ve aynı adımda,
 * `playwright install --with-deps chromium`, ~24,5 dakika hiçbir çıktı üretmeden
 * bekledi. Sağlıklı karşılaştırma koşumunda (32229863553) aynı adım 1dk18sn.
 *
 * Asılan parça tarayıcı indirmesi değil, `--with-deps`'in çağırdığı apt'ydi
 * (azure aynası erişilemiyor → archive.ubuntu.com → 24 dakika sessizlik).
 * Aynı sınıf `supabase-migrate`'te de yaşandı: "Install PostgreSQL client"
 * 27 dakika asılı kalıp prod migration'ını geciktirdi. Yani kusur tek bir iş
 * akışına ait değil, KOŞUCUDAKİ apt'nin varsayılan davranışına: zaman aşımı yok.
 *
 * Bu kapı, düzeltmenin SONRADAN geri sızmasını engeller. Cetvel:
 * `docs/standards/ci-runner-install-standard.md`.
 *
 * ── ÖLÇÜM YÜZEYİ ────────────────────────────────────────────────────────────
 * `node:fs` bilinçli tercih: `import.meta.glob` nokta-dizinlerde anahtar biçimini
 * değiştiriyor ve tam-anahtar araması sessizce `undefined` dönüyor (INV-CI-1'in
 * başlığında ölçülmüş tuzak). Anahtarları burada BİZ üretiyoruz.
 */
const WORKFLOW_DIR = path.resolve(__dirname, '../../../.github/workflows')

/** Sarmalayıcı — kural 2'nin tek geçerli taşıyıcısı. */
const SARMALAYICI = 'scripts/ci/retry-bounded.sh'

/**
 * Ağdan indiren komutlar. Liste bilerek DAR: yanlış-kırmızı da bir kusurdur.
 * Yeni bir indirme biçimi girerse (pip, curl|sh) buraya eklenir.
 */
const INDIREN_KOMUTLAR = [/\bapt-get\b/, /\bplaywright\s+install\b/]

/**
 * MUAFİYETLER — ADLA ve kaldırma koşuluyla. Süresiz muafiyet yok.
 * (Cetvel §3 ile birebir aynı olmalı.)
 */
const MUAF_DOSYALAR = new Set<string>([
  // 2026-08-19: `db-advisor.yml` muafiyeti KALDIRILDI — dosya artık kurallara uyuyor
  // (apt adımı silindi, iş düzeyi zaman sınırı eklendi). Muafiyet listesi BOŞ olmalı;
  // dolduğu anda "niçin" ve "ne zaman silinecek" birlikte yazılır.
])

interface Adim {
  dosya: string
  baslik: string
  metin: string
}

/**
 * Kaba ama KASITLI bir ayrıştırıcı: adım sınırlarını `- ` girintisinden bulur.
 * YAML kütüphanesi eklemiyoruz — kapının kendisi bir bağımlılığa bağlı olmasın;
 * ayrıca burada aranan şey yapı değil, adım metninin İÇERİĞİ.
 */
function adimlariAyikla(dosya: string, kaynak: string): Adim[] {
  const satirlar = kaynak.split(/\r?\n/)
  const adimlar: Adim[] = []
  let mevcut: string[] | null = null
  let mevcutGirinti = -1

  const adimBasi = (s: string) => /^(\s*)-\s+(name|uses|run|id):/.exec(s)

  for (const satir of satirlar) {
    const m = adimBasi(satir)
    const girinti = m ? m[1].length : -1
    if (m && (mevcut === null || girinti <= mevcutGirinti)) {
      if (mevcut) adimlar.push(adimNesnesi(dosya, mevcut))
      mevcut = [satir]
      mevcutGirinti = girinti
      continue
    }
    if (mevcut) mevcut.push(satir)
  }
  if (mevcut) adimlar.push(adimNesnesi(dosya, mevcut))
  return adimlar
}

function adimNesnesi(dosya: string, satirlar: string[]): Adim {
  const metin = satirlar.join('\n')
  const ad = /name:\s*(.+)/.exec(metin)
  return { dosya, baslik: ad ? ad[1].trim() : satirlar[0].trim(), metin }
}

/** Yorum satırları AYIKLANIR — bir açıklamada geçen `apt-get` ihlal değildir. */
function yorumlariSil(metin: string): string {
  return metin
    .split('\n')
    .filter((s) => !/^\s*#/.test(s))
    .join('\n')
}

const dosyalar = readdirSync(WORKFLOW_DIR).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))

describe('INV-CI-INSTALL-1 — ağdan indiren CI adımı sınırlı ve tekrarlı olmalı', () => {
  it('ölçüm yüzeyi boş değil (kapı kendi ön koşulunu doğrular)', () => {
    expect(dosyalar.length).toBeGreaterThan(5)
  })

  it('sarmalayıcı ve apt sertleştirici gerçekten var', () => {
    const kok = path.resolve(__dirname, '../../..')
    expect(readFileSync(path.join(kok, SARMALAYICI), 'utf8')).toContain('retry-bounded')
    expect(readFileSync(path.join(kok, 'scripts/ci/apt-hardening.sh'), 'utf8')).toContain(
      'Acquire::ForceIPv4',
    )
  })

  const ihlaller: string[] = []
  for (const dosya of dosyalar) {
    if (MUAF_DOSYALAR.has(dosya)) continue
    const kaynak = readFileSync(path.join(WORKFLOW_DIR, dosya), 'utf8')
    for (const adim of adimlariAyikla(dosya, kaynak)) {
      const govde = yorumlariSil(adim.metin)
      if (!/^\s*run:/m.test(govde)) continue
      if (!INDIREN_KOMUTLAR.some((re) => re.test(govde))) continue

      if (!/timeout-minutes:/.test(govde)) {
        ihlaller.push(`${dosya} :: ${adim.baslik} — timeout-minutes YOK (cetvel §2.1)`)
      }
      if (!govde.includes(SARMALAYICI)) {
        ihlaller.push(`${dosya} :: ${adim.baslik} — ${SARMALAYICI} ile koşmuyor (cetvel §2.2)`)
      }
    }
  }

  it('sınırsız ya da tekrarsız kurulum adımı yok', () => {
    expect(ihlaller).toEqual([])
  })

  /**
   * KEMER ARİTMETİĞİ — dış kemer içtekini KESMEMELİ.
   *
   * İlk sürümde bu kuralı yazmıştım ama kendim ihlal ettim: `retry-bounded.sh 300 3`
   * en kötü 300x3 + 2x10 = 920sn (15,3dk) sürebilirken adıma 12 dakika vermiştim.
   * Yani üçüncü deneme HİÇ koşamazdı — "üç kez dener" iddiası kağıt üstünde kalırdı.
   * Kusur ölçümde değil ARİTMETİKTE'ydi ve ancak yazılınca görülür; bu yüzden kapı.
   */
  const aritmetikIhlalleri: string[] = []
  for (const dosya of dosyalar) {
    if (MUAF_DOSYALAR.has(dosya)) continue
    const kaynak = readFileSync(path.join(WORKFLOW_DIR, dosya), 'utf8')
    for (const adim of adimlariAyikla(dosya, kaynak)) {
      const govde = yorumlariSil(adim.metin)
      const sarmal = /retry-bounded\.sh\s+(\d+)\s+(\d+)/.exec(govde)
      if (!sarmal) continue
      const sinirSn = Number(sarmal[1])
      const deneme = Number(sarmal[2])
      const enKotuSn = sinirSn * deneme + 10 * (deneme - 1) // 10sn = denemeler arası bekleme
      const dakika = /timeout-minutes:\s*(\d+)/.exec(govde)
      if (!dakika) continue // kapsam dışı: yukarıdaki iddia zaten yakalıyor
      const butceSn = Number(dakika[1]) * 60
      if (butceSn <= enKotuSn) {
        aritmetikIhlalleri.push(
          `${dosya} :: ${adim.baslik} — timeout-minutes ${dakika[1]} (${butceSn}sn) ` +
            `sarmalayıcının en kötü süresinden (${enKotuSn}sn) KÜÇÜK; son deneme hiç koşamaz.`,
        )
      }
    }
  }

  it('dış kemer (timeout-minutes) sarmalayıcının son denemesini kesmiyor', () => {
    expect(aritmetikIhlalleri).toEqual([])
  })

  it('muafiyetteki dosya gerçekten var (ölü muafiyet birikmesin)', () => {
    for (const muaf of MUAF_DOSYALAR) expect(dosyalar).toContain(muaf)
  })
})

/**
 * INV-CI-INSTALL-2 — `apt-hardening.sh` imajın hazır getirdiği Microsoft apt kaynağını devre dışı bırakır (ALT-334).
 *
 * NİÇİN VAR (2026-12-17 · ölçüldü, varsayılmadı)
 *
 * `yeni-site` iş akışının `tarayici` işi (iş 154189351614, koşu 50019589377, ubuntu-26.04 imaj 20261129.15, ilgisiz bir PR)
 * "Playwright Chromium (sistem bagimliliklariyla)" adımında iki denemede de `apt-get update` aşamasında düştü:
 * `packages.microsoft.com ... InRelease 403 Forbidden` ve `... is no longer signed`. apt tek bir kaynağın alınamamasını hata
 * sayar; bizim hiç kullanmadığımız depo bütün kurulum adımını kırmızı yaptı. Betik artık `.list` / `.sources` dosyalarını
 * kenara alır ve `sources.list` içindeki satırı yorumlar. Bu blok betiği GERÇEK bash ile, sahte bir apt köküyle koşturur
 * (betik gövdesindeki `grep` / `sed` / `mv` davranışı yalnız böyle ölçülür; metne bakan test deseni yanlış yerde de eşler).
 *
 * KANCA (dar): `VENTHUB_APT_DIZINI` apt kökünü değiştirir; `sudo` yerine PATH'e konan sahte bir `sudo` (`exec "$@"`) girer.
 * bash yoksa test ATLANMAZ, KIRMIZI verir: atlanan bir kapı ölçmez (Windows'ta Git for Windows'un bash'i gerekir).
 */
const APT_SERTLESTIRME = 'scripts/ci/apt-hardening.sh'
const KOK_DIZIN = path.resolve(__dirname, '../../..')
const ileriEgik = (p: string): string => p.replace(/\\/g, '/')

let bashOnbellek: string | null = null
/** Windows'ta yalnız Git for Windows'un bash'i kabul edilir (PATH'teki `bash` WSL olabilir: yollar uyuşmaz). Bulunamazsa FIRLATIR. */
function bashYolu(): string {
  if (bashOnbellek) return bashOnbellek
  const adaylar =
    process.platform === 'win32'
      ? ['C:/Program Files/Git/bin/bash.exe', `${ileriEgik(process.env.LOCALAPPDATA ?? '')}/Programs/Git/bin/bash.exe`]
      : ['bash']
  for (const aday of adaylar) {
    try {
      if (path.isAbsolute(aday) && !existsSync(aday)) continue
      execFileSync(aday, ['-c', 'exit 0'], { stdio: 'ignore' })
      bashOnbellek = aday
      return aday
    } catch {
      /* sonraki aday */
    }
  }
  throw new Error(`bash bulunamadı (denenen: ${adaylar.join(', ')}); bu kapı bash olmadan ATLANMAZ, kurulum eksikliği kırmızıdır`)
}

const SAHTE_SUDO = '#!/usr/bin/env bash\nexec "$@"\n'

/** İmajdaki gerçek biçimler: Microsoft'un tek satırlık `.list` dosyası ve deb822 `.sources` biçimi. */
const MS_LIST = 'deb [arch=amd64,arm64,armhf signed-by=/usr/share/keyrings/microsoft-prod.gpg] https://packages.microsoft.com/ubuntu/26.04/prod resolute main\n'
const MS_SOURCES =
  'Types: deb\nURIs: https://packages.microsoft.com/repos/azure-cli/\nSuites: resolute\nComponents: main\nSigned-By: /etc/apt/keyrings/microsoft.gpg\n'
const UBUNTU_SOURCES =
  'Types: deb\nURIs: http://azure.archive.ubuntu.com/ubuntu/\nSuites: resolute resolute-updates\nComponents: main restricted universe multiverse\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n'
const CHROME_LIST = 'deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main\n'
/** "microsoft" sözcüğü geçen ama `packages.microsoft.com` OLMAYAN kaynak: desen çok geniş yazılırsa yanlış eşler. */
const AYNA_LIST = 'deb https://mirror.example.org/microsoft-mirror/ubuntu resolute main\n'

interface AptOrtami {
  apt: string
  sudoDizini: string
}

interface AptSonucu {
  status: number
  stdout: string
  stderr: string
}

describe('INV-CI-INSTALL-2 — apt-hardening.sh Microsoft apt kaynağını devre dışı bırakır (gerçek bash, sahte apt kökü)', () => {
  const temizlenecek: string[] = []
  afterEach(() => {
    while (temizlenecek.length > 0) rmSync(temizlenecek.pop() as string, { recursive: true, force: true })
  })

  /** Sahte apt kökü kurar. `dosyalar` anahtarları apt köküne göredir (`sources.list.d/x.list`). */
  function kur(dosyalar: Record<string, string>, secenek: { kaynakDizini?: boolean } = {}): AptOrtami {
    const kok = mkdtempSync(path.join(os.tmpdir(), 'vh-apt-hardening-'))
    temizlenecek.push(kok)
    const apt = path.join(kok, 'apt')
    const sudoDizini = path.join(kok, 'bin')
    mkdirSync(path.join(apt, 'apt.conf.d'), { recursive: true })
    mkdirSync(sudoDizini, { recursive: true })
    if (secenek.kaynakDizini !== false) mkdirSync(path.join(apt, 'sources.list.d'), { recursive: true })
    writeFileSync(path.join(sudoDizini, 'sudo'), SAHTE_SUDO, { mode: 0o755 })
    for (const [yol, icerik] of Object.entries(dosyalar)) writeFileSync(path.join(apt, yol), icerik)
    return { apt, sudoDizini }
  }

  function kos(ortam: AptOrtami): AptSonucu {
    // Windows'ta ortam anahtarı `Path` olabilir: ikinci bir `PATH` eklemek çocuk sürecte hangisinin kazanacağını belirsiz bırakır.
    const pathAnahtari = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    const s = spawnSync(bashYolu(), [ileriEgik(path.join(KOK_DIZIN, APT_SERTLESTIRME))], {
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        VENTHUB_APT_DIZINI: ileriEgik(ortam.apt),
        [pathAnahtari]: `${ileriEgik(ortam.sudoDizini)}${path.delimiter}${process.env[pathAnahtari] ?? ''}`,
        MSYS_NO_PATHCONV: '1',
      },
    })
    return { status: s.status ?? -1, stdout: s.stdout ?? '', stderr: s.stderr ?? '' }
  }

  const oku = (ortam: AptOrtami, goreli: string): string => readFileSync(path.join(ortam.apt, goreli), 'utf8')
  const var_ = (ortam: AptOrtami, goreli: string): boolean => existsSync(path.join(ortam.apt, goreli))
  const KENAR = '.venthub-devre-disi'

  it('microsoft-prod.list kenara alınır (silinmez), günlüğe bir satır yazılır, çıkış 0', () => {
    const o = kur({ 'sources.list.d/microsoft-prod.list': MS_LIST })
    const s = kos(o)
    expect(s.status, s.stderr).toBe(0)
    expect(var_(o, 'sources.list.d/microsoft-prod.list')).toBe(false)
    expect(oku(o, `sources.list.d/microsoft-prod.list${KENAR}`)).toBe(MS_LIST)
    const satirlar = s.stdout.split('\n').filter((l) => l.includes('Microsoft kaynagi kenara alindi'))
    expect(satirlar).toHaveLength(1)
    expect(satirlar[0]).toContain('microsoft-prod.list')
    expect(s.stdout).not.toContain('kaldirilacak kaynak yok')
  })

  it('.sources (deb822) biçimi de kenara alınır', () => {
    const o = kur({ 'sources.list.d/azure-cli.sources': MS_SOURCES })
    const s = kos(o)
    expect(s.status, s.stderr).toBe(0)
    expect(var_(o, 'sources.list.d/azure-cli.sources')).toBe(false)
    expect(oku(o, `sources.list.d/azure-cli.sources${KENAR}`)).toBe(MS_SOURCES)
  })

  it('Microsoft dışı kaynak dokunulmadan kalır; Microsoft dosyası yine kenara alınır', () => {
    const korunan: Record<string, string> = {
      'sources.list.d/ubuntu.sources': UBUNTU_SOURCES,
      'sources.list.d/google-chrome.list': CHROME_LIST,
      'sources.list.d/mirror.list': AYNA_LIST,
    }
    const o = kur({ ...korunan, 'sources.list.d/microsoft-prod.list': MS_LIST, 'sources.list.d/azure-cli.sources': MS_SOURCES })
    const s = kos(o)
    expect(s.status, s.stderr).toBe(0)
    for (const [yol, icerik] of Object.entries(korunan)) {
      expect(var_(o, yol), `${yol} yerinde olmalı`).toBe(true)
      expect(oku(o, yol), `${yol} içeriği değişmemeli`).toBe(icerik)
      expect(var_(o, `${yol}${KENAR}`), `${yol} kenara alınmamalı`).toBe(false)
    }
    expect(var_(o, `sources.list.d/microsoft-prod.list${KENAR}`)).toBe(true)
    expect(var_(o, `sources.list.d/azure-cli.sources${KENAR}`)).toBe(true)
    expect(readdirSync(path.join(o.apt, 'sources.list.d')).sort()).toEqual(
      [
        'azure-cli.sources' + KENAR,
        'google-chrome.list',
        'microsoft-prod.list' + KENAR,
        'mirror.list',
        'ubuntu.sources',
      ].sort(),
    )
  })

  it('yalnız yorum satırında geçen Microsoft girdisine dokunulmaz (etkin satır koşulu)', () => {
    const yorumlu = `# ${MS_LIST}`
    const o = kur({ 'sources.list.d/eski-microsoft.list': yorumlu })
    const s = kos(o)
    expect(s.status, s.stderr).toBe(0)
    expect(oku(o, 'sources.list.d/eski-microsoft.list')).toBe(yorumlu)
    expect(var_(o, `sources.list.d/eski-microsoft.list${KENAR}`)).toBe(false)
    expect(s.stdout).toContain('kaldirilacak kaynak yok')
  })

  it('kaynak yokken çıkış 0 ve "kaldirilacak kaynak yok" yazılır; ayar dosyası yine yazılır', () => {
    const bos = kur({})
    const s = kos(bos)
    expect(s.status, s.stderr).toBe(0)
    expect(s.stdout).toContain('kaldirilacak kaynak yok')
    expect(oku(bos, 'apt.conf.d/99-venthub-ci')).toContain('Acquire::ForceIPv4')

    // sources.list.d hiç yok
    const dizinsiz = kur({}, { kaynakDizini: false })
    const d = kos(dizinsiz)
    expect(d.status, d.stderr).toBe(0)
    expect(d.stdout).toContain('kaldirilacak kaynak yok')

    // yalnız Microsoft dışı kaynaklar var
    const ubuntu = kur({ 'sources.list.d/ubuntu.sources': UBUNTU_SOURCES, 'sources.list': 'deb http://archive.ubuntu.com/ubuntu resolute main\n' })
    const u = kos(ubuntu)
    expect(u.status, u.stderr).toBe(0)
    expect(u.stdout).toContain('kaldirilacak kaynak yok')
    expect(oku(ubuntu, 'sources.list.d/ubuntu.sources')).toBe(UBUNTU_SOURCES)
    expect(oku(ubuntu, 'sources.list')).toBe('deb http://archive.ubuntu.com/ubuntu resolute main\n')
  })

  it('sources.list içindeki Microsoft satırı yorumlanır; dosya ve diğer satırlar korunur', () => {
    const ubuntuSatiri = 'deb http://archive.ubuntu.com/ubuntu resolute main universe'
    const eskiYorum = '# deb https://packages.microsoft.com/repos/eski stable main'
    const o = kur({
      'sources.list': [ubuntuSatiri, 'deb [arch=amd64] https://packages.microsoft.com/repos/code stable main', eskiYorum, ''].join('\n'),
    })
    const s = kos(o)
    expect(s.status, s.stderr).toBe(0)
    const satirlar = oku(o, 'sources.list').split('\n')
    expect(satirlar).toEqual([
      ubuntuSatiri,
      '# venthub-devre-disi: deb [arch=amd64] https://packages.microsoft.com/repos/code stable main',
      eskiYorum, // zaten yorum: ikinci kez yorumlanmaz
      '',
    ])
    expect(var_(o, `sources.list${KENAR}`)).toBe(false)
    expect(s.stdout).toContain('Microsoft kaynagi yorumlandi')
  })

  it('karma dosya (Microsoft + başka kaynak) bütünüyle kenara alınır ve uyarı basılır', () => {
    const karma = `${CHROME_LIST}${MS_LIST}`
    const o = kur({ 'sources.list.d/karma.list': karma })
    const s = kos(o)
    expect(s.status, s.stderr).toBe(0)
    expect(var_(o, 'sources.list.d/karma.list')).toBe(false)
    expect(oku(o, `sources.list.d/karma.list${KENAR}`)).toBe(karma)
    expect(s.stdout).toContain('::warning title=apt-hardening::')
    expect(s.stdout).toContain('karma.list')
  })

  it('ikinci koşuda yapılacak iş kalmaz (idempotent), çıkış 0', () => {
    const o = kur({ 'sources.list.d/microsoft-prod.list': MS_LIST, 'sources.list': `deb https://packages.microsoft.com/x stable main\n` })
    expect(kos(o).status).toBe(0)
    const ikinci = kos(o)
    expect(ikinci.status, ikinci.stderr).toBe(0)
    expect(ikinci.stdout).toContain('kaldirilacak kaynak yok')
    expect(oku(o, 'sources.list')).toBe('# venthub-devre-disi: deb https://packages.microsoft.com/x stable main\n')
  })
})

/**
 * INV-CI-INSTALL-3 — apt kullanan HER iş, kendi koşucusunda önce `apt-hardening.sh`'i çağırır (ALT-334).
 *
 * Microsoft kaynağını devre dışı bırakan düzeltme yalnız o betiği çağıran işlerde işler. `--with-deps` / `install-deps` /
 * `apt-get` kullanıp betiği çağırmayan bir iş (ya da betiği ondan SONRA çağıran, ya da betiği başka bir işte çağıran) aynı
 * 403 ile düşer. Ölçüm 2026-12-17: dört iş akışı betiği çağırıyor (canli-kanit-tek-sefer, e2e-smoke, yeni-site, yeni-site-canli)
 * ve hiçbir iş akışı apt'yi betiksiz kullanmıyor; bu blok o durumun SONRADAN bozulmasını engeller.
 * Her iş ayrı koşucudur: bir işteki sertleştirme başka işi korumaz, bu yüzden dosya `jobs:` altındaki iş anahtarlarına bölünür.
 */
const APT_KULLANAN_KOMUTLAR = [/--with-deps\b/, /\binstall-deps\b/, /\bapt-get\b/, /\bapt\s+(?:install|update|upgrade)\b/]

/** Dosyayı `jobs:` altındaki iki boşluk girintili iş anahtarlarına böler; `jobs:` yoksa dosyanın tamamı tek parçadır. */
function islereBol(kaynak: string): string[] {
  const satirlar = kaynak.split(/\r?\n/)
  const jobsIndeks = satirlar.findIndex((s) => /^jobs:\s*$/.test(s))
  if (jobsIndeks < 0) return [kaynak]
  const parcalar: string[][] = []
  for (const satir of satirlar.slice(jobsIndeks + 1)) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(satir)) parcalar.push([satir])
    else if (parcalar.length > 0) parcalar[parcalar.length - 1].push(satir)
  }
  return parcalar.map((p) => p.join('\n'))
}

/** apt kullanıp aynı işte ÖNCE sertleştirme çağırmayan adımların başlıkları. `kullanilan`: apt kullanan adım sayısı (kapı boş kalmasın). */
function aptSertlestirmesizAdimlar(dosya: string, kaynak: string): { ihlaller: string[]; kullanilan: number } {
  const ihlaller: string[] = []
  let kullanilan = 0
  for (const is of islereBol(kaynak)) {
    let sertlesti = false
    for (const adim of adimlariAyikla(dosya, is)) {
      const govde = yorumlariSil(adim.metin)
      if (!/^\s*run:/m.test(govde)) continue
      const sertIndeks = govde.indexOf(APT_SERTLESTIRME)
      const aptIndeks = Math.min(
        ...APT_KULLANAN_KOMUTLAR.map((re) => re.exec(govde)?.index ?? Number.POSITIVE_INFINITY),
      )
      if (aptIndeks !== Number.POSITIVE_INFINITY) {
        kullanilan += 1
        if (!(sertlesti || (sertIndeks >= 0 && sertIndeks < aptIndeks))) {
          ihlaller.push(`${dosya} :: ${adim.baslik} — apt kullanıyor ama bu işte ÖNCE ${APT_SERTLESTIRME} çağrılmıyor`)
        }
      }
      if (sertIndeks >= 0) sertlesti = true
    }
  }
  return { ihlaller, kullanilan }
}

describe('INV-CI-INSTALL-3 — apt kullanan her iş, önce apt-hardening.sh çağırır', () => {
  it('gerçek iş akışlarında apt betiksiz kullanılmıyor (ve kapı boş değil)', () => {
    const ihlaller: string[] = []
    let kullanilan = 0
    for (const dosya of dosyalar) {
      const r = aptSertlestirmesizAdimlar(dosya, readFileSync(path.join(WORKFLOW_DIR, dosya), 'utf8'))
      ihlaller.push(...r.ihlaller)
      kullanilan += r.kullanilan
    }
    expect(kullanilan, 'apt kullanan adım bulunamadı: ayıklayıcı boş kalmış olabilir').toBeGreaterThan(0)
    expect(ihlaller).toEqual([])
  })

  const IS_BASI = 'name: t\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n'
  const SERT_ADIMI = '      - name: apt sertlestirmesi\n        run: bash scripts/ci/apt-hardening.sh\n'
  const APT_ADIMI = '      - name: tarayici\n        run: pnpm exec playwright install --with-deps chromium\n'

  it('kapı bilerek bozuk girdiyle KIRMIZI verir (kendi kendini kanıtlar)', () => {
    // Sağlam: önce sertleştirme, sonra apt.
    expect(aptSertlestirmesizAdimlar('iyi.yml', `${IS_BASI}${SERT_ADIMI}${APT_ADIMI}`).ihlaller).toEqual([])
    // Sertleştirme hiç yok.
    expect(aptSertlestirmesizAdimlar('yok.yml', `${IS_BASI}${APT_ADIMI}`).ihlaller).toHaveLength(1)
    // Sertleştirme apt'den SONRA.
    expect(aptSertlestirmesizAdimlar('sonra.yml', `${IS_BASI}${APT_ADIMI}${SERT_ADIMI}`).ihlaller).toHaveLength(1)
    // Sertleştirme BAŞKA işte: her iş ayrı koşucudur.
    const ikinciIs = `  b:\n    runs-on: ubuntu-latest\n    steps:\n${APT_ADIMI}`
    expect(aptSertlestirmesizAdimlar('baska-is.yml', `${IS_BASI}${SERT_ADIMI}${ikinciIs}`).ihlaller).toHaveLength(1)
    // Aynı adımda ama apt'den sonra çağrılmış.
    const ayniAdim = '      - name: tek\n        run: |\n          apt-get install -y x\n          bash scripts/ci/apt-hardening.sh\n'
    expect(aptSertlestirmesizAdimlar('ayni-adim-sonra.yml', `${IS_BASI}${ayniAdim}`).ihlaller).toHaveLength(1)
  })

  it('yorum satırında geçen apt ihlal sayılmaz, sertleştirme adımının kendisi apt sayılmaz', () => {
    const yorumlu = '      - name: x\n        run: |\n          # apt-get install -y x\n          echo tamam\n'
    expect(aptSertlestirmesizAdimlar('yorum.yml', `${IS_BASI}${yorumlu}`)).toEqual({ ihlaller: [], kullanilan: 0 })
    expect(aptSertlestirmesizAdimlar('sert.yml', `${IS_BASI}${SERT_ADIMI}`)).toEqual({ ihlaller: [], kullanilan: 0 })
  })
})

/**
 * INV-CI-INSTALL-4 (ALT-377, 23 Aralık 2026): sınır dolunca `timeout` yalnız kendi grubunu öldürür; `sudo apt-get` yeni oturumda
 * yaşamaya devam eder, dpkg kilidini tutar ve ikinci deneme "Could not get lock /var/lib/dpkg/lock-frontend" ile düşer (aynı gün iki kez).
 * Sarmalayıcı zaman aşımından sonra artakalan apt/dpkg süreçlerini öldürüp `dpkg --configure -a` koşmalı. Gerçek bash, sahte pgrep/sudo.
 */
describe('INV-CI-INSTALL-4 — retry-bounded zaman aşımında artakalan apt süreçlerini temizler', () => {
  const temizlenecek: string[] = []
  afterEach(() => {
    while (temizlenecek.length > 0) rmSync(temizlenecek.pop() as string, { recursive: true, force: true })
  })

  function kos(pgrepVar: boolean, komut: string): { status: number; gunluk: string; stdout: string } {
    const kok = mkdtempSync(path.join(os.tmpdir(), 'vh-retry-apt-'))
    temizlenecek.push(kok)
    const bin = path.join(kok, 'bin')
    mkdirSync(bin, { recursive: true })
    const gunluk = path.join(kok, 'sudo.log')
    writeFileSync(path.join(bin, 'sudo'), `#!/usr/bin/env bash\necho "$@" >> "${ileriEgik(gunluk)}"\n`, { mode: 0o755 })
    writeFileSync(path.join(bin, 'pgrep'), `#!/usr/bin/env bash\nexit ${pgrepVar ? 0 : 1}\n`, { mode: 0o755 })
    const pathAnahtari = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    const isaret = ileriEgik(path.join(kok, 'isaret'))
    const s = spawnSync(
      bashYolu(),
      [ileriEgik(path.join(KOK_DIZIN, SARMALAYICI)), '1', '2', '--', 'bash', '-c', komut.replaceAll('ISARET', isaret)],
      {
        encoding: 'utf8',
        timeout: 90_000,
        env: { ...process.env, [pathAnahtari]: `${ileriEgik(bin)}${path.delimiter}${process.env[pathAnahtari] ?? ''}`, MSYS_NO_PATHCONV: '1' },
      },
    )
    return { status: s.status ?? -1, gunluk: existsSync(gunluk) ? readFileSync(gunluk, 'utf8') : '', stdout: s.stdout ?? '' }
  }

  // İlk deneme sınırı aşar (uyur), ikincisi işaret dosyası sayesinde başarır.
  const ILK_ASAR = 'if [ -f "ISARET" ]; then exit 0; else touch "ISARET"; sleep 20; fi'

  it('zaman aşımı + artakalan apt varken TERM, KILL ve dpkg --configure -a çağrılır; ikinci deneme geçer', () => {
    const s = kos(true, ILK_ASAR)
    expect(s.status).toBe(0)
    expect(s.gunluk).toMatch(/pkill -TERM -x apt-get\|apt\|dpkg/)
    expect(s.gunluk).toMatch(/pkill -KILL -x apt-get\|apt\|dpkg/)
    expect(s.gunluk).toMatch(/dpkg --configure -a/)
  })

  it('artakalan apt yoksa hiçbir sudo çağrısı yapılmaz', () => {
    const s = kos(false, ILK_ASAR)
    expect(s.status).toBe(0)
    expect(s.gunluk).toBe('')
  })

  it('zaman aşımı değil, sıradan hata kodunda apt temizliği yapılmaz', () => {
    const s = kos(true, 'if [ -f "ISARET" ]; then exit 0; else touch "ISARET"; exit 3; fi')
    expect(s.status).toBe(0)
    expect(s.gunluk).toBe('')
  })
})
