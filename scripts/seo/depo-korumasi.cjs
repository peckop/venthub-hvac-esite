'use strict'
/**
 * DEPO KORUMASI — ölçüm betiklerinin "çıktı/anahtar/defter bir git deposunun içinde olamaz" kuralının TEK mantığı (Kanban SEO-162).
 *
 * NİÇİN: VentHub deposu PUBLIC; arama sorgusu, Search Console ve Bing verisi, hizmet hesabı anahtarı depoya girmez (P6). Eski kural
 * "yukarıda herhangi bir `.git` varsa reddet"ti. 8 Aralık'ta `~/VentHub-Olcum-Arsiv` özel bir git deposu oldu (origin
 * `peckop/venthub-olcum-arsiv`) ve kural arşivin kendisini de herkese açık depo saymaya başladı: ölçüm betikleri hiç yazamaz oldu.
 *
 * KURAL (İZİN LİSTESİ, fail-closed): yoldan yukarı EN YAKIN `.git` bulunur.
 *   - Yoksa → izin (depo dışı).
 *   - Varsa: `.git` dizinse config = `.git/config`; `.git` dosyaysa (worktree/submodule) `gitdir:` çözülür, o dizinde `commondir` varsa
 *     ortak dizin izlenir, config = ortak dizin/config. `[remote "origin"]` adresi YALNIZ `peckop/venthub-olcum-arsiv` ise → izin.
 *   - Diğer HER durum → ret: başka adres, herkese açık venthub-hvac-esite, okunamayan config, origin yok, `insteadOf` yeniden yazımı,
 *     çözülemeyen `.git` dosyası, beklenmeyen hata.
 *
 * CommonJS çünkü `scripts/gsc/gsc-token.cjs` (senkron `require`) ile `.mjs` betikler AYNI mantığı kullanır; `.mjs` tarafı
 * `depo-korumasi.mjs` ince sarmalayıcısından alır. Mantık iki yerde YAZILMAZ.
 *
 * Dosya sistemi enjekte edilebilir (`varMi`, `dosyaOku`): test gerçek disk istemez. `dosyaOku` okunamayan ya da dizin olan yol için
 * `null` döner (hata fırlatmaz).
 */
const fs = require('node:fs')
const path = require('node:path')

/** İzin verilen TEK uzak depo (küçük harf). */
const ARSIV_DEPO = 'peckop/venthub-olcum-arsiv'

const ARSIV_ADRES_DESENI = /^(?:https:\/\/(?:[^/@\s]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)peckop\/venthub-olcum-arsiv$/

/** Saf: uzak adres izinli arşiv deposunu tam olarak gösteriyor mu (büyük/küçük harf, sondaki `/` ve `.git` toleranslı). */
function arsivAdresiMi(url) {
  if (typeof url !== 'string') return false
  const u = url.trim().toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '')
  return ARSIV_ADRES_DESENI.test(u)
}

function varsayilanOku(yol) {
  try {
    return fs.readFileSync(yol, 'utf8')
  } catch {
    return null
  }
}

/** Değerden satır sonu yorumunu (boşlukla ayrılmış `#`/`;`) ve çevreleyen tırnağı atar. */
function degerTemizle(ham) {
  let d = String(ham ?? '').replace(/\s[#;].*$/, '').trim()
  if (d.length >= 2 && d.startsWith('"') && d.endsWith('"')) d = d.slice(1, -1)
  return d
}

/**
 * Saf: git config metninden `[remote "origin"]` adresleri (`url` ve `pushurl`, her ikisi de) ve `insteadOf` yeniden yazımı var mı.
 * Kasıtlı olarak dar: yalnız bu iki şey izin kararını etkiler.
 * @returns {{ adresler: string[], yeniden: boolean }}
 */
function originAdresleri(metin) {
  const adresler = []
  let yeniden = false
  let bolum = null // 'origin' | 'url' | 'diger'
  const baslik = /^\[\s*([A-Za-z0-9.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\](.*)$/
  const anahtarSatiri = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:=\s*(.*))?$/
  const satirIsle = (satir) => {
    const m = anahtarSatiri.exec(satir)
    if (!m) return
    const anahtar = m[1].toLowerCase()
    if (bolum === 'origin' && (anahtar === 'url' || anahtar === 'pushurl')) adresler.push(m[2] === undefined ? '' : degerTemizle(m[2]))
    if (bolum === 'url' && (anahtar === 'insteadof' || anahtar === 'pushinsteadof')) yeniden = true
  }
  for (const ham of String(metin ?? '').split(/\r?\n/)) {
    const satir = ham.trim()
    if (!satir || satir.startsWith('#') || satir.startsWith(';')) continue
    const b = baslik.exec(satir)
    if (b) {
      const ad = b[1].toLowerCase()
      if (ad === 'remote' && b[2] === 'origin') bolum = 'origin'
      else if (ad === 'remote.origin') bolum = 'origin' // eski sözdizimi
      else if (ad === 'url') bolum = 'url'
      else bolum = 'diger'
      const kalan = b[3].trim() // `[bolum] anahtar = deger` aynı satırda olabilir
      if (kalan && !kalan.startsWith('#') && !kalan.startsWith(';')) satirIsle(kalan)
      continue
    }
    satirIsle(satir)
  }
  return { adresler, yeniden }
}

const ret = (neden) => ({ izin: false, neden })

/** `.git` bulunan klasör için karar. `git`: `.git` yolu, `klasor`: onu içeren klasör. */
function gitDeposuKarari(git, klasor, dosyaOku) {
  const icerik = dosyaOku(git)
  let yapilandirma
  if (icerik === null) {
    yapilandirma = path.join(git, 'config') // `.git` bir dizin
  } else {
    const m = /^gitdir:[ \t]*(.+?)[ \t]*$/m.exec(icerik)
    if (!m) return ret('.git dosyası gitdir göstermiyor; depo doğrulanamadı')
    const gitdir = path.resolve(klasor, m[1])
    const ortakMetin = dosyaOku(path.join(gitdir, 'commondir'))
    const ortak = ortakMetin === null ? gitdir : path.resolve(gitdir, ortakMetin.trim())
    yapilandirma = path.join(ortak, 'config')
  }
  const config = dosyaOku(yapilandirma)
  if (config === null) return ret(`git config okunamadı (${yapilandirma}); depo doğrulanamadı`)
  const { adresler, yeniden } = originAdresleri(config)
  if (adresler.length === 0) return ret('git config içinde origin adresi yok; depo doğrulanamadı')
  if (yeniden) return ret('git config url insteadOf ile adres yeniden yazıyor; depo doğrulanamadı')
  if (!adresler.every(arsivAdresiMi)) return ret(`origin izinli arşiv deposu (${ARSIV_DEPO}) değil, repo PUBLIC olabilir`)
  return { izin: true, neden: `izinli arşiv deposu (${ARSIV_DEPO})` }
}

/**
 * Yol için karar: `{ izin, neden }`. `izin: true` → yol depo dışında ya da izinli özel arşiv deposunda.
 * @param {string} yol
 * @param {(yol: string) => boolean} [varMi] testte sahte dosya sistemi (varsayılan `fs.existsSync`)
 * @param {(yol: string) => string | null} [dosyaOku] testte sahte okuyucu; okunamayan/dizin için `null`
 */
function depoKorumasi(yol, varMi = fs.existsSync, dosyaOku = varsayilanOku) {
  try {
    let d = path.dirname(path.resolve(yol))
    for (;;) {
      const git = path.join(d, '.git')
      if (varMi(git)) return gitDeposuKarari(git, d, dosyaOku)
      const ust = path.dirname(d)
      if (ust === d) return { izin: true, neden: 'git deposu yok (depo dışı)' }
      d = ust
    }
  } catch (e) {
    return ret(`depo koruması hata verdi (${e instanceof Error ? e.message : String(e)})`)
  }
}

/**
 * true → yol REDDEDİLİR (herkese açık ya da doğrulanamayan bir git deposunun içinde). Eski dışa aktarımla aynı ad ve anlam;
 * ikinci parametre hâlâ `varMi`dir.
 */
function depoIcindeMi(yol, varMi, dosyaOku) {
  return !depoKorumasi(yol, varMi, dosyaOku).izin
}

module.exports = { ARSIV_DEPO, arsivAdresiMi, originAdresleri, depoKorumasi, depoIcindeMi }
