'use strict'

/**
 * Tip dosyası elle düzeltmelerini uygulayan SAF mantık (ALT-501). İki çağıran var: `scripts/db/tip-uret.mjs`
 * (pnpm supabase:gen) ve `scripts/ci/hazirlik-al.cjs` (CI'da üretilmiş tip artefaktını yerine koyar). İkisi de aynı listeden
 * (`scripts/db/tip-duzeltmeleri.json`) geçer; yoksa biri düzeltmeyi kaybeder (#4209 dersi).
 */

const fs = require('node:fs')

const POSTGREST = /PostgrestVersion: "[^"]*"/

function say(metin, aranan) {
  return metin.split(aranan).length - 1
}

/**
 * @param {string} ham CLI çıktısı
 * @param {{ ad: string, bul: string, degistir: string }[]} duzeltmeler
 * @param {string | null} eskiDosya mevcut tip dosyası metni (PostgrestVersion korumak için)
 * @returns {{ metin: string, hatalar: string[] }}
 */
function duzeltmeleriUygula(ham, duzeltmeler, eskiDosya) {
  const hatalar = []
  let metin = ham.replace(/\r\n/g, '\n')
  for (const d of duzeltmeler) {
    const adet = say(metin, d.bul)
    if (adet === 0) {
      // Düzeltme zaten CLI çıktısında varsa (CLI düzeldi) kaydın silinmesi gerekir; yoksa bul metni bayat.
      const zatenVar = say(metin, d.degistir) > 0
      hatalar.push(
        zatenVar
          ? `"${d.ad}": CLI çıktısı düzeltilmiş hâliyle geliyor, kaydı scripts/db/tip-duzeltmeleri.json'dan sil`
          : `"${d.ad}": bul metni çıktıda YOK (şema ya da CLI biçimi değişti), kaydı güncelle`,
      )
      continue
    }
    if (adet > 1) {
      hatalar.push(`"${d.ad}": bul metni ${adet} yerde geçiyor, tek olmalı`)
      continue
    }
    metin = metin.replace(d.bul, () => d.degistir)
  }
  const eski = eskiDosya && eskiDosya.match(POSTGREST)
  if (eski && POSTGREST.test(metin)) metin = metin.replace(POSTGREST, () => eski[0])
  return { metin, hatalar }
}

/** Listeyi okur; dosya yoksa null (çağıran karar verir), bozuksa fırlatır. */
function listeOku(yol) {
  if (!fs.existsSync(yol)) return null
  const d = JSON.parse(fs.readFileSync(yol, 'utf8')).duzeltmeler
  if (!Array.isArray(d)) throw new Error('duzeltmeler dizi değil')
  return d
}

const VARSAYILAN_LISTE = 'scripts/db/tip-duzeltmeleri.json'

module.exports = { duzeltmeleriUygula, listeOku, VARSAYILAN_LISTE }
