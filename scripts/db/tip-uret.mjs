#!/usr/bin/env node
/**
 * Tip üretimi (ALT-501): `pnpm supabase:gen` bu betiği çağırır.
 *
 * NİÇİN VAR: CLI çıktısına elle yapılan düzeltmeler (ör. quote_sorumlu_ata p_user null) her yeniden üretimde kayboluyordu;
 * #4209'da yeni-site-derleme kırmızı verdi. Elle düzeltmelerin TEK listesi scripts/db/tip-duzeltmeleri.json; mantık
 * scripts/db/tip-duzeltme.cjs'te (CI artefaktını yerine koyan scripts/ci/hazirlik-al.cjs de aynısını kullanır). Bu betik
 * CLI çıktısını alır, listeyi uygular, sonra dosyayı yazar. Eski komut `> dosya` ile yönlendiriyordu: CLI hata verince
 * tip dosyası BOŞALIRDI; burada çıktı tamamen üretilip doğrulanmadan dosyaya dokunulmaz.
 *
 * KULLANIM: node scripts/db/tip-uret.mjs [--girdi <dosya>] [--cikti <yol>] [--duzeltmeler <json>]
 *   --girdi     CLI çalıştırmak yerine bu dosyadaki ham çıktıyı kullanır (sınav için)
 *   --cikti     varsayılan src/types/database.types.ts
 * ÇIKIŞ: 0 = yazıldı · 1 = düzeltme uygulanamadı (bul metni yok ya da birden çok) · 2 = üretim başarısız (fail-closed)
 *
 * PostgrestVersion satırı CLI sürümüne göre oynar (gürültü); mevcut dosyadaki değer korunur.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const { duzeltmeleriUygula, listeOku, VARSAYILAN_LISTE } = createRequire(import.meta.url)('./tip-duzeltme.cjs')
export { duzeltmeleriUygula }
export const VARSAYILAN_CIKTI = 'src/types/database.types.ts'

function bayrak(argv, ad) {
  const i = argv.indexOf(ad)
  if (i === -1) return null
  const v = argv[i + 1]
  if (!v) {
    console.error(`[tip-uret] ${ad} verildi ama değer yok`)
    process.exit(2)
  }
  return v
}

function cliUret(proje) {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  return execFileSync(npx, ['supabase@latest', 'gen', 'types', 'typescript', '--project-id', proje], {
    cwd: KOK,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32',
  })
}

function main() {
  const argv = process.argv.slice(2)
  const girdi = bayrak(argv, '--girdi')
  const cikti = path.resolve(KOK, bayrak(argv, '--cikti') ?? VARSAYILAN_CIKTI)
  const duzYolu = path.resolve(KOK, bayrak(argv, '--duzeltmeler') ?? VARSAYILAN_LISTE)

  // Proje kimliği package.json `supabase:gen` komutunda DURUR (tip-drift kapısı ve hazirlik-uret.yml onu oradan okur: tek kaynak).
  // Windows'ta kabuğa gider, bu yüzden yalnız harf-rakam kabul edilir.
  const proje = bayrak(argv, '--project-id')
  if (!girdi && (!proje || !/^[A-Za-z0-9]+$/.test(proje))) {
    console.error('[tip-uret] --project-id yok ya da geçersiz (yalnız harf ve rakam); pnpm supabase:gen ile koş.')
    process.exit(2)
  }

  let ham
  try {
    ham = girdi ? fs.readFileSync(path.resolve(KOK, girdi), 'utf8') : cliUret(proje)
  } catch (e) {
    console.error(`[tip-uret] üretim BAŞARISIZ, tip dosyasına dokunulmadı: ${e instanceof Error ? e.message : e}`)
    process.exit(2)
  }
  if (!ham || ham.length < 1000 || !ham.includes('export type Database')) {
    console.error('[tip-uret] çıktı tip dosyasına benzemiyor (boş ya da kısa), tip dosyasına dokunulmadı.')
    process.exit(2)
  }

  let duzeltmeler
  try {
    duzeltmeler = listeOku(duzYolu)
    if (duzeltmeler === null) throw new Error('liste dosyası yok: ' + duzYolu)
  } catch (e) {
    console.error(`[tip-uret] düzeltme listesi okunamadı: ${e instanceof Error ? e.message : e}`)
    process.exit(2)
  }

  const eski = fs.existsSync(cikti) ? fs.readFileSync(cikti, 'utf8') : null
  const { metin, hatalar } = duzeltmeleriUygula(ham, duzeltmeler, eski)
  if (hatalar.length) {
    console.error('[tip-uret] düzeltme uygulanamadı, tip dosyasına dokunulmadı:')
    for (const h of hatalar) console.error('  - ' + h)
    process.exit(1)
  }
  fs.writeFileSync(cikti, metin)
  console.log(`[tip-uret] yazıldı: ${path.relative(KOK, cikti)} (${duzeltmeler.length} elle düzeltme uygulandı)`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
