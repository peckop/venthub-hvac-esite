/**
 * INV-PIM-YEDEK-1 (REC-357 §7, karar 36 şartı): UnoPim yedek betiğinin ölçülmüş güvenceleri geri gitmesin.
 * Docker isteyen asıl koşum (al + dene) elle yapılır; burada betiğin kendini koruyan üç sözleşmesi kilitlenir:
 *   1. Yedek sır taşır → hedef bir git deposunun içindeyse reddedilir (repo PUBLIC).
 *   2. Şifreleme anahtarı (`.app_key`) tarda yoksa `al` durur (2026-09-23 sabotajı: anahtarsız yedek
 *      geri kurulunca anahtar YENİDEN ÜRETİLDİ, ürünler yine 12/12 göründü — sayı kontrolü bunu görmez).
 *   3. `down -v` (birim silme) yalnız sabit deneme projesine uygulanır, asıl kuruluma asla.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const BETIK = path.resolve(__dirname, '../../../scripts/pim/unopim-yedek.cjs')
const { hedefDepoIcindeMi, enYeniYedekKlasoru, DENEME_PROJE, KAYNAK_PROJE } = require(BETIK) as {
  hedefDepoIcindeMi: (d: string) => boolean
  enYeniYedekKlasoru: (kok: string) => string
  DENEME_PROJE: string
  KAYNAK_PROJE: string
}
const kaynak = fs.readFileSync(BETIK, 'utf8')

describe('INV-PIM-YEDEK-1 yedek betiği', () => {
  it('depo içindeki hedef reddedilir, depo dışı kabul edilir', () => {
    expect(hedefDepoIcindeMi(path.resolve(__dirname, 'yedek-buraya'))).toBe(true)
    const dis = fs.mkdtempSync(path.join(os.tmpdir(), 'pim-yedek-test-'))
    expect(hedefDepoIcindeMi(dis)).toBe(false)
    // sabotaj kolu: dış dizine .git konunca aynı dizin reddedilir
    fs.mkdirSync(path.join(dis, '.git'))
    expect(hedefDepoIcindeMi(path.join(dis, 'alt'))).toBe(true)
    fs.rmSync(dis, { recursive: true, force: true })
  })

  it('KTL-104: dene argümansız en yeni yedek KLASÖRÜNÜ seçer; aynı adın şifreli .vhenc dosyası klasörün önüne geçmez', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'pim-yedek-sec-'))
    fs.mkdirSync(path.join(kok, 'yedek-20261224T0900'))
    fs.mkdirSync(path.join(kok, 'yedek-20261225T0900'))
    // .vhenc dosyası aynı adın üstüne eklenir; düz sıralamada klasörden SONRA gelir (eski hata: dosya seçilip manifest.json aranıyordu)
    fs.writeFileSync(path.join(kok, 'yedek-20261225T0900.vhenc'), 'x')
    fs.writeFileSync(path.join(kok, 'baska.txt'), 'x')
    expect(enYeniYedekKlasoru(kok)).toBe(path.join(kok, 'yedek-20261225T0900'))
    // sabotaj kolu: yalnız dosya varsa seçilecek klasör yoktur, açık hata
    const bos = fs.mkdtempSync(path.join(os.tmpdir(), 'pim-yedek-bos-'))
    fs.writeFileSync(path.join(bos, 'yedek-20261225T0900.vhenc'), 'x')
    expect(() => enYeniYedekKlasoru(bos)).toThrow(/yedek klasörü yok/)
    fs.rmSync(kok, { recursive: true, force: true })
    fs.rmSync(bos, { recursive: true, force: true })
  })

  it('al: .app_key tarda yoksa durur', () => {
    expect(kaynak).toMatch(/ANAHTAR_TAR_YOLU = '\.\/app\/private\/\.app_key'/)
    expect(kaynak).toMatch(/if \(!icerik\.includes\(ANAHTAR_TAR_YOLU\)\) throw/)
  })

  it('dene: anahtar yeniden üretildiyse KIRMIZI (sayı eşitliği yetmez)', () => {
    expect(kaynak).toMatch(/APP_KEY not set/)
    expect(kaynak).toMatch(/const tamam = [^\n]*&& !yeniAnahtar/)
  })

  it('makine dışına giden paket şifreli (AES-256-GCM, etiket doğrulamalı) ve anahtar yedeğin içinde olamaz', () => {
    expect(kaynak).toMatch(/createCipheriv\('aes-256-gcm'/)
    expect(kaynak).toMatch(/setAuthTag\(/)
    expect(kaynak).toMatch(/şifre anahtarı yedek dizininin içinde olamaz/)
    // anahtar kontrolü yedek BAŞLAMADAN koşar (al'ın ilk işlerinden)
    const al = kaynak.slice(kaynak.indexOf('function al()'), kaynak.indexOf('function pgHazirBekle'))
    expect(al.indexOf('sifreAnahtari(kok)')).toBeGreaterThan(-1)
    expect(al.indexOf('sifreAnahtari(kok)')).toBeLessThan(al.indexOf('pg_dump'))
  })

  it('ALT-204: konteyner KAPALIYSA yalnız veritabanı açılır, hazır beklenir, iş bitince (hatada da) eski haline döner', () => {
    const al = kaynak.slice(kaynak.indexOf('function al()'), kaynak.indexOf('function pgHazirBekle'))
    // durum ölçülür (varsayılmaz); konteyner hiç yoksa inspect hata verir (fail-closed)
    expect(al).toMatch(/\['inspect', '-f', '\{\{\.State\.Running\}\}', pg\]/)
    expect(al).toMatch(/if \(!acikti\) \{\s*kos\('docker', \['start', pg\]\)\s*pgHazirBekle\(pg\)/)
    // dökümden ÖNCE açılır, finally'de yalnız KENDİ açtığı kapatılır; çalışan yığına dokunulmaz
    expect(al.indexOf("['start', pg]")).toBeLessThan(al.indexOf('pg_dump'))
    expect(al).toMatch(/finally \{\s*if \(!acikti\) spawnSync\('docker', \['stop', pg\]/)
    // yalnız veritabanı konteyneri: compose up/down ya da tüm projeyi başlatan komut yok
    expect(al).not.toMatch(/'compose'/)
    expect(kaynak).toMatch(/function pgHazirBekle[\s\S]*pg_isready[\s\S]*throw new Error\(`\$\{pg\} 90 sn/)
  })

  it('down -v yalnız sabit deneme projesine — asıl kurulum adı hiçbir down komutunda geçmez', () => {
    expect(DENEME_PROJE).toBe('pim-geri')
    expect(DENEME_PROJE).not.toBe(KAYNAK_PROJE)
    const downSatirlari = kaynak.split('\n').filter((s) => s.includes("'down'"))
    expect(downSatirlari.length).toBeGreaterThan(0)
    for (const s of downSatirlari) {
      expect(s).toContain('DENEME_PROJE')
      expect(s).not.toContain('KAYNAK_PROJE')
    }
  })
})
