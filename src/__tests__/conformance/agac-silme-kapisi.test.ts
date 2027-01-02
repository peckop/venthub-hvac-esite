import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

/**
 * INV-AGAC-SILME-1 · worktree silme kapısı (scripts/hijyen/agac-silme-kapisi.cjs) — ALT-125, Harita HRT-53.
 *
 * Kapı karar üretir, silmez; asıl emniyeti K2 (kayıp) ve K3 (kir) koşullarıdır (cetvel §30: "dal origin'de
 * var ≠ iş yedekli"). Bu test kapıyı GERÇEK geçici depolarda koşar (fikstür değil; uzak + worktree kurulur):
 *   · YÖN: yerel ileri (itilmemiş commit) = kayıp riski; yerel GERİ (uzakta fazla commit) kayıp DEĞİL.
 *   · "Dal origin'de var" yedek sayılmaz: dal uzakta varken yerelde fazladan commit K2'yi düşürür.
 *   · Commit BAŞKA bir uzak ref'te varsa yedeklidir (dal-başı karşılaştırmanın yanlış pozitifi, kapı başlığı).
 *   · K3 izlenmeyen dizinin içindeki dosyaları tek tek sayar (-uall).
 * Sabotaj kolları kapının kopyasını bozar (rev-list yönü ters, -uall yok) ve aynı ölçütün KIRMIZI verdiğini görür;
 * sabotajsız yeşil kanıt sayılmaz (cetvel §8).
 * Kapsam sınırı: K1 (kimlik dosyası) ve K4 (ilan penceresi) burada ölçülmez; ilan dosyası betiğin kendi
 * dizinine yazıldığı için test --ilan KOŞMAZ (gerçek silme-ilani.json'a dokunmamak için).
 */

// Ağır sınıf (§13): ~20 git süreci + 3 betik koşusu; ölçülmüş yerel süre birkaç saniye, 60 sn tavan.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

const KOK = path.resolve(__dirname, '../../..')
const KAPI = path.join(KOK, 'scripts/hijyen/agac-silme-kapisi.cjs')

type Sonuc = {
  ad: string
  karar: string
  engeller: string[]
  erisilemeyenCommit: number | null
  kirli: number | null
  kosullar: { k2_uzakta_var: boolean; k3_temiz: boolean; k5_yoksayilan_uretilmis: boolean }
  yokSayilanUretilmemis: string[] | null
}

let tmp = ''
let ana = ''
const bosKanca = () => path.join(tmp, 'kancasiz')

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', `core.hooksPath=${bosKanca()}`, ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
    },
  })
}

function commit(cwd: string, dosya: string): void {
  fs.writeFileSync(path.join(cwd, dosya), dosya + '\n')
  git(cwd, 'add', dosya)
  git(cwd, 'commit', '-q', '-m', dosya)
}

function worktree(ad: string, dal: string, baz: string): string {
  const yol = path.join(tmp, ad)
  git(ana, 'worktree', 'add', '-q', '-b', dal, yol, baz)
  return yol
}

function kos(betik: string, agaclar: string[]): Sonuc[] {
  const r = spawnSync(process.execPath, [betik, '--agac', agaclar.join(','), '--json'], {
    cwd: ana,
    encoding: 'utf8',
    windowsHide: true,
  })
  // Çıkış 1 = "hiçbiri silinebilir değil" (K4 ilan yok); 2 = kullanım hatası → testin kendisi bozuk.
  expect(r.status, r.stderr).not.toBe(2)
  return (JSON.parse(r.stdout) as { sonuclar: Sonuc[] }).sonuclar
}

const bul = (s: Sonuc[], ad: string) => {
  const x = s.find((y) => y.ad === ad)
  if (!x) throw new Error(`sonuçta ${ad} yok`)
  return x
}

/** Kapının kopyasını temp'e yazar; `bozan` metni değiştirir. Değişmezse sabotaj sessizce boşa gider → hata. */
function sabotajliKopya(ad: string, bozan: (s: string) => string): string {
  const orijinal = fs.readFileSync(KAPI, 'utf8')
  const bozuk = bozan(orijinal)
  if (bozuk === orijinal) throw new Error(`sabotaj ${ad}: kaynakta hedef metin bulunamadı (kapı değişmiş olabilir)`)
  const yol = path.join(tmp, `sabotaj-${ad}.cjs`)
  fs.writeFileSync(yol, bozuk)
  // Kapı kalıp modülünü kendi yanından okur; kopya temp'e yazıldığı için modül de yanına konur (ARC-456 K5).
  fs.copyFileSync(path.join(path.dirname(KAPI), 'uretilen-kalip.cjs'), path.join(tmp, 'uretilen-kalip.cjs'))
  return yol
}

const AGACLAR = ['wt-ileri', 'wt-geri', 'wt-baska-ref', 'wt-temiz', 'wt-kirli']

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agac-silme-'))
  fs.mkdirSync(bosKanca())
  const uzak = path.join(tmp, 'uzak.git')
  ana = path.join(tmp, 'ana')
  execFileSync('git', ['init', '-q', '--bare', uzak], { windowsHide: true })
  execFileSync('git', ['init', '-q', '-b', 'master', ana], { windowsHide: true })
  commit(ana, 'a.txt')
  fs.writeFileSync(path.join(ana, '.gitignore'), 'node_modules/\n.env.local\n')
  git(ana, 'add', '.gitignore')
  git(ana, 'commit', '-q', '-m', 'gitignore')
  git(ana, 'remote', 'add', 'origin', uzak)
  git(ana, 'push', '-q', 'origin', 'master')

  // wt-ileri: dal origin'de VAR ama yerelde 2 itilmemiş commit (yönlü kayıp: yerel ileri).
  const ileri = worktree('wt-ileri', 'ileri', 'master')
  commit(ileri, 'i1.txt')
  git(ileri, 'push', '-q', 'origin', 'ileri')
  commit(ileri, 'i2.txt')
  commit(ileri, 'i3.txt')

  // wt-geri: yerel GERİDE (uzakta fazladan commit var), yerelin her commit'i uzakta → kayıp YOK.
  const geri = worktree('wt-geri', 'geri', 'master')
  commit(geri, 'g1.txt')
  commit(geri, 'g2.txt')
  git(geri, 'push', '-q', 'origin', 'geri')
  git(geri, 'reset', '-q', '--hard', 'HEAD~1')

  // wt-baska-ref: commit kendi upstream'inde yok ama BAŞKA uzak dalda var → yedekli (kayıp 0).
  const baska = worktree('wt-baska-ref', 'baska', 'master')
  commit(baska, 'b1.txt')
  git(baska, 'push', '-q', 'origin', 'HEAD:refs/heads/yedek/baska')

  // wt-temiz: master'dan, hiç değişiklik yok.
  worktree('wt-temiz', 'temiz', 'master')

  // wt-kirli: izlenmeyen BİR dizin içinde 3 dosya (-uall'sız tek satıra katlanır).
  const kirli = worktree('wt-kirli', 'kirli', 'master')
  fs.mkdirSync(path.join(kirli, 'yeni'))
  for (const d of ['x', 'y', 'z']) fs.writeFileSync(path.join(kirli, 'yeni', d + '.txt'), d)

  // K5 (ARC-456): git'in yok saydığı ama commit/status'ta görünmeyen dosyalar.
  const uretilen = worktree('wt-uretilen', 'uretilen', 'master')
  fs.mkdirSync(path.join(uretilen, 'node_modules'))
  fs.writeFileSync(path.join(uretilen, 'node_modules', 'x.js'), 'x')
  const env = worktree('wt-env', 'env', 'master')
  fs.writeFileSync(path.join(env, '.env.local'), 'GIZLI=1\n')
})

afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 })
})

describe('INV-AGAC-SILME-1 · agac-silme-kapisi K2 yönlü kayıp + K3 -uall', () => {
  let s: Sonuc[] = []
  beforeAll(() => {
    s = kos(KAPI, AGACLAR)
  })

  it('dal origin\'de var ama yerel ileri → K2 düşer, 2 commit risk altında', () => {
    const r = bul(s, 'wt-ileri')
    expect(r.erisilemeyenCommit).toBe(2)
    expect(r.kosullar.k2_uzakta_var).toBe(false)
    expect(r.karar).toBe('SILINEMEZ')
  })

  it('yerel geride (uzakta fazla commit) → kayıp değil, K2 geçer', () => {
    const r = bul(s, 'wt-geri')
    expect(r.erisilemeyenCommit).toBe(0)
    expect(r.kosullar.k2_uzakta_var).toBe(true)
  })

  it('commit başka bir uzak ref\'te → yedekli, K2 geçer (dal-başı karşılaştırmanın yanlış pozitifi yok)', () => {
    const r = bul(s, 'wt-baska-ref')
    expect(r.erisilemeyenCommit).toBe(0)
    expect(r.kosullar.k2_uzakta_var).toBe(true)
  })

  it('K3: izlenmeyen dizindeki 3 dosya tek tek sayılır; temiz ağaç 0', () => {
    expect(bul(s, 'wt-kirli').kirli).toBe(3)
    expect(bul(s, 'wt-kirli').kosullar.k3_temiz).toBe(false)
    expect(bul(s, 'wt-temiz').kirli).toBe(0)
    expect(bul(s, 'wt-temiz').kosullar.k3_temiz).toBe(true)
  })

  it('K4 ilan yokken hiçbir ağaç SILINEBILIR değil (kapı tek başına silme yetkisi vermez)', () => {
    for (const r of s) expect(r.karar).toBe('SILINEMEZ')
  })
})

describe('INV-AGAC-SILME-1 · sabotaj: kapı bozulunca aynı ölçüt KIRMIZI', () => {
  it('rev-list yönü ters çevrilirse yerel-ileri kaybı görünmez ve geride ağaç yanlış alarm verir', () => {
    const betik = sabotajliKopya('yon', (k) =>
      k.replace("['rev-list', '--count', 'HEAD', '--not', '--remotes']", "['rev-list', '--count', '--remotes', '--not', 'HEAD']"),
    )
    const s = kos(betik, ['wt-ileri', 'wt-geri'])
    // Doğru kapıda 2 ve 0; bozukta iki ölçüt de tutmaz → yukarıdaki kollar kırmızı verir.
    expect(bul(s, 'wt-ileri').erisilemeyenCommit).not.toBe(2)
    expect(bul(s, 'wt-geri').erisilemeyenCommit).not.toBe(0)
  })

  it('--remotes yerine yalnız upstream (dal-başı) ölçülürse başka ref\'teki commit yanlış kayıp sayılır', () => {
    const betik = sabotajliKopya('dalbasi', (k) =>
      k.replace("['rev-list', '--count', 'HEAD', '--not', '--remotes']", "['rev-list', '--count', 'HEAD', '--not', '--remotes=origin/baska', '--remotes=origin/ileri', '--remotes=origin/geri']"),
    )
    const s = kos(betik, ['wt-baska-ref'])
    expect(bul(s, 'wt-baska-ref').erisilemeyenCommit).not.toBe(0)
  })

  it('-uall kaldırılırsa izlenmeyen dizin tek satıra katlanır (3 yerine 1)', () => {
    const betik = sabotajliKopya('uall', (k) => k.replace("['status', '--porcelain', '--untracked-files=all']", "['status', '--porcelain']"))
    const s = kos(betik, ['wt-kirli'])
    expect(bul(s, 'wt-kirli').kirli).not.toBe(3)
  })
})

const uretilen = createRequire(path.join(__dirname, 'x.cjs'))(path.join(KOK, 'scripts/hijyen/uretilen-kalip.cjs')) as {
  uretilmisMi: (ad: string) => boolean
  uretilmemis: (adlar: string[]) => string[]
}

describe('INV-AGAC-SILME-3 · ARC-456 K5: git yok sayıyor ama ÜRETİLMEMİŞ ad varsa SILINEMEZ', () => {
  const kos5 = kos

  it('kalıp: kurulum/derleme çıktısı üretilmiş, gizli/yerel dosya ve dizinler değil', () => {
    for (const a of ['node_modules/', 'apps/site/.next/', 'tsconfig.tsbuildinfo', 'coverage/', 'graphify-out/', 'supabase/.temp/', 'apps/site/next-env.d.ts', 'apps/site/test-results/', 'build/', 'apps/site/dist/'])
      expect(uretilen.uretilmisMi(a), a).toBe(true)
    // Denetçi bulguları (PR 3909): *.log elle saklanmış günlük olabilir; derin build/out dizini katlanınca içi görünmez.
    for (const a of ['.env.local', '.vercel/', 'tmp/', 'notlar.md', 'apps/site/.env.production', 'supabase/temp-ama-degil/', 'src/build-notu.txt', 'x/debug.log', 'olcum.log', 'src/build/', 'docs/out/', 'a/b/c/dist/', 'apps/site/src/build/'])
      expect(uretilen.uretilmisMi(a), a).toBe(false)
    expect(uretilen.uretilmemis(['node_modules/', '.env.local', '', '.vercel/'])).toEqual(['.env.local', '.vercel/'])
  })

  it('yalnız üretilmiş ad yok sayılıyorsa (node_modules) K5 geçer; .env.local varsa K5 düşer ve SILINEMEZ', () => {
    const s = kos5(KAPI, ['wt-uretilen', 'wt-env', 'wt-temiz'])
    expect(bul(s, 'wt-uretilen').kosullar.k5_yoksayilan_uretilmis).toBe(true)
    expect(bul(s, 'wt-temiz').kosullar.k5_yoksayilan_uretilmis).toBe(true)
    const e = bul(s, 'wt-env')
    expect(e.kosullar.k5_yoksayilan_uretilmis).toBe(false)
    expect(e.yokSayilanUretilmemis).toEqual(['.env.local'])
    expect(e.engeller.some((x) => x.startsWith('K5:'))).toBe(true)
    expect(e.karar).toBe('SILINEMEZ')
    // K3 bu dosyayı GÖRMEZ (kapıyı açtıran boşluk): ağaç status'ta temiz.
    expect(e.kosullar.k3_temiz).toBe(true)
  })

  it('sabotaj: K5 filtresi her adı "üretilmiş" sayarsa .env.local ağacı engelsiz kalır (bu test kırmızı yakalar)', () => {
    const betik = sabotajliKopya('k5-hepsi-uretilmis', (k) => k.replace('uretilmemisAd = uretilen.uretilmemis(yok)', 'uretilmemisAd = []'))
    const e = bul(kos5(betik, ['wt-env']), 'wt-env')
    expect(e.kosullar.k5_yoksayilan_uretilmis, 'sabotajlı kapı .env.local\'i yakalamadı: K5 testi bunu yakalamalı').toBe(true)
  })

  it('sabotaj: ölçüm hatası kapıyı AÇMAMALI (liste alınamazsa K5 engel koyar)', () => {
    const betik = sabotajliKopya('k5-olculemedi', (k) => k.replace("'ls-files', '-o', '-i', '--exclude-standard', '--directory'", "'ls-files', '--yok-boyle-bir-bayrak'"))
    const e = bul(kos5(betik, ['wt-temiz']), 'wt-temiz')
    expect(e.kosullar.k5_yoksayilan_uretilmis).toBe(false)
    expect(e.engeller.some((x) => x.startsWith('K5: OLCULEMEDI'))).toBe(true)
  })
})

describe('INV-AGAC-SILME-2 · ARC-414: --agac ağacı ADLA ya da YOL ile alır; yol gevşetme değildir', () => {
  function kosHam(agac: string, betik = KAPI) {
    return spawnSync(process.execPath, [betik, '--agac', agac, '--json'], { cwd: ana, encoding: 'utf8', windowsHide: true })
  }

  it('worktree listesindeki YOL ile verilen ağaç, ADLA verilenle AYNI karar ve engelleri üretir', () => {
    const yolSonuc = JSON.parse(kosHam(path.join(tmp, 'wt-ileri')).stdout).sonuclar[0] as Sonuc
    const adSonuc = bul(kos(KAPI, ['wt-ileri']), 'wt-ileri')
    expect(yolSonuc.ad).toBe('wt-ileri')
    expect(yolSonuc.karar).toBe(adSonuc.karar)
    expect(yolSonuc.engeller).toEqual(adSonuc.engeller)
  })

  it('sondaki ayırıcı ve ters eğik çizgi biçimi aynı ağaca çözülür', () => {
    const yol = path.join(tmp, 'wt-temiz')
    // Ters eğik çizgi yalnız Windows'ta ayırıcıdır; Linux'ta dosya adı karakteridir (CI'da bu biçim ayrı bir yol olur).
    const biçimler = process.platform === 'win32' ? [yol + '/', yol.replace(/\//g, '\\')] : [yol + '/']
    for (const v of biçimler) {
      const r = kosHam(v)
      expect(r.status, r.stderr).not.toBe(2)
      expect((JSON.parse(r.stdout).sonuclar as Sonuc[])[0].ad).toBe('wt-temiz')
    }
  })

  it('hiçbir worktree ile birebir eşleşmeyen YOL reddedilir (çıkış 2) ve "ADIYLA ver" der; kapı açılmaz', () => {
    const r = kosHam(path.join(tmp, 'listede-olmayan-agac'))
    expect(r.status).toBe(2)
    expect(r.stderr).toMatch(/BIREBIR eslesmedi/)
    expect(r.stderr).toMatch(/ADIYLA ver/)
    expect(r.stdout).toBe('')
  })

  it('üst dizin ya da kardeş yol ağaç sayılmaz: yalnız listedeki birebir yol ada çevrilir', () => {
    expect(kosHam(tmp).status).toBe(2)
    expect(kosHam(path.join(tmp, 'wt-temiz', '..', 'wt-ileri', 'alt')).status).toBe(2)
  })

  it('BİREBİR: aynı ada ama başka üst dizine sahip yol reddedilir (yalnız basename eşleşmesi yetmez)', () => {
    const r = kosHam(path.join(tmp, 'baska-dizin', 'wt-temiz'))
    expect(r.status).toBe(2)
    expect(r.stderr).toMatch(/BIREBIR eslesmedi/)
  })

  it('sabotaj: eşleşme yalnız basename ile yapılırsa aynı adlı başka yol yanlışla kabul edilir (birebir testi kırmızı)', () => {
    const betik = sabotajliKopya('basename-esleme', (k) => k.replace('yolAnahtari(w) === hedef', 'path.basename(w) === path.basename(t)'))
    const r = kosHam(path.join(tmp, 'baska-dizin', 'wt-temiz'), betik)
    expect(r.status, 'sabotajlı kapı başka üst dizinli yolu kabul etti: birebir testi bunu yakalamalı').not.toBe(2)
  })

  it('sabotaj: yol çevirisi kapatılırsa yol değeri eskisi gibi "worktree listesinde YOK" ile düşer', () => {
    const betik = sabotajliKopya('yol-cevirisi', (k) => k.replace("if (!/[\\\\/]/.test(t)) return t", 'return t'))
    const r = kosHam(path.join(tmp, 'wt-temiz'), betik)
    expect(r.status).toBe(2)
    expect(r.stderr).toMatch(/YOK/)
  })
})
