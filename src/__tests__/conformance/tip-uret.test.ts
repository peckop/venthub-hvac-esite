/**
 * INV-TIP-URET-1 (ALT-501): pnpm supabase:gen çıktısına elle yapılan düzeltmeler tek listede durur ve üretim onları
 * KAYBETMEZ. Kök olay: #4209'da quote_sorumlu_ata p_user null düzeltmesi yeniden üretimde düştü, yeni-site-derleme kırmızı verdi.
 * Bu test ağsızdır: CLI çalıştırılmaz, ham çıktı sahte girdidir.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { describe, expect, it } from 'vitest'

const KOK = execFileSync('git', ['rev-parse', '--path-format=absolute', '--show-toplevel'], { encoding: 'utf8' }).trim()
const oku = (p: string): string => fs.readFileSync(path.join(KOK, p), 'utf8')

interface Duzeltme {
  ad: string
  bul: string
  degistir: string
}
interface Modul {
  duzeltmeleriUygula: (ham: string, d: Duzeltme[], eski: string | null) => { metin: string; hatalar: string[] }
}

async function modul(): Promise<Modul> {
  return (await import(pathToFileURL(path.join(KOK, 'scripts/db/tip-uret.mjs')).href)) as Modul
}

const LISTE = (JSON.parse(oku('scripts/db/tip-duzeltmeleri.json')) as { duzeltmeler: Duzeltme[] }).duzeltmeler
const SAHTE: Duzeltme = { ad: 'sahte', bul: 'Args: { a: string }', degistir: 'Args: { a: string | null }' }

describe('INV-TIP-URET-1 tip üretimi elle düzeltmeleri korur', () => {
  it('liste boş değil ve her kaydın bul/degistir alanı var', () => {
    expect(LISTE.length).toBeGreaterThan(0)
    for (const d of LISTE) {
      expect(d.bul.length).toBeGreaterThan(10)
      expect(d.degistir).not.toBe(d.bul)
    }
  })

  it('commit edilmiş tip dosyası listedeki her düzeltmeyi zaten taşır (liste ile dosya ayrışmaz)', () => {
    const tip = oku('src/types/database.types.ts').replace(/\r\n/g, '\n')
    for (const d of LISTE) {
      expect(tip.split(d.degistir).length - 1, d.ad).toBe(1)
      expect(tip.includes(d.bul), `${d.ad}: eski metin dosyada kalmamalı`).toBe(false)
    }
  })

  it('düzeltmeyi uygular ve PostgrestVersion değerini mevcut dosyadan korur', async () => {
    const { duzeltmeleriUygula } = await modul()
    const ham = 'export type Database = { PostgrestVersion: "99.9"\n  x: { Args: { a: string } } }\n' + 'x'.repeat(10)
    const { metin, hatalar } = duzeltmeleriUygula(ham, [SAHTE], 'PostgrestVersion: "14.5"')
    expect(hatalar).toEqual([])
    expect(metin).toContain('Args: { a: string | null }')
    expect(metin).toContain('PostgrestVersion: "14.5"')
  })

  it('SABOTAJ: bul metni çıktıda yoksa hata verir (düzeltme sessizce düşmez)', async () => {
    const { duzeltmeleriUygula } = await modul()
    const { hatalar } = duzeltmeleriUygula('Args: { b: string }', [SAHTE], null)
    expect(hatalar).toHaveLength(1)
    expect(hatalar[0]).toContain('YOK')
  })

  it('CLI düzeltmiş hâliyle üretirse kaydın silinmesini ister', async () => {
    const { duzeltmeleriUygula } = await modul()
    const { hatalar } = duzeltmeleriUygula('Args: { a: string | null }', [SAHTE], null)
    expect(hatalar[0]).toContain('sil')
  })

  it('bul metni birden çok yerde geçerse hata verir', async () => {
    const { duzeltmeleriUygula } = await modul()
    const { hatalar } = duzeltmeleriUygula('Args: { a: string } Args: { a: string }', [SAHTE], null)
    expect(hatalar[0]).toContain('2 yerde')
  })

  it('betik uçtan uca: düzeltme uygulanamazsa çıkış 1 ve çıktı dosyasına dokunmaz; kısa çıktıda çıkış 2', () => {
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'tip-uret-'))
    const girdi = path.join(dizin, 'ham.ts')
    const cikti = path.join(dizin, 'cikti.ts')
    fs.writeFileSync(cikti, 'ESKI')
    fs.writeFileSync(girdi, 'export type Database = {}\n' + '// dolgu\n'.repeat(200))
    const calistir = (g: string): number => {
      try {
        execFileSync('node', ['scripts/db/tip-uret.mjs', '--girdi', g, '--cikti', cikti], { cwd: KOK, stdio: 'pipe' })
        return 0
      } catch (e) {
        return (e as { status?: number }).status ?? -1
      }
    }
    expect(calistir(girdi)).toBe(1)
    expect(fs.readFileSync(cikti, 'utf8')).toBe('ESKI')
    const kisa = path.join(dizin, 'kisa.ts')
    fs.writeFileSync(kisa, 'bos')
    expect(calistir(kisa)).toBe(2)
    expect(fs.readFileSync(cikti, 'utf8')).toBe('ESKI')
  })

  it('CI artefaktını yerine koyan hazirlik-al aynı listeyi uygular; uygulanamazsa fırlatır ve tip dosyasına dokunmaz', () => {
    const al = createRequire(import.meta.url)(path.join(KOK, 'scripts/ci/hazirlik-al.cjs')) as {
      yerlestir: (k: string, kok: string, o: { harita: boolean; tarih: string }) => string[]
    }
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'tip-al-'))
    const kok = path.join(dizin, 'kok')
    const art = path.join(dizin, 'art')
    fs.mkdirSync(path.join(kok, 'scripts/db'), { recursive: true })
    fs.mkdirSync(path.join(kok, 'src/types'), { recursive: true })
    fs.mkdirSync(art)
    fs.writeFileSync(path.join(kok, 'scripts/db/tip-duzeltmeleri.json'), JSON.stringify({ duzeltmeler: [SAHTE] }))
    fs.writeFileSync(path.join(kok, 'src/types/database.types.ts'), 'ESKI')
    fs.writeFileSync(path.join(art, 'public_schema.sql'), 'x')
    const govde = (ic: string): string => `export type Database = {}\n${ic}\n${'// x\n'.repeat(1100)}`
    fs.writeFileSync(path.join(art, 'database.types.ts'), govde('Args: { b: string }'))
    expect(() => al.yerlestir(art, kok, { harita: false, tarih: '2027-01-02' })).toThrow(/düzeltmesi uygulanamadı/)
    expect(fs.readFileSync(path.join(kok, 'src/types/database.types.ts'), 'utf8')).toBe('ESKI')
    fs.writeFileSync(path.join(art, 'database.types.ts'), govde(SAHTE.bul))
    al.yerlestir(art, kok, { harita: false, tarih: '2027-01-02' })
    expect(fs.readFileSync(path.join(kok, 'src/types/database.types.ts'), 'utf8')).toContain(SAHTE.degistir)
  })

  it('pnpm supabase:gen bu betiği çağırır (elle yönlendirme geri gelmez)', () => {
    const komut = (JSON.parse(oku('package.json')) as { scripts: Record<string, string> }).scripts['supabase:gen']
    expect(komut).toContain('scripts/db/tip-uret.mjs')
    expect(komut).not.toContain('>')
    // tip-drift kapısı ve hazirlik-uret.yml proje kimliğini BU komuttan bu desenle okur (tek kaynak); bozulursa ikisi de düşer.
    expect(/--project-id\s+([A-Za-z0-9]+)/.exec(komut)?.[1]).toBe('tnofewwkwlyjsqgwjjga')
  })

  it('kimliksiz ya da kabuk karakterli proje kimliği reddedilir (çıkış 2)', () => {
    const calistir = (...a: string[]): number => {
      try {
        execFileSync('node', ['scripts/db/tip-uret.mjs', ...a], { cwd: KOK, stdio: 'pipe' })
        return 0
      } catch (e) {
        return (e as { status?: number }).status ?? -1
      }
    }
    expect(calistir()).toBe(2)
    expect(calistir('--project-id', 'abc&calc')).toBe(2)
  })
})
