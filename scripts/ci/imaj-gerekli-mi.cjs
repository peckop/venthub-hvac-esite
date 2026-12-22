#!/usr/bin/env node
/**
 * ALT-332 — master'a itmede eski sitenin imajı gerçekten derlenmeli mi?
 *
 * Yalnız `apps/` ve `docs/` değiştiyse imajın içeriği değişemez (ikisi de `.dockerignore`'da); derlemek veritabanına
 * boşuna yük bindirir ve müşteri sitesine gereksiz yayın çıkarır.
 *
 * ⚠ KIYAS TABANI bir önceki commit DEĞİL, bu iş akışının son BAŞARILI master koşusudur. Niçin: src değişikliğinin
 * derlemesi düşerse ya da sonraki itme onu iptal ederse, ardından gelen apps-only itme o değişikliği de görür ve derler.
 * `paths-ignore` bunu göremez (ayrıca GitHub yol süzgeci yalnız ilk 300 dosyaya bakar).
 *
 * KAPALI TARAF DERLEMEK: olay `push` değilse, taban bulunamazsa ya da herhangi bir adım hata verirse `derle=true`.
 */
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')

/** Atlanmaya ADAY klasörler; yalnız `.dockerignore` bunu gerçekten dışlıyorsa atlanır. */
const ADAYLAR = ['apps', 'docs']

/** SAF: `.dockerignore` metninden, aday olup düz satırla dışlanan ve `!` ile geri alınmayan klasörler. */
function dislananKlasorler(metin) {
  const satirlar = metin
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && !s.startsWith('#'))
  const geriAlan = satirlar.filter((s) => s.startsWith('!'))
  return ADAYLAR.filter((k) => satirlar.includes(k) && !geriAlan.some((s) => s.includes(k)))
}

/** SAF karar. */
function karar({ olay, dosyalar, klasorler }) {
  if (olay !== 'push') return { derle: true, neden: `olay ${olay}: her zaman derlenir` }
  if (!Array.isArray(dosyalar) || dosyalar.length === 0) return { derle: true, neden: 'değişen dosya listesi boş ya da okunamadı' }
  const etkili = dosyalar.filter((d) => !klasorler.some((k) => d.startsWith(`${k}/`)))
  if (etkili.length > 0) return { derle: true, neden: `imaja girebilen ${etkili.length} dosya (ör. ${etkili[0]})` }
  return { derle: false, neden: `${dosyalar.length} dosyanın tümü ${klasorler.join(', ')} altında` }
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
  if (olay !== 'push') return karar({ olay, dosyalar: null, klasorler: [] })
  const taban = await sonBasariliSha({ repo: ortam.GITHUB_REPOSITORY, token: ortam.GH_TOKEN })
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', taban)
  // --no-renames: src'den apps'e taşınan dosyanın src'deki SİLİNMESİ de listede görünsün.
  const dosyalar = git('diff', '--name-only', '--no-renames', '-z', taban, 'HEAD').split('\0').filter(Boolean)
  const sonuc = karar({ olay, dosyalar, klasorler: dislananKlasorler(fs.readFileSync('.dockerignore', 'utf8')) })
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

module.exports = { ADAYLAR, dislananKlasorler, karar, sonBasariliSha, olc }
if (require.main === module) ana()
