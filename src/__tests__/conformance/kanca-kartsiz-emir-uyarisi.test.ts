/**
 * INV-KANCA-KARTSIZ-EMIR-1 — OPS'un SendMessage emri kart numarası taşımıyorsa tek satır uyarı (ARC-79, v1: yalnız uyarı).
 *
 * Kanca: .claude/hooks/kartsiz-emir-uyarisi.cjs · sınıflama sezgiseldir, sınırı bu dosya sabitler.
 * Örnekler 12 Ekim 2026'daki gerçek OPS mesajlarından kısaltılmıştır.
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'kartsiz-emir-uyarisi.cjs')

interface Kanca {
  siniflandir: (metin: unknown) => 'kartli' | 'gonderen-degil' | 'emir-degil' | 'emir'
  UYARI: string
}
const k = gerek(KANCA) as Kanca

const EMIR = 'OPS emri (12 Ekim 14:02): WrongStack 1.1.0 ayakta; şimdi kullanmadığımız özellikleri devreye alıyoruz. Kartı kendi panonda bu turda aç ve numarayı bana dön.'
const KARTLI = 'OPS → ARAÇ: ARC-109 alındı; kapsam tablosu yarın 17:00. Başla.'
const ONAY = 'OPS → ARAÇ: #1886 okundu, uygun. 4 dosyanın tam farkını okudum; ritüelle birleştir.'
const BILGI = 'OPS → ARAÇ (denetçi notu): senin pencerenin kendi MCP süreçleri de canlıya bağlı; önce kapat, sonra yükselt.'
const BASKA_GONDEREN = 'ALTYAPI → OPS: yeni iş emri verdim, başla.'

describe('INV-KANCA-KARTSIZ-EMIR-1 · sınıflama', () => {
  it('kart numarasız OPS emri → emir (uyarılır)', () => {
    expect(k.siniflandir(EMIR)).toBe('emir')
    expect(k.siniflandir('OPS → ARAÇ: #1670 rebase et ve yaz.')).toBe('emir')
  })

  it('kart numarası geçen emir → kartli (sessiz); her departman öneki tanınır', () => {
    expect(k.siniflandir(KARTLI)).toBe('kartli')
    for (const no of ['URN-12', 'ALT-5', 'SEO-39', 'KTL-3', 'BLG-1', 'HRT-26', 'TSR-11', 'STS-2', 'OPS-114', 'REC-466', 'EDG-9']) {
      expect(k.siniflandir(`OPS → X: ${no} başla.`), no).toBe('kartli')
    }
  })

  it('onay / hüküm / bilgi mesajı emir sayılmaz (kapat, yükselt fiili geçse bile)', () => {
    expect(k.siniflandir(ONAY)).toBe('emir-degil')
    expect(k.siniflandir(BILGI)).toBe('emir-degil')
    expect(k.siniflandir('OPS → ARAÇ: KARAR 336 hüküm: haftalık olsun.')).toBe('emir-degil')
  })

  it('"OPS emri" açıkça yazıyorsa onay işareti geçse bile emirdir', () => {
    expect(k.siniflandir('OPS emri: önceki iş uygun, şimdi yenisini başla.')).toBe('emir')
  })

  it('OPS dışındaki gönderen ve metin olmayan girdi → uyarı yok', () => {
    expect(k.siniflandir(BASKA_GONDEREN)).toBe('gonderen-degil')
    expect(k.siniflandir(undefined)).toBe('emir-degil')
    expect(k.siniflandir({ type: 'shutdown_request' })).toBe('emir-degil')
    expect(k.siniflandir('')).toBe('emir-degil')
  })
})

describe('INV-KANCA-KARTSIZ-EMIR-1 · gerçek süreç', () => {
  const kos = (stdin: string) =>
    spawnSync(process.execPath, [KANCA], { input: stdin, encoding: 'utf8', timeout: 15_000, windowsHide: true })
  const mesaj = (message: unknown, tool = 'SendMessage') =>
    JSON.stringify({ tool_name: tool, tool_input: { to: 'ARAÇ', message, summary: 's' } })

  it('kartsız emir → stdout additionalContext, çıkış 0 (mesajı BLOKLAMAZ)', () => {
    const r = kos(mesaj(EMIR))
    expect(r.status).toBe(0)
    const c = JSON.parse(r.stdout) as { hookSpecificOutput: { hookEventName: string; additionalContext: string } }
    expect(c.hookSpecificOutput.hookEventName).toBe('PreToolUse')
    expect(c.hookSpecificOutput.additionalContext).toBe(k.UYARI)
  })

  it('kartlı emir, onay, başka gönderen, başka araç → sessiz ve çıkış 0', () => {
    for (const s of [mesaj(KARTLI), mesaj(ONAY), mesaj(BASKA_GONDEREN), mesaj(EMIR, 'Bash')]) {
      const r = kos(s)
      expect(r).toMatchObject({ status: 0, stdout: '' })
    }
  })

  it('FAIL-OPEN: bozuk stdin, boş stdin, nesne mesaj → çıkış 0 ve sessiz', () => {
    for (const s of ['{bozuk', '', mesaj({ a: 1 })]) {
      expect(kos(s)).toMatchObject({ status: 0, stdout: '' })
    }
  })

  it('ARC-271: kart-alani-kapisi ONEK tablosundaki her önek kart numarası olarak tanınır (3D, DIL, MRK dahil)', () => {
    const { KART_NO } = gerek(KANCA) as { KART_NO: RegExp }
    const { ONEK } = gerek(path.join(KOK, '.claude', 'hooks', 'kart-alani-kapisi.cjs')) as { ONEK: Record<string, string> }
    const tanimayan = Object.keys(ONEK).filter((o) => !KART_NO.test(o + '-12'))
    expect(tanimayan, 'kartsiz-emir-uyarisi KART_NO tanımıyor: ' + tanimayan.join(', ')).toEqual([])
  })
})

// ARC-443 madde 3: YÖNTEM/KAYNAK satırlı OPS iş emri dolu `ÖNCEKİ ÇALIŞMA:` satırı olmadan gönderilemez (deny).
describe('INV-KANCA-ONCEKI-CALISMA-1 · iş emrinde ÖNCEKİ ÇALIŞMA satırı', () => {
  const kos = (stdin: string, env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [KANCA], {
      input: stdin,
      encoding: 'utf8',
      timeout: 15_000,
      windowsHide: true,
      env: { ...process.env, ...env },
    })
  const mesaj = (message: unknown) => JSON.stringify({ tool_name: 'SendMessage', tool_input: { to: 'ARAÇ', message, summary: 's' } })
  const eksik = (k as unknown as { oncekiCalismaEksik: (m: unknown) => boolean }).oncekiCalismaEksik

  const EMIR_ETIKETLI = 'OPS → ARAÇ: ARC-500 başla.\nYÖNTEM: TDD, çünkü kapı.\nKAYNAK/CETVEL: arac-envanteri-standard.md'
  const EMIR_DOLU = EMIR_ETIKETLI + '\nÖNCEKİ ÇALIŞMA: ARC-25 (Kanban), git log -S taradı, sage boş.'

  it('YÖNTEM/KAYNAK satırlı emir, ÖNCEKİ ÇALIŞMA yoksa eksik; doluysa eksik değil', () => {
    expect(eksik(EMIR_ETIKETLI)).toBe(true)
    expect(eksik(EMIR_DOLU)).toBe(false)
    expect(eksik('OPS → ARAÇ: ARC-500 başla.\nKAYNAK/CETVEL: x.md')).toBe(true)
    expect(eksik('OPS → ARAÇ: ARC-500.\nyöntem: tdd')).toBe(true)
  })

  it('ÖNCEKİ ÇALIŞMA başlığı boş ya da yalnız başlıksa eksik; ASCII, küçük harf ve madde imli yazım kabul', () => {
    expect(eksik(EMIR_ETIKETLI + '\nÖNCEKİ ÇALIŞMA:')).toBe(true)
    expect(eksik(EMIR_ETIKETLI + '\nÖNCEKİ ÇALIŞMA:   \n')).toBe(true)
    expect(eksik(EMIR_ETIKETLI + '\nONCEKI CALISMA: yok, 5 yer arandı')).toBe(false)
    expect(eksik(EMIR_ETIKETLI + '\nönceki çalışma: ARC-9')).toBe(false)
    expect(eksik(EMIR_ETIKETLI + '\n- ÖNCEKİ ÇALIŞMA: ARC-9')).toBe(false)
  })

  it('içeriksiz değer ("yok", "bulunamadı", "bakmadım", "-") eksik sayılır; içerikli "yok, 5 yer arandı" geçer', () => {
    for (const v of ['yok', 'Yok.', 'YOK', 'bulunamadı', 'bulunamadi!', 'bakmadım', 'bakmadim', '-', '—', '...', 'n/a', 'none']) {
      expect(eksik(EMIR_ETIKETLI + '\nÖNCEKİ ÇALIŞMA: ' + v), v).toBe(true)
    }
    for (const v of ['yok, 5 yer arandı: Kanban, git, docs, sage, arşiv', 'ARC-25 (Kanban)', 'bulunamadı; aranan: Kanban ve git log -S', 'bakmadım değil, 5 yer arandı']) {
      expect(eksik(EMIR_ETIKETLI + '\nÖNCEKİ ÇALIŞMA: ' + v), v).toBe(false)
    }
    // ReDoS: uzun nokta/boşluk dizisi + eşleşmeyen son karakter doğrusal sürede biter (eski kalıp n=10000'de ~1 sn, n=100000'de 72 sn)
    const t0 = Date.now()
    expect(eksik(EMIR_ETIKETLI + '\nÖNCEKİ ÇALIŞMA: ' + '. '.repeat(100_000) + 'x')).toBe(false)
    expect(Date.now() - t0, 'ICERIKSIZ geri izleme patladı').toBeLessThan(2000)
    // CRLF satır sonu değeri bozmaz
    expect(eksik(EMIR_ETIKETLI + '\r\nÖNCEKİ ÇALIŞMA: yok\r\n')).toBe(true)
    expect(eksik(EMIR_ETIKETLI + '\r\nÖNCEKİ ÇALIŞMA: yok, 5 yer arandı\r\n')).toBe(false)
  })

  it('cevap, onay, hüküm ve emir işaretsiz mesajlar etkilenmez; OPS dışı gönderen etkilenmez', () => {
    expect(eksik(ONAY)).toBe(false)
    expect(eksik('OPS → ARAÇ: ARC-444 planı onay; kırmızı yalnız ritüelde olsun.')).toBe(false)
    expect(eksik(KARTLI)).toBe(false)
    expect(eksik('ALTYAPI → OPS: YÖNTEM: x\nKAYNAK/CETVEL: y')).toBe(false)
    expect(eksik('OPS → ARAÇ: metin içinde YÖNTEM: geçiyor ama satır başında değil')).toBe(false)
    expect(eksik(undefined)).toBe(false)
    expect(eksik({ a: 1 })).toBe(false)
  })

  it('gerçek süreç: eksikse deny + sebep, çıkış 0; doluysa deny yok; vana kapatır', () => {
    const r = kos(mesaj(EMIR_ETIKETLI))
    expect(r.status).toBe(0)
    const c = JSON.parse(r.stdout) as {
      hookSpecificOutput: { hookEventName: string; permissionDecision: string; permissionDecisionReason: string }
    }
    expect(c.hookSpecificOutput).toMatchObject({ hookEventName: 'PreToolUse', permissionDecision: 'deny' })
    expect(c.hookSpecificOutput.permissionDecisionReason).toContain('ÖNCEKİ ÇALIŞMA')
    expect(kos(mesaj(EMIR_DOLU))).toMatchObject({ status: 0, stdout: '' })
    expect(kos(mesaj(EMIR_ETIKETLI), { VENTHUB_ONCEKI_CALISMA_KAPISI_KAPAT: '1' }).stdout).not.toContain('deny')
  })

  it('FAIL-OPEN: bozuk stdin ve nesne mesaj sessiz, çıkış 0', () => {
    for (const s of ['{bozuk', '', mesaj({ a: 1 })]) expect(kos(s)).toMatchObject({ status: 0, stdout: '' })
  })
})
