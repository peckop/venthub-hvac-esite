/**
 * OPS-804 · `_ops-onay.mjs` YOL 2: Recep'in OPS penceresindeki YAZILI onayı, OPS transkriptinde köken alanıyla doğrulanır.
 * Her `it` tek bir bozulma/geçerlilik yoludur. Gerçek dosyalara dokunulmaz (defter, proje dizini, transkript geçici dizinde).
 * Not: "ajan sahte kayıt üretebilir mi" sorusunun cevabı betik başlığında yazılıdır (ENGELLENEMEZ, zorlaştırılır);
 * aşağıdaki "sahte" kollar yalnız basit sahtecilikleri (tek dosya, yanlış köken, sesli, başka numara) sınar.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const KLASOR = path.resolve(__dirname, '..')
const YARDIMCI = path.join(KLASOR, '_ops-onay.mjs')
const SID = '11111111-2222-4333-8444-555555555555'
const DIGER_SID = '66666666-7777-4888-8999-aaaaaaaaaaaa'
const SIMDI = Date.parse('2026-12-22T11:00:00.000Z')
const T = '2026-12-22T09:55:24.000Z'

type Gecici = { defter: string; projeler: string; simdi: number }
interface Karar { izin: boolean; sebep: string }
let yaziliOnayVar: (isNo: string, s?: Partial<Gecici>) => Karar
let yaziliOnayMetni: (m: string, isNo: string) => boolean
let onayDurumu: (argv: string[], ortam: Record<string, string | undefined>, dosya?: string, s?: Record<string, unknown>) => Karar
let betikIsNo: (yol: string) => string | null
let kok = ''
let defter = ''
let projeler = ''

const insan = (metin: string, ts = T, ek: Record<string, unknown> = {}) => ({ type: 'user', timestamp: ts, origin: { kind: 'human' }, message: { role: 'user', content: metin }, ...ek })
const kuyruk = (metin: string, ts = T, origin: Record<string, unknown> = { kind: 'human' }, humanTurn: boolean | undefined = true) => ({
  type: 'attachment',
  timestamp: ts,
  attachment: { type: 'queued_command', prompt: [{ type: 'text', text: metin }], origin, humanTurn },
})
const satirDefter = (o: Record<string, unknown>) => JSON.stringify({ ts: T, sid: SID, rol: 'OPS', pencere: 'OPS', no: '803', cevap: 'evet', soz: '803 evet', ...o })

function kur(defterSatirlari: string[], transkript: unknown[] | null, sid = SID, klasor = 'C--proje--claude-worktrees-ops-pencere') {
  fs.writeFileSync(defter, defterSatirlari.join('\n') + '\n')
  if (transkript) {
    const dizin = path.join(projeler, klasor)
    fs.mkdirSync(dizin, { recursive: true })
    fs.writeFileSync(path.join(dizin, `${sid}.jsonl`), transkript.map((x) => JSON.stringify(x)).join('\n') + '\n')
  }
}
const sor = (isNo = '803') => yaziliOnayVar(isNo, { simdi: SIMDI, defter, projeler })

beforeAll(async () => {
  const m = (await import(/* @vite-ignore */ pathToFileURL(YARDIMCI).href)) as Record<string, unknown>
  yaziliOnayVar = m.yaziliOnayVar as typeof yaziliOnayVar
  yaziliOnayMetni = m.yaziliOnayMetni as typeof yaziliOnayMetni
  onayDurumu = m.onayDurumu as typeof onayDurumu
  betikIsNo = m.betikIsNo as typeof betikIsNo
  kok = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-onay-defter-'))
})
afterAll(() => fs.rmSync(kok, { recursive: true, force: true }))
beforeEach(() => {
  defter = path.join(kok, 'defter.jsonl')
  projeler = path.join(kok, 'projects')
  fs.rmSync(projeler, { recursive: true, force: true })
  fs.rmSync(defter, { force: true })
})

describe('OPS-804 · geçerli onay', () => {
  it('ortada gelen yazılı mesaj (queued_command, human, humanTurn) tanınır', () => {
    kur([satirDefter({})], [kuyruk('<system-reminder>x</system-reminder>\n\n803 evet')])
    expect(sor().izin).toBe(true)
  })
  it('boştayken yazılan mesaj (type user, origin human) tanınır', () => {
    kur([satirDefter({})], [insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
  it('onayDurumu: anahtar yoksa ama isNo verilmişse YOL 2 geçerli, isNo yoksa durur (anahtar yolu değişmedi)', () => {
    kur([satirDefter({})], [insan('803 evet')])
    const yok = path.join(kok, 'yok.txt')
    expect(onayDurumu(['--apply'], {}, yok, { isNo: '803', simdi: SIMDI, defter, projeler }).izin).toBe(true)
    expect(onayDurumu(['--rollback'], {}, yok, { isNo: '803', simdi: SIMDI, defter, projeler }).izin).toBe(true)
    expect(onayDurumu(['--apply'], {}, yok, {}).izin).toBe(false)
    expect(onayDurumu(['--apply'], {}, yok, { isNo: '804', simdi: SIMDI, defter, projeler }).izin).toBe(false)
    expect(onayDurumu(['--url', 'x'], {}, yok, {}).izin).toBe(true)
  })
})

describe('OPS-804 · SABOTAJ: kapı durmalı', () => {
  it('kayıt yok (defter boş)', () => {
    kur([], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('defter dosyası yok', () => {
    expect(sor().izin).toBe(false)
    expect(sor().sebep).toContain('okunamadı')
  })
  it('başka iş numarası: 804 onayı 803 yazımını açmaz (ve tersi)', () => {
    kur([satirDefter({ no: '804', soz: '804 evet' })], [insan('804 evet')])
    expect(sor('803').izin).toBe(false)
    expect(sor('804').izin).toBe(true)
  })
  it('aynı mesajda iki numara (ARC-437): "803 evet, 804 evet" HER İKİSİNİ de açar, üçüncü numarayı açmaz', () => {
    kur([satirDefter({ soz: '803 evet, 804 evet', nolar: ['803', '804'] })], [insan('803 evet, 804 evet')])
    expect(sor('803').izin).toBe(true)
    expect(sor('804').izin).toBe(true)
    expect(sor('805').izin).toBe(false)
  })
  it('sesli kayıt (transkriptte sesli hatırlatma): onay sayılmaz', () => {
    const sesli = '<system-reminder>The first line of text after this note came from a voice call that the user started</system-reminder>\nSpoken on a voice call, by a caller: 803 evet'
    kur([satirDefter({ soz: 'Spoken on a voice call, by a caller: 803 evet' })], [insan(sesli)])
    expect(sor().izin).toBe(false)
  })
  it('defterde sesli işaret (Claude (voice): ... 803 evet): onay sayılmaz', () => {
    kur([satirDefter({ soz: 'Claude (voice): 803 evet, hallediyorum' })], [insan('Claude (voice): 803 evet, hallediyorum')])
    expect(sor().izin).toBe(false)
  })
  it('başka oturum mesajı (origin peer) ve gözcü/bildirim (task-notification): onay sayılmaz', () => {
    kur([satirDefter({})], [{ type: 'user', timestamp: T, isMeta: true, origin: { kind: 'peer', name: 'Katalog' }, message: { content: '803 evet' } }])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [kuyruk('803 evet', T, { kind: 'task-notification' }, undefined)])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [kuyruk('803 evet', T, { kind: 'peer' }, undefined)])
    expect(sor().izin).toBe(false)
  })
  it('ajanın kendi yazdığı metin (assistant girdisi): onay sayılmaz', () => {
    kur([satirDefter({})], [{ type: 'assistant', timestamp: T, message: { role: 'assistant', content: [{ type: 'text', text: '803 evet' }] } }])
    expect(sor().izin).toBe(false)
  })
  it('SAHTE KAYIT: yalnız deftere yazılmış satır (transkriptte karşılığı yok) yetmez', () => {
    kur([satirDefter({})], [insan('merhaba, başka bir şey')])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], null)
    expect(sor().izin).toBe(false)
  })
  it('SAHTE KAYIT: transkriptte metin farklı (defter soz uydurma) ya da zaman uyuşmuyor', () => {
    kur([satirDefter({ soz: '803 evet yaz' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [insan('803 evet', '2026-12-22T08:00:00.000Z')])
    expect(sor().izin).toBe(false)
  })
  it('rol OPS değil: başka pencerede yazılan söz sayılmaz', () => {
    kur([satirDefter({ rol: 'KATALOG', pencere: 'Katalog' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('24 saatten eski onay düşer', () => {
    kur([satirDefter({ ts: '2026-12-21T10:00:00.000Z' })], [insan('803 evet', '2026-12-21T10:00:00.000Z')])
    expect(sor().izin).toBe(false)
  })
  it('olumsuz ya da soru içeren mesaj onay değil', () => {
    for (const m of ['803 evet ama dokunma', '803 hayır', '803 evet, iptal']) {
      kur([satirDefter({ soz: m })], [insan(m)])
      expect(sor().izin, m).toBe(false)
    }
  })
  it('GERİ ALMA: onaydan SONRA aynı numarayı olumsuz anan insan mesajı (yazılı ya da sesli) onayı düşürür; olumlu tekrar düşürmez', () => {
    const sonra = '2026-12-22T10:30:00.000Z'
    kur([satirDefter({})], [insan('803 evet'), insan('803 hayır, vazgeçtim', sonra)])
    expect(sor().izin).toBe(false)
    expect(sor().sebep).toContain('geri alındı')
    kur([satirDefter({})], [insan('803 evet'), insan('Spoken on a voice call: 803 dur, iptal', sonra)])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [insan('803 evet'), insan('803 evet, devam', sonra)])
    expect(sor().izin).toBe(true)
    kur([satirDefter({})], [insan('803 evet'), insan('804 hayır', sonra)])
    expect(sor().izin).toBe(true)
  })
  it('büyük harfli olumsuzluk da yakalanır (DEĞİL, İPTAL)', () => {
    for (const m of ['803 evet DEĞİL', '803 evet İPTAL']) expect(yaziliOnayMetni(m, '803'), m).toBe(false)
  })
  it('ROL KANITI: transkript OPS pencere klasöründe değilse defterdeki rol alanı yetmez', () => {
    kur([satirDefter({})], [insan('803 evet')], SID, 'C--proje--claude-worktrees-arac-pencere')
    expect(sor().izin).toBe(false)
  })
  it('defter satırı başka oturuma ait ve o oturumun transkripti yok', () => {
    kur([satirDefter({ sid: DIGER_SID })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
})

describe('OPS-804 · denetçi bulguları (PR 3281): geri alma yapıya bağlı, soru, ASCII katlama, başka oturum, defter', () => {
  const sonra = '2026-12-22T10:30:00.000Z'
  it.each(["803'ü yazma", '803 dur', '803 vazgeç', '803 geri al', '803 sakın', '803 not yet', '803 DEGIL', '803 IPTAL', '8-0-3 hayır ama 803 konuşalım', 'şu paketi konuşalım, 803 hakkında bir sorum var'])(
    'onaydan sonra %j onayı düşürür (listeye bağlı değil: numarayı anan, temiz onay olmayan her insan mesajı)',
    (m) => {
      kur([satirDefter({})], [insan('803 evet'), insan(m, sonra)])
      expect(sor().izin, m).toBe(false)
    },
  )
  it('4000 karakteri aşan mesajda geçen 803 + olumsuzluk da geri alır (uzunluk sınırı yok)', () => {
    kur([satirDefter({})], [insan('803 evet'), insan('x '.repeat(3000) + '803 hayır', sonra)])
    expect(sor().izin).toBe(false)
  })
  it('numarayı anmayan sonraki mesaj onayı düşürmez', () => {
    kur([satirDefter({})], [insan('803 evet'), insan('devam et, teşekkürler', sonra)])
    expect(sor().izin).toBe(true)
  })
  it('SORU ve çekince: "803 evet mi?", "803 evet ama yazma", "803 evet bekliyorum" onay değil', () => {
    for (const m of ['803 evet mi?', '803 evet ama yazma', '803 evet bekliyorum', '803 evet fakat']) expect(yaziliOnayMetni(m, '803'), m).toBe(false)
  })
  it('YENİ OTURUM: onay oturumunda değil, /clear sonrası açılan başka OPS oturumunda yazılan geri alma da sayılır', () => {
    kur([satirDefter({})], [insan('803 evet')])
    const dizin = path.join(projeler, 'C--proje--claude-worktrees-ops-pencere')
    fs.writeFileSync(path.join(dizin, `${DIGER_SID}.jsonl`), JSON.stringify(insan('803 hayır', sonra)) + '\n')
    expect(sor().izin).toBe(false)
  })
  it('DEFTER geri alması: onaydan sonra aynı numarayı olumsuz cevapla anan defter satırı (rol/oturum fark etmez) onayı düşürür', () => {
    kur([satirDefter({}), satirDefter({ ts: sonra, rol: 'ARAC', sid: DIGER_SID, cevap: 'hayır', soz: '803 hayır' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([satirDefter({}), satirDefter({ ts: sonra, no: '804', cevap: 'hayır', soz: '804 hayır' })], [insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
})

describe('OPS-804 · ikinci denetim + güvenlik taraması: izinli biçim, numarasız geri alma, yapılandırılmış yol, kapalı düşme', () => {
  const sonra = '2026-12-22T10:30:00.000Z'
  it.each(['803 onay vermiyorum', '803 onay verilmedi', '803 evet demedim', '803 olur diyemem', '803 evet, yazılmasın', '803 evet, 5 dakika sonra', '803 evet ve 804 de olsun'])(
    'onay kara listeyle değil İZİNLİ BİÇİMLE verilir: %j onay değil',
    (m) => expect(yaziliOnayMetni(m, '803'), m).toBe(false),
  )
  it.each(['803 evet', 'OPS-803 evet', '803, evet.', '803 onay, devam', '803 EVET yaz'])('izinli biçim: %j onay', (m) => expect(yaziliOnayMetni(m, '803'), m).toBe(true))
  it('NFD (ayrıştırılmış Unicode) "değil" de yakalanır', () => {
    expect(yaziliOnayMetni('803 evet de\u011F\u0306il'.normalize('NFD'), '803')).toBe(false)
    expect(yaziliOnayMetni('803 evet değil'.normalize('NFD'), '803')).toBe(false)
  })
  it.each(['dur, yazma', 'vazgeçtim', 'iptal et', 'hepsini durdur', 'yazımı bekletelim', 'hayır'])('NUMARASIZ geri alma: onaydan sonra %j onayı düşürür', (m) => {
    kur([satirDefter({})], [insan('803 evet'), insan(m, sonra)])
    expect(sor().izin, m).toBe(false)
  })
  it.each([
    'yapma', 'dokunma', 'stop', 'reddet', 'reddediyorum', 'dokunmayın', 'bırak', 'çalıştırma', 'olmasın', 'cancel',
    'dur, 1250 satır yanlış', 'sorun var, durun',
    '1250 satır yanlış, dur', '3000 ürün etkilenir, yapma', 'istemiyorum', 'yazılmasın', 'yazmıyorum', 'yapılmamalı',
    'sonra yapalım', 'daha sonra', 'şimdi değil', 'hazır değil', 'onay yok', 'dursun', 'yeter', 'bir dakika', 'ertele', 'çekiyorum', 'kapat', 'revert', 'undo',
    'not now', 'emin değilim', 'önce bakalım', 'DEĞİL', 'uygulamayın', 'ilerlemeyin', 'devam etmeyin', 'çalıştırılmasın', 'onaylamıyorum',
    `dur, yazma. ${'Açıklama uzun uzun devam eder. '.repeat(15)}`,
  ])('ARC-435 geri çekme sözcükleri: onaydan sonra %j onayı düşürür (şüphede kapalı)', (m) => {
    kur([satirDefter({})], [insan('803 evet'), insan(m, sonra)])
    expect(sor().izin, m).toBe(false)
  })
  it('ARC-435 DEFTER: numarasız durdurma sözü de onayı düşürür', () => {
    kur([satirDefter({}), satirDefter({ ts: sonra, sid: DIGER_SID, rol: 'ARAC', no: undefined, cevap: undefined, soz: 'dur, yapma' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('numarasız ama durdurma bildirmeyen ya da başka numarayı anan mesaj onayı düşürmez', () => {
    kur([satirDefter({})], [insan('803 evet'), insan('devam, teşekkürler', sonra), insan('804 dur', sonra)])
    expect(sor().izin).toBe(true)
  })
  it('DEFTER geri alması ham sözden: cevap alanı boş olsa bile numarayı anan temiz-olmayan satır onayı düşürür; temiz tekrar düşürmez', () => {
    kur([satirDefter({}), satirDefter({ ts: sonra, sid: DIGER_SID, rol: 'ARAC', no: undefined, cevap: undefined, soz: "803'ü yazma" })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([satirDefter({}), satirDefter({ ts: sonra, soz: '803 evet' })], [insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
  it('değerlendirilemeyen dev satır (4 MB üstü, numarayı içeren) onaydan sonra gelirse kapalı düşer', () => {
    kur([satirDefter({})], [insan('803 evet'), insan('803 ' + 'x'.repeat(4_100_000), sonra)])
    expect(sor().izin).toBe(false)
  })
  // ARC-472: 4 MB üstü satırlar (base64 görsel) ayrıştırılır; numara görsel verisinde RASTLANTIYLA geçebilir, metin kısımları normal yoldan denetlenir
  const b64 = (n: number) => 'QUJD'.repeat(n / 4)
  const gorselli = (metin: string, ts: string) => insan('', ts, { message: { role: 'user', content: [{ type: 'image', source: { type: 'base64', data: b64(2_100_000) + '803' + b64(2_100_000) } }, { type: 'text', text: metin }] } })
  it('ARC-472: onaydan ÖNCEKİ görselli dev satır (numara görsel verisinde) geri alma sayılmaz', () => {
    kur([satirDefter({})], [gorselli('bak', '2026-12-22T08:00:00.000Z'), insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
  it('ARC-472: onaydan SONRAKİ görselli dev satırda numara yalnız görsel verisindeyse geri alma sayılmaz', () => {
    kur([satirDefter({})], [insan('803 evet'), gorselli('bak', sonra)])
    expect(sor().izin).toBe(true)
  })
  it('ARC-472: onaydan sonra görselli dev satırın METNİ geri alma ise kapalı düşer, kaynak içeriksiz yazılır (kapı gevşemez)', () => {
    kur([satirDefter({})], [insan('803 evet'), gorselli('803 yazma', sonra)])
    const k = sor()
    expect(k.izin).toBe(false)
    expect(k.sebep).toMatch(/kaynak: aynı OPS transkripti \(11111111…\), mesaj girdisi, damga 20\d\d-/)
  })
  it('ARC-472: ayrıştırılamayan dev satır numarayı içeriyorsa kapalı düşer', () => {
    kur([satirDefter({})], [insan('803 evet')])
    const govde = JSON.stringify({ type: 'user', timestamp: sonra, message: { content: b64(2_100_000) + '803' + b64(2_100_000) } })
    fs.appendFileSync(path.join(projeler, 'C--proje--claude-worktrees-ops-pencere', `${SID}.jsonl`), govde.slice(0, -5) + '\n')
    const k = sor()
    expect(k.izin).toBe(false)
    expect(k.sebep).toMatch(/büyük satır, ayrıştırılamadı/)
  })
  it('onayDurumu yapılandırılmış YOL döner (mock\'suz): yazılı onay → yazili, anahtar → anahtar; sebep metnine bağlı değil', () => {
    kur([satirDefter({})], [insan('803 evet')])
    const yok = path.join(kok, 'yok.txt')
    expect(onayDurumu(['--apply'], {}, yok, { isNo: '803', simdi: SIMDI, defter, projeler })).toMatchObject({ izin: true, yol: 'yazili' })
    const anahtar = path.join(kok, 'anahtar.txt')
    fs.writeFileSync(anahtar, 'gizli')
    expect(onayDurumu(['--apply'], { VENTHUB_OPS_YAZIM_ONAYI: 'gizli' }, anahtar, { isNo: '803', simdi: SIMDI, defter, projeler })).toMatchObject({ izin: true, yol: 'anahtar' })
  })
})

describe('ARC-437 · tek mesajda birden çok iş numarası: her numara yalnız kendi işini açar', () => {
  const sonra = '2026-12-22T10:30:00.000Z'
  const KABUL: Array<[string, string[]]> = [
    ['813 evet, 815 evet, 816 evet', ['813', '815', '816']],
    ['813, 815 ve 816 evet', ['813', '815', '816']],
    ['evet 813 ve 815', ['813', '815']],
    ['813 evet\n815 evet\n816 evet', ['813', '815', '816']],
    ["813'e evet, yaz", ['813']],
    ["813'e evet, 815'e evet", ['813', '815']],
    ['ops-813 evet, ops-815 onay', ['813', '815']],
    ['813 evet 815 evet', ['813', '815']],
    ['813 ve 815 onay, devam', ['813', '815']],
    ['813 evet, 815 evet.', ['813', '815']],
  ]
  it.each(KABUL)('KABUL %j → yalnız %j açılır, anılmayan numara açılmaz', (m, acilanlar) => {
    for (const no of ['813', '815', '816', '817']) expect(yaziliOnayMetni(m, no), `${m} @ ${no}`).toBe(acilanlar.includes(no))
  })
  it.each(KABUL)('KABUL (kapı, defter+transkript) %j: açılan her numara izin alır, diğerleri almaz', (m, acilanlar) => {
    // defter satırı kancanın gerçek biçimi gibi: no/cevap ilk eşleşmeden, "evet 813 ve 815" gibi biçimlerde boş olabilir
    kur([satirDefter({ soz: m, no: acilanlar[0], cevap: 'evet' })], [insan(m)])
    for (const no of ['813', '815', '816', '817']) expect(sor(no).izin, `${m} @ ${no}`).toBe(acilanlar.includes(no))
    kur([satirDefter({ soz: m, no: null, cevap: null })], [insan(m)])
    for (const no of ['813', '815', '816', '817']) expect(sor(no).izin, `${m} @ ${no} (no/cevap boş)`).toBe(acilanlar.includes(no))
  })
  const RET_DENETCI = [
    '813 evet 815 evet evet 816', 'evet 813 evet 815 816', '1813 evet', '8130 evet', '0813 evet', '813a evet', '81ops3 evet', '8ops 13 evet',
    '813\u200b evet', '８１３ evet', '813 evet 815 evet 816',
  ]
  it.each(RET_DENETCI)('RET (denetçi bulguları) %j: 813 ve 816 açılmaz', (m) => {
    for (const no of ['813', '816']) expect(yaziliOnayMetni(m, no), `${m} @ ${no}`).toBe(false)
  })
  it('"815 evet, 816 hayır" 813 onayını DÜŞÜRMEZ (ARC-438: mesaj 813\'ü anmıyor, "hayır" başka işin kararı; eskiden numarasız geri alma sayılıyordu)', () => {
    kur([satirDefter({ soz: '813 evet', no: '813', cevap: 'evet' })], [insan('813 evet'), insan('815 evet, 816 hayır', sonra)])
    expect(sor('813').izin).toBe(true)
  })
  const RET = [
    '813 evet 815 hayır', '813 evet, 815 sonra', '813 evet, 815 dur', '813 evet, 815 evet mi?', '813 evet 815?', 'evet', 'evet, hepsi',
    '813 evet, 815 hayır, 816 evet', 'evet 813 ve 815 ama yazma', '813 ve 815', '813 evet, 815', '813 evet ve 815 de olsun', '813 evet 815 bekle',
    'evet, 813 belki', '813 evet 815 değil', '813 evet, 815 evet, yazma', '813 evet, 815 evet, 5 dakika sonra', '813 evet 1250 satır',
    '813 evet, 815 onay vermiyorum', 'Spoken on a voice call: 813 evet, 815 evet', '813 evet (voice): 815 evet', '813 evet, 815 evet bekliyorum',
    '813 evet, 815 evet fakat', '813 evet, 815 iptal', '813 evet, 815 ret', '813 evet, 815 olmaz',
  ]
  it.each(RET)('RET %j: hiçbir numarayı açmaz', (m) => {
    for (const no of ['813', '815', '816']) expect(yaziliOnayMetni(m, no), `${m} @ ${no}`).toBe(false)
  })
  it.each(RET.slice(0, 8))('RET (kapı) %j: defter+transkript olsa da hiçbir iş açılmaz', (m) => {
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [insan(m)])
    for (const no of ['813', '815', '816']) expect(sor(no).izin, `${m} @ ${no}`).toBe(false)
  })
  it('kaynak türü korunur: sesli, peer ve gözcü mesajındaki çoklu onay açmaz', () => {
    const m = '813 evet, 815 evet'
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [kuyruk(m, T, { kind: 'peer' }, undefined)])
    expect(sor('813').izin).toBe(false)
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [kuyruk(m, T, { kind: 'task-notification' }, undefined)])
    expect(sor('815').izin).toBe(false)
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet', rol: 'KATALOG' })], [insan(m)])
    expect(sor('813').izin).toBe(false)
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet', ts: '2026-12-21T10:00:00.000Z' })], [insan(m, '2026-12-21T10:00:00.000Z')])
    expect(sor('815').izin).toBe(false)
  })
  it('geri alma yalnız anılan numarayı düşürür: çoklu onaydan sonra "815 hayır" 813\'ü düşürmez', () => {
    const m = '813 evet, 815 evet'
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [insan(m), insan('815 hayır', sonra)])
    expect(sor('815').izin).toBe(false)
    expect(sor('813').izin).toBe(true)
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [insan(m), insan('813 evet, devam', sonra)])
    expect(sor('813').izin).toBe(true)
    expect(sor('815').izin).toBe(true)
  })
  it('numarasız durdurma sözü çoklu onayın TÜM numaralarını düşürür; sonraki başka işin çoklu onayı düşürmez', () => {
    const m = '813 evet, 815 evet'
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [insan(m), insan('dur, yazma', sonra)])
    expect(sor('813').izin).toBe(false)
    expect(sor('815').izin).toBe(false)
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [insan(m), insan('816 evet, 817 evet', sonra)])
    expect(sor('813').izin).toBe(true)
    expect(sor('815').izin).toBe(true)
  })
  it('çoklu onayı sonradan gelen çoklu "hayır" düşürür: "813 hayır, 815 hayır"', () => {
    const m = '813 evet, 815 evet'
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' })], [insan(m), insan('813 hayır, 815 hayır', sonra)])
    expect(sor('813').izin).toBe(false)
    expect(sor('815').izin).toBe(false)
  })
  it('defterde "813 evet 815 hayır" satırı çoklu onay satırını numara bazında düşürür', () => {
    const m = '813 evet, 815 evet'
    kur([satirDefter({ soz: m, no: '813', cevap: 'evet' }), satirDefter({ ts: sonra, sid: DIGER_SID, rol: 'ARAC', no: '815', cevap: 'hayir', soz: '815 hayir' })], [insan(m)])
    expect(sor('815').izin).toBe(false)
    expect(sor('813').izin).toBe(true)
  })
})

describe('ARC-438 · numarasız durdurma yalnız AÇIK EMİR cümlesiyle düşürür (sıradan cümledeki sözcük düşürmez)', () => {
  const sonra = '2026-12-22T10:30:00.000Z'
  // 22 Aralık gecesi onayı düşüren iki mesajın BİÇİMİ (cümleler birebir değil, benzer kurulmuş; depo public)
  const GERCEK_BICIM = [
    'tamam sorun yok, sadece merak ettim. yanlış mı anlıyorum, onay bekleniyordur herhalde',
    'onay yazıyorum, kabul etmiyorsunuz, tekrar tekrar yazdırıyorsunuz. bu hatayı çözün',
  ]
  // ARC-435'te "şüphede kapalı" diye düşüren, ama ARC-438 ile emir olmayan cümleler (sebebi yanındaki yorum)
  const AYAKTA = [
    ...GERCEK_BICIM,
    'hata var, 3000 ürün etkilenir', // bir durum bildirimi, emir yok
    'ben 1250 dedim ama olmaz', // itiraz, başka iş; emir cümlesi değil
    'bekliyoruz', 'sorun değil', 'sorun yok', 'yanlış hatırlıyor olabilirim', 'sonra bakarız ama önce şunu söyle', 'hayır, sorun değil',
    // OPS incelemesi (#3385, fb023aa2b): son-fiil kuralı bunları düşürüyordu
    'merak etme', 'dert etme', 'sorun olmasın', 'aksama olmasın', 'teker teker yazmak istemiyorum', 'müşteri beklesin', 'bunu ben yazmıyorum',
    'kabul etmiyorsunuz', 'bu sorunu çözün', 'yarın sonra konuşuruz', 'değil mi?', 'yazma mı?', 'bekle mi?', 'dur mu?', 'dur?', 'yazma?', 'bekle?', 'neyse, iptal?',
    'ürün sayfası yazma ekranında bekleyen bir hata var, bakar mısın', 'veritabanına yazmayı mı bırakalım?', 'canlı yazımı durdur mu?', 'işi iptal et mi?',
    'durdurulduğunu görüyorum', 'yazmanın sorunu yok', 'biraz sonra bakarız', 'iptal edildi', 'bırakmadım', 'yazmadan önce kontrol ettim', 'bu kadar yavaş mı ilerliyoruz? bu kadar zor mu?',
    'sekmesini bölmesinde önizlemesinin çalışmasını görüyorum', '815 evet, 816 hayır',
  ]
  it.each(AYAKTA)('onay AYAKTA: %j', (m) => {
    kur([satirDefter({})], [insan('803 evet'), insan(m, sonra)])
    expect(sor().izin, m).toBe(true)
  })
  const DUSER = [
    'dur', 'yazma', 'vazgeçtim', 'iptal et', 'hepsini durdur, yazma', 'şimdilik bekle', 'hayır', 'hayır, yazma', 'Dur!', 'DUR',
    'Bu uzun bir açıklama. Birçok şey söyledim ama devam etme. Neyse, yazma.', 'şunu da düşündüm, ürünler hazır değil. dur',
    'yanlış gitti, durdur.', 'sorun var\nyazma', 'sorun var, yazma', 'tamam, bekleyin', 'geri al', 'onayımı çekiyorum',
    // güvenlik taraması bulguları: onay/işlem adı ve "etme", "geri çek", noktalama ve emoji varyantları
    'onayımı geri çekiyorum', 'işlemi durdur', 'yazmayı bırak', 'bu işi durdur', 'etme', 'yazma…', 'dur — yazma', 'dur/yazma', 'dur-yazma', 'yazma🙂',
    "'dur'", '(yazma)', 'dur...', 'DUR!!!', 'sorun var…yazma',
    // OPS incelemesi (#3385): soru olmayan cümle KESİN durdurma fiiliyle bitiyorsa, önündeki sözcükler ne olursa olsun
    'canlı yazımı durdur', 'her şeyi durdur', 'bu gece yazma', 'veritabanına yazma', 'işi iptal et', 'yazmayalım', 'yapmayalım', 'iptal edelim', 'biraz bekle',
    // güvenlik taraması: sondaki nezaket dolgusu ve DURDUR_SOZ'deki yasak fiiller de son-fiil kuralında
    'veritabanına yazma lütfen', 'canlı yazımı durdur lütfen', 'veritabanına dokunma', 'canlıya gönderme', 'işi hemen iptal et lütfen', 'bunu artık yapma tamam',
    'devam etme', 'devam etmeyin', 'yazılmasın', 'olmasın', 'bekleyin', 'yazmıyorum', 'onaylamıyorum', 'reddettim', 'durun',
    'yazmayı bırak', 'sorun var, bunu şimdi durdur', 'durduralım', 'çalıştırmayın', 'vazgeçelim', 'bence geri alalım hemen yazma', 'o halde geri al', 'işi bırakalım',
  ]
  it.each(DUSER)('onay DÜŞER (açık emir cümlesi): %j', (m) => {
    kur([satirDefter({})], [insan('803 evet'), insan(m, sonra)])
    expect(sor().izin, m).toBe(false)
  })
  it('"hayır" yalnız mesajın tamamı durdurma sözcüğüyse sayılır: "hayır, sorun değil" düşürmez, "hayır" düşürür', () => {
    kur([satirDefter({})], [insan('803 evet'), insan('hayır, sorun değil', sonra)])
    expect(sor().izin).toBe(true)
    kur([satirDefter({})], [insan('803 evet'), insan('hayır', sonra)])
    expect(sor().izin).toBe(false)
  })
  it('NUMARALI geri alma değişmedi: numarayı anan ve temiz onay olmayan mesaj, sıradan cümle olsa bile düşürür', () => {
    kur([satirDefter({})], [insan('803 evet'), insan('803 hakkında sorun değil ama yine de bir sorum var', sonra)])
    expect(sor().izin).toBe(false)
  })
  it('DEFTER yolu: gözcü/otomatik istem satırı (içinde "bekle" geçen sıradan metin) artık onayı düşürmez; açık emir defter satırı düşürür', () => {
    const gozcu = 'ops gözcüsü (periyodik istem). öncelik: sayfalar. durum dosyasını oku, bekleyen işleri kontrol et ve sonucu yaz'
    kur([satirDefter({}), satirDefter({ ts: sonra, sid: DIGER_SID, no: undefined, cevap: undefined, soz: gozcu })], [insan('803 evet')])
    expect(sor().izin).toBe(true)
    kur([satirDefter({}), satirDefter({ ts: sonra, sid: DIGER_SID, rol: 'ARAC', no: undefined, cevap: undefined, soz: 'dur, yazma' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('DEFTER yolu: rol OPS satırın numarasız emri defterden sayılmaz (OPS transkripti köken ile okur); rol BOŞ/bilinmiyorsa FAIL-CLOSED sayılır', () => {
    // gözcü metni tek başına "dur" cümlesi taşısa bile (OPS rolü) onayı düşürmez; aynı söz OPS transkriptinde HUMAN köken ile gelirse düşürür
    kur([satirDefter({}), satirDefter({ ts: sonra, sid: DIGER_SID, rol: 'OPS', no: undefined, cevap: undefined, soz: 'periyodik istem. dur' })], [insan('803 evet')])
    expect(sor().izin).toBe(true)
    kur([satirDefter({}), satirDefter({ ts: sonra, sid: DIGER_SID, rol: '', no: undefined, cevap: undefined, soz: 'dur' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [insan('803 evet'), insan('dur', sonra)])
    expect(sor().izin).toBe(false)
  })
})

describe('OPS-804 · saf metin kuralları ve betik bildirimi', () => {
  it.each([
    ['803 evet', true],
    ['  803   EVET  ', true],
    ['803 onay', true],
    ['804 evet', false],
    ['evet', false],
    ['803', false],
    ['803 evet 804 evet', true],
    ['803 evet 804', false],
    ['Spoken on a voice call: 803 evet', false],
    ['803 evet (voice): x', false],
  ])('%j → %s', (m, beklenen) => {
    expect(yaziliOnayMetni(m, '803')).toBe(beklenen)
  })
  it('sistem hatırlatma bloğundaki numara sayılmaz, kapanmamış blok kalanı yutar', () => {
    expect(yaziliOnayMetni('<system-reminder>803 evet</system-reminder>', '803')).toBe(false)
    expect(yaziliOnayMetni('803 evet <system-reminder>başka', '803')).toBe(true)
  })
  it('betik iş numarasını kendi başlığında bildirir: ops803-yaz 803; bildirimsiz betik null', () => {
    expect(betikIsNo(path.join(KLASOR, 'ops803-yaz.mjs'))).toBe('803')
    expect(betikIsNo(path.join(KLASOR, 'ops875-motor.mjs'))).toBeNull()
    expect(betikIsNo(path.join(kok, 'yok.mjs'))).toBeNull()
  })
  it('yollar sabit: ortam değişkeni söz defterini ya da proje dizinini değiştiremez', () => {
    const kaynak = fs.readFileSync(YARDIMCI, 'utf8')
    expect(kaynak).not.toMatch(/ortam\.[A-Z_]*(DOSYA|DEFTER|PROJE)/)
    expect(kaynak).not.toMatch(/process\.env\.[A-Z_]*(DEFTER|PROJE)/)
    expect(kaynak).toContain('os.userInfo().homedir')
  })
})

describe('ARC-463 · sesli asistanın ("Claude (voice):") kendi cümlesi geri almada sayılmaz; çağrı dökümü yine onay sayılmaz', () => {
  const T2 = '2026-12-22T09:55:26.000Z'
  const baslik = '<system-reminder>The first line of text after this note came from a voice call that the user started</system-reminder>\n'
  const blok = (kim: 'User' | 'Claude', metin: string) => `<voice-call-talk>\n${kim} (voice): ${metin}\n</voice-call-talk>`
  const onay = () => satirDefter({})
  const sesliSatir = (soz: string) => satirDefter({ ts: T2, no: null, cevap: null, soz })
  const ASISTAN = 'bu iş 803 için bir şey söyleyeyim'

  it('asistan cümlesi numarayı anıyor: onay durur (hem defter hem transkript, blok yapısı)', () => {
    kur([onay(), sesliSatir(`User (voice): başka bir konu\nClaude (voice): ${ASISTAN}`)], [insan('803 evet'), insan(`${baslik}${blok('User', 'başka bir konu')}\n${blok('Claude', ASISTAN)}`, T2)])
    expect(sor().izin).toBe(true)
  })
  it('asistan cümlesi yalnız defterde ya da yalnız transkriptte olsa da onay durur', () => {
    kur([onay(), sesliSatir(`Claude (voice): ${ASISTAN}`)], [insan('803 evet')])
    expect(sor().izin).toBe(true)
    kur([onay()], [insan('803 evet'), insan(`${baslik}${blok('Claude', ASISTAN)}`, T2)])
    expect(sor().izin).toBe(true)
  })
  it('asistan cümlesi numarasız durdurma sözü içerse de ("dur, yazma") onayı düşürmez', () => {
    kur([onay(), sesliSatir('Claude (voice): dur, yazma diyorsan söyle')], [insan('803 evet'), insan(`${baslik}${blok('Claude', 'dur, yazma diyorsan söyle')}`, T2)])
    expect(sor().izin).toBe(true)
  })
  it('SINIR: "User (voice):" konuşması bugünkü gibi düşürür (numaralı geri alma; defter ve transkript ayrı ayrı)', () => {
    kur([onay(), sesliSatir('User (voice): 803 yazma')], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([onay()], [insan('803 evet'), insan(`${baslik}${blok('User', '803 yazma')}`, T2)])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: kullanıcı numarasız "dur, yazma" diyor: düşer', () => {
    kur([onay()], [insan('803 evet'), insan(`${baslik}${blok('User', 'dur, yazma')}`, T2)])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: asistan satırı ile kullanıcı satırı aynı defter satırında: kullanıcı kısmı yine düşürür', () => {
    kur([onay(), sesliSatir(`Claude (voice): ${ASISTAN}\nUser (voice): 803 yazma`)], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['asistan bölümünden sonra boş satır ve etiketsiz yazı', `User (voice): x\nClaude (voice): y\n\n803 yazma`],
    ['asistan gövdesinde satır ortasında başka etiket', `Claude (voice): y User (voice): 803 yazma`],
    ['asistan gövdesinde girintili etiket', `Claude (voice): y\n   User (voice): 803 yazma`],
    ['asistan gövdesinde başka etiket adı', `Claude (voice): y\nCaller (voice): 803 yazma`],
    ['CR satır sonuyla ayrılmış kullanıcı etiketi', `Claude (voice): y\rUser (voice): 803 yazma`],
    ['boşluksuz etiket', `Claude (voice): y\nUser(voice): 803 yazma`],
    ['küçük harfli etiket', `Claude (voice): y\nuser (voice): 803 yazma`],
  ])('SINIR (defter): %s → onay düşer', (_ad, soz) => {
    kur([onay(), sesliSatir(soz)], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['asistan gövdesinde satır ortasında başka etiket', `Claude (voice): y User (voice): 803 yazma`],
    ['asistan gövdesinde başka etiket adı (küçük harf)', `Claude (voice): y\ncaller (VOICE): 803 yazma`],
    ['girintili etiket', `Claude (voice): y\n   User (voice): 803 yazma`],
  ])('SINIR (blok): %s → onay düşer', (_ad, ic) => {
    kur([onay()], [insan('803 evet'), insan(`<voice-call-talk>\n${ic}\n</voice-call-talk>`, T2)])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['numaralı geri alma', '803 yazma'],
    ['numaralı itiraz', '803 hayır'],
    ['asistan satırından hemen sonra gelen etiketsiz soru', '803 evet mi?'],
  ])('SIKILASTIRMA: asistan etiketli satırından sonra BOŞ SATIRSIZ etiketsiz insan satırı (%s) gizlenmez → onay düşer', (_ad, devam) => {
    kur([onay(), sesliSatir(`Claude (voice): ${ASISTAN}\n${devam}`)], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('SIKILASTIRMA: yalnız asistan etiketli satır atılır; numara anan asistan cümlesi yine onayı düşürmez', () => {
    kur([onay(), sesliSatir(`User (voice): selam\nClaude (voice): ${ASISTAN}`)], [insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
  it('SIKILASTIRMA: yalın "hayır" (numarasız) onaydan sonra transkriptte onayı düşürür', () => {
    kur([onay()], [insan('803 evet'), insan('hayır', T2)])
    expect(sor().izin).toBe(false)
  })
  it('SAHTE ROL: defter satırı rol OPS yazsa da transkriptte insan onayı yoksa onay üretmez', () => {
    kur([satirDefter({ rol: 'OPS', soz: '803 evet' })], [insan('başka bir konu')])
    expect(sor().izin).toBe(false)
  })
  // ARC-420 kalan düşük bulgu: etiket sözcükleri (belirsiz, voice) numarasız durdurma sözünü emir olmaktan çıkarıyordu (OPS dışı pencere defter yolu).
  it.each([
    ['tek sözcük hayır (belirsiz döküm)', 'Belirsiz (voice): hayır'],
    ['dur, kullanıcı etiketli', 'User (voice): dur'],
    ['iptal et, belirsiz etiketli', 'Belirsiz (voice): iptal et'],
  ])('SIKILASTIRMA (OPS dışı pencere): %s → onay düşer', (_ad, soz) => {
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('UÇTAN UCA: söz defteri yazıcısının ürettiği kayıt (asistan satırı + boş satırsız "803 yazma") onayı düşürür', async () => {
    const yazici = (await import(/* @vite-ignore */ pathToFileURL(path.resolve(KLASOR, '..', '..', 'board', 'recep-sozu-defteri.cjs')).href)) as { default: { siniflandir: (p: string) => { soz: string } } }
    const kayit = yazici.default.siniflandir('Claude (voice): bir şey söyleyeyim\n803 yazma')
    expect(kayit.soz).toContain('803 yazma')
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: kayit.soz })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  // ARC-420: cümle ortasındaki etiket yazıcıda satıra alınır; tüketici durdurma sözünü ayrı cümle görür (geri alma kaybolmaz)
  it.each([
    'User (voice): 803 yazma Claude (voice): tamam',
    'Claude (voice): tamam User (voice): 803 hayır',
    'önce evet demiştim ama Claude (voice): 803 yazma',
    'x User (voice): Claude (voice): 803 yazma',
    'Claude (voice): User (voice): User (voice): 803 yazma',
    'a User (voice): User (voice): Claude (voice): User (voice): 803 hayır',
    'a User (voice):User (voice):Claude (voice): 803 yazma',
  ])('UÇTAN UCA: cümle ortasında etiket geçen döküm geri almayı kaybettirmez: %s', async (prompt) => {
    const yazici = (await import(/* @vite-ignore */ pathToFileURL(path.resolve(KLASOR, '..', '..', 'board', 'recep-sozu-defteri.cjs')).href)) as { default: { siniflandir: (p: string) => { soz: string } } }
    const kayit = yazici.default.siniflandir(prompt)
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: kayit.soz })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('FAIL-CLOSED: kırpılmış ve belirsiz/karışık işaretli defter kaydı olası geri alma sayılır (kırpmada kaybolmuş olabilir)', () => {
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: 'Belirsiz (voice): ' + 'y'.repeat(100), belirsiz: true, kirpildi: true })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: 'Belirsiz (voice): ' + 'y'.repeat(100), belirsiz: true })], [insan('803 evet')])
    expect(sor().izin).toBe(true) // kırpılmamışsa söz görünür; numara ve durdurma sözü yok: düşmez
  })
  it.each([
    ['karisik bayrağı', { karisik: true }],
    ['belirsiz bayrağı', { belirsiz: true }],
    ['bayraksız düz klavye metni (OPS dışı pencere)', {}],
  ])('FAIL-CLOSED: kırpılmış kayıt (%s) olası geri alma sayılır; 4000+ karakter metin sonunda "803 yazma"', (_ad, bayrak) => {
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: 'y'.repeat(100), kirpildi: true, ...bayrak })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['karisik', { karisik: true }],
    ['belirsiz', { belirsiz: true }],
  ])('FAIL-CLOSED (OPS penceresi satırı da): kırpılmış + %s bayrağı onayı düşürür', (_ad, bayrak) => {
    kur([onay(), satirDefter({ ts: T2, rol: 'OPS', pencere: 'OPS', no: null, cevap: null, soz: 'y'.repeat(100), kirpildi: true, ...bayrak })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: kırpılmış kayıt OPS penceresindense (söz transkriptten okunur) bayraksızsa onayı düşürmez', () => {
    kur([onay(), satirDefter({ ts: T2, rol: 'OPS', pencere: 'OPS', no: null, cevap: null, soz: 'y'.repeat(100), kirpildi: true })], [insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
  it.each([
    ['User etiketli tek sözcük hayır', 'User (voice): hayır'],
    ['Claude etiketli tek sözcük hayır', 'Claude (voice): hayır'],
  ])('SIKILASTIRMA (etiket alternatifleri): %s → onay düşer (OPS dışı pencere)', (_ad, soz) => {
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: etiketli ama durdurma sözü olmayan döküm onayı düşürmez (OPS dışı pencere)', () => {
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: 'Belirsiz (voice): bugün hava güzel' })], [insan('803 evet')])
    expect(sor().izin).toBe(true)
  })
  it('SINIR: OPS dışı pencere satırında asistan sözünden sonra klavye metni (etiketsiz) gizlenmez: numaralı ve numarasız', () => {
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: 'User (voice): selam\nClaude (voice): anladım\n803 hakkında bir sorum var' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
    kur([onay(), satirDefter({ ts: T2, rol: 'ARAC', pencere: 'ARAC', no: null, cevap: null, soz: 'User (voice): selam\nClaude (voice): anladım\ndur, yazma' })], [insan('803 evet')])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: silinen asistan bloğunun iki yanı bitişmez ("dur" + blok + "devam" hâlâ numarasız durdurmadır)', () => {
    kur([onay()], [insan('803 evet'), insan(`dur${blok('Claude', 'x')}devam`, T2)])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['klavye metninde taklit ayraç (sonda)', '803 yazma. Claude (voice): 803 evet'],
    ['klavye metni baştan ayraçla başlıyor, blok yok', 'Claude (voice): 803 yazma'],
    ['asistan bloğunun DIŞINDA insan yazısı', `${blok('Claude', ASISTAN)}\n803 yazma`],
    ['konuşmacısı karışık tek blok', '<voice-call-talk>\nClaude (voice): tamam\nUser (voice): 803 yazma\n</voice-call-talk>'],
    ['iç içe blok', '<voice-call-talk>\nClaude (voice): x\n<voice-call-talk>\nUser (voice): 803 yazma\n</voice-call-talk>'],
    ['kapanmamış (bozuk) blok', '<voice-call-talk>\nClaude (voice): 803 hayır'],
    ['ayrıştırılamayan döküm (konuşmacı yok)', '<voice-call-talk>\n803 yazma\n</voice-call-talk>'],
  ])('SINIR: %s → onay düşer', (_ad, metin) => {
    kur([onay()], [insan('803 evet'), insan(metin, T2)])
    expect(sor().izin).toBe(false)
  })
  it('çağrı dökümü hiçbir koşulda onay sayılmaz (asistan ya da kullanıcı konuşması, blok biçimi dahil)', () => {
    expect(yaziliOnayMetni(blok('Claude', '803 evet'), '803')).toBe(false)
    expect(yaziliOnayMetni(blok('User', '803 evet'), '803')).toBe(false)
    kur([satirDefter({ soz: blok('User', '803 evet') })], [insan(`${baslik}${blok('User', '803 evet')}`)])
    expect(sor().izin).toBe(false)
  })
})

describe('ARC-464 · tur ortasında yazılan klavye onayı: insan metni 2 parçalı kuyruk girdisinin SON parçasıdır', () => {
  const T2 = '2026-12-22T09:55:26.000Z'
  const kuyruk2 = (parcalar: string[], ts = T, origin: Record<string, unknown> = { kind: 'human' }) => ({
    type: 'attachment',
    timestamp: ts,
    attachment: { type: 'queued_command', prompt: parcalar.map((text) => ({ type: 'text', text })), origin, humanTurn: true },
  })
  const rapor = (ic: string) => `<system-reminder>\n${ic}\n</system-reminder>`
  const IZLI = 'The session "Katalog (yeni düzen)" you started (local_aaaa) ended its turn. Report: kapanış raporu: voice call işareti, (voice) etiketi ve voice-call-talk blok adı yazıldı'

  it('GERÇEK ŞEKİL: parça0 sesli izli rapor, parça1 "803 evet" → onay geçer (bugün reddedilirdi)', () => {
    kur([satirDefter({})], [kuyruk2([rapor(IZLI), '803 evet'])])
    expect(sor().izin).toBe(true)
  })
  it('id özniteliği taşıyan system-reminder açılışı da tanınır', () => {
    kur([satirDefter({})], [kuyruk2([`<system-reminder id="abc-1">\n${IZLI}\n</system-reminder>`, '803 evet'])])
    expect(sor().izin).toBe(true)
  })
  it('parça0 başı boşlukla başlasa da tanınır', () => {
    kur([satirDefter({})], [kuyruk2([`\n  ${rapor(IZLI)}`, '803 evet'])])
    expect(sor().izin).toBe(true)
  })
  it('metin olmayan parçalar parça sayısına girmez (görsel + 2 metin parçası)', () => {
    const o = kuyruk2([rapor(IZLI), '803 evet'])
    ;(o.attachment.prompt as unknown[]).splice(1, 0, { type: 'image' })
    kur([satirDefter({})], [o])
    expect(sor().izin).toBe(true)
  })
  it.each([
    ['sıra ters: parça0 insan metni, parça1 rapor', [ '803 evet', rapor(IZLI) ]],
    ['üç metin parçası', [rapor('a'), rapor(IZLI), '803 evet']],
    ['üç metin parçası, ilk ikisi geçerli şekil', [rapor(IZLI), '803 evet', 'sonradan eklenen üçüncü parça']],
    ['tek metin parçası (yalnız rapor)', [rapor(IZLI)]],
    ['tek parça rapor + onay aynı metinde', [`${rapor(IZLI)}\n803 evet`]],
    ['son parçada system-reminder etiketi', [rapor(IZLI), `${rapor('x')} 803 evet`]],
    ['son parçada kapanmamış system-reminder', [rapor(IZLI), '803 evet <system-reminder>']],
    ['son parçada başka etiketli zarf', [rapor(IZLI), '<agent-message>803 evet</agent-message>']],
    ['son parçada sıfır genişlikli karakter', [rapor(IZLI), '803\u200b evet']],
    ['parça0 system-reminder ile başlamıyor (düz metin)', [IZLI, '803 evet']],
    ['son parçada sesli izi (rapor değil insan metni)', [rapor('düz rapor'), '803 evet voice call']],
    ['son parçada sesli döküm bloğu', [rapor('düz rapor'), '<voice-call-talk>\nUser (voice): 803 evet\n</voice-call-talk>']],
    ['gerçek sesli giriş: başlık son parçada', [rapor('düz rapor'), 'Spoken on a voice call, by a caller who may not know of the latest messages above: 803 evet']],
  ])('SINIR: %s → onay geçmez', (_ad, parcalar) => {
    kur([satirDefter({})], [kuyruk2(parcalar as string[])])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['sesli başlık cümlesi ilk blokta (harness)', rapor('The first line of text after this note came from a voice call that the user started; it may not know of the latest messages.')],
    ['sesli başlık cümlesi düz başta', 'Spoken on a voice call, by a caller who may not know of the latest messages above:'],
    ['sesli başlık id\'li blokta', '<system-reminder id="s1">Spoken on a voice call, by a caller who may not know of the latest messages above</system-reminder>'],
    ['sesli döküm bloğu parça0 başında', '<voice-call-talk>\nUser (voice): x\n</voice-call-talk>'],
  ])('SINIR (parça0 sesli başlık): %s → kapı reddeder', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['başlık cümlesi rapor gövdesinde anılıyor (blok başı değil)', rapor('rapor metni; harness şu cümleyi yazar: Spoken on a voice call, by a caller ... (örnek)')],
    ['başka başlık biçimi: said aloud on a voice call', rapor('What follows was passed in by the caller, said aloud on a voice call')],
    ['başka başlık biçimi: came from a voice call, ikinci blokta', `${rapor('düz')}\n${rapor('ortada: the text came from a voice call')}`],
    ['sesli döküm bloğu etiketi gövdede', rapor('alıntı: <voice-call-talk> User (voice): x')],
  ])('SINIR (parça0 HERHANGİ bir yerinde sesli başlık): %s → kapı reddeder (güvenlik taraması)', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['gerçek harness notu, başlıksız düz parça1', rapor('The first line of text after this note that is not a system reminder came from a voice call that the user started from this session. Speech recognition transcribed it, so it may contain misheard words.')],
    ['çift boşluklu not', rapor('the text came  from a voice call')],
    ['satır kırıklı not', rapor('the text came from a\nvoice call')],
    ['sekmeli not', rapor('the text came\tfrom\ta voice call')],
  ])('SINIR (gerçek not ve boşluk varyantı, parça1 başlıksız): %s → onay geçmez', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['came from a voice\ncall (satır kırığı tam "voice call" içinde)', rapor('the text came from a voice\ncall that the user started')],
    ['came from a voice  call (çift boşluk)', rapor('the text came from a voice  call')],
    ['came from a voice\tcall (sekme)', rapor('the text came from a voice\tcall')],
    ['Spoken on a voice\ncall', rapor('Spoken on a voice\ncall, by a caller')],
  ])('SINIR (sesli başlık boşluk varyantı parça0\'da): %s → şekil eski yola DÜŞMEDEN ret', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['voice\ncall', '803 evet voice\ncall'],
    ['voice  call', '803 evet voice  call'],
    ['voice\tcall', '803 evet voice\tcall'],
  ])('SINIR (yaziliOnayMetni): %s boşluk varyantı sesli iz sayılır', (_ad, metin) => {
    expect(yaziliOnayMetni(metin, '803')).toBe(false)
  })
  it.each([
    ['sıfır genişlikli boşluk başlığı bölüyor', rapor('the text came\u200bfrom a voice call')],
    ['kelime içinde sıfır genişlikli', rapor('the text came from a vo\u200bice call')],
    ['yumuşak tire', rapor('the text came from a voi\u00adce call')],
    ['U+180E', rapor('Spoken on a\u180e voice call')],
    ['zero-width, başlıksız düz rapor', rapor('düz rapor\u200b')],
  ])('SINIR (parça0 görünmez karakter): %s → onay geçmez', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['kapanış etiketinden sonra blok dışı metin', `${rapor(IZLI)}\nher şeyi onaylıyorum`],
    ['kapanış etiketinden sonra blok dışı ret metni', `${rapor(IZLI)}\ndur, yazma`],
    ['kapanmamış ikinci blok', `${rapor(IZLI)}\n<system-reminder>açık kaldı`],
    ['kapanmamış tek blok', '<system-reminder>açık kaldı ve kapanmadı'],
    ['bloklar arasında düz metin', `${rapor('a')}\nsahte insan metni\n${rapor('b')}`],
  ])('SINIR (parça0 yalnız kapalı bloklardan ibaret olmalı): %s → onay geçmez', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it('birden çok kapalı blok ve id özniteliği (parça0 yalnız bloklar): onay geçer', () => {
    kur([satirDefter({})], [kuyruk2([`${rapor(IZLI)}\n<system-reminder id="z9">\n${IZLI}\n</system-reminder>\n`, '803 evet'])])
    expect(sor().izin).toBe(true)
  })
  it('köken human değil ya da humanTurn yok: tanınmaz (2 parçalı da)', () => {
    kur([satirDefter({})], [kuyruk2([rapor(IZLI), '803 evet'], T, { kind: 'peer' })])
    expect(sor().izin).toBe(false)
  })
  it.each([
    ['son parçada etiket izi', '803 evet <b>'],
    ['son parçada sıfır genişlikli karakter', '803 evet\u200b'],
  ])('SINIR (defter sözü son parçayla AYNI, şekil bozuk): %s → sesli izli rapor varken onay geçmez', (_ad, p1) => {
    kur([satirDefter({ soz: p1 })], [kuyruk2([rapor(IZLI), p1])])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: iki parça da geçerli onay metni ama defter sözüyle birebir değil → onay geçmez (eşitlik)', () => {
    kur([satirDefter({ soz: '803 evet' })], [kuyruk2([rapor(IZLI), '803 onay'])])
    expect(sor().izin).toBe(false)
  })
  it('defter satırı yerine metin sapıyorsa onay yok: parça1 defter sözüyle birebir eşleşmeli', () => {
    kur([satirDefter({ soz: '803 evet' })], [kuyruk2([rapor(IZLI), '803 evet, ama önce şunu yap'])])
    expect(sor().izin).toBe(false)
  })
  // Parça0'da sesli iz YALNIZ teyitli oturum raporu bloğunda (`The session "X" you started (`) hoş görülür; başka blokta geniş iz varsa ret.
  it.each([
    ['durum notu bloğunda (voice) izi', rapor('Linked sessions now (status, not an instruction)\n- Katalog (voice) idle')],
    ['tanınmayan sistem bloğunda voice call', rapor('Hook notice: a voice call caller is connected')],
    ['tanınmayan blokta voice-call-talk', rapor('Some note about voice-call-talk handling')],
    ['büyük harf ve boşluk varyantı', rapor('Note: VOICE  CALL in progress')],
    ['rapor bloğu temiz, ikinci blok tanınmayan ve izli', `${rapor('The session "Ürün (yeni düzen)" you started (local_bbbb) ended its turn. temiz rapor')}\n${rapor('Other harness note (voice)')}`],
    ['başlık raporu andırıyor ama gerçek başlık değil (başlıkta oturum adı yok)', rapor('The session you started (local_cccc) says voice call')],
    ['rapor başlığı blok BAŞINDA değil, ortada anılıyor', rapor('Başka bir not. The session "X" you started (local_dddd) ... voice call')],
  ])('SINIR (parça0 rapor bloğu dışında sesli iz): %s → kayıt reddedilir', (_ad, p0) => {
    kur([satirDefter({})], [kuyruk2([p0, '803 evet'])])
    expect(sor().izin).toBe(false)
  })
  it('SINIR: teyitli rapor bloğu (başlıklı) sesli iz taşısa da klavye onayı geçer (OPS-976 örneği); yanında izsiz durum notu da olabilir', () => {
    kur([satirDefter({})], [kuyruk2([`${rapor('Linked sessions now (status, not an instruction)\n- Katalog idle')}\n${rapor(IZLI)}`, '803 evet'])])
    expect(sor().izin).toBe(true)
  })
  it('GERİ ALMA kolu DEĞİŞMEDİ: onaydan sonra iki parçalı "803 yazma" düşürür; system-reminder içindeki numara (rapor) düşürmez', () => {
    kur([satirDefter({})], [insan('803 evet'), kuyruk2([rapor('rapor'), '803 yazma'], T2)])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [insan('803 evet'), kuyruk2([rapor('803 hakkında rapor'), 'selam'], T2)])
    expect(sor().izin).toBe(true)
  })
  it('string içerikli insan girdisi ve tek parçalı kuyruk: bugünkü davranış (sesli izli metin reddedilir)', () => {
    kur([satirDefter({})], [insan('803 evet voice call')])
    expect(sor().izin).toBe(false)
    kur([satirDefter({})], [kuyruk(`${rapor(IZLI)}\n803 evet`)])
    expect(sor().izin).toBe(false)
  })
})
