/**
 * INV-ISTEM-SINIFI-1 (ARC-368): "istem makine zarfı mı" sorusu tek yerde (scripts/board/istem-sinifi.cjs) cevaplanır ve
 * beş tüketici (söz defteri, son konuşma dökümü, hafıza sorusu kancası, pencere kilidi, ders sorgusu) aynı cevabı kullanır.
 * Sabotaj kolları sınıflayıcının üç kararını ayrı ayrı bozar; her biri en az bir beklentiyi kırmalıdır.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '..', '..', '..')
const req = createRequire(__filename)
const SINIF = path.join(KOK, 'scripts', 'board', 'istem-sinifi.cjs')

type Sinif = { makineTuru: (m: unknown) => string | null }
const sinif = req(SINIF) as Sinif
const defter = req(path.join(KOK, 'scripts', 'board', 'recep-sozu-defteri.cjs')) as {
  siniflandir: (p: string) => { recep: boolean; soz: string }
}
const kilit = req(path.join(KOK, 'scripts', 'board', 'pencere-kilidi.cjs')) as { recepMetni: (p: string) => string }
const enj = req(path.join(KOK, 'scripts', 'hijyen', 'hafiza-enjeksiyonu.cjs')) as { sorguMetni: (p: string) => string }

const HATIRLATMA = '<system-reminder>\nbağlam\n</system-reminder>\n'
const YAN = '<side-sessions-event>None of the sessions you started is working now.</side-sessions-event>'
const ARTIFACT = '<artifact-view-context artifact="13332f69">{"context":{"mode":"x"}}</artifact-view-context>\n\nA seçeneği olsun'

/** Beklentiler: hem sağlam sınıflayıcıda geçer hem de her sabotaj kolunda en az biri kırılır. */
function beklentiler(s: Sinif): string[] {
  const hata: string[] = []
  const bak = (ad: string, gercek: unknown, beklenen: unknown) => {
    if (gercek !== beklenen) hata.push(`${ad}: ${JSON.stringify(gercek)} ≠ ${JSON.stringify(beklenen)}`)
  }
  bak('görev bildirimi', s.makineTuru('<task-notification>\nx\n</task-notification>'), 'gorev-bildirimi')
  bak('pencere mesajı', s.makineTuru('<cross-session-message from="uds:x" from-name="OPS">emir</cross-session-message>'), 'pencere-mesaji')
  bak('yan oturum', s.makineTuru(YAN), 'yan-oturum')
  bak('zamanlanmış görev', s.makineTuru('<scheduled-task name="haftalik" file="C:\\x.md">gövde</scheduled-task>'), 'zamanlanmis-gorev')
  bak('hatırlatma önekli zarf', s.makineTuru(HATIRLATMA + '<cross-session-message from="x">neden böyle</cross-session-message>'), 'pencere-mesaji')
  bak('etiketi anan cümle', s.makineTuru('<scheduled-task etiketi neden döküme girdi?'), null)
  bak('bağlam + Recep metni', s.makineTuru(ARTIFACT), null)
  bak('araç yüklendi', s.makineTuru('Tool loaded.'), 'arac-yuklendi')
  bak('araç yüklendi + metin', s.makineTuru('Tool loaded. sonra şunu yap'), null)
  bak('sistem bildirimi', s.makineTuru('[SYSTEM NOTIFICATION - NOT USER INPUT]\nx'), 'sistem-bildirimi')
  bak('alt ajan dönüşü', s.makineTuru('[Subagent hand-back] rapor'), 'alt-ajan')
  bak('pencere önsözü', s.makineTuru('Another Claude session sent a message:\n<cross-session-message from="x">y</cross-session-message>'), 'pencere-mesaji')
  bak('düz Recep cümlesi', s.makineTuru('devam et, PR açma'), null)
  // ARC-368 denetçi bulgusu: bu girdiler başka hiçbir testte yoktu (satır silinse sabotaj sağ kalıyordu)
  bak('pencere bildirimi çerçevesi', s.makineTuru('[Cross-session idle notice] "ARAÇ", which you messaged, is idle'), 'pencere-mesaji')
  bak('yerel komut uyarısı', s.makineTuru('<local-command-caveat>Caveat: x</local-command-caveat>'), 'yerel-komut')
  bak('alt ajan mesajı', s.makineTuru('<agent-message from="aa2b">rapor</agent-message>'), 'alt-ajan')
  bak('değersiz/boşluklu öznitelik', s.makineTuru('<scheduled-task name = "a" sessiz>gövde</scheduled-task>'), 'zamanlanmis-gorev')
  bak('öz-kapanan zarf', s.makineTuru('<task-notification/>'), 'gorev-bildirimi')
  bak('etiketi anan cümle, içinde ok', s.makineTuru('<task-notification etiketi neden? A->B'), null)
  bak('etiketi anan cümle, alıntı satırı', s.makineTuru('<side-sessions-event ne demek\n> alıntı'), null)
  bak('dize değil', s.makineTuru(undefined), null)
  return hata
}

describe('INV-ISTEM-SINIFI-1 · ortak sınıflayıcı', () => {
  it('sağlam sınıflayıcı bütün beklentileri karşılar', () => {
    expect(beklentiler(sinif)).toEqual([])
  })

  it('söz defteri: yan oturum olayı Recep sözü değil; bağlam bloğu soyulur, ardındaki Recep sözü kalır', () => {
    expect(defter.siniflandir(YAN).recep).toBe(false)
    const a = defter.siniflandir(ARTIFACT)
    expect(a.recep).toBe(true)
    expect(a.soz).toBe('A seçeneği olsun')
    expect(defter.siniflandir('Tool loaded.').recep).toBe(false)
    // zarftan sonra gelen Recep metni defterde kaybolmaz (blok soyma, bütün istemi atma değil)
    expect(defter.siniflandir('<task-notification>x</task-notification>\nbunu yap').soz).toBe('bunu yap')
  })

  it('pencere kilidi: çerçeve satırları Recep metni sayılmaz', () => {
    expect(kilit.recepMetni('Tool loaded.')).toBe('')
    expect(kilit.recepMetni('[SYSTEM NOTIFICATION - NOT USER INPUT]\ndokunma')).toBe('')
    expect(kilit.recepMetni('[Subagent hand-back] dokunma')).toBe('')
    expect(kilit.recepMetni('dokunma')).toBe('dokunma')
  })

  it('ders sorgusu: saf bildirim sorgusuz, emir zarfının gövdesi sorgu olur', () => {
    expect(enj.sorguMetni(YAN)).toBe('')
    expect(enj.sorguMetni('Tool loaded.')).toBe('')
    expect(enj.sorguMetni('<cross-session-message from="x">fiyat güncelle</cross-session-message>')).toBe('fiyat güncelle')
  })

  it('hafıza sorusu kancası: hatırlatma önekli pencere mesajında sessiz kalır', () => {
    const cikti = execFileSync(process.execPath, [path.join(KOK, '.claude', 'hooks', 'hafiza-sorusu-yonlendirme.cjs')], {
      input: JSON.stringify({
        session_id: 'aaaaaaaa-1111-4111-8111-111111111111',
        prompt: HATIRLATMA + '<cross-session-message from="x">OPS: daha önce konuşmuştuk, neden böyle yaptık</cross-session-message>',
      }),
      encoding: 'utf8',
      env: { ...process.env, VENTHUB_BOARD_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'istem-sinifi-pano-')) },
    })
    expect(cikti.trim()).toBe('')
  })
})

describe('INV-ISTEM-SINIFI-1 · SABOTAJ', () => {
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'istem-sinifi-sab-'))
  afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
  const kaynak = fs.readFileSync(SINIF, 'utf8')
  const sabotajli = (ad: string, eski: string, yeni: string): Sinif => {
    const s = kaynak.replace(eski, yeni)
    expect(s, `sabotaj kolu ${ad} kaynağa tutmadı`).not.toBe(kaynak)
    const f = path.join(gecici, `${ad}.cjs`)
    fs.writeFileSync(f, s)
    return req(f) as Sinif
  }

  it.each([
    ['bağlam atlanmaz', 'const s = m.replace(BASTAKI_BAGLAM, \'\')', 'const s = m'],
    ['gevşek etiket', '(?:\\s+[\\w:.-]+\\s*=[^>]*)?\\s*\\/?>/i', '\\b/i'],
    ['yan oturum eksik', "['side-sessions-event', 'yan-oturum'],", ''],
    ['çerçeve yok', 'for (const [re, tur] of CERCEVELER) if (re.test(m)) return tur', ''],
  ])('%s → beklenti kırılır', (ad, eski, yeni) => {
    expect(beklentiler(sabotajli(ad.replace(/\s/g, '-'), eski, yeni)).length).toBeGreaterThan(0)
  })
})
