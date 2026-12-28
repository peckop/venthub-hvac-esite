/**
 * INV-KANCA-UNOPIM-ONAY-1 — ARC-416: OPS'un UnoPIM yazım onayı, son 30 dk'da Recep sözü yoksa durdurulur.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KANCA = path.resolve(__dirname, '../../../.claude/hooks/unopim-yazim-onayi-kapisi.cjs')
const k = createRequire(import.meta.url)(KANCA) as {
  yazimOnayi: (m: string) => string
  degerlendir: (g: unknown, kayitlar: unknown[], simdi?: number) => { red: string } | null
  NEDEN: string
}
const SIMDI = Date.parse('2026-12-15T16:00:00Z')
const dkOnce = (dk: number) => new Date(SIMDI - dk * 60000).toISOString()
const girdi = (message: string) => ({ tool_name: 'SendMessage', tool_input: { to: 'KATALOG', message } })
const MESAJ = 'KTL-153: UnoPIM yazımı onaylandı, node scripts/icerik-hatti/marka-yaz.mjs --uygula koşabilirsin.'

describe('INV-KANCA-UNOPIM-ONAY-1 · kalıp', () => {
  it('UnoPIM + yazım onayı kalıbı yakalanır', () => {
    expect(k.yazimOnayi(MESAJ)).not.toBe('')
    expect(k.yazimOnayi('UnoPIM yazım onayı: 720 ad')).not.toBe('')
    expect(k.yazimOnayi('UNOPİM verisine yazabilirsin')).not.toBe('')
  })

  it('UnoPIM geçmeyen, geri alan ya da olumsuz mesaj yakalanmaz', () => {
    expect(k.yazimOnayi('Katalog yazım onayı: --uygula koşabilirsin')).toBe('')
    expect(k.yazimOnayi('UnoPIM --geri-al --uygula')).toBe('')
    expect(k.yazimOnayi('UnoPIM yazımı onaylandı, gerekirse geri alırız')).not.toBe('')
    expect(k.yazimOnayi('UnoPIM yazım onayı yok, önce Recep’e sor')).toBe('')
    expect(k.yazimOnayi('UnoPIM sürümü 3.1.3, ölçüm bitti')).toBe('')
  })

  it('pekiştirici "sorun yok" onayı aklamaz; çekim ve sözcük sırası boşlukları kapalı', () => {
    for (const s of ['UnoPIM’e yaz, sorun yok.', 'UnoPIM yazmayı onayladım', 'UnoPIM yazma onayı verildi', 'UnoPIM yazım izni var', 'Uygula UnoPIM 720 ad', 'UnoPIM güncellemeyi onaylıyorum']) {
      expect(k.yazimOnayi(s.replace('’', "'")), s).not.toBe('')
    }
    expect(k.yazimOnayi('UnoPIM yazım onayı verme, önce sor')).toBe('')
    expect(k.yazimOnayi('UnoPIM yazılabilir mi?')).toBe('')
    for (const s of ['UnoPIM yazım onayı verildi, sakıncası yok', 'UnoPIM yazım onayı verildi, sorun olmaz', 'UnoPIM yazım onayı verildi, mahzuru yok', 'UnoPIM yazım onayı verildi, engeli yok', 'UnoPIM yazım onayı verildi, problem değil']) expect(k.yazimOnayi(s), s).not.toBe('')
    expect(k.yazimOnayi('UnoPIM salt-okuma; rapor onayı için kartı güncelledim')).toBe('')
    expect(k.yazimOnayi('UnoPIM kartı yazım onayı verildi')).not.toBe('')
    expect(k.yazimOnayi('UnoPIM notu: yazım onayı verildi')).not.toBe('')
    expect(k.yazimOnayi('rapor hazır. UnoPIM yazım onayı verildi')).not.toBe('')
    expect(k.yazimOnayi('UnoPIM raporu güncellendi, rapor güncellemesi tamam')).toBe('')
    expect(k.yazimOnayi('Rapor güncellemesi tamam; UnoPIM kartı güncellendi')).toBe('')
    expect(k.yazimOnayi('Tamam mı? UnoPIM yazım onayı verildi')).not.toBe('')
    expect(k.yazimOnayi('UnoPIM yazım onayı verildi, sorun yok --uygula yok')).not.toBe('')
  })

  it('UnoPIM onay kalıbından çok uzaktaysa yakalanmaz', () => {
    expect(k.yazimOnayi(`UnoPIM ölçümü bitti. ${'x '.repeat(100)} karta yazın.`)).toBe('')
  })
})

describe('INV-KANCA-UNOPIM-ONAY-1 · karar', () => {
  it('Recep sözü yoksa durdurur ve sebep sabit metin', () => {
    expect(k.degerlendir(girdi(MESAJ), [], SIMDI)).toEqual({ red: k.NEDEN })
    expect(k.NEDEN).toContain('önce Recep’e tek soru'.replace('’', "'"))
  })

  it('30 dk içinde UnoPIM’i anan Recep sözü ya da olumlu karar numarası geçirir', () => {
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(10), soz: 'unopim yazımı tamam, evet', no: '' }], SIMDI)).toBeNull()
    expect(k.degerlendir(girdi(`${MESAJ} Karar 744.`), [{ ts: dkOnce(5), soz: '744 evet', no: '744', cevap: 'evet' }], SIMDI)).toBeNull()
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz: 'KTL-153 tamam', no: '' }], SIMDI)).toBeNull()
  })

  it('ARC-420: konuşmacısı belirsiz sesli döküm kaydı (belirsiz: true) onay sayılmaz', () => {
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz: 'unopim yazımı tamam, evet', no: '', belirsiz: true }], SIMDI)).not.toBeNull()
    expect(k.degerlendir(girdi(`${MESAJ} Karar 744.`), [{ ts: dkOnce(5), soz: '744 evet', no: '744', cevap: 'evet', belirsiz: true }], SIMDI)).not.toBeNull()
  })
  it('ARC-420: asistanla başlayan sesli döküm (karisik: true) onay sayılmaz; görünür kalır ama UnoPIM kapısını açmaz', () => {
    expect(k.degerlendir(girdi(`${MESAJ} Karar 744.`), [{ ts: dkOnce(5), soz: 'User (voice): 744 evet', no: '744', cevap: 'evet', karisik: true }], SIMDI)).not.toBeNull()
  })
  it('eski söz, olumsuz karar ve başka karar numarası geçirmez', () => {
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(45), soz: 'unopim yazımı tamam, evet', no: '' }], SIMDI)).not.toBeNull()
    expect(k.degerlendir(girdi(`${MESAJ} Karar 744.`), [{ ts: dkOnce(5), soz: '744 hayır', no: '744', cevap: 'hayir' }], SIMDI)).not.toBeNull()
    expect(k.degerlendir(girdi(`${MESAJ} Karar 744.`), [{ ts: dkOnce(5), soz: '700 evet', no: '700', cevap: 'evet' }], SIMDI)).not.toBeNull()
  })

  it('çıplak anma ve olumsuz söz onay sayılmaz; numaralar harf önekli olmalı', () => {
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz: "UnoPIM'e dokunma", no: '' }], SIMDI)).not.toBeNull()
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz: 'unopim nasıl gidiyor', no: '' }], SIMDI)).not.toBeNull()
    expect(k.degerlendir(girdi('UnoPIM yazım onayı 2026-12 --uygula'), [{ ts: dkOnce(5), soz: '2026-12 tamam', no: '' }], SIMDI)).not.toBeNull()
    expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz: 'KTL-153 hayır', no: '' }], SIMDI)).not.toBeNull()
  })

  it('serbest "yaz" ve olumsuz çekim onay sayılmaz', () => {
    for (const soz of ['unopim e yaz', 'unopim e yazmıyoruz', 'tamam unopim yazılmamalı', 'tamam unopim yazılmadı', 'evet unopim yazılmamasını istiyorum', 'evet unopim yazmanı onaylamıyorum', 'unopim yazılmasın evet tamam', 'tamam, unopim güncellemesin', 'unopim yazabilirsin mi?', 'unopim yazımı tamam mı', 'unopim e yazmayın', 'unopim yazımı tamam değil', 'unopim yazımı bekleyelim tamam']) {
      expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz, no: '' }], SIMDI)).not.toBeNull()
    }
  })

  it('Recep’in gerçek onayı isim kullanımı yüzünden durmaz', () => {
    for (const soz of ['evet unopim yazma işlemini onaylıyorum', 'evet, markalama KTL-153 onay', 'unopim yazabilirsin']) {
      expect(k.degerlendir(girdi(MESAJ), [{ ts: dkOnce(5), soz, no: '' }], SIMDI), soz).toBeNull()
    }
  })

  it('başka araç ve metin olmayan mesaj geçer', () => {
    expect(k.degerlendir({ tool_name: 'Bash', tool_input: { message: MESAJ } }, [], SIMDI)).toBeNull()
    expect(k.degerlendir({ tool_name: 'SendMessage', tool_input: { message: { x: 1 } } }, [], SIMDI)).toBeNull()
  })
})

describe('INV-KANCA-UNOPIM-ONAY-1 · gerçek süreç', () => {
  const kos = (g: unknown, env: Record<string, string>) =>
    spawnSync('node', [KANCA], { input: JSON.stringify(g), encoding: 'utf8', env: { ...process.env, ...env }, timeout: 20_000 })

  it('OPS penceresi + sözsüz onay → deny; vana, başka pencere ve defter yok → sessiz', () => {
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'unopim-kapi-'))
    const defter = path.join(dizin, 'defter.jsonl')
    fs.writeFileSync(defter, '')
    const ops = { VENTHUB_PENCERE_AGENT: 'ops-pencere', VENTHUB_RECEP_DEFTER: defter }

    const red = kos(girdi(MESAJ), ops)
    expect(red.status).toBe(0)
    expect(JSON.parse(red.stdout).hookSpecificOutput.permissionDecision).toBe('deny')

    // destekli defter kolu: gerçek dosyada son 30 dk içinde olumlu söz varsa sessiz geçer (kayitlariOku → [] sabotajını yakalar)
    fs.writeFileSync(defter, JSON.stringify({ ts: new Date(Date.now() - 60000).toISOString(), sid: '7c1f9a52-3b8e-4d60-a1f4-2e9b5c8d0a37', rol: 'OPS', soz: 'unopim yazımı tamam, evet', no: '' }) + '\n')
    expect(kos(girdi(MESAJ), ops).stdout).toBe('')
    fs.writeFileSync(defter, '')
    expect(kos(girdi(MESAJ), { ...ops, VENTHUB_UNOPIM_KAPI_KAPAT: '1' }).stdout).toBe('')
    expect(kos(girdi(MESAJ), { ...ops, VENTHUB_PENCERE_AGENT: 'katalog-pencere' }).stdout).toBe('')
    expect(kos(girdi(MESAJ), { ...ops, VENTHUB_RECEP_DEFTER: path.join(dizin, 'yok.jsonl') }).stdout).toBe('')
    expect(spawnSync('node', [KANCA], { input: 'bozuk', encoding: 'utf8' }).status).toBe(0)
    fs.rmSync(dizin, { recursive: true, force: true })
  })
})
