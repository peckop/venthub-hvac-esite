#!/usr/bin/env node
/**
 * ALT-332 / ALT-462 — master'a itmede eski sitenin imajı gerçekten derlenmeli mi?
 *
 * Değişen dosyaların TÜMÜ imaja giremeyen yollardaysa imajın içeriği değişemez; derlemek veritabanına boşuna yük bindirir,
 * müşteri sitesine gereksiz yayın çıkarır ve sunucu diskinde bir sürüm kopyası daha bırakır (ALT-462: 111 kopya, disk doldu).
 *
 * ATLAMA LİSTESİ ELLE YAZILMAZ (ALT-462): `.dockerignore` kurallarından (Docker anlamıyla: son eşleşen kazanır, `!` geri alır,
 * üst klasör eşleşmesi de sayılır) ve kök `Dockerfile`'ın bağlam-içi `COPY`/`ADD` kaynaklarından TÜRETİLİR.
 *   - `.dockerignore`'un dışladığı yol imaja giremez: değişirse derlenmez.
 *   - Dışlanmayan yol, `Dockerfile`/`.dockerignore` dosyalarının kendisi ve `Dockerfile`'da adıyla `COPY`'lanan yol: derlenir.
 * ŞÜPHEDE DERLE: ayrıştırılamayan desen (`[`, `\`), şüpheli yol (`..`, mutlak yol, kontrol karakteri), boş liste, push olmayan
 * olay, taban bulunamaması ya da herhangi bir hata `derle=true` verir.
 *
 * ⚠ KIYAS TABANI bir önceki commit DEĞİL, bu iş akışının son BAŞARILI master koşusudur. Niçin: src değişikliğinin
 * derlemesi düşerse ya da sonraki itme onu iptal ederse, ardından gelen yalnız-atlanabilir itme o değişikliği de görür ve derler.
 * `paths-ignore` bunu göremez (ayrıca GitHub yol süzgeci yalnız ilk 300 dosyaya bakar).
 */
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')

/** Docker anlamında bir `.dockerignore` deseni regex'e çevrilemezse hata: çağıran DERLER. */
class DesenHatasi extends Error {}

/** SAF: `.dockerignore` metni → sıralı kural listesi `{ desen, geri, re }`. */
function dockerignoreKurallari(metin) {
  return metin
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && !s.startsWith('#'))
    .map((satir) => {
      const geri = satir.startsWith('!')
      let desen = (geri ? satir.slice(1) : satir).trim()
      if (/[[\\]/.test(desen)) throw new DesenHatasi(`desteklenmeyen desen: ${satir}`)
      desen = desen.replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/+$/, '')
      if (desen === '') throw new DesenHatasi(`boş desen: ${satir}`)
      return { desen, geri, re: desenRegex(desen) }
    })
}

function desenRegex(desen) {
  let r = ''
  for (let i = 0; i < desen.length; i++) {
    const c = desen[i]
    if (c === '*') {
      if (desen[i + 1] === '*') {
        i++
        if (desen[i + 1] === '/') {
          i++
          r += '(?:.*/)?' // `**/` sıfır ya da daha çok klasör
        } else r += '.*'
      } else r += '[^/]*'
    } else if (c === '?') r += '[^/]'
    else r += c.replace(/[.+^${}()|]/g, '\\$&')
  }
  return new RegExp(`^${r}$`)
}

/** Yol, kural listesinin DIŞLADIĞI bir yol mu (Docker: yolun kendisi ya da üst klasörü eşleşir; son eşleşen kazanır)? */
function dislaniyorMu(yol, kurallar) {
  const parcalar = yol.split('/')
  const onekler = parcalar.map((_, i) => parcalar.slice(0, i + 1).join('/'))
  let dislandi = false
  for (const k of kurallar) {
    if (onekler.some((o) => k.re.test(o))) dislandi = !k.geri
  }
  return dislandi
}

/** SAF: kök Dockerfile'ın bağlamdan (`--from` olmadan) adıyla kopyaladığı yollar; `.`/`*` bağlamın tamamıdır ve ayrıca sayılmaz. */
function dockerfileGirdileri(metin) {
  const satirlar = metin.replace(/\\\r?\n/g, ' ').split(/\r?\n/)
  const girdiler = []
  for (const s of satirlar) {
    const m = /^\s*(?:COPY|ADD)\s+(.*)$/i.exec(s)
    if (!m) continue
    const argumanlar = m[1].trim().split(/\s+/)
    if (argumanlar.some((a) => /^--from(=|$)/i.test(a))) continue
    const yollar = argumanlar.filter((a) => !a.startsWith('--') && !a.startsWith('['))
    for (const kaynak of yollar.slice(0, -1)) {
      const temiz = kaynak.replace(/^\.\//, '').replace(/\/+$/, '')
      if (temiz === '' || temiz === '.' || temiz === '*') continue
      girdiler.push(temiz)
    }
  }
  return girdiler
}

const supheliYol = (d) => d.startsWith('/') || d.includes('\\') || /(^|\/)\.\.(\/|$)/.test(d) || /[\u0000-\u001f]/.test(d)

/** `.dockerignore`'dan bağımsız olarak HER ZAMAN imajı etkileyen yollar: derleme tanımı ve süzgecin kendisi. */
const HER_ZAMAN = ['Dockerfile', '.dockerignore', 'Dockerfile.dockerignore', '.github/workflows/yayin-imaji.yml']

/** SAF: derlemeyi gerektiren (imaja girebilen) dosyalar. */
function etkiliDosyalar({ dosyalar, kurallar, girdiler = [] }) {
  const sabit = new Set([...HER_ZAMAN, ...girdiler])
  return dosyalar.filter((d) => {
    if (supheliYol(d)) return true
    if (sabit.has(d) || girdiler.some((g) => d.startsWith(`${g}/`))) return true
    return !dislaniyorMu(d, kurallar)
  })
}

/** SAF karar. */
function karar({ olay, dosyalar, kurallar, girdiler = [] }) {
  if (olay !== 'push') return { derle: true, neden: `olay ${olay}: her zaman derlenir` }
  if (!Array.isArray(dosyalar) || dosyalar.length === 0) return { derle: true, neden: 'değişen dosya listesi boş ya da okunamadı' }
  if (!Array.isArray(kurallar) || kurallar.length === 0) return { derle: true, neden: '.dockerignore kuralı yok: her şey imaja girebilir' }
  const etkili = etkiliDosyalar({ dosyalar, kurallar, girdiler })
  if (etkili.length > 0) return { derle: true, neden: `imaja girebilen ${etkili.length} dosya (ör. ${etkili[0]})` }
  return { derle: false, neden: `${dosyalar.length} dosyanın tümü .dockerignore ile dışlı (ör. ${dosyalar[0]})` }
}

/** Derlemenin gerçekten okuyacağı süzgeç dosyası: BuildKit `Dockerfile.dockerignore`'ı `.dockerignore`'a tercih eder. */
function suzgecDosyasi(var_mi = fs.existsSync) {
  return var_mi('Dockerfile.dockerignore') ? 'Dockerfile.dockerignore' : '.dockerignore'
}

/** Son başarılı master koşusunun commit'i (itme ya da elle koşma). */
async function sonBasariliSha({ repo, token, fetchFn = fetch }) {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/yayin-imaji.yml/runs?branch=master&status=success&per_page=30`
  const yanit = await fetchFn(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' } })
  if (!yanit.ok) throw new Error(`koşu listesi okunamadı: HTTP ${yanit.status}`)
  const kosu = (await yanit.json()).workflow_runs.find((r) => r.event === 'push' || r.event === 'workflow_dispatch')
  if (!kosu) throw new Error('başarılı master koşusu yok')
  return kosu.head_sha
}

async function olc(ortam) {
  const olay = ortam.GITHUB_EVENT_NAME
  if (olay !== 'push') return karar({ olay, dosyalar: null, kurallar: [] })
  const taban = await sonBasariliSha({ repo: ortam.GITHUB_REPOSITORY, token: ortam.GH_TOKEN })
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', taban)
  // --no-renames: bir yoldan öbürüne taşınan dosyanın ESKİ yolu da listede görünsün.
  const dosyalar = git('diff', '--name-only', '--no-renames', '-z', taban, 'HEAD').split('\0').filter(Boolean)
  const kurallar = dockerignoreKurallari(fs.readFileSync(suzgecDosyasi(), 'utf8'))
  const girdiler = dockerfileGirdileri(fs.readFileSync('Dockerfile', 'utf8'))
  const sonuc = karar({ olay, dosyalar, kurallar, girdiler })
  return { ...sonuc, neden: `${sonuc.neden}; taban ${taban.slice(0, 8)}` }
}

async function ana() {
  let sonuc
  try {
    sonuc = await olc(process.env)
  } catch (hata) {
    sonuc = { derle: true, neden: `ölçülemedi, derleniyor: ${hata.message}` }
  }
  console.log(`derle=${sonuc.derle} (${sonuc.neden})`)
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `derle=${sonuc.derle}\n`)
}

module.exports = {
  DesenHatasi,
  HER_ZAMAN,
  dockerignoreKurallari,
  dislaniyorMu,
  dockerfileGirdileri,
  etkiliDosyalar,
  suzgecDosyasi,
  karar,
  sonBasariliSha,
  olc,
}
if (require.main === module) ana()
