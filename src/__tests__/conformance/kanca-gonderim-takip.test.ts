/**
 * INV-KANCA-GONDERIM-1 · ARC-340: OPS'un gönderdiği iş kapanmadan (ya da 10 dk'dan yeni ölçülmeden) tur kapanamaz.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'gonderim-takip-kapisi.cjs')

type Girdi = Record<string, unknown>
const k = gerek(KANCA) as {
  gonderimBul: (g: Girdi) => { kime: string; ne: string; anahtar: string } | null
  kanca: (g: Girdi, yol: string, simdi: number) => { kod: number; hata?: string; cikti?: string }
  komut: (argv: string[], yol: string, simdi: number) => { kod: number; metin: string }
  TAZE_MS: number
  EN_COK_BLOK: number
}

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'gonderim-'))
afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
let sayac = 0
let yol = ''
beforeEach(() => {
  yol = path.join(gecici, `d${++sayac}.json`)
})

const OPS = { agent_type: 'ops-pencere' }
const T = 1_800_000_000_000
const emir = (ek: Girdi = {}) => ({
  ...OPS,
  hook_event_name: 'PostToolUse',
  tool_name: 'SendMessage',
  tool_input: { to: 'ARAÇ', message: 'OPS emri: ARC-340 kapıyı kur.' },
  ...ek,
})
const dur = (ek: Girdi = {}) => ({ ...OPS, hook_event_name: 'Stop', ...ek })
const JS = "document.execCommand('insertText', false, 'Paketi uygula. (f-135) OPS')"

describe('INV-KANCA-GONDERIM-1 · yakalama', () => {
  it('departman emri ve Design mesajı gönderim sayılır; onay mesajı, okuma betiği ve başka araç sayılmaz', () => {
    expect(k.gonderimBul(emir())?.anahtar).toBe('ARAÇ|ARC-340')
    for (const tool_name of ['mcp__claude-in-chrome__javascript_tool', 'mcp__Claude_Browser__javascript_tool']) {
      expect(k.gonderimBul({ tool_name, tool_input: { text: JS } })?.anahtar).toBe('design|f-135')
    }
    expect(
      k.gonderimBul({ tool_name: 'mcp__claude-in-chrome__browser_batch', tool_input: { actions: [{ name: 'javascript_tool', input: { text: JS } }] } })?.kime,
    ).toMatch(/^Design f-sohbeti/)
    expect(k.gonderimBul(emir({ tool_input: { to: 'ARAÇ', message: 'OPS: onay, uygun.' } }))).toBeNull()
    expect(k.gonderimBul(emir({ tool_input: { to: 'BLOG', message: 'OPS: Recep BLG-62 yayınını onayladı; #12 birleştir.' } }))?.anahtar).toBe('BLOG|BLG-62')
    for (const imza of ['(f-96b) OPS: Sırana al', '(f-48) Ben OPS']) {
      const text = `document.execCommand('insertText', false, '${imza}')`
      expect(k.gonderimBul({ tool_name: 'mcp__claude-in-chrome__javascript_tool', tool_input: { text } })?.kime).toMatch(/^Design f-sohbeti/)
    }
    expect(k.gonderimBul({ tool_name: 'mcp__claude-in-chrome__javascript_tool', tool_input: { text: "document.body.innerText.includes('(f-135) OPS')" } })).toBeNull()
    expect(k.gonderimBul({ tool_name: 'Bash', tool_input: { command: JS } })).toBeNull()
  })

  // ARC-369: OPS kaydındaki gerçek biçimler (7 Aralık). Yazma + imza satır açar; imzayı yalnız okuyan çağrı açmaz.
  const JS_ARAC = 'mcp__claude-in-chrome__javascript_tool'
  const yazma = (imza: string) =>
    `var k=document.querySelectorAll('[contenteditable="true"]')[0]; var m=\`${imza} OPS — (i-1) raporu okundu\`; k.focus(); document.execCommand('insertText',false,m); document.querySelector('button[aria-label="Mesaj gönder"]').click();`
  it('ARC-369: i ve s sohbetlerine yazma da gönderimdir; sohbet ve sekme kime alanında', () => {
    const i = k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: yazma('(i-2)'), tabId: 217521384 } })
    expect(i?.anahtar).toBe('design|i-2')
    expect(i?.kime).toBe('Design i-sohbeti · sekme 217521384')
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: yazma('(s-8)') } })?.anahtar).toBe('design|s-8')
    const batch = k.gonderimBul({ tool_name: 'mcp__Claude_Browser__browser_batch', tool_input: { actions: [{ name: 'javascript_tool', input: { text: yazma('(s-9)'), tabId: 5 } }] } })
    expect(batch?.kime).toBe('Design s-sohbeti · sekme 5')
  })
  it('ARC-369 yanlış pozitif: imzayı arayan okuma ve imzayı sayan gönder tıklaması satır AÇMAZ', () => {
    const okuma = "var b=document.body.innerText; var i=b.lastIndexOf('(s-8) OPS'); window.__c=b.slice(i).slice(0,3000); JSON.stringify({i})"
    const tiklama =
      "document.querySelector('button[aria-label=\"Mesaj gönder\"]').click(); await new Promise(r=>setTimeout(r,4000)); var b=document.body.innerText; JSON.stringify({imza:b.split('(s-6) OPS').length-1})"
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: okuma } })).toBeNull()
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: tiklama } })).toBeNull()
    // "insertText" sözcüğünü yalnız anan okuma da açmaz (denetçi A1).
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: `// insertText ile yazılmıştı\n${okuma}` } })).toBeNull()
  })
  it('ARC-369: yeni sohbet harfi de yakalanır; çok imzalı yazmada en büyük numara gönderimdir', () => {
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: yazma('(m-3)') } })?.anahtar).toBe('design|m-3')
    // Gerçek biçim (2 Aralık): önce eski imzayla sohbet doğrulanır, sonra yeni imza yazılır.
    const koruma = "if(!t0.includes('(f-41) Üç ekran')){'YANLIS SOHBET'} else { var m=`(f-44) Ben OPS iş`; document.execCommand('insertText',false,m) }"
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: koruma } })?.anahtar).toBe('design|f-44')
    // Başka sohbetin imzasını anan gönderim kendi sohbetinde kalır.
    const capraz = "document.execCommand('insertText',false,'(i-6) OPS — (f-139) raporuna göre')"
    expect(k.gonderimBul({ tool_name: JS_ARAC, tool_input: { text: capraz } })?.anahtar).toBe('design|i-6')
  })
})

describe('INV-KANCA-GONDERIM-3 · Design sohbeti satırı (ARC-369)', () => {
  const tasarim = (imza: string) => ({
    ...OPS,
    hook_event_name: 'PostToolUse',
    tool_name: 'mcp__claude-in-chrome__javascript_tool',
    tool_input: { text: `document.execCommand('insertText', false, '${imza} OPS — iş')` },
  })
  it('aynı sohbete büyük numaralı gönderim eskiyi kapatır; başka sohbet ve küçük numara kapatmaz; kalan satır turu tutar', () => {
    k.kanca(tasarim('(i-2)'), yol, T)
    k.kanca(tasarim('(s-8)'), yol, T)
    const r = k.kanca(tasarim('(i-3)'), yol, T + 1000)
    expect(r.cikti).toContain('eski satırı kapandı: g1')
    expect(k.komut(['liste'], yol, T).metin).not.toContain('i-2')
    k.kanca(tasarim('(i-1)'), yol, T + 2000) // geç kalan küçük numara i-3'ü kapatmaz
    const liste = k.komut(['liste'], yol, T).metin
    expect(liste).toContain('s-8')
    expect(liste).toContain('i-3')
    const dur3 = k.kanca(dur(), yol, T + 3000)
    expect(dur3.kod).toBe(2)
    expect(dur3.hata).toContain('Design i-sohbeti')
    expect(dur3.hata).toContain('sıradaki imzalı işi gönder')
  })
  it('sınırlar: sayı kıyası sayısaldır (i-9 → i-10 kapatır); aynı numara yeniden gönderim satırı yeniler; ek harfli aynı numara kapatmaz', () => {
    k.kanca(tasarim('(i-9)'), yol, T)
    expect(k.kanca(tasarim('(i-10)'), yol, T).cikti).toContain('eski satırı kapandı: g1')
    expect(k.kanca(tasarim('(i-10)'), yol, T + 1000).cikti).toContain('g2 açıldı')
    k.kanca(tasarim('(f-96)'), yol, T)
    k.kanca(tasarim('(f-96b)'), yol, T)
    const liste = k.komut(['liste'], yol, T).metin
    expect(liste).toMatch(/f-96$/m)
    expect(liste).toContain('f-96b')
    expect(liste.split('\n')).toHaveLength(3)
    expect(k.kanca(tasarim('(f-97)'), yol, T).cikti).toMatch(/kapandı: g3, g4/)
  })
  it('ARC-370: hata dönen yazma "HATA DÖNDÜ" satırı açar; satır ne yapılacağını söyler, turu tutar', () => {
    const r = k.kanca({ ...tasarim('(f-7)'), hook_event_name: 'PostToolUseFailure', error: 'click failed' }, yol, T)
    expect(r.cikti).toContain('g1 HATA DÖNDÜ olarak açıldı')
    expect(r.cikti).toContain('kapat g1 "gönderilmedi"')
    const liste = k.komut(['liste'], yol, T).metin
    expect(liste).toContain('HATA DÖNDÜ (kutuyu ölç: mesaj gitti mi; gitmediyse kapat g1 "gönderilmedi") · Design mesajı f-7')
    const d = k.kanca(dur(), yol, T + 1000)
    expect(d.kod).toBe(2)
    expect(d.hata).toContain('açık gönderim g1: HATA DÖNDÜ')
    // başarılı yazma işaretsiz kalır
    k.kanca(tasarim('(s-1)'), yol, T)
    expect(k.komut(['liste'], yol, T).metin).toMatch(/· Design mesajı s-1$/m)
  })
  it('ARC-370: aynı imza önce hata sonra başarı → tek satır, işaret kalkar; daha büyük imza hata satırını kapatır', () => {
    k.kanca({ ...tasarim('(f-40)'), hook_event_name: 'PostToolUseFailure' }, yol, T)
    expect(k.kanca(tasarim('(f-40)'), yol, T + 1000).cikti).toContain('g1 açıldı')
    const liste = k.komut(['liste'], yol, T).metin
    expect(liste.split('\n')).toHaveLength(1)
    expect(liste).not.toContain('HATA DÖNDÜ')
    // hata dönen f-41, gittiği bilinen f-40'ı kapatmaz (gidip gitmediği bilinmiyor); başarılı f-42 ikisini de kapatır
    expect(k.kanca({ ...tasarim('(f-41)'), hook_event_name: 'PostToolUseFailure' }, yol, T + 2000).cikti).not.toContain('kapandı')
    expect(k.komut(['liste'], yol, T).metin.split('\n')).toHaveLength(2)
    expect(k.kanca(tasarim('(f-42)'), yol, T + 3000).cikti).toContain('eski satırı kapandı: g1, g2.')
    expect(k.komut(['liste'], yol, T).metin).not.toContain('HATA DÖNDÜ')
  })
  it('ARC-370: başarı sonra hata aynı imza → işaretlenir; hata üstüne hata tek satır; büyük hata eski HATA satırını kapatır; sur işareti kaldırır', () => {
    k.kanca(tasarim('(i-5)'), yol, T)
    k.kanca({ ...tasarim('(i-5)'), hook_event_name: 'PostToolUseFailure' }, yol, T + 1000)
    expect(k.komut(['liste'], yol, T).metin).toContain('HATA DÖNDÜ (kutuyu ölç: mesaj gitti mi; gitmediyse kapat g1')
    k.kanca({ ...tasarim('(i-5)'), hook_event_name: 'PostToolUseFailure' }, yol, T + 2000)
    expect(k.komut(['liste'], yol, T).metin.split('\n')).toHaveLength(1)
    expect(k.kanca({ ...tasarim('(i-6)'), hook_event_name: 'PostToolUseFailure' }, yol, T + 3000).cikti).toContain('eski satırı kapandı: g1.')
    expect(k.komut(['sur', 'g2', 'kutuda i-6 görünüyor, iş sürüyor'], yol, T + 4000).kod).toBe(0)
    expect(k.komut(['liste'], yol, T).metin).not.toContain('HATA DÖNDÜ')
  })
  it('Design satırı yokken Stop metnine Design satırı eklenmez', () => {
    k.kanca(emir(), yol, T)
    expect(k.kanca(dur(), yol, T).hata).not.toContain('Design işi bittiyse')
  })
  it('bitti ama sıradaki iş yok: satır elle "kapat <id> <neden boşta>" olmadan turu tutar; sur 10 dk geçirir', () => {
    k.kanca(tasarim('(f-140)'), yol, T)
    expect(k.kanca(dur(), yol, T + 1000).kod).toBe(2)
    k.komut(['sur', 'g1', 'Design f-140 sürüyor, rapor bekleniyor'], yol, T + 1000)
    expect(k.kanca(dur(), yol, T + 2000).kod).toBe(0)
    expect(k.kanca(dur(), yol, T + 1000 + k.TAZE_MS).kod).toBe(2)
    expect(k.komut(['kapat', 'g1', 'f-140 bitti; sırada iş yok, OPS-700 Recep kararını bekliyor'], yol, T + k.TAZE_MS * 2).kod).toBe(0)
    expect(k.kanca(dur(), yol, T + k.TAZE_MS * 3).kod).toBe(0)
  })
})

describe('INV-KANCA-GONDERIM-1 · Stop', () => {
  it('açık gönderim turu tutar; taze ölçüm 10 dk geçirir, kapatma kalıcı geçirir', () => {
    expect(k.kanca(emir(), yol, T).cikti).toContain('g1')
    const r = k.kanca(dur(), yol, T + 1000)
    expect(r.kod).toBe(2)
    expect(r.hata).toContain('açık gönderim g1')
    expect(k.komut(['sur', 'g1', 'x'], yol, T).kod).toBe(1)
    expect(k.komut(['sur', 'g1', 'Araç kartı açtı, PR bekleniyor'], yol, T + 2000).metin).toContain('sürüyor:')
    expect(k.kanca(dur(), yol, T + 3000).kod).toBe(0)
    expect(k.kanca(dur(), yol, T + 2000 + k.TAZE_MS).kod).toBe(2)
    expect(k.komut(['kapat', 'g1', 'PR birleşti, sonuç okundu'], yol, T + k.TAZE_MS * 2).kod).toBe(0)
    expect(k.kanca(dur(), yol, T + k.TAZE_MS * 3).kod).toBe(0)
  })

  it('ARC-373: reddedilen SendMessage (success:false, nesne ya da JSON metin) HATA DÖNDÜ açar; başarılı yeniden gönderim işareti kaldırır', () => {
    const red = { success: false, message: 'Failed to send … (ENOINBOX: no-key)' }
    expect(k.kanca(emir({ tool_response: red }), yol, T).cikti).toContain('g1 HATA DÖNDÜ olarak açıldı')
    expect(k.komut(['liste'], yol, T).metin).toContain('HATA DÖNDÜ')
    expect(k.kanca(emir({ tool_response: { success: true } }), yol, T + 1000).cikti).toContain('g1 açıldı')
    expect(k.komut(['liste'], yol, T).metin).not.toContain('HATA DÖNDÜ')
    k.kanca(emir({ tool_response: JSON.stringify(red) }), yol, T + 2000)
    expect(k.komut(['liste'], yol, T).metin).toContain('HATA DÖNDÜ')
    // sınırlar: başarı alanı olmayan ya da bozuk sonuç ve Design yazmasındaki success:false işaretlemez
    const y2 = `${yol}.2`
    k.kanca(emir({ tool_response: 'bozuk{' }), y2, T)
    k.kanca(emir({ tool_input: { to: 'URUN', message: 'OPS emri: OPS-9 başla.' }, tool_response: { message: 'x' } }), y2, T)
    k.kanca({ ...OPS, hook_event_name: 'PostToolUse', tool_name: 'mcp__claude-in-chrome__javascript_tool', tool_input: { text: JS }, tool_response: { success: false } }, y2, T)
    expect(k.komut(['liste'], y2, T).metin).not.toContain('HATA DÖNDÜ')
  })
  it('aynı kart için ikinci mesaj yeni satır açmaz ama eski ölçümü düşürür', () => {
    k.kanca(emir(), yol, T)
    k.komut(['sur', 'g1', 'Araç kartı açtı, sürüyor'], yol, T)
    expect(k.kanca(emir(), yol, T + 1000).cikti).toContain('g1')
    expect(k.kanca(dur(), yol, T + 2000).kod).toBe(2)
  })

  it('döngü koruması: bir turda en çok EN_COK_BLOK blok, yeni turda sayaç sıfırlanır', () => {
    k.kanca(emir(), yol, T)
    expect(k.kanca(dur(), yol, T).kod).toBe(2)
    for (let i = 1; i < k.EN_COK_BLOK; i++) expect(k.kanca(dur({ stop_hook_active: true }), yol, T).kod).toBe(2)
    const son = k.kanca(dur({ stop_hook_active: true }), yol, T)
    expect(son.kod).toBe(0)
    expect(son.hata).toContain('HALA acik')
    expect(k.kanca(dur(), yol, T).kod).toBe(2)
  })

  it('önceki turun blok sayacı yeni gönderimi geçirmez', () => {
    k.kanca(emir(), yol, T)
    for (let i = 0; i < k.EN_COK_BLOK; i++) k.kanca(dur({ stop_hook_active: i > 0 }), yol, T)
    k.komut(['kapat', 'g1', 'sonuç okundu, kapandı'], yol, T)
    k.kanca(emir({ tool_input: { to: 'BLOG', message: 'OPS emri: BLG-1 yaz.' } }), yol, T)
    expect(k.kanca(dur({ stop_hook_active: true }), yol, T).kod).toBe(2)
  })

  it('sabotaj: OPS olmayan pencere ve OPS alt ajanı ne satır açar ne tutulur', () => {
    for (const kim of [{ agent_type: 'arac-pencere' }, { agent_type: 'ops-pencere', agent_id: 'a1' }]) {
      k.kanca(emir(kim), yol, T)
      expect(fs.existsSync(yol)).toBe(false)
      k.kanca(emir(), yol, T)
      expect(k.kanca(dur(kim), yol, T).kod).toBe(0)
      fs.rmSync(yol)
    }
  })

  it('bozuk defter üstüne yazılmaz: hata fırlar (süreç fail-open olur)', () => {
    fs.writeFileSync(yol, '{bozuk')
    expect(() => k.kanca(dur(), yol, T)).toThrow()
    expect(fs.readFileSync(yol, 'utf8')).toBe('{bozuk')
  })
})

describe('INV-KANCA-GONDERIM-2 · compact/resume dönüşü (ARC-341)', () => {
  const acilis = (ek: Girdi = {}) => ({ ...OPS, hook_event_name: 'SessionStart', source: 'compact', ...ek })

  it('açık satırların TAMAMI ve gözcü satırı basılır; kapalı satır, açılış (startup) ve başka pencere sessiz', () => {
    expect(k.kanca(acilis(), yol, T).cikti).toBeUndefined()
    for (let i = 1; i <= 8; i++) k.komut(['ac', 'ARAÇ', `is numarasi ${i}`], yol, T)
    k.komut(['kapat', 'g1', 'sonuç okundu, kapandı'], yol, T)
    const m = k.kanca(acilis(), yol, T).cikti as string
    expect(m).toContain('AÇIK GÖNDERİMLER (7)')
    for (let i = 2; i <= 8; i++) expect(m).toContain(`is numarasi ${i}`)
    expect(m).not.toContain('is numarasi 1\n')
    expect(m).toContain('GÖZCÜ')
    expect(k.kanca(acilis({ source: 'resume' }), yol, T).cikti).toBeDefined()
    expect(k.kanca(acilis({ source: 'startup' }), yol, T).cikti).toBeUndefined()
    expect(k.kanca(acilis({ agent_type: 'arac-pencere' }), yol, T).cikti).toBeUndefined()
  })

  it('çıktı sınırı aşılırsa kalan sayı söylenir (sessiz kırpma yok)', () => {
    for (let i = 1; i <= 120; i++) k.komut(['ac', 'ARAÇ', `uzun is ${i} ${'a'.repeat(80)}`], yol, T)
    const m = k.kanca(acilis(), yol, T).cikti as string
    expect(m.length).toBeLessThan(10_000)
    expect(m).toMatch(/\+\d+ satır sığmadı/)
    expect(m).toContain('GÖZCÜ')
  })
})

describe('INV-KANCA-GONDERIM-1 · gerçek süreç ve kayıt', () => {
  const surec = (girdi: Girdi, env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [KANCA], { input: JSON.stringify(girdi), encoding: 'utf8', env: { ...process.env, VENTHUB_BOARD_DIR: pano, ...env } })
  let pano = ''

  it('süreç: PostToolUse satır açar, Stop çıkış 2 verir; vana aynı girdide 0 verir; bozuk defter görünür uyarı', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    expect(surec(emir()).stdout).toContain('GÖNDERİM DEFTERİ')
    const r = surec(dur())
    expect(r.status).toBe(2)
    expect(r.stderr).toContain('KIRMIZI')
    expect(surec(dur(), { VENTHUB_GONDERIM_KAPISI_KAPAT: '1' }).status).toBe(0)
    fs.writeFileSync(path.join(pano, 'ops-acik-gonderimler.json'), '{bozuk')
    const b = surec(dur())
    expect(b.status).toBe(0)
    expect(JSON.parse(b.stdout).systemMessage).toContain('karisilmadi')
  })

  it('süreç: SessionStart çıktısı SessionStart olayı adıyla döner (başka adla bağlama girmez)', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    surec(emir())
    const r = surec({ ...OPS, hook_event_name: 'SessionStart', source: 'compact' })
    expect(JSON.parse(r.stdout).hookSpecificOutput.hookEventName).toBe('SessionStart')
  })

  it('süreç (ARC-370): PostToolUseFailure satır açar, çıktı aynı olay adıyla ve HATA DÖNDÜ yönergesiyle döner', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    const r = surec({ ...OPS, hook_event_name: 'PostToolUseFailure', tool_name: 'mcp__claude-in-chrome__javascript_tool', tool_input: { text: JS }, error: 'click failed' })
    expect(r.status).toBe(0)
    const o = JSON.parse(r.stdout).hookSpecificOutput
    expect(o.hookEventName).toBe('PostToolUseFailure')
    expect(o.additionalContext).toContain('HATA DÖNDÜ olarak açıldı')
  })

  it('süreç: başka yazar kilidi tutarken defterin üstüne yazılmaz (paralel gönderim satır ezmesin)', () => {
    pano = fs.mkdtempSync(path.join(gecici, 'pano-'))
    fs.writeFileSync(path.join(pano, 'ops-acik-gonderimler.json.kilit'), '')
    const r = surec(emir())
    expect(r.stdout).toContain('kilidi alınamadı')
    expect(fs.existsSync(path.join(pano, 'ops-acik-gonderimler.json'))).toBe(false)
  })

  it('süreç: bozuk girdi turu tutmaz ve sessiz kalmaz', () => {
    const r = spawnSync(process.execPath, [KANCA], { input: '{bozuk', encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stderr).toContain('karisilmadi')
  })

  it('settings.json: Stop ve PostToolUse kaydı var', () => {
    const h = JSON.parse(fs.readFileSync(path.join(KOK, '.claude', 'settings.json'), 'utf8')).hooks
    type Kayit = { matcher: string; hooks: { command: string }[] }
    const matcher = (olay: string) => (h[olay] as Kayit[]).find((m) => m.hooks.some((x) => x.command.includes('gonderim-takip-kapisi.cjs')))?.matcher
    expect(matcher('Stop')).toBe('*')
    expect(matcher('SessionStart')).toBe('*')
    expect(matcher('PostToolUse')).toBe(
      'SendMessage|mcp__claude-in-chrome__javascript_tool|mcp__claude-in-chrome__browser_batch|mcp__Claude_Browser__javascript_tool|mcp__Claude_Browser__browser_batch',
    )
    // ARC-370: hata dönen yazma PostToolUse üretmez (OPS kaydı: 118 hata, 0 PostToolUse eki); aynı matcher hata olayında da.
    expect(matcher('PostToolUseFailure')).toBe(matcher('PostToolUse'))
  })
})
