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
  bak('ekip kipi mesajı (ARC-380)', s.makineTuru('<teammate-message teammate_id="x" summary="s">gövde</teammate-message>'), 'pencere-mesaji')
  bak('ekip kipi mesajı + önek', s.makineTuru(HATIRLATMA + '<teammate-message teammate_id="x">217 evet</teammate-message>'), 'pencere-mesaji')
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
    // ARC-409: ekip kipi zarfı da gövdeye iner; teammate_id/summary öznitelikleri sorguya girmez
    expect(enj.sorguMetni('<teammate-message teammate_id="x" summary="oturum kilidi">kanca testini düzelt</teammate-message>')).toBe('kanca testini düzelt')
    expect(enj.sorguMetni('<agent-message from="a">rapor gövdesi</agent-message>')).toBe('rapor gövdesi')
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

// ARC-377 (sahip kararı OPS-651): tur sonu kapıları makine turunda karışmaz; slash, yapıştırma, sıkıştırma özeti insandır.
type Kayit = { type: string; isMeta?: boolean; message: { content: unknown } }
const kul = (content: unknown, ek: Partial<Kayit> = {}): Kayit => ({ type: 'user', message: { content }, ...ek })
const SLASH = '<command-message>review</command-message>\n<command-name>/review</command-name>\n<command-args>2826</command-args>'
const OZET = 'This session is being continued from a previous conversation that ran out of context.'
const BILDIRIM = '<task-notification>\n<status>completed</status>\n</task-notification>'
const PENCERE_MESAJI = [{ type: 'text', text: HATIRLATMA + '<cross-session-message from="x">emir</cross-session-message>' }]

function kapiBeklentileri(kayitInsanMi: (k: Kayit) => boolean): string[] {
  const hata: string[] = []
  const bak = (ad: string, k: Kayit, beklenen: boolean) => {
    if (kayitInsanMi(k) !== beklenen) hata.push(`${ad}: ${!beklenen}`)
  }
  bak('düz Recep metni', kul('devam et'), true)
  bak('slash komutu', kul(SLASH), true)
  // Elle yazılan slash komutunun baskın biçimi command-name ile başlar (denetçi Ç2).
  bak('slash (command-name ilk)', kul('<command-name>/compact</command-name>\n<command-message>compact</command-message>'), true)
  bak('sıkıştırma özeti', kul(OZET), true)
  bak('bildirim dizesi geçen özet', { ...kul(OZET + '\n[SYSTEM NOTIFICATION'), isCompactSummary: true } as Kayit, true)
  bak('yapıştırılan metin', kul([{ type: 'text', text: 'şunu oku:\n' + 'x'.repeat(400) }]), true)
  bak('görev bildirimi', kul(BILDIRIM), false)
  bak('hatırlatma önekli pencere mesajı', kul(PENCERE_MESAJI), false)
  bak('zamanlanmış görev', kul('<scheduled-task name="a">gövde</scheduled-task>'), false)
  bak('yan oturum olayı', kul(YAN), false)
  bak('yerel komut çıktısı', kul('<local-command-stdout>ok</local-command-stdout>'), false)
  bak('yerel komut uyarısı', kul('<local-command-caveat>Caveat</local-command-caveat>'), false)
  bak('sistem bildirimi (ortada)', kul('önce\n[SYSTEM NOTIFICATION - NOT USER INPUT]'), false)
  bak('araç sonucu', kul([{ type: 'tool_result', content: 'x' }, { type: 'text', text: 'y' }]), false)
  bak('isMeta', kul('devam et', { isMeta: true }), false)
  bak('asistan', { type: 'assistant', message: { content: 'x' } }, false)
  return hata
}

const sonSozGate = (gate: string, ilk: Kayit, gecici: string): number => {
  const tp = path.join(gecici, `t-${Math.random().toString(36).slice(2)}.jsonl`)
  const asistan = { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name: 'Bash', input: {} }] } }
  fs.writeFileSync(tp, [ilk, asistan].map((k) => JSON.stringify(k)).join('\n') + '\n')
  try {
    execFileSync(process.execPath, [gate], { input: JSON.stringify({ transcript_path: tp }), stdio: ['pipe', 'pipe', 'pipe'] })
    return 0
  } catch (e) {
    return (e as { status: number }).status
  }
}

describe('INV-ISTEM-SINIFI-1 · ARC-377 tur sonu kapıları', () => {
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'istem-sinifi-kapi-'))
  afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
  const s = req(SINIF) as { kayitInsanMi: (k: Kayit) => boolean }
  const GATE = path.join(KOK, '.claude', 'hooks', 'son-soz-gate.cjs')

  it('sınıflayıcı: makine zarfı insan değil; slash, yapıştırma, sıkıştırma özeti insan', () => {
    expect(kapiBeklentileri(s.kayitInsanMi)).toEqual([])
  })

  it('son-soz kapısı: makine turunda karışmaz, slash komutu turunda bloklar', () => {
    expect(sonSozGate(GATE, kul(BILDIRIM), gecici)).toBe(0)
    expect(sonSozGate(GATE, kul(PENCERE_MESAJI), gecici)).toBe(0)
    expect(sonSozGate(GATE, kul(SLASH), gecici)).toBe(2)
    expect(sonSozGate(GATE, kul('devam et'), gecici)).toBe(2)
  })

  it('kartsiz-beklenti kapısı: makine turunda tur açmaz, insan turunda açar', () => {
    const kb = req(path.join(KOK, '.claude', 'hooks', 'kartsiz-beklenti-kapisi.cjs')) as {
      turuOku: (k: unknown[]) => unknown
    }
    const asistan = { type: 'assistant', message: { content: [{ type: 'text', text: 'Senden istenen: ARC-1 onayı' }] } }
    expect(kb.turuOku([kul(BILDIRIM), asistan])).toBeNull()
    expect(kb.turuOku([kul(SLASH), asistan])).not.toBeNull()
  })

  describe('SABOTAJ', () => {
    // Kapıyı, sınıflayıcıyla birlikte, depo düzenini taklit eden geçici ağaca kopyalar; birini bozar.
    const agac = (ad: string, gateDegis?: [string, string], sinifDegis?: [string, string]): string => {
      const kok = path.join(gecici, ad)
      fs.mkdirSync(path.join(kok, '.claude', 'hooks'), { recursive: true })
      fs.mkdirSync(path.join(kok, 'scripts', 'board'), { recursive: true })
      const kopya = (goreli: string, d?: [string, string]) => {
        const k = fs.readFileSync(path.join(KOK, goreli), 'utf8')
        const y = d ? k.replace(d[0], d[1]) : k
        if (d) expect(y, `sabotaj ${ad} tutmadı`).not.toBe(k)
        fs.writeFileSync(path.join(kok, goreli), y)
      }
      kopya('.claude/hooks/son-soz-gate.cjs', gateDegis)
      kopya('.claude/hooks/transkript-kuyrugu.cjs')
      kopya('scripts/board/istem-sinifi.cjs', sinifDegis)
      return path.join(kok, '.claude', 'hooks', 'son-soz-gate.cjs')
    }

    it('bozulmamış kopya ağacı gerçek kapıyla aynı sonucu verir (sabotaj düzeneği sağlam)', () => {
      const g = agac('saglam')
      expect(sonSozGate(g, kul(BILDIRIM), gecici)).toBe(0)
      expect(sonSozGate(g, kul(SLASH), gecici)).toBe(2)
    })

    it('kapı sınıflayıcıya bağlı değilse makine turu yine bloklanır', () => {
      const g = agac('bagsiz', ["'istem-sinifi.cjs'", "'yok.cjs'"])
      expect(sonSozGate(g, kul(BILDIRIM), gecici)).toBe(2)
    })

    it('sınıflayıcı yüklenir ama kayitInsanMi yoksa kapı çökmez, katı kurala düşer (denetçi Ç4)', () => {
      const g = agac('exportsuz', undefined, ['bastakiBaglamiAt, kayitInsanMi }', 'bastakiBaglamiAt }'])
      expect(sonSozGate(g, kul(BILDIRIM), gecici)).toBe(2)
    })

    it('slash istisnası düşerse slash komutu turu bloklanmaz', () => {
      const g = agac('slashsiz', undefined, ['return !!e && SLASH_ETIKETLERI.includes(e[1].toLowerCase())', 'return false'])
      expect(sonSozGate(g, kul(SLASH), gecici)).toBe(0)
    })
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
    ['ekip kipi eksik', "['teammate-message', 'pencere-mesaji'],", ''],
    ['çerçeve yok', 'for (const [re, tur] of CERCEVELER) if (re.test(m)) return tur', ''],
  ])('%s → beklenti kırılır', (ad, eski, yeni) => {
    expect(beklentiler(sabotajli(ad.replace(/\s/g, '-'), eski, yeni)).length).toBeGreaterThan(0)
  })
})

/**
 * Statik kol: zarf etiketi adı kod satırında yalnız sınıflayıcıda yazılır. Aşağıdaki sayılar 8 Aralık 2026'da kalan
 * yerel desenlerdir (bir kısmı blok ya da gövde soyar; pencere kilidi 9 Aralık'ta taşındı, ARC-352/380).
 * Sayı yalnız AZALIR: yeni satır ya da yeni dosya kırmızıdır; taşınan satırın sayısı burada düşürülür.
 * Sınır (dürüstlük, kazara kopyayı yakalar): sayım satır bazlıdır (borçlu satıra eklenen etiket görünmez), yalnız
 * .js/.cjs/.mjs taranır (Python ve TS betikleri dışarıda), parçalanmış dize ve genel `<[a-z-]+>` deseni yakalanmaz.
 */
const YEREL_DESEN_BORCU: Record<string, number> = {
  '.claude/hooks/hafiza-sorusu-yonlendirme.cjs': 1, // kasıtlı yedek: sınıflayıcı yüklenemezse
  '.claude/hooks/son-konusma-dokumu.cjs': 2,
  'scripts/board/recep-sozu-defteri.cjs': 1,
  'scripts/hijyen/hafiza-enjeksiyonu.cjs': 1, // ARC-409: zarf listesi sınıflayıcıdan türer (2 → 1)
}

function yerelDesenler(dosyalar: Array<[string, string]>): Record<string, number> {
  const etiketler = (req(SINIF) as { ZARF_ETIKETLERI: string[] }).ZARF_ETIKETLERI
  // Etiketin solunda ad karakteri yok, ya da regex kaçışı var (\b, \n, \r, \t); `command-(` ve `command-[` parçalı yazımdır.
  const re = new RegExp(`(?:(?<![-A-Za-z0-9_])|(?<=\\\\[bnrt]))(${etiketler.join('|')})(?![-A-Za-z0-9_])|command-[(\\[]`)
  const sayim: Record<string, number> = {}
  for (const [ad, metin] of dosyalar) {
    const n = metin.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && re.test(l)).length
    if (n && ad !== 'scripts/board/istem-sinifi.cjs') sayim[ad] = n
  }
  return sayim
}

describe('INV-ISTEM-SINIFI-1 · statik kol: tüketicide yeni yerel etiket deseni yok', () => {
  const dosyalar: Array<[string, string]> = ['.claude/hooks', 'scripts'].flatMap((kok) =>
    (fs.readdirSync(path.join(KOK, kok), { recursive: true }) as string[])
      .map((f) => `${kok}/${f.split(path.sep).join('/')}`)
      .filter((f) => /\.[cm]?js$/.test(f) && !f.includes('node_modules'))
      .map((f): [string, string] => [f, fs.readFileSync(path.join(KOK, f), 'utf8')]),
  )

  it('kalan yerel desen sayısı kayıtlı borçla birebir', () => {
    expect(yerelDesenler(dosyalar)).toEqual(YEREL_DESEN_BORCU)
  })

  it('pencere kilidi: her zarf etiketi sınıflayıcıdan türer (blok atılır, kapanmamış açılıştan sonrası atılır)', () => {
    const s = req(SINIF) as { ZARF_ETIKETLERI: string[]; ZARFLAR: Array<[string, string]> }
    const etiketler = s.ZARF_ETIKETLERI
    const zarfTuru = (e: string) => s.ZARFLAR.find((z) => z[0] === e)?.[1] ?? ''
    for (const e of etiketler) {
      // Blok atılır AMA bloktan sonraki Recep metni korunur (blok listesi boşalırsa kapanmamış-açılış kesmesi 'selam'ı korur, 'tamam' kaybolur).
      // Departman mesajı ve alt ajan raporu AÇILIŞTAN itibaren komple atılır (ARC-213/345); diğerleri yalnız blok.
      const mesaj = ['pencere-mesaji', 'alt-ajan'].includes(zarfTuru(e))
      expect(kilit.recepMetni(`selam <${e}>gizli</${e}> tamam`), e).toBe(mesaj ? 'selam' : 'selam tamam')
    }
    // Önek varyantı (gerçek zarf adı değil) eski davranışla aynı: blok sayılır, gövde Recep metnine sızmaz.
    expect(kilit.recepMetni('selam <system-reminderx>baslat</system-reminderx> tamam')).toBe('selam tamam')
    // kapanmamış açılış: sonrası Recep metni sayılmaz
    for (const e of etiketler) expect(kilit.recepMetni(`selam <${e}>gizli`), e).toBe('selam')
  })

  it('SABOTAJ: yeni bir tüketici kendi listesini yazarsa sayım değişir; yorum satırı sayılmaz', () => {
    const yeni = 'scripts/board/yeni-kanca.cjs'
    expect(yerelDesenler([[yeni, 'if (/<task-notification\b/.test(p)) return']])).toEqual({ [yeni]: 1 })
    expect(yerelDesenler([[yeni, "const L = ['side-sessions-event']"]])).toEqual({ [yeni]: 1 })
    for (const kacak of ['/\\btask-notification\\b/', '/<command-(name|args)>/', '/<local-command-(stdout|caveat)>/', '/<command-[a-z]+>/']) {
      expect(yerelDesenler([[yeni, kacak]]), kacak).toEqual({ [yeni]: 1 })
    }
    expect(yerelDesenler([[yeni, '// <task-notification> taranmaz\n * <agent-message>']])).toEqual({})
  })
})
