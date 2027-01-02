#!/usr/bin/env node
/**
 * ALT-451 · `hazirlik-uret.yml` çıktısını (artefakt) çalışma kopyasına alır. TESLİM DEĞİL, ALMA: commit ve PR insanındır.
 *
 * Kullanım:
 *   node scripts/ci/hazirlik-al.cjs                 en son başarılı koşunun tip + şema tabanını alır
 *   node scripts/ci/hazirlik-al.cjs --harita        en son başarılı koşunun test haritasını alır (scripts/ci/test-haritasi.json)
 *   node scripts/ci/hazirlik-al.cjs --calisma <id>  belirli koşu
 *   node scripts/ci/hazirlik-al.cjs --kuru          indirir, doğrular, HİÇBİR dosyayı değiştirmez
 *
 * Tip dosyası `src/types/database.types.ts`e, şema tabanı `supabase/baselines/<UTC tarih>_public_schema.sql`e yazılır.
 * Boş ya da bozuk artefakt YERİNE KONMAZ (fail-closed; çıkış 1). Yazma yalnız bu iki yol ve harita yoludur.
 * Bağımlılık: `gh` (oturum açık). Sır okunmaz.
 */
'use strict'

const childProcess = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const duzeltme = require('../db/tip-duzeltme.cjs')

const ISAKISI = 'hazirlik-uret.yml'
const TIP_HEDEF = 'src/types/database.types.ts'
const HARITA_HEDEF = 'scripts/ci/test-haritasi.json'

/** Artefakt dosyalarını doğrular; sorun listesi döner (boşsa geçerli). */
function dogrula(klasor, harita) {
  const sorunlar = []
  const oku = (ad) => {
    const yol = path.join(klasor, ad)
    return fs.existsSync(yol) ? fs.readFileSync(yol, 'utf8') : null
  }
  if (harita) {
    const h = oku('harita.json')
    if (h === null) return ['harita.json yok']
    try {
      const j = JSON.parse(h)
      if (!j || typeof j !== 'object') sorunlar.push('harita JSON nesnesi değil')
    } catch {
      sorunlar.push('harita JSON çözülemedi')
    }
    return sorunlar
  }
  const tip = oku('database.types.ts')
  const taban = oku('public_schema.sql')
  if (tip === null) sorunlar.push('database.types.ts yok')
  else {
    if (!tip.includes('export type Database')) sorunlar.push('tip dosyası Database tipi içermiyor')
    if (tip.split('\n').length < 1000) sorunlar.push('tip dosyası 1000 satırdan kısa')
  }
  if (taban === null) sorunlar.push('public_schema.sql yok')
  else {
    const say = (re) => (taban.match(re) || []).length
    if (say(/create table/gi) < 50) sorunlar.push('döküm CREATE TABLE < 50')
    if (say(/create policy/gi) < 100) sorunlar.push('döküm CREATE POLICY < 100')
    if (say(/references /gi) < 80) sorunlar.push('döküm REFERENCES < 80')
  }
  return sorunlar
}

/** Doğrulanmış artefaktı kökün altına yerleştirir; yazılan göreli yolları döner. */
function yerlestir(klasor, kok, { harita, tarih }) {
  const yazilan = []
  const kopya = (kaynakAd, hedefGoreli) => {
    const hedef = path.join(kok, hedefGoreli)
    fs.mkdirSync(path.dirname(hedef), { recursive: true })
    fs.copyFileSync(path.join(klasor, kaynakAd), hedef)
    yazilan.push(hedefGoreli)
  }
  if (harita) {
    kopya('harita.json', HARITA_HEDEF)
  } else {
    // Mevcut bir şema tabanı ÜZERİNE YAZILMAZ (tarihli taban başka testlerin sabit girdisidir, örn. rol-yazma-pg 2026-12-25).
    const tabanGoreli = `supabase/baselines/${tarih}_public_schema.sql`
    if (fs.existsSync(path.join(kok, tabanGoreli))) {
      throw new Error(`${tabanGoreli} zaten var; üzerine yazılmaz (başka tarihli ad gerekir: ertesi gün koş ya da dosyayı elle farklı tarihle ekle)`)
    }
    // ALT-501: CI'da üretilen tip ham CLI çıktısıdır; elle düzeltmeler (scripts/db/tip-duzeltmeleri.json) uygulanmadan yazılırsa
    // #4209'daki gibi kaybolur. Liste kökte yoksa (yalıtılmış sınav kökü) düzeltme uygulanmaz; varsa uygulanamayan düzeltme FIRLATIR.
    const liste = duzeltme.listeOku(path.join(kok, duzeltme.VARSAYILAN_LISTE))
    if (liste === null) {
      kopya('database.types.ts', TIP_HEDEF)
    } else {
      const hedef = path.join(kok, TIP_HEDEF)
      const eski = fs.existsSync(hedef) ? fs.readFileSync(hedef, 'utf8') : null
      const { metin, hatalar } = duzeltme.duzeltmeleriUygula(fs.readFileSync(path.join(klasor, 'database.types.ts'), 'utf8'), liste, eski)
      if (hatalar.length) throw new Error('tip düzeltmesi uygulanamadı: ' + hatalar.join('; '))
      fs.mkdirSync(path.dirname(hedef), { recursive: true })
      fs.writeFileSync(hedef, metin)
      yazilan.push(TIP_HEDEF)
    }
    kopya('public_schema.sql', `supabase/baselines/${tarih}_public_schema.sql`)
  }
  return yazilan
}

const IZINLI_OLAYLAR = ['workflow_run', 'workflow_dispatch']

/** Koşu kaydı (REST `actions/runs`) güvenilir mi? Ret sebepleri listesi döner (boşsa güvenilir). */
function guvenilirKosu(r) {
  const ret = []
  if (!r || typeof r !== 'object') return ['koşu kaydı okunamadı']
  if (r.path !== `.github/workflows/${ISAKISI}` && !String(r.path || '').startsWith(`.github/workflows/${ISAKISI}@`)) ret.push(`iş akışı beklenen değil (${r.path})`)
  if (!IZINLI_OLAYLAR.includes(r.event)) ret.push(`olay izinli değil (${r.event})`)
  if (r.head_branch !== 'master') ret.push(`dal master değil (${r.head_branch})`)
  if (r.conclusion !== 'success') ret.push(`sonuç başarılı değil (${r.conclusion})`)
  const kaynakDepo = r.head_repository && r.head_repository.full_name
  const hedefDepo = r.repository && r.repository.full_name
  if (!kaynakDepo || !hedefDepo || kaynakDepo !== hedefDepo) ret.push('koşu bu deponun değil (fork)')
  if (!/^[0-9a-f]{40}$/.test(String(r.head_sha || ''))) ret.push('SHA okunamadı')
  return ret
}

function gh(args) {
  return childProcess.execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function argumanlar(argv) {
  const s = { harita: false, kuru: false, calisma: null }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--harita') s.harita = true
    else if (argv[i] === '--kuru') s.kuru = true
    else if (argv[i] === '--calisma') s.calisma = argv[++i] || null
    else throw new Error(`bilinmeyen seçenek: ${argv[i]}`)
  }
  if (s.calisma !== null && !/^\d+$/.test(s.calisma)) throw new Error('--calisma sayısal koşu kimliği ister')
  return s
}

function main() {
  const s = argumanlar(process.argv.slice(2))
  const artefakt = s.harita ? 'hazirlik-harita' : 'hazirlik-tip-taban'
  // KAYNAK DOĞRULAMA (fail-closed): artefakt yalnız bu depodaki, master'dan koşmuş, beklenen iş akışına ait ve izinli olayla
  // tetiklenmiş BAŞARILI bir koşudan gelir; koşunun SHA'sı origin/master'ın atası olmalıdır (fork dalı master adını taşısa da düşer).
  let kosu = s.calisma
  let bulunan = null
  if (kosu === null) {
    const yanit = JSON.parse(gh(['api', `repos/{owner}/{repo}/actions/workflows/${ISAKISI}/runs?branch=master&status=success&per_page=10`]))
    // Yalnız İSTENEN artefaktı taşıyan ve süresi dolmamış koşu seçilir (tip-taban koşusu atlandıysa ya da harita yüklenmediyse eskisine bakılır).
    const artefaktVar = (r) => {
      const a = JSON.parse(gh(['api', `repos/{owner}/{repo}/actions/runs/${r.id}/artifacts`]))
      return (a.artifacts || []).some((x) => x.name === artefakt && x.expired === false)
    }
    bulunan = (yanit.workflow_runs || []).find((r) => guvenilirKosu(r).length === 0 && artefaktVar(r)) || null
    if (bulunan === null) {
      process.stderr.write('[hazirlik-al] güvenilir başarılı koşu yok (workflow henüz koşmadı, hepsi kırmızı ya da kaynak doğrulaması düştü)\n')
      process.exit(1)
    }
    kosu = String(bulunan.id)
  } else {
    bulunan = JSON.parse(gh(['api', `repos/{owner}/{repo}/actions/runs/${kosu}`]))
    const ret = guvenilirKosu(bulunan)
    if (ret.length > 0) {
      process.stderr.write(`[hazirlik-al] koşu ${kosu} REDDEDİLDİ: ${ret.join('; ')}\n`)
      process.exit(1)
    }
  }
  try {
    childProcess.execFileSync('git', ['fetch', '--quiet', 'origin', 'master'], { stdio: 'ignore' })
    childProcess.execFileSync('git', ['merge-base', '--is-ancestor', bulunan.head_sha, 'origin/master'], { stdio: 'ignore' })
  } catch {
    process.stderr.write(`[hazirlik-al] koşu ${kosu} REDDEDİLDİ: SHA ${bulunan.head_sha} origin/master'ın atası değil (ya da doğrulanamadı)\n`)
    process.exit(1)
  }
  process.stdout.write(`[hazirlik-al] koşu ${kosu} · olay ${bulunan.event} · sha ${String(bulunan.head_sha).slice(0, 9)}\n`)
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'hazirlik-'))
  gh(['run', 'download', kosu, '--name', artefakt, '--dir', gecici])
  // Artefakt alt klasörle gelebilir (upload-artifact ortak kökü korur): düz klasöre indir.
  const duz = path.join(gecici, 'duz')
  fs.mkdirSync(duz)
  const gez = (d) => {
    for (const ad of fs.readdirSync(d)) {
      const y = path.join(d, ad)
      if (y === duz) continue
      if (fs.statSync(y).isDirectory()) gez(y)
      else fs.copyFileSync(y, path.join(duz, ad))
    }
  }
  gez(gecici)
  const sorunlar = dogrula(duz, s.harita)
  if (sorunlar.length > 0) {
    process.stderr.write(`[hazirlik-al] artefakt YERİNE KONMADI (koşu ${kosu}): ${sorunlar.join('; ')}\n`)
    process.exit(1)
  }
  if (s.kuru) {
    process.stdout.write(`[hazirlik-al] kuru koşu: koşu ${kosu} artefaktı geçerli, dosya değişmedi\n`)
    return
  }
  const kok = path.resolve(__dirname, '..', '..')
  const tarih = new Date().toISOString().slice(0, 10)
  const yazilan = yerlestir(duz, kok, { harita: s.harita, tarih })
  process.stdout.write(`[hazirlik-al] koşu ${kosu}: yazıldı → ${yazilan.join(', ')}\n`)
  process.stdout.write('[hazirlik-al] sıradaki: git diff ile bak, dal aç, commit ve PR (otomatik teslim yok).\n')
}

module.exports = { dogrula, yerlestir, argumanlar, guvenilirKosu, ISAKISI, TIP_HEDEF, HARITA_HEDEF }

if (require.main === module) {
  try {
    main()
  } catch (e) {
    process.stderr.write(`[hazirlik-al] hata: ${e && e.message ? e.message : e}\n`)
    process.exit(1)
  }
}
