/**
 * INV-KANCA-KART-PLAN-BAGI-1 — kart-plan kapısını kartı açarken (add_task) ve Review'a geçerken kendiliğinden çağıran bağ (ARC-216 B kolu).
 *
 * Kanca: .claude/hooks/kart-plan-baglantisi.cjs. OPS kararı (27 Ekim): bugünkü kapı olduğu gibi bağlanır, ama YALNIZ kartta PLAN başlığı
 * VARKEN iskeleti ölçer; başlık yoksa SESSİZ kalır (son 8 günde açılan 55 kartın 0'ında PLAN başlığı vardı: her kartı uyarmak ARC-220'nin
 * kaldırdığı gürültüdür). Kanca iskelet uyarılarında reddetmez. ARC-300 (OPS 13 Kasım): REDDEDEN TEK DURUM `add_task`ta ÖNCEKİ ÇALIŞMA
 * satırının yer tutucu ("ARANACAK") ya da ifadesiz çıplak "yok" olmasıdır (30 günde 758 kartın 21'i); satır hiç yoksa ya da başka eksikse
 * sessiz kalır, çünkü yalnız 1 kart tam kuralı geçiyor (ölçüm docs/olcum/kart-onceki-calisma-2026-11-13.md).
 *
 * Sabotaj: kancanın kaynağına tek tek hata sokulur (temp klasörde kopya); her hatalı kopya en az bir senaryoyu kırmızıya çevirir.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'kart-plan-baglantisi.cjs')
const KAYNAK = fs.readFileSync(KANCA, 'utf8').replace(/\r\n/g, '\n')
const ARAC = 'mcp__wrongstack-kanban__kanban_manage'

const TAM_PLAN = [
  'PLAN',
  'Amaç: kartın planı karta yazılsın ve kapı iskeleti ölçsün.',
  'Adımlar:',
  '1. Önce kanca yazılır ve fail-open olarak sınanır.',
  '2. Sonra sabotajlı test eklenir ve envanter satırı girilir.',
  'Dosyalar: .claude/hooks/kart-plan-baglantisi.cjs',
  'Bitti ölçütü: kanca testi yeşil ve OPS tam farkı okudu.',
  'Ölçülmeyenler: planın doğruluğu',
  'Sor-noktaları: yok',
  'Etki alanı: yok',
  'ÖNCEKİ ÇALIŞMA: Kanban search_tasks, git log, docs/plans, docs/audits, sage ve Linear arandı; ifade: kart plan kapısı; sonuç: yok.',
].join('\n')
const EKSIK_PLAN = 'PLAN\nAmaç: çok kısa'
const PLANSIZ = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: Kanban search_tasks, git log, docs/plans, docs/audits, sage ve Linear arandı; ifade: kart plan kapısı; sonuç: ARC-25.'
const YER_TUTUCULU = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: ARANACAK'
const IFADESIZ_YOK = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: arandı, yok'
const BULGULU_IFADESIZ = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: Kanban ARC-25 okundu; git log ve docs/plans içinde başka kayıt yok.'
const IFADELI_YOK = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: ifade: kart plan kapısı; sonuç: yok'
const SADECE_ARANMADI = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: Kanban ve git geçmişi aranmadı'
const BUYUK_IFADE = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: Kanban arandı, kayıt yok.\nİFADE: kart plan kapısı'
const ARANMADI_IFADELI = 'KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle\nÖNCEKİ ÇALIŞMA: Linear arşivi aranmadı; ifade: kart plan kapısı; sonuç: ARC-25'
const SATIRSIZ ='KAYNAK/CETVEL: cetvel yok\nYÖNTEM: elle'
const OLCUM_SATIRI = 'ÖLÇÜM: yayin-oncesi — taban ölçüldü, on izleme koşusu temiz'
const YENI = '2026-10-27T10:00:00.000Z'

let dizin = ''
let dbYolu = ''

beforeAll(() => {
  dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'kart-plan-bagi-'))
  dbYolu = path.join(dizin, '_kanban.sqlite')
  const { DatabaseSync } = gerek('node:sqlite') as {
    DatabaseSync: new (p: string) => { exec: (s: string) => void; prepare: (s: string) => { run: (...a: unknown[]) => void }; close: () => void }
  }
  const db = new DatabaseSync(dbYolu)
  db.exec('create table kanban_boards (id text primary key, payload text, revision integer, updated_at text)')
  const kart = (id: string, baslik: string, description: string, labels: string[] = [], ek: Record<string, unknown> = {}) => ({ id, title: baslik, description, columnId: 'in-progress', createdAt: YENI, labels, ...ek })
  const SIMDI = new Date().toISOString()
  db.prepare('insert into kanban_boards values (?,?,?,?)').run(
    'p1',
    JSON.stringify({
      id: 'p1',
      title: 'VentHub TEST',
      tasks: [
        kart('tam', 'ARC-901 · tam plan', TAM_PLAN),
        kart('eksik', 'ARC-902 · eksik plan', EKSIK_PLAN),
        kart('plansiz', 'ARC-903 · plansız', PLANSIZ),
        kart('olcumsuz', 'ARC-905 · yayın', PLANSIZ, ['olcum-yayin-oncesi']),
        kart('olcumlu', 'ARC-906 · yayın', `${PLANSIZ}\n${OLCUM_SATIRI}`, ['olcum-yayin-oncesi']),
        kart('yertutucu', 'ARC-909 · yer tutucu', YER_TUTUCULU),
        // ARC-429: yeni açılmış kartlar (şimdi); biri kanıt kontrolsüz, biri kontrollü
        kart('kanitsiz', 'ARC-910 · kanıtsız', PLANSIZ, [], { createdAt: SIMDI }),
        kart('muafli', 'ARC-912 · muaf', PLANSIZ, ['kanit-muaf'], { createdAt: SIMDI }),
        kart('bitmis', 'ARC-913 · bitmiş', PLANSIZ, [], { createdAt: SIMDI, columnId: 'done' }),
        kart('kanitsiz-uzun-kimlik-0001', 'ARC-914 · önekli', PLANSIZ, [], { createdAt: SIMDI }),
        kart('kanitli', 'ARC-911 · kanıtlı', PLANSIZ, [], { createdAt: SIMDI, successCriteria: [{ id: 'c1', description: 'x', type: 'manual', status: 'pending' }] }),
      ],
    }),
    1,
    '2026-10-27',
  )
  db.close()
})

afterAll(() => {
  fs.rmSync(dizin, { recursive: true, force: true })
})

type Cikti = { status: number | null; stdout: string }
function calistir(kancaYolu: string, girdi: unknown, ortam: Record<string, string> = {}): Cikti {
  const r = spawnSync(process.execPath, [kancaYolu], {
    input: typeof girdi === 'string' ? girdi : JSON.stringify(girdi),
    encoding: 'utf8',
    env: { ...process.env, VENTHUB_KANBAN_DB: dbYolu, ...ortam },
  })
  return { status: r.status, stdout: r.stdout.trim() }
}
const arac = (o: Record<string, unknown>) => ({ tool_name: ARAC, tool_input: o })
const baglam = (c: Cikti): string => (c.stdout ? (JSON.parse(c.stdout).hookSpecificOutput.additionalContext as string) : '')

/** Senaryolar: hata varsa açıklamalarını döndürür ([] = hepsi tamam). Gerçek kanca ve sabotajlı kopyalar AYNI senaryolarla ölçülür. */
function senaryolar(kancaYolu: string): string[] {
  const hata: string[] = []
  const dogru = (kosul: boolean, ne: string) => {
    if (!kosul) hata.push(ne)
  }
  const sessiz = (c: Cikti) => c.status === 0 && c.stdout === ''
  const reviewTasi = (taskId: string) => arac({ action: 'move_task', taskId, targetColumnId: 'review' })

  dogru(sessiz(calistir(kancaYolu, reviewTasi('plansiz'))), 'PLAN başlığı olmayan kart Review geçişinde SESSİZ olmalı')
  dogru(sessiz(calistir(kancaYolu, reviewTasi('tam'))), 'iskeleti tam PLAN Review geçişinde sessiz olmalı')
  const eksik = calistir(kancaYolu, reviewTasi('eksik'))
  dogru(eksik.status === 0 && /iskelet eksik/.test(baglam(eksik)) && /ARC-902/.test(baglam(eksik)), 'eksik PLAN Review geçişinde uyarmalı (kart numarasıyla)')
  dogru(!/permissionDecision/.test(eksik.stdout), 'kanca HİÇBİR ZAMAN reddetmez (permissionDecision yok)')
  for (const girdi of [
    arac({ action: 'transition_task', taskId: 'eksik', lifecycleStage: 'review' }),
    arac({ action: 'update_task', taskId: 'eksik', status: 'review' }),
  ]) {
    dogru(/iskelet eksik/.test(baglam(calistir(kancaYolu, girdi))), 'transition_task/update_task Review geçişi de tanınmalı')
  }
  dogru(sessiz(calistir(kancaYolu, arac({ action: 'move_task', taskId: 'eksik', targetColumnId: 'done' }))), 'Review olmayan taşıma sessiz olmalı')
  dogru(sessiz(calistir(kancaYolu, arac({ action: 'add_check', taskId: 'eksik' }))), 'başka eylem sessiz olmalı')
  dogru(sessiz(calistir(kancaYolu, { tool_name: 'Bash', tool_input: { action: 'move_task', taskId: 'eksik', targetColumnId: 'review' } })), 'başka araç sessiz olmalı')

  const acilis = (description: string) => arac({ action: 'add_task', title: 'ARC-904 · yeni', description })
  const yeni = calistir(kancaYolu, acilis(EKSIK_PLAN))
  dogru(/iskelet eksik/.test(baglam(yeni)) && /ARC-904/.test(baglam(yeni)), 'add_task: eksik PLAN açılışta uyarmalı')
  dogru(sessiz(calistir(kancaYolu, acilis(PLANSIZ))), 'add_task: PLAN başlığı olmayan açıklama sessiz olmalı')
  dogru(sessiz(calistir(kancaYolu, acilis(TAM_PLAN))), 'add_task: tam PLAN sessiz olmalı')

  // ARC-230: kart sınıfı ölçüm satırı (olcum-<ad> etiketi); PLAN başlığı gerekmez
  const olcumsuz = calistir(kancaYolu, reviewTasi('olcumsuz'))
  dogru(olcumsuz.status === 0 && /ÖLÇÜM UYARI/.test(baglam(olcumsuz)) && /ARC-905/.test(baglam(olcumsuz)), 'etiketli kartta ÖLÇÜM satırı yoksa Review geçişinde uyarmalı')
  dogru(sessiz(calistir(kancaYolu, reviewTasi('olcumlu'))), 'ÖLÇÜM satırı tam kart sessiz olmalı')
  const acOlcumsuz = calistir(kancaYolu, arac({ action: 'add_task', title: 'ARC-907 · yayın', description: PLANSIZ, labels: ['olcum-yayin-oncesi'] }))
  dogru(/ÖLÇÜM UYARI/.test(baglam(acOlcumsuz)), 'add_task: etiketli kartta ÖLÇÜM satırı yoksa açılışta uyarmalı')
  dogru(sessiz(calistir(kancaYolu, arac({ action: 'add_task', title: 'ARC-908 · yayın', description: `${PLANSIZ}\n${OLCUM_SATIRI}`, labels: ['olcum-yayin-oncesi'] }))), 'add_task: ÖLÇÜM satırı tam kart sessiz olmalı')

  // ARC-300: ÖNCEKİ ÇALIŞMA yer tutucu / ifadesiz çıplak yok = KIRMIZI (add_task reddeder); başka durumlar sessiz
  const deny = (c: Cikti) => c.status === 0 && c.stdout !== '' && JSON.parse(c.stdout).hookSpecificOutput.permissionDecision === 'deny'
  const sebep = (c: Cikti): string => (c.stdout ? (JSON.parse(c.stdout).hookSpecificOutput.permissionDecisionReason as string) : '')
  const yerTutucu = calistir(kancaYolu, acilis(YER_TUTUCULU))
  dogru(deny(yerTutucu) && /yer tutucu/.test(sebep(yerTutucu)) && /ARC-904/.test(sebep(yerTutucu)), 'add_task: ARANACAK yer tutucusu reddedilmeli (kart numarası ve sebep mesajda)')
  const ifadesiz = calistir(kancaYolu, acilis(IFADESIZ_YOK))
  dogru(deny(ifadesiz) && /ifadesiz/.test(sebep(ifadesiz)), 'add_task: ifadesiz çıplak "yok" reddedilmeli')
  dogru(sessiz(calistir(kancaYolu, acilis(BULGULU_IFADESIZ))), 'add_task: kart/dosya bulgusu olan satır reddedilmemeli (yalnız çıplak yok kırmızı)')
  dogru(sessiz(calistir(kancaYolu, acilis(IFADELI_YOK))), 'add_task: "ifade:" yazılı yok reddedilmemeli')
  // ARC-300 (d): yalnız "aranmadı" yazan satır reddedilir; "İFADE:" (büyük harf, noktalı İ) ifade sayılır ve değeri kesmez
  const aranmadi = calistir(kancaYolu, acilis(SADECE_ARANMADI))
  dogru(deny(aranmadi) && /ifadesiz/.test(sebep(aranmadi)), 'add_task: yalnız "aranmadı" yazan satır reddedilmeli')
  dogru(sessiz(calistir(kancaYolu, acilis(ARANMADI_IFADELI))), 'add_task: "ifade:" ve bulgusu olan "aranmadı" satırı reddedilmemeli')
  dogru(sessiz(calistir(kancaYolu, acilis(BUYUK_IFADE))), 'add_task: "İFADE:" (noktalı büyük harf) ifade sayılmalı ve değeri kesmemeli')
  dogru(sessiz(calistir(kancaYolu, acilis(SATIRSIZ))), 'add_task: ÖNCEKİ ÇALIŞMA satırı hiç yoksa sessiz (gürültü sınırı)')
  const reviewYerTutucu = calistir(kancaYolu, reviewTasi('yertutucu'))
  dogru(reviewYerTutucu.status === 0 && !/permissionDecision/.test(reviewYerTutucu.stdout) && /ÖNCEKİ ÇALIŞMA UYARI/.test(baglam(reviewYerTutucu)), 'Review geçişinde yer tutucu yalnız UYARI olmalı, teslimi tıkamaz')
  dogru(sessiz(calistir(kancaYolu, acilis(YER_TUTUCULU), { VENTHUB_KART_PLAN_BAGI_KAPALI: '1' })), 'vana yer tutucu reddini de kapatmalı')

  // ARC-429: yeni kartta kanıt kontrolü (add_check) yoksa add_note ve Review geçişinde UYARI; eski kart, kontrollü kart, bilinmeyen kart sessiz
  const notEkle = (taskId: string) => arac({ action: 'add_note', boardId: 'p1', taskId, note: 'x' })
  const kanitsiz = calistir(kancaYolu, notEkle('kanitsiz'))
  dogru(kanitsiz.status === 0 && /KANITSIZ UYARI/.test(baglam(kanitsiz)) && /ARC-910/.test(baglam(kanitsiz)) && !/permissionDecision/.test(kanitsiz.stdout), 'add_note: yeni kartta kanıt kontrolü yoksa uyarmalı (reddetmeden, kart numarasıyla)')
  dogru(sessiz(calistir(kancaYolu, notEkle('kanitli'))), 'add_note: kanıt kontrolü olan kart sessiz olmalı')
  dogru(sessiz(calistir(kancaYolu, notEkle('tam'))), 'add_note: 14 günden eski kart sessiz olmalı (gürültü sınırı)')
  dogru(sessiz(calistir(kancaYolu, notEkle('yok-boyle-kart'))), 'add_note: bilinmeyen kart sessiz (fail-open)')
  dogru(sessiz(calistir(kancaYolu, notEkle('muafli'))), 'add_note: kanit-muaf etiketli kart sessiz olmalı (Done kapısı da muaf tutar)')
  dogru(sessiz(calistir(kancaYolu, notEkle('bitmis'))), 'add_note: zaten Done kolonundaki kart sessiz olmalı')
  dogru(/ARC-914/.test(baglam(calistir(kancaYolu, notEkle('kanitsiz-uzun')))) , 'add_note: 8+ haneli kimlik öneki tek karta uyuyorsa kart bulunmalı')
  dogru(sessiz(calistir(kancaYolu, notEkle('kanitsiz'))) === false, 'add_note: tam kimlik önek eşleşmesine yenilmemeli (ARC-910 hâlâ uyarır)')
  dogru(/KANITSIZ UYARI/.test(baglam(calistir(kancaYolu, reviewTasi('kanitsiz')))), 'Review geçişinde de kanıtsız yeni kart uyarılmalı')
  dogru(sessiz(calistir(kancaYolu, reviewTasi('kanitli'))), 'Review geçişinde kanıtlı kart sessiz olmalı')

  dogru(sessiz(calistir(kancaYolu, reviewTasi('eksik'), { VENTHUB_KART_PLAN_BAGI_KAPALI: '1' })), 'vana kapatmalı')
  dogru(sessiz(calistir(kancaYolu, reviewTasi('eksik'), { VENTHUB_KANBAN_DB: path.join(dizin, 'yok.sqlite') })), 'fail-open: veritabanı yoksa sessiz')
  dogru(sessiz(calistir(kancaYolu, reviewTasi('yok-boyle-kart'))), 'fail-open: bilinmeyen kart sessiz')
  dogru(sessiz(calistir(kancaYolu, '{bozuk')), 'fail-open: bozuk stdin sessiz')
  return hata
}

describe('INV-KANCA-KART-PLAN-BAGI-1 · gerçek kanca', () => {
  it('tüm senaryolar geçer (PLAN başlığı varken ölç, yoksa sessiz, asla reddetme)', () => {
    expect(senaryolar(KANCA)).toEqual([])
  })

  it('reviewIstegiMi: yalnız Review kolonu/aşaması/durumu', () => {
    const k = gerek(KANCA) as { reviewIstegiMi: (t: Record<string, unknown>) => boolean }
    expect(k.reviewIstegiMi({ action: 'move_task', taskId: 'x', columnId: 'review' })).toBe(true)
    expect(k.reviewIstegiMi({ action: 'move_task', taskId: 'x', columnId: 'done' })).toBe(false)
    expect(k.reviewIstegiMi({ action: 'move_task', taskId: '', columnId: 'review' })).toBe(false)
    expect(k.reviewIstegiMi({ action: 'add_task', taskId: 'x', columnId: 'review' })).toBe(false)
  })
})

describe('INV-KANCA-KART-PLAN-BAGI-1 · SABOTAJ: kancaya konan her tek hata en az bir senaryoyu kırar', () => {
  const SABOTAJLAR: Array<[string, string, string]> = [
    ['PLAN başlığı olmayan karta da uyar (gürültü geri gelir)', "if (s.tur !== 'plan' || s.gecti) return []", 'if (s.gecti) return []'],
    ['tam PLAN da uyarır', "if (s.tur !== 'plan' || s.gecti) return []", "if (s.tur !== 'plan') return []"],
    ['Review geçişi tanınmaz', "v.trim().toLowerCase() === 'review'", "v.trim().toLowerCase() === 'reviewx'"],
    ['add_task kolu kaldırıldı', "t.action === 'add_task'", "t.action === 'add_task_kapali'"],
    ['vana yok sayılır', "process.env[VANA] === '1'", 'false'],
    ['kanca reddeder', "hookEventName: 'PreToolUse', additionalContext", "hookEventName: 'PreToolUse', permissionDecision: 'deny', additionalContext"],
    ['etiketler okunmaz (Review yolunda sınıf tanınmaz)', "etiketler: etiketCoz(aday.etiketler)", 'etiketler: []'],
    ['add_task etiketleri yok sayılır', "etiketler = Array.isArray(t.labels) ? t.labels.map(String) : []", 'etiketler = []'],
    ['ÖLÇÜM uyarısı hiç üretilmez', "return [`KART ÖLÇÜM UYARI (ARC-230;", "return []; [`KART ÖLÇÜM UYARI (ARC-230;"],
    ['okunamayan kart sessiz geçmez', 'if (!k) return', 'if (!k) { fs.writeSync(1, "kart yok\\n"); return }'],
    ['ARC-300: yer tutucu kontrolü kalkar', 'deger.length < 120 && YER_TUTUCU.test(deger)', 'false'],
    ['ARC-300: ifadesiz çıplak yok kontrolü kalkar', 'deger.length < 140 && (YOK_KELIMESI', 'false && (YOK_KELIMESI'],
    ['ARC-300: bulgusu olan satır da kırmızı olur (gürültü)', '!BULGU.test(deger) && ', ''],
    ['ARC-300: "ifade:" yazılmış satır da kırmızı olur', '&& !/ifade(si)?[ \\t]*:/.test(katli)', ''],
    ['ARC-300: "ifade:" katlaması kalkar ("İFADE:" görülmez)', '!/ifade(si)?[ \\t]*:/.test(katli)', '!/ifade(si)?[ \\t]*:/i.test(deger)'],
    ['ARC-300: "İFADE:" satırı değeri keser', '(?![İIiı][Ff][Aa][Dd][Ee])', ''],
    ['ARC-300 (d): yalnız "aranmadı" satırı kırmızı sayılmaz', ' || ARANMADI.test(katli)', ''],
    ['ARC-300: add_task kırmızıda reddetmez', "permissionDecision: 'deny', permissionDecisionReason", "permissionDecisionX: 'deny', permissionDecisionReasonX"],
    ['ARC-300: Review geçişi de reddeder (teslim tıkanır)', 'kirmizi && acilisMi', 'kirmizi'],
    ['ARC-429: kanıt sayısı okunmaz (kanıtlı kart da uyarılır)', 'kanit: Number(aday.kanit) || 0', 'kanit: 0'],
    ['ARC-429: 14 gün sınırı kalkar (eski kart da uyarılır)', 'simdi - t > KANIT_YASI_GUN * 86400000', 'false'],
    ['ARC-429: muaf etiketli kart da uyarılır', '(kart.etiketler || []).some((e) => MUAF_ETIKETLER.has(e))', 'false'],
    ['ARC-429: Done kolonundaki kart da uyarılır', "String(kart.kolon || '').toLowerCase() === 'done'", 'false'],
    ['ARC-429: kimlik öneki aranmaz', 'length(?) >= 8', 'length(?) >= 80'],
    ['ARC-429: add_note kolu kaldırıldı', "t.action === 'add_note'", "t.action === 'add_note_kapali'"],
    ['ARC-429: Review yolunda kanıtsız satır eklenmez', '    ...kanitsiz,\n', ''],
    ['ARC-300: Review geçişinde kırmızı uyarılmaz', '...(kirmizi ? [', '...(false ? ['],
  ]

  it.each(SABOTAJLAR)('%s', (ad, eski, yeni) => {
    expect(KAYNAK.split(eski).length, `sabotaj noktası kaynakta TAM BİR KEZ olmalı: ${eski}`).toBe(2)
    // Kopya temp klasörde koşar: göreli require'lar mutlak yola çevrilir (depoya dosya yazılmaz).
    const mutant = KAYNAK.replace(eski, yeni)
      .replace("require('./done-kanit-kapisi.cjs')", `require(${JSON.stringify(path.join(KOK, '.claude/hooks/done-kanit-kapisi.cjs'))})`)
      .replace("path.join(__dirname, '..', '..', 'scripts', 'belge', 'kart-plan-kapisi.cjs')", JSON.stringify(path.join(KOK, 'scripts/belge/kart-plan-kapisi.cjs')))
    const yol = path.join(dizin, `sabotaj-${SABOTAJLAR.findIndex((s) => s[0] === ad)}.cjs`)
    fs.writeFileSync(yol, mutant, 'utf8')
    const hatalar = senaryolar(yol)
    expect(hatalar.length, `sabotaj HİÇBİR senaryoyu kırmadı: "${ad}" — bu davranış testle korunmuyor`).toBeGreaterThan(0)
  })
})
