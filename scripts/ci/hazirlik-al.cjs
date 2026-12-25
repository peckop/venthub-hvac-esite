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
    const h = oku('test-haritasi.json')
    if (h === null) return ['test-haritasi.json yok']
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
    kopya('test-haritasi.json', HARITA_HEDEF)
  } else {
    kopya('database.types.ts', TIP_HEDEF)
    kopya('public_schema.sql', `supabase/baselines/${tarih}_public_schema.sql`)
  }
  return yazilan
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
  let kosu = s.calisma
  if (kosu === null) {
    const liste = JSON.parse(gh(['run', 'list', '--workflow', ISAKISI, '--status', 'success', '--limit', '10', '--json', 'databaseId,headSha,createdAt']))
    if (liste.length === 0) {
      process.stderr.write('[hazirlik-al] başarılı koşu yok (workflow henüz koşmadı ya da hepsi kırmızı)\n')
      process.exit(1)
    }
    kosu = String(liste[0].databaseId)
  }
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

module.exports = { dogrula, yerlestir, argumanlar, ISAKISI, TIP_HEDEF, HARITA_HEDEF }

if (require.main === module) {
  try {
    main()
  } catch (e) {
    process.stderr.write(`[hazirlik-al] hata: ${e && e.message ? e.message : e}\n`)
    process.exit(1)
  }
}
