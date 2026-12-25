import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-KARTSIZ-KAPI-1..8 · `kartsiz-beklenti-kapisi` Stop kancasının KARARI ölçülür (kart 0c0232db).
 *
 * Recep 10-04: "bana onaya gelen bişey var ise ve bunun kartı yoksa bunun tespitini de yapıp yakalanması
 * lazım ... bu sefer sistem kendisini düzeltir". Kanca Stop'u `exit 2` ile bloklar: yanlış pozitif turu
 * döngüye sokar, yanlış negatif kartsız isteği geçirir (Recep'ten beklenen şey hiçbir yüzeyde görünmez).
 *
 * Kanban gerçek panodan okunmaz: `KARTSIZ_KAPI_KANBAN` ile sahte betik, `KARTSIZ_KAPI_DURUM_DIZINI` ile
 * geçici durum klasörü verilir. Transkript sentetik `.jsonl`'dir; gerçek oturum kaydına dokunulmaz.
 */

const KANCA = path.resolve(__dirname, '../../../.claude/hooks/kartsiz-beklenti-kapisi.cjs')
const require_ = createRequire(import.meta.url)

interface Madde {
  metin: string
}
interface Karar {
  durum: 'temiz' | 'atlatildi' | 'blok' | 'olculemedi'
  sorunlar: string[]
  kartlar: string[]
  atlatmaSebebi?: string
  olculemedi?: string
}
interface Yetki {
  durum: 'yok' | 'liste-disi' | 'tamam'
  gerekce: string
}
interface Kanca {
  maddeleriCikar: (metin: string) => Madde[]
  degerlendir: (
    metin: string,
    dogrula: (k: string[]) => { olculemedi: string } | { gecerli: Set<string>; yetkiler?: Map<string, Yetki>; yetkiOlculemedi?: string },
  ) => Karar
  yetkiDegerlendir: (aciklama: string) => Yetki
  ONEKLER: string[]
}
const kanca: Kanca = require_(KANCA)

const hepsiGecerli = (k: string[]) => ({ gecerli: new Set(k) })
const hicbiriGecerli = () => ({ gecerli: new Set<string>() })
const okunamaz = () => ({ olculemedi: 'Kanban betiği çalışmadı (çıkış 1)' })

describe('INV-KARTSIZ-KAPI-1: kalıp var + kart yok → blok', () => {
  it('numaralı istek maddesinde kart no yoksa bloklar', () => {
    const k = kanca.degerlendir('Özet.\n\n**Senden beklenenler.**\n\n- Design penceresine bak\n- Ekran görüntüsünü ver\n', hepsiGecerli)
    expect(k.durum).toBe('blok')
    expect(k.sorunlar).toHaveLength(2)
    expect(k.sorunlar[0]).toContain('kartsız madde')
  })

  it('başlık satırının kalanındaki istek de maddedir', () => {
    const k = kanca.degerlendir('Senden istenen: Design penceresine bak.', hepsiGecerli)
    expect(k.durum).toBe('blok')
  })

  it('"onayına sunuyorum" ve "Evet de" satırları kartsızsa bloklar', () => {
    expect(kanca.degerlendir('Bunu onayına sunuyorum.', hepsiGecerli).durum).toBe('blok')
    expect(kanca.degerlendir('Uygunsa Evet de, ben başlarım.', hepsiGecerli).durum).toBe('blok')
  })

  it('kart no var ama Kanban\'da yok/kapalı/Recep\'e bağlı değil → blok, sebep yazılır', () => {
    const k = kanca.degerlendir('**Senden istenen**\n\n- Ekrana bak (kart OPS-61)\n', hicbiriGecerli)
    expect(k.durum).toBe('blok')
    expect(k.sorunlar[0]).toContain('OPS-61')
  })
})

describe('INV-KARTSIZ-KAPI-2: kalıp var + kart var → geçer', () => {
  it('her maddenin sonunda geçerli kart no varsa temiz', () => {
    const k = kanca.degerlendir('**Senden beklenenler**\n\n- Design penceresine bak (kart OPS-61)\n- Ekran ver (kart OPS-62)\n', hepsiGecerli)
    expect(k.durum).toBe('temiz')
    expect(k.kartlar.sort()).toEqual(['OPS-61', 'OPS-62'])
  })

  it('tam kart kimliği (numarasız MOD kartları) de kabul edilir', () => {
    const uuid = '6edd47ed-948c-45db-bdce-8a17766a3349'
    const k = kanca.degerlendir('Senden istenen: kokpite bak (kart ' + uuid + ').', hepsiGecerli)
    expect(k.durum).toBe('temiz')
    expect(k.kartlar).toEqual([uuid])
  })

  it('karar maddeleri kart no taşıyorsa geçer', () => {
    const k = kanca.degerlendir('**Senden beklenenler**\n\n1. **34.** Google Analytics açılsın mı (kart OPS-40). Önerim evet.\n', hepsiGecerli)
    expect(k.durum).toBe('temiz')
  })
})

describe('INV-KARTSIZ-KAPI-3: kalıp yok ya da "yok" → geçer', () => {
  it('kalıp içermeyen mesaj temiz', () => {
    expect(kanca.degerlendir('Her şey bitti, testler geçti.', hicbiriGecerli).durum).toBe('temiz')
  })

  it('"Senden bir şey istemiyor" ve "Senden istenen yok" temiz', () => {
    expect(kanca.degerlendir('Senden beklenen bir şey yok.', hicbiriGecerli).durum).toBe('temiz')
    expect(kanca.degerlendir('**Senden istenen:** yok.', hicbiriGecerli).durum).toBe('temiz')
    expect(kanca.degerlendir('Senden bir şey istemiyor.', hicbiriGecerli).durum).toBe('temiz')
  })

  it('giriş satırı ("(iki adım):", "iki şey var:") istek sayılmaz; ardından gelen kartlı maddeler geçer', () => {
    const metin = '**Senden beklenenler** (iki adım):\n\niki şey var:\n- Design bak (kart OPS-61)\n- Ekran ver (kart OPS-61)\n'
    const k = kanca.degerlendir(metin, hepsiGecerli)
    expect(k.durum).toBe('temiz')
  })

  it('compact hazırlığı ritüeli kart gerektirmez (kendi kalıbı var)', () => {
    const metin = '**Senden beklenenler**\n\n- compact\'a bas, bittiğinde "yaptım" yaz.\n- `/compact` yaz.\n'
    expect(kanca.degerlendir(metin, hicbiriGecerli).durum).toBe('temiz')
  })

  it('bölüm sonraki başlıkta biter: başka bölümün maddeleri istek sayılmaz', () => {
    const metin = '**Senden beklenenler**\n\n- Design bak (kart OPS-61)\n\n**Bitenler**\n\n- ARC-33 bitti, kartı yok bile\n'
    const k = kanca.degerlendir(metin, hepsiGecerli)
    expect(k.durum).toBe('temiz')
    expect(k.kartlar).toEqual(['OPS-61'])
  })
})

describe('INV-KARTSIZ-KAPI-3b: ARC-342 dar kalıplar (koşullu kendi sözüm, "bir şey beklemiyorum")', () => {
  it('yanlış alarm veren iki biçim temiz', () => {
    expect(kanca.maddeleriCikar('**Senden beklenen:**\n- Kararın gereken bir şey çıkarsa sorarım.')).toHaveLength(0)
    expect(kanca.maddeleriCikar('**Senden istenen:**\nSenden bir şey beklemiyorum.')).toHaveLength(0)
    expect(kanca.maddeleriCikar('Senin kararın gereken bir konu olursa haber veririm.')).toHaveLength(0)
  })

  it('⛔SABOTAJ: aynı satırda ardından istek gelirse ya da gerçek istek ise KIRMIZI kalır', () => {
    expect(kanca.maddeleriCikar('**Senden istenen:**\n- Bir şey çıkarsa sorarım, şimdi onayını ver.')).toHaveLength(1)
    expect(kanca.maddeleriCikar('**Senden istenen:**\n- Bir şey çıkarsa sorarım. Bu pencerede evet demen yeterli.')).toHaveLength(1)
    expect(kanca.maddeleriCikar('**Senden istenen:**\n- Senden bir şey beklemiyorum ama fiyatı onayla.')).toHaveLength(1)
    expect(kanca.maddeleriCikar('**Senden istenen:**\n- Design penceresinde kabul et.')).toHaveLength(1)
  })

  it.each([
    'Migration için evet demeni bekliyorum, gerekirse sorarım',
    'Senin onayın gerekiyor, sorun çıkarsa haber veririm',
    'Onayına sunuyorum: menü yeri, değişiklik gerekirse yazarım',
    'Bu pencerede evet demen yeterli, sorun olursa yazarım',
    '**Senden istenen:**\n- Fiyat listesini bu akşam gönder, eksik olursa yazarım',
    '**Senden istenen:**\n- Fiyat listesini gönder,\n  eksik olursa yazarım',
    '**Senden istenen:**\n- listeyi gönder eksik olursa yazarım',
  ])('⛔SABOTAJ (denetçi): koşullu sözle biten gerçek istek elenmez: %s', (metin) => {
    expect(kanca.maddeleriCikar(metin)).toHaveLength(1)
  })
})

describe('INV-KARTSIZ-KAPI-4: Kanban okunamaz → geçer (uyarıyla), kart no hiç yoksa yine bloklar', () => {
  it('kart no var, Kanban okunamıyor → olculemedi (blok DEĞİL)', () => {
    const k = kanca.degerlendir('Senden istenen: bak (kart OPS-61).', okunamaz)
    expect(k.durum).toBe('olculemedi')
    expect(k.olculemedi).toContain('Kanban')
  })

  it('kartsız madde Kanban\'a bakmadan bloklanır (okunamazlık gizleyemez)', () => {
    expect(kanca.degerlendir('Senden istenen: bak.', okunamaz).durum).toBe('blok')
  })
})

describe('INV-KARTSIZ-KAPI-5: "Kartsız: <sebep>" atlatması', () => {
  it('sebepli satır geçirir ve sebebi döndürür', () => {
    const k = kanca.degerlendir('Senden istenen: bak.\nKartsız: tek seferlik sözlü soru, takip gerekmiyor\n', hicbiriGecerli)
    expect(k.durum).toBe('atlatildi')
    expect(k.atlatmaSebebi).toContain('tek seferlik')
  })

  it('sebepsiz "Kartsız:" atlatma SAYILMAZ', () => {
    expect(kanca.degerlendir('Senden istenen: bak.\nKartsız:\n', hicbiriGecerli).durum).toBe('blok')
    expect(kanca.degerlendir('Senden istenen: bak.\nKartsız: x\n', hicbiriGecerli).durum).toBe('blok')
  })
})

// ---- süreç düzeyi: gerçek çıkış kodları ----

let dizin = ''
let sahteKanban = ''
let sahteKanbanDetaysiz = ''
let durumDizini = ''

const insan = (metin: string) => ({ type: 'user', message: { content: metin } })
const asistan = (metin: string) => ({ type: 'assistant', message: { content: [{ type: 'text', text: metin }] } })
const mesajGonder = (mesaj: string, to = 'Ops') => ({
  type: 'assistant',
  message: { content: [{ type: 'tool_use', name: 'SendMessage', input: { to, message: mesaj } }] },
})

let sayac = 0
function calistir(
  kayitlar: object[],
  ek: { durdurAktif?: boolean; kanban?: 'iyi' | 'bozuk' | 'detaysiz'; govde?: string; oturum?: string; bekleyenDizini?: string; ajan?: string; kanca?: string } = {},
) {
  const tp = path.join(dizin, 'tr-' + ++sayac + '.jsonl')
  fs.writeFileSync(tp, kayitlar.map(k => JSON.stringify(k)).join('\n') + '\n')
  const oturum = ek.oturum ?? 'test-oturum-' + process.pid + '-' + sayac
  const r = spawnSync(process.execPath, [ek.kanca ?? KANCA], {
    input: ek.govde ?? JSON.stringify({ transcript_path: tp, session_id: oturum, stop_hook_active: ek.durdurAktif === true }),
    encoding: 'utf8',
    timeout: 20000,
    env: {
      ...process.env,
      KARTSIZ_KAPI_KANBAN:
        ek.kanban === 'bozuk' ? path.join(dizin, 'yok-boyle-betik.cjs') : ek.kanban === 'detaysiz' ? sahteKanbanDetaysiz : sahteKanban,
      KARTSIZ_KAPI_DURUM_DIZINI: durumDizini,
      KARTSIZ_KAPI_BEKLEYEN_DIZINI: ek.bekleyenDizini ?? dizin,
      // ARC-247: pencere rolü sabitlenir; testi koşan worktree'nin rolü kapı kararına sızmasın (boş = OPS davranışı).
      VENTHUB_PENCERE_AGENT: ek.ajan ?? '',
    },
  })
  return { kod: r.status, stderr: r.stderr, oturum, tp }
}

beforeAll(() => {
  dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'kartsiz-kapi-'))
  durumDizini = path.join(dizin, 'mod-durum')
  sahteKanban = path.join(dizin, 'sahte-kanban.cjs')
  // Sahte Kanban: OPS-61 açık ve Sen'de (yetki satırı geçerli), OPS-70 kapalı (done), OPS-71 açık ama Recep'e bağlı değil.
  // ARC-95: OPS-72 Recep'e bağlı ama RECEP YETKİSİ satırı YOK; OPS-73 gerekçesi liste dışı; OPS-74 karar-bekliyor, geçerli gerekçe;
  // OPS-75 atananı doğrudan "Recep", geçerli gerekçe.
  const sahteGovde = `const t=[{task:{id:'aaaa1111-0000-0000-0000-000000000061',title:'OPS-61: SEN: Design bak',status:'pending',columnId:'todo',labels:['recep-bekliyor'],assignee:'Sen',description:'YAP: Bak.\\nRECEP YETKİSİ: yeni görünüm kararı — ana sayfa'}},
{task:{id:'aaaa1111-0000-0000-0000-000000000070',title:'OPS-70: bitti',status:'completed',columnId:'done',labels:['recep-bekliyor'],assignee:'Sen',description:''}},
{task:{id:'aaaa1111-0000-0000-0000-000000000071',title:'OPS-71: ic is',status:'pending',columnId:'todo',labels:[],assignee:'ARAÇ',description:'ic is'}},
{task:{id:'aaaa1111-0000-0000-0000-000000000072',title:'OPS-72: yetkisiz soru',status:'pending',columnId:'todo',labels:['recep-bekliyor'],assignee:'Sen',description:'YAP: Bunu onayla.'}},
{task:{id:'aaaa1111-0000-0000-0000-000000000073',title:'OPS-73: liste disi',status:'pending',columnId:'todo',labels:['recep-bekliyor'],assignee:'Sen',description:'RECEP YETKİSİ: bence gerekli'}},
{task:{id:'aaaa1111-0000-0000-0000-000000000074',title:'OPS-74: karar',status:'pending',columnId:'todo',labels:['karar-bekliyor'],assignee:'OPS',description:'RECEP YETKİSİ: Migration birleştirme'}},
{task:{id:'aaaa1111-0000-0000-0000-000000000075',title:'OPS-75: recep atanan',status:'pending',columnId:'todo',labels:[],assignee:'Recep',description:'RECEP YETKİSİ: hesap/ayar dosyası'}}]
const ids=[];for(let i=2;i<process.argv.length;i++)if(process.argv[i]==='--id')ids.push(String(process.argv[++i]).toLowerCase())
const cikti=t.filter(x=>{const no=(x.task.title.match(/^([A-Z]+-\\d+)/)||[])[1];return ids.includes(String(no).toLowerCase())||ids.includes(x.task.id)})
`
  fs.writeFileSync(sahteKanban, sahteGovde + `console.log(JSON.stringify({ok:true,tasks:cikti}))`)
  // Ayrıntı okuması (--detay) çöken Kanban: birinci denetim (--kisa) çalışır, ikinci denetim ölçülemez.
  sahteKanbanDetaysiz = path.join(dizin, 'sahte-kanban-detaysiz.cjs')
  fs.writeFileSync(sahteKanbanDetaysiz, sahteGovde + `if(process.argv.includes('--detay'))process.exit(1)\nconsole.log(JSON.stringify({ok:true,tasks:cikti}))`)
})

afterAll(() => {
  fs.rmSync(dizin, { recursive: true, force: true })
})

describe('INV-KARTSIZ-KAPI-6: süreç — çıkış kodları', () => {
  it('kartsız istek → exit 2, mesajda "KARTSIZ" ve düzeltme yolu', () => {
    const r = calistir([insan('devam'), asistan('Tamam.\n\n**Senden beklenenler**\n\n- Design penceresine bak\n')])
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('KARTSIZ')
    expect(r.stderr).toContain('Kartsız: <sebep>')
    // ARC-347: ilk engel koşulun tamamını söyler (satır şartı + izinli gerekçe listesi).
    for (const parca of ['RECEP YETKİSİ: <gerekçe>', 'canlı yazım', 'dış kişiye Recep adına yazışma', 'OPS\'a SendMessage']) expect(r.stderr).toContain(parca)
  })

  it('geçerli kartlı istek → exit 0', () => {
    const r = calistir([insan('devam'), asistan('**Senden beklenenler**\n\n- Design penceresine bak (kart OPS-61)\n')])
    expect(r.kod).toBe(0)
  })

  it('kapalı kart ve Recep\'e bağlı olmayan kart → exit 2', () => {
    expect(calistir([insan('x'), asistan('Senden istenen: bak (kart OPS-70).')]).kod).toBe(2)
    expect(calistir([insan('x'), asistan('Senden istenen: bak (kart OPS-71).')]).kod).toBe(2)
  })

  it('kalıp yok → exit 0', () => {
    expect(calistir([insan('x'), asistan('Bitti, hepsi yeşil, ayrıntı kartta.')]).kod).toBe(0)
  })

  it('stop_hook_active → ikinci kez bloklamaz (döngü koruması)', () => {
    const r = calistir([insan('x'), asistan('Senden istenen: bak.')], { durdurAktif: true })
    expect(r.kod).toBe(0)
    expect(r.stderr).toContain('stop_hook_active')
  })

  it('boş ve bozuk stdin → exit 0, sessiz değil', () => {
    const bos = calistir([], { govde: '' })
    expect(bos.kod).toBe(0)
    expect(bos.stderr).toContain('stdin okunamadi')
    expect(calistir([], { govde: '{bozuk' }).stderr).toContain('bozuk JSON')
  })

  it('insan mesajı olmayan tur (salt bildirim) → exit 0', () => {
    expect(calistir([asistan('Senden istenen: bak.')]).kod).toBe(0)
  })
})

describe('INV-KARTSIZ-KAPI-7: Kanban okunamazsa geçer ama durum dosyası uyarır; atlatma kayda düşer', () => {
  it('betik yok → exit 0, kartsiz-kapi.json seviye uyari "kapı ölçemedi"', () => {
    const r = calistir([insan('x'), asistan('Senden istenen: bak (kart OPS-61).')], { kanban: 'bozuk' })
    expect(r.kod).toBe(0)
    expect(r.stderr).toContain('kapi olcemedi')
    const d = JSON.parse(fs.readFileSync(path.join(durumDizini, 'kartsiz-kapi.json'), 'utf8')) as { seviye: string; ozet: string }
    expect(d.seviye).toBe('uyari')
    expect(d.ozet).toContain('kapı ölçemedi')
  })

  it('sağlıklı geçişte durum dosyası iyi yazar', () => {
    calistir([insan('x'), asistan('Senden istenen: bak (kart OPS-61).')])
    const d = JSON.parse(fs.readFileSync(path.join(durumDizini, 'kartsiz-kapi.json'), 'utf8')) as { seviye: string }
    expect(d.seviye).toBe('iyi')
  })

  it('"Kartsız: <sebep>" → exit 0 ve sebep kartsiz-atlatma.log\'a yazılır', () => {
    const r = calistir([insan('x'), asistan('Senden istenen: bak.\nKartsız: Recep sözlü sordu, takip yok\n')])
    expect(r.kod).toBe(0)
    const log = fs.readFileSync(path.join(durumDizini, 'kartsiz-atlatma.log'), 'utf8')
    expect(log).toContain('Recep sözlü sordu')
  })
})

describe('INV-KARTSIZ-KAPI-8: başka pencereye giden mesaj (SendMessage) aynı kuraldan geçer', () => {
  it('kartsız istek içeren SendMessage → exit 2; ek satır gelmeden ikinci Stop da kırmızı kalır (ARC-265), mesaj yeniden yazdırılmaz', () => {
    const kayitlar = [insan('x'), mesajGonder('Recep için:\n**Senden istenen**\n- Ekrana bak\n'), asistan('Gönderdim.')]
    const tp = path.join(dizin, 'sm-' + ++sayac + '.jsonl')
    fs.writeFileSync(tp, kayitlar.map(k => JSON.stringify(k)).join('\n') + '\n')
    const oturum = 'sm-oturum-' + process.pid + '-' + sayac
    const kos = () =>
      spawnSync(process.execPath, [KANCA], {
        input: JSON.stringify({ transcript_path: tp, session_id: oturum }),
        encoding: 'utf8',
        timeout: 20000,
        env: { ...process.env, KARTSIZ_KAPI_KANBAN: sahteKanban, KARTSIZ_KAPI_DURUM_DIZINI: durumDizini, KARTSIZ_KAPI_BEKLEYEN_DIZINI: dizin },
      })
    const ilk = kos()
    expect(ilk.status).toBe(2)
    expect(ilk.stderr).toContain('başka pencereye giden mesaj')
    const ikinci = kos()
    expect(ikinci.status).toBe(2)
    expect(ikinci.stderr).toContain('ek satır yok')
    fs.rmSync(path.join(os.tmpdir(), 'kartsiz-kapi-gorulen-' + oturum.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) + '.json'), { force: true })
  })

  it('kartlı SendMessage geçer; kalıp içermeyen SendMessage geçer', () => {
    expect(calistir([insan('x'), mesajGonder('**Senden istenen**\n- Bak (kart OPS-61)\n'), asistan('Gönderdim.')]).kod).toBe(0)
    expect(calistir([insan('x'), mesajGonder('Sadece bilgi, Recep\'e bir şey gerekmiyor.'), asistan('Gönderdim.')]).kod).toBe(0)
  })

  it('bilinen kart ön ekleri listesi sabit: yeni departman eklenince bilinçli güncellenir', () => {
    expect(kanca.ONEKLER).toEqual(['OPS', 'ARC', 'HRT', 'URN', 'YTN', 'REC', 'ALT', 'ADM', 'KTL', 'SEO', 'EDG', 'BLG', 'TSR', 'DIL', 'MRK', 'MVZ', 'STS', 'TKP', 'MHS', 'I18', '3D'])
  })

  it('ARC-271: kart-alani-kapisi ONEK tablosundaki her önek bu listede de var (iki liste ayrışmaz)', () => {
    const alani = require_(path.resolve(__dirname, '../../../.claude/hooks/kart-alani-kapisi.cjs')) as { ONEK: Record<string, string> }
    const eksik = Object.keys(alani.ONEK).filter((o) => !kanca.ONEKLER.includes(o))
    expect(eksik, `kartsiz-beklenti ONEKLER'de yok: ${eksik.join(', ')}`).toEqual([])
  })
})

// 10-05 sabahı 285 ve 286 kartsız soruldu ve kapı geçirdi: kapı output style'ın kendi karar biçimlerine kördü.
describe('INV-KARTSIZ-KAPI-9: Recep output style karar biçimleri (karar maddesi, "demen yeterli", Önerim tablosu)', () => {
  it('"**285.** … Önerim evet" kartsızsa bloklar, kartlıysa geçer', () => {
    const kartsiz = '**285.** Kokpitte işlem yapılsın mı? Önerim evet, çünkü yazma kapısı hazır.'
    expect(kanca.maddeleriCikar(kartsiz)).toHaveLength(1)
    expect(kanca.degerlendir(kartsiz, hepsiGecerli).durum).toBe('blok')
    expect(kanca.degerlendir(kartsiz + ' (kart OPS-74)', hepsiGecerli).durum).toBe('temiz')
  })

  it('"**Karar 285**" ve madde işaretli "- **285.**" biçimi de karar maddesidir', () => {
    expect(kanca.maddeleriCikar('**Karar 285** Önerim hayır, bedeli yüksek.')).toHaveLength(1)
    expect(kanca.maddeleriCikar('- **285.** Başlasın mı? Onayın yeterli.')).toHaveLength(1)
  })

  it('bitmiş iş anlatımı karar maddesi sayılmaz', () => {
    expect(kanca.maddeleriCikar('**284.** evet verildi, uygulandı.')).toHaveLength(0)
    expect(kanca.maddeleriCikar('**284.** Recep evet dedi, birleşti.')).toHaveLength(0)
  })

  it('karar kelimesi taşımayan kalın numaralı satır (başlık ya da özet) istek sayılmaz', () => {
    expect(kanca.maddeleriCikar('**285.** Kokpit sürümü kopyalandı.')).toHaveLength(0)
  })

  it('"demen yeterli" ve "senin onayını bekliyor" ikinci kişi istektir; üçüncü kişi hâli değildir', () => {
    expect(kanca.degerlendir('Bu pencerede evet demen yeterli.', hepsiGecerli).durum).toBe('blok')
    expect(kanca.degerlendir('Birleştirme senin onayını bekliyor.', hepsiGecerli).durum).toBe('blok')
    expect(kanca.degerlendir('Onayın gerekiyor.', hepsiGecerli).durum).toBe('blok')
    expect(kanca.degerlendir('Ops\'un onayını bekliyorum.', hepsiGecerli).durum).toBe('temiz')
    expect(kanca.degerlendir('Birleştirme OPS onayını bekliyor.', hepsiGecerli).durum).toBe('temiz')
  })

  it('olumsuz ifade ("senden onay gerekmiyor") ve compact ritüeli istek sayılmaz', () => {
    expect(kanca.maddeleriCikar('Senin onayın gerekmiyor.')).toHaveLength(0)
    expect(kanca.maddeleriCikar('Şimdi compact yapabilirsin, evet demen yeterli.')).toHaveLength(0)
  })

  it('karar tablosu: Önerim dolu her satır istektir, kartsızsa bloklar', () => {
    const tablo = '| No | Karar | Önerim | Gerekçe |\n|---|---|---|---|\n| 285 | Kokpitte işlem | Evet | Kapı hazır |\n| 286 | Mavi nokta | Hayır | Karışır |\n'
    expect(kanca.maddeleriCikar(tablo)).toHaveLength(2)
    expect(kanca.degerlendir(tablo, hepsiGecerli).durum).toBe('blok')
  })

  it('karar tablosunda kart no satırda varsa geçer', () => {
    const tablo = '| No | Karar | Önerim |\n|---|---|---|\n| OPS-74 · 285 | Kokpitte işlem | Evet |\n'
    expect(kanca.degerlendir(tablo, hepsiGecerli).durum).toBe('temiz')
  })

  it('durum tablosu: yalnız Onayında satırı istektir; Sürüyor/Bitti satırı Önerim dolu olsa da istek değil', () => {
    const tablo =
      '| No | İş | Durum | Önerim | Sorumlu |\n|---|---|---|---|---|\n| ARC-1 | A | Onayında | Evet | sen |\n| ARC-2 | B | Sürüyor | Evet | ben |\n| ARC-3 | C | Bitti | — | ben |\n'
    const m = kanca.maddeleriCikar(tablo)
    expect(m).toHaveLength(1)
    expect(m[0]?.metin).toContain('ARC-1')
  })

  it('Önerim boş ya da "—" olan satır istek sayılmaz; tablo biter, sonraki düz yazı yine taranır', () => {
    const tablo = '| No | Karar | Önerim |\n|---|---|---|\n| 1 | A | — |\n| 2 | B |  |\n\nBu pencerede evet demen yeterli.\n'
    const m = kanca.maddeleriCikar(tablo)
    expect(m).toHaveLength(1)
    expect(m[0]?.metin).toContain('demen yeterli')
  })

  it('ayraç satırı (|---|) olmayan düz metin "Önerim" başlığıyla tablo sayılmaz', () => {
    expect(kanca.maddeleriCikar('| No | Önerim |\n| 1 | Evet |\n| 2 | Evet |\n| 3 | Evet |\n')).toHaveLength(0)
  })

  it('tablo satırı bitmiş işi ya da compact ritüelini anlatıyorsa istek sayılmaz', () => {
    const tablo = '| No | Karar | Önerim |\n|---|---|---|\n| 1 | Kopyalama | Evet verildi, uygulandı |\n| 2 | Şimdi compact | Evet |\n| 3 | Kokpit | Evet |\n'
    const m = kanca.maddeleriCikar(tablo)
    expect(m).toHaveLength(1)
    expect(m[0]?.metin).toContain('Kokpit')
  })

  it('Önerim sütunu olmayan tablo taranmaz', () => {
    expect(kanca.maddeleriCikar('| No | İş | Durum |\n|---|---|---|\n| ARC-1 | A | Onayında |\n')).toHaveLength(0)
  })

  it('Türkçe harfle biten bitmiş-iş fiilleri (alındı, kapandı, yapıldı, tamamlandı) de istek DEĞİL: \\b bu harflerde sınır saymaz', () => {
    for (const f of ['onayın alındı', 'kapandı', 'yapıldı', 'tamamlandı', 'uygulandı'])
      expect(kanca.maddeleriCikar('**284.** Önerim evet, ' + f + '.'), f).toHaveLength(0)
  })

  it('tırnak, «» ya da ters tırnak içindeki örnek ifade istek sayılmaz (kapıyı anlatan satır)', () => {
    expect(kanca.maddeleriCikar('Kapı «demen yeterli» ifadesini artık tanıyor.')).toHaveLength(0)
    expect(kanca.maddeleriCikar('Kapı "demen yeterli" ve `senin onayını bekliyor` biçimlerini tanıyor.')).toHaveLength(0)
    expect(kanca.maddeleriCikar('Bu pencerede evet demen yeterli.')).toHaveLength(1)
  })

  it('TSR/DIL/MRK/MVZ/STS kartları da tanınır (TASARIM kartı «bilinmeyen kart» diye bloklanmaz)', () => {
    for (const k of ['TSR-6', 'DIL-3', 'MRK-1', 'MVZ-2', 'STS-4', 'MHS-1']) {
      const r = kanca.degerlendir('Senden istenen: kararı ver (kart ' + k + ').', hepsiGecerli)
      expect(r.durum, k).toBe('temiz')
      expect(r.kartlar, k).toEqual([k])
    }
  })

  it('"Kartsız: <sebep>" atlatması yeni biçimlerde de çalışır', () => {
    const k = kanca.degerlendir('**285.** Başlasın mı? Önerim evet.\nKartsız: tek seferlik sözlü soru, takip gerekmiyor\n', hicbiriGecerli)
    expect(k.durum).toBe('atlatildi')
  })
})

describe('INV-KARTSIZ-KAPI-10 (ARC-95): RECEP YETKİSİ satırı — ikinci denetim', () => {
  const mesaj = (kart: string) => `Özet.\n\n**Senden beklenenler.**\n\n- Bunu onayla (kart ${kart})\n`
  const tamam: Yetki = { durum: 'tamam', gerekce: 'canlı yazım' }
  const dogrulayici = (yetkiler: Record<string, Yetki>, ek: { yetkiOlculemedi?: string } = {}) => (k: string[]) => ({
    gecerli: new Set(k),
    yetkiler: new Map(Object.entries(yetkiler)),
    ...ek,
  })

  it('yetkiDegerlendir: altı izinli gerekçe geçer (büyük/küçük harf, Türkçe karakter ve ek ayrıntı fark etmez)', () => {
    for (const g of [
      'canlı yazım',
      'CANLI YAZIM — fiyat satırları',
      'Migration birleştirme (PR 1234)',
      'gerçek para',
      'geri alınamaz silme',
      'yeni görünüm kararı',
      'Yeni iddia kararı: sertifika',
      'yeni görünüm/iddia/yapı kararı',
      'hesap/ayar dosyası',
      'Hesap dosyası',
      'ayar dosyası — settings.json',
    ]) {
      expect(kanca.yetkiDegerlendir('YAP: x.\nRECEP YETKİSİ: ' + g).durum, g).toBe('tamam')
    }
  })

  it('yetkiDegerlendir: satır yok → yok; liste dışı gerekçe → liste-disi; boş gerekçe satır sayılmaz', () => {
    expect(kanca.yetkiDegerlendir('YAP: Bak.').durum).toBe('yok')
    expect(kanca.yetkiDegerlendir('').durum).toBe('yok')
    expect(kanca.yetkiDegerlendir('RECEP YETKİSİ:').durum).toBe('yok')
    const d = kanca.yetkiDegerlendir('RECEP YETKİSİ: bence gerekli')
    expect(d.durum).toBe('liste-disi')
    expect(d.gerekce).toBe('bence gerekli')
    // Liste kelimesi yalnız ortada geçiyorsa gerekçe değildir (başlangıç kalıbı aranır).
    expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: sanırım canlı yazım gibi').durum).toBe('liste-disi')
    // Satır başında değilse (açıklama içi alıntı) sayılmaz.
    expect(kanca.yetkiDegerlendir('Kural: "RECEP YETKİSİ: canlı yazım" yazılır.').durum).toBe('yok')
  })

  it('yetkiDegerlendir: birden çok satırda biri geçerliyse tamam', () => {
    expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: bence\nRECEP YETKİSİ: gerçek para').durum).toBe('tamam')
  })

  it('⭐OPS 10-12 (a): satır başı çapası biçim işaretlerini tanır — kalın, madde, alıntı, kalın+madde', () => {
    const biciimler = [
      '**RECEP YETKİSİ:** canlı yazım',
      '**RECEP YETKİSİ**: canlı yazım',
      '- RECEP YETKİSİ: canlı yazım',
      '> RECEP YETKİSİ: canlı yazım',
      '- **RECEP YETKİSİ:** canlı yazım',
      '* RECEP YETKİSİ: canlı yazım',
      '__RECEP YETKİSİ:__ canlı yazım',
      '  \t> - RECEP YETKİSİ:   canlı yazım',
    ]
    for (const satir of biciimler) {
      const d = kanca.yetkiDegerlendir('YAP: x.\n' + satir)
      expect(d.durum, 'tanınmadı: ' + satir).toBe('tamam')
    }
    // Liste dışı gerekçe biçim işaretiyle de liste dışı kalır; metin içi alıntı hâlâ sayılmaz.
    expect(kanca.yetkiDegerlendir('- **RECEP YETKİSİ:** bence gerekli').durum).toBe('liste-disi')
    expect(kanca.yetkiDegerlendir('Not: **RECEP YETKİSİ:** canlı yazım diye yazılır').durum).toBe('yok')
  })

  it('ARC-142: yedinci sınıf "dış kişiye Recep adına yazışma" geçer (OPS-155 AVenS belge isteği); "Recep adına" olmayan ilgisiz ifade liste dışı kalır', () => {
    const gecenler = [
      'dış kişiye Recep adına yazışma',
      'tedarikçiye/dış kişiye Recep adına yazışma',
      'Tedarikçiye Recep adına yazışma — AVenS belge isteği',
      'üreticiye Recep adına belge isteği',
      'kuruma Recep adına e-posta',
      'DIŞ KİŞİYE RECEP ADINA MESAJ',
    ]
    for (const g of gecenler) {
      expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: ' + g).durum, 'tanınmadı: ' + g).toBe('tamam')
    }
    for (const g of ['tedarikçi hakkında soru', 'dış kişiye yazışma', 'Recep adına karar', 'tedarikçiyi ara', 'firma bilgisi okundu']) {
      expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: ' + g).durum, 'yanlış geçti: ' + g).toBe('liste-disi')
    }
    // Hata mesajı yedinci sınıfı da sayar (kullanıcı hangi gerekçeler izinli görebilsin).
    const m = kanca.degerlendir(mesaj('OPS-73'), dogrulayici({ 'OPS-73': { durum: 'liste-disi', gerekce: 'bence gerekli' } }))
    expect(m.sorunlar[0]).toContain('dış kişiye Recep adına yazışma')
  })

  it('⭐OPS 10-12 (b): eşanlamlılar — "canlı veritabanı yazımı/…na yazım", "migration\'lı PR birleştirme", "migration içeren dalın merge\'ü"', () => {
    const esanlamlilar = [
      'canlı veritabanı yazımı',
      'Canlı veritabanına yazım — ayrıntı',
      'canlı veritabanına yazma',
      "migration'lı PR birleştirme",
      'Migration’lı PR birleştirme (master’a birleşince prod’a uygulanır)',
      'migration içeren dalın merge’ü',
      "migration içeren PR birleştirme",
    ]
    for (const g of esanlamlilar) {
      expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: ' + g).durum, 'tanınmadı: ' + g).toBe('tamam')
    }
    // Çok genişlememeli: ilgisiz "canlı" ya da "migration" ifadeleri liste dışı kalır.
    for (const g of ['canlı site görünümü', 'migration dosyası okundu', 'canlı veri hakkında soru']) {
      expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: ' + g).durum, 'yanlış geçti: ' + g).toBe('liste-disi')
    }
  })

  it('satırı olmayan Recep kartı → blok, mesajda "yetkisi zaten verilmiş" ve izinli liste', () => {
    const k = kanca.degerlendir(mesaj('OPS-72'), dogrulayici({ 'OPS-72': { durum: 'yok', gerekce: '' } }))
    expect(k.durum).toBe('blok')
    expect(k.sorunlar).toHaveLength(1)
    expect(k.sorunlar[0]).toContain('RECEP YETKİSİ')
    expect(k.sorunlar[0]).toContain('zaten verilmiş')
    expect(k.sorunlar[0]).toContain('canlı yazım')
  })

  it('liste dışı gerekçe → blok; geçerli gerekçe → temiz', () => {
    const disi = kanca.degerlendir(mesaj('OPS-73'), dogrulayici({ 'OPS-73': { durum: 'liste-disi', gerekce: 'bence gerekli' } }))
    expect(disi.durum).toBe('blok')
    expect(disi.sorunlar[0]).toContain('listede yok')
    expect(disi.sorunlar[0]).toContain('bence gerekli')
    expect(kanca.degerlendir(mesaj('OPS-61'), dogrulayici({ 'OPS-61': tamam })).durum).toBe('temiz')
  })

  it('Recep\'e bağlı OLMAYAN kart ikinci denetimden etkilenmez (yalnız birinci denetimin mesajı)', () => {
    const k = kanca.degerlendir(mesaj('OPS-71'), () => ({ gecerli: new Set<string>(), yetkiler: new Map() }))
    expect(k.durum).toBe('blok')
    expect(k.sorunlar).toHaveLength(1)
    expect(k.sorunlar[0]).not.toContain('RECEP YETKİSİ')
  })

  it('ayrıntısı okunamayan kart: blok DEĞİL, olculemedi (fail-open ama sessiz değil)', () => {
    const k = kanca.degerlendir(mesaj('OPS-61'), dogrulayici({}, { yetkiOlculemedi: 'ayrıntı okuması çalışmadı (çıkış 1)' }))
    expect(k.durum).toBe('olculemedi')
    expect(k.olculemedi).toContain('RECEP YETKİSİ denetimi ölçülemedi')
  })

  it('eski doğrulayıcı (yetkiler yok) ikinci denetimi atlar: geriye uyum', () => {
    expect(kanca.degerlendir(mesaj('OPS-72'), hepsiGecerli).durum).toBe('temiz')
  })

  it('"Kartsız: <sebep>" atlatması önceki gibi çalışır (sebep kayda düşer)', () => {
    const k = kanca.degerlendir(mesaj('OPS-72') + '\nKartsız: bilgi notu, istek değil', dogrulayici({ 'OPS-72': { durum: 'yok', gerekce: '' } }))
    expect(k.durum).toBe('atlatildi')
  })
})

describe('INV-KARTSIZ-KAPI-11 (ARC-95): süreç — gerçek Kanban betiği çağrısı (--detay) ve çıkış kodları', () => {
  const istek = (kart: string) => [insan('devam'), asistan(`Özet.\n\n**Senden beklenenler.**\n\n- Bunu onayla (kart ${kart})\n`)]

  it('açıklamasında geçerli RECEP YETKİSİ olan kart → exit 0', () => {
    expect(calistir(istek('OPS-61')).kod).toBe(0)
  })

  it('RECEP YETKİSİ satırı olmayan Recep kartı → exit 2, mesajda düzeltme yolu', () => {
    const r = calistir(istek('OPS-72'))
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('RECEP YETKİSİ')
    expect(r.stderr).toContain('zaten verilmiş')
  })

  it('gerekçesi liste dışı kart → exit 2', () => {
    const r = calistir(istek('OPS-73'))
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('listede yok')
  })

  it('karar-bekliyor etiketli kart ve atananı doğrudan "Recep" olan kart da aynı kuraldan geçer (geçerli gerekçeyle exit 0)', () => {
    expect(calistir(istek('OPS-74')).kod).toBe(0)
    expect(calistir(istek('OPS-75')).kod).toBe(0)
  })

  it('Recep\'e bağlı olmayan kart (OPS-71) → birinci denetimin mesajıyla exit 2, YETKİ mesajı yok', () => {
    const r = calistir(istek('OPS-71'))
    expect(r.kod).toBe(2)
    // ARC-347: genel koşul her engelde yazılır; olmaması gereken YETKİ SORUNU paragrafıdır.
    expect(r.stderr).not.toContain('RECEP YETKİSİ sorunu')
    expect(r.stderr).not.toContain('zaten verilmiş')
  })

  it('--detay okuması çökerse tur GEÇER ve durum dosyası uyarır (kapı ölçemedi)', () => {
    const r = calistir(istek('OPS-72'), { kanban: 'detaysiz' })
    expect(r.kod).toBe(0)
    expect(r.stderr).toContain('RECEP YETKİSİ denetimi ölçülemedi')
    const durum = JSON.parse(fs.readFileSync(path.join(durumDizini, 'kartsiz-kapi.json'), 'utf8')) as { seviye: string; ozet: string }
    expect(durum.seviye).toBe('uyari')
    expect(durum.ozet).toContain('ölçemedi')
  })
})

// ARC-265 (7 Kasım): kırmızıda cevabı YENİDEN YAZDIRMA — yalnız tek kısa ek satır ("(kart X)" / "Kartsız: sebep") istenir.
// Her kol birkaç gerçek süreç başlatır (kanca + sahte Kanban); tam pakette ölçülen yükte tek kol 49 sn sürdü → bu blokta süre ayrıdır (genel sınır yükseltilmedi).
describe('INV-KARTSIZ-KAPI-12 (ARC-265): kırmızıda ek satır akışı', { timeout: 120_000 }, () => {
  const kirmizi = [insan('x'), asistan('Tamam.\n\n**Senden beklenenler**\n\n- Design penceresine bak\n')]
  const sonraki = (oturum: string, metin: string) => calistir([insan('x'), asistan(metin)], { oturum })
  const yeniOturum = () => 'ek-oturum-' + process.pid + '-' + ++sayac
  /** Kırmızı turu çalıştırır ve bekleyen kaydı oluşan yeni oturum kimliğini döner. */
  const kirmiziOturum = () => {
    const o = yeniOturum()
    expect(calistir(kirmizi, { oturum: o }).kod).toBe(2)
    return o
  }

  it('(a) kırmızı mesaj tam yeniden yazım İSTEMEZ; yalnız tek kısa ek satır ister', () => {
    const r = calistir(kirmizi, { oturum: yeniOturum() })
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('YENİDEN YAZMA')
    expect(r.stderr).toContain('TEK KISA SATIR')
  })

  it('(b) ek satır geçerli kart taşıyorsa kapanır (exit 0, durum iyi, bekleyen silinir)', () => {
    const o = kirmiziOturum()
    expect(sonraki(o, '(kart OPS-61)').kod).toBe(0)
    const d = JSON.parse(fs.readFileSync(path.join(durumDizini, 'kartsiz-kapi.json'), 'utf8')) as { seviye: string }
    expect(d.seviye).toBe('iyi')
    expect(fs.readdirSync(dizin).some((a) => a.startsWith('kartsiz-kapi-bekleyen-' + o))).toBe(false)
    expect(sonraki(o, 'Tamam.').kod).toBe(0) // kapandıktan sonra sıradan kısa cevap bloklanmaz
  })

  it('(b) "Kartsız: <sebep>" ek satırı kapatır ve sebep kayda düşer', () => {
    const o = kirmiziOturum()
    expect(sonraki(o, 'Kartsız: ARC-265 testi, kalıcı iş değil').kod).toBe(0)
    expect(fs.readFileSync(path.join(durumDizini, 'kartsiz-atlatma.log'), 'utf8')).toContain('ARC-265 testi')
  })

  it('(c) ek satır yoksa kırmızı KALIR', () => {
    const r = sonraki(kirmiziOturum(), 'Tamam, yaptım.')
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('ek satır yok')
  })

  it("(c) geçersiz kart kırmızı bırakır: kapalı kart ve Recep'e bağlı olmayan kart", () => {
    expect(sonraki(kirmiziOturum(), '(kart OPS-70)').kod).toBe(2)
    expect(sonraki(kirmiziOturum(), '(kart OPS-71)').kod).toBe(2)
  })

  it('(c) kapı gevşemez: RECEP YETKİSİ satırı olmayan kart ek satırla da geçmez (OPS-72)', () => {
    const r = sonraki(kirmiziOturum(), '(kart OPS-72)')
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('RECEP YETKİSİ')
  })

  it('serbest metindeki "yok" sözü kart doğrulamasını atlatamaz', () => {
    expect(sonraki(kirmiziOturum(), 'OPS-70 için bir şey yok').kod).toBe(2)
  })

  it('sınırlı tur: ek satır 3 denemede doğrulanamazsa tur geçer ama sessiz değil (döngü koruması)', () => {
    const o = kirmiziOturum()
    expect(sonraki(o, 'olmadı 1').kod).toBe(2)
    expect(sonraki(o, 'olmadı 2').kod).toBe(2)
    const son = sonraki(o, 'olmadı 3')
    expect(son.kod).toBe(0)
    expect(son.stderr).toContain('denemede dogrulanamadi')
  })

  it('uzun yeni mesaj ek satır sayılmaz: bekleyen silinir, normal denetimden geçer', () => {
    const o = kirmiziOturum()
    expect(sonraki(o, 'Bitti, ayrıntı: ' + 'x'.repeat(600)).kod).toBe(0)
    expect(sonraki(o, 'Tamam.').kod).toBe(0)
  })

  // ---- ARC-265 denetçi bulguları (PR #2333) ----
  it('bulgu 2: kırmızıdan sonra YENİ insan mesajı gelirse bekleyen düşer; ilgisiz kısa cevap bloklanmaz', () => {
    const o = kirmiziOturum()
    const r = calistir([insan('baska bir soru'), asistan('Evet, 3 dosya.')], { oturum: o })
    expect(r.kod).toBe(0)
    expect(fs.readdirSync(dizin).some((a) => a.startsWith('kartsiz-kapi-bekleyen-' + o))).toBe(false)
  })

  it('bulgu 1b: ek satırla birlikte yazılan YENİ kartsız istek geçmez (ek tur de normal denetimden geçer)', () => {
    const r = sonraki(kirmiziOturum(), 'Senden beklenen:\n- Y bak\nOPS-61 de açıktır')
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('kartsız madde')
  })

  it('bulgu 1c: ek turda kartsız istek içeren SendMessage "(kart OPS-61)" ile saklanamaz', () => {
    const o = kirmiziOturum()
    const r = calistir([insan('x'), mesajGonder('**Senden istenen**\n- Z yap\n'), asistan('(kart OPS-61)')], { oturum: o })
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('başka pencereye giden mesaj')
  })

  // Denetçi turu 2: gerçek devam turunda Claude Code stop_hook_active=true gönderir; önceki testler bayrağı vermediği için bunu görmüyordu.
  it('turu 2 · C: GERÇEK devam turunda (stop_hook_active=true) ek satırla gelen yeni kartsız istek yine bloklanır', () => {
    const o = kirmiziOturum()
    const r = calistir([insan('x'), asistan('Senden beklenen:\n- Y bak\nOPS-61 de açıktır')], { oturum: o, durdurAktif: true })
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('kartsız madde')
  })

  it('turu 2 · D: stop_hook_active=true iken ek turdaki kartsız SendMessage "(kart OPS-61)" ile saklanamaz', () => {
    const o = kirmiziOturum()
    const r = calistir([insan('x'), mesajGonder('**Senden istenen**\n- Z yap\n'), asistan('(kart OPS-61)')], { oturum: o, durdurAktif: true })
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('başka pencereye giden mesaj')
  })

  it('turu 2: ek turda yeni kartsız istek sınırsız döngü yaratmaz (EK_SATIR_DENEME sonra geçer, kalıcı log)', () => {
    const o = kirmiziOturum()
    const kotu = 'Senden beklenen:\n- Y bak\nOPS-61 de açıktır'
    const gec: number[] = []
    for (let i = 0; i < 5; i++) gec.push(calistir([insan('x'), asistan(kotu)], { oturum: o, durdurAktif: true }).kod ?? -1)
    expect(gec.slice(0, 2)).toEqual([2, 2])
    expect(gec).toContain(0)
    expect(fs.readFileSync(path.join(durumDizini, 'kartsiz-atlatma.log'), 'utf8')).toContain('ek turda yeni kartsiz istek')
  })

  it('bulgu 3: 3 denemede doğrulanamayan tur KALICI log satırı bırakır (durum dosyası ezilse de iz kalır)', () => {
    const o = kirmiziOturum()
    sonraki(o, 'olmadı 1')
    sonraki(o, 'olmadı 2')
    expect(sonraki(o, 'olmadı 3').kod).toBe(0)
    expect(fs.readFileSync(path.join(durumDizini, 'kartsiz-atlatma.log'), 'utf8')).toContain('EK-SATIR-DOGRULANAMADI')
  })

  it('bulgu 4: bekleyen kayıt yazılamazsa kırmızı yine verilir ve sebep GÖRÜNÜR (stderr + durum uyarı)', () => {
    const r = calistir(kirmizi, { oturum: yeniOturum(), bekleyenDizini: path.join(dizin, 'yok-dizin', 'alt') })
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('bekleyen kayit yazilamadi')
    const d = JSON.parse(fs.readFileSync(path.join(durumDizini, 'kartsiz-kapi.json'), 'utf8')) as { seviye: string; ozet: string }
    expect(d.seviye).toBe('uyari')
    expect(d.ozet).toContain('ek satır kaydı yazılamadı')
  })

  it('ekSatirKarar birimi: uzun / atlatma / kartsız / geçerli / geçersiz', () => {
    const k = kanca as unknown as { ekSatirKarar: (m: string, d: typeof hepsiGecerli) => { durum: string } }
    expect(k.ekSatirKarar('x'.repeat(501), hepsiGecerli).durum).toBe('uzun')
    expect(k.ekSatirKarar('Kartsız: kalıcı iş değil', hepsiGecerli).durum).toBe('atlatildi')
    expect(k.ekSatirKarar('olmadı', hepsiGecerli).durum).toBe('blok')
    expect(k.ekSatirKarar('(kart OPS-61)', hepsiGecerli).durum).toBe('temiz')
    expect(k.ekSatirKarar('(kart OPS-61)', hicbiriGecerli).durum).toBe('blok')
  })
})

/**
 * INV-KARTSIZ-KAPI-ARC247 · HRT-100: departman penceresi Recep'e karar sorusu yazmaz, OPS'a iletir.
 * Departmanın son mesajındaki her istek KIRMIZI; tek geçerli biçim "OPS'a iletildi (kart X)" ve kart açık olmalı.
 * OPS penceresinde ve rolü okunamayan pencerede eski davranış aynen sürer. (c) sekizinci RECEP YETKİSİ sınıfı.
 */
describe('INV-KARTSIZ-KAPI-ARC247: departman penceresi soruyu OPS\'a iletir', () => {
  type Dogrula = (k: string[]) => { olculemedi: string } | { gecerli: Set<string>; acik?: Set<string> }
  const k247 = kanca as unknown as {
    degerlendir: (m: string, d: Dogrula, s?: { departman?: boolean; mesajlar?: string[]; iletim?: boolean }) => Karar
    ekSatirKarar: (m: string, d: Dogrula, s?: { departman?: boolean; mesajlar?: string[] }) => { durum: string }
    departmanMi: (g: object) => boolean
  }
  // OPS-61 açık ve Recep'e bağlı, OPS-71 açık ama Recep'e bağlı değil, OPS-70 kapalı.
  const dogrula: Dogrula = (k) => ({ gecerli: new Set(k.filter((x) => x === 'OPS-61')), acik: new Set(k.filter((x) => x !== 'OPS-70')) })
  const recepIstegi = 'Senden istenen:\n- PR birleştirmeyi onayla (kart OPS-61)\n'
  const iletildi = (kart: string) => "Senden istenen:\n- OPS'a iletildi (kart " + kart + ')\n'

  it('departmanda Recep\'e yazılan istek, kartı geçerli olsa da KIRMIZI', () => {
    const k = k247.degerlendir(recepIstegi, dogrula, { departman: true })
    expect(k.durum).toBe('blok')
    expect(k.sorunlar[0]).toContain("departman penceresi Recep'e karar sorusu yazmaz")
  })

  it('aynı mesaj OPS penceresinde (varsayılan) eskisi gibi geçer', () => {
    expect(k247.degerlendir(recepIstegi, dogrula).durum).toBe('temiz')
  })

  it('"OPS\'a iletildi (kart X)" açık kartla geçer; Recep\'e bağlı olması gerekmez', () => {
    expect(k247.degerlendir(iletildi('OPS-71'), dogrula, { departman: true }).durum).toBe('temiz')
  })

  it('denetçi F1: söz başta değilse ya da madde Recep\'ten bir şey istiyorsa KIRMIZI (rastgele açık kartla geçmez)', () => {
    const girdiler = [
      "Senden istenen:\n- Recep, 2220 numaralı migration PR'ını birleştir; OPS'a iletildi (kart OPS-71)\n",
      "Senden istenen:\n- OPS'a iletildi mi bilmiyorum, senin onayın gerekiyor (kart OPS-71)\n",
      "Evet de: migration birleştirilsin mi? OPS'a iletildi (kart OPS-71)\n",
      "| No | İş | Durum | Önerim |\n|---|---|---|---|\n| OPS-71 | birleştirme | Onayında | evet, OPS'a iletildi |\n",
      "Senden istenen:\n- OPS'a iletildi (kart OPS-71), onaylarsan birleştiririm\n",
      // G3: istek kelimesi TAŞIMAYAN, yalnız çıpanın yakaladığı girdi (çıpa sökülürse bu satır geçer).
      "Senden istenen:\n- PR 2220'yi birleştir; OPS'a iletildi (kart OPS-71)\n",
    ]
    for (const g of girdiler) expect(k247.degerlendir(g, dogrula, { departman: true }).durum, g).toBe('blok')
  })

  it('denetçi G2: çıpalı bildirimin kuyruğu izin listesinde; emir kipli kuyruk kırmızı, iki sabit ek geçer', () => {
    const m = ['soru (kart OPS-71)']
    for (const g of [
      "Senden istenen:\n- OPS'a iletildi (kart OPS-71); PR 2220'yi birleştir\n",
      "Senden istenen:\n- OPS'a iletildi (kart OPS-71). Migration PR 2220 birleştirilmeli.\n",
      // Tur 3: tırnak içi kuyruk muaf değil.
      'Senden istenen:\n- OPS\'a iletildi (kart OPS-71) "Recep, 2220\'yi birleştir"\n',
    ])
      expect(k247.degerlendir(g, dogrula, { departman: true, mesajlar: m }).durum, g).toBe('blok')
    for (const g of ["Senden istenen:\n- OPS'a iletildi (kart OPS-71), cevap bekleniyor\n", "Senden istenen:\n- **OPS'a iletildi** (kart OPS-71) — karar OPS'ta\n"])
      expect(k247.degerlendir(g, dogrula, { departman: true, mesajlar: m }).durum, g).toBe('temiz')
  })

  it('denetçi F2: kanca SendMessage listesini verince kart numarası o turda OPS\'a giden mesajda geçmeli', () => {
    expect(k247.degerlendir(iletildi('OPS-71'), dogrula, { departman: true, mesajlar: [] }).durum).toBe('blok')
    expect(k247.degerlendir(iletildi('OPS-71'), dogrula, { departman: true, mesajlar: ['başka iş (kart OPS-61)'] }).durum).toBe('blok')
    expect(k247.degerlendir(iletildi('OPS-71'), dogrula, { departman: true, mesajlar: ['soru, önerim evet (kart OPS-71)'] }).durum).toBe('temiz')
  })

  it('iletildi maddesi kartsızsa, kart kapalıysa ya da iletildi sözü tırnak içindeyse KIRMIZI', () => {
    expect(k247.degerlendir("Senden istenen:\n- OPS'a iletildi, cevap bekleniyor\n", dogrula, { departman: true }).durum).toBe('blok')
    expect(k247.degerlendir(iletildi('OPS-70'), dogrula, { departman: true }).durum).toBe('blok')
    expect(k247.degerlendir("Senden istenen:\n- \"OPS'a iletildi\" deme, onayla (kart OPS-61)\n", dogrula, { departman: true }).durum).toBe('blok')
  })

  it('açıklık okunamazsa (eski doğrulayıcı) ölçülemedi; kartsız madde yine kırmızı', () => {
    expect(k247.degerlendir(iletildi('OPS-71'), hepsiGecerli, { departman: true }).durum).toBe('olculemedi')
    expect(k247.degerlendir(iletildi('OPS-71'), okunamaz, { departman: true }).durum).toBe('olculemedi')
  })

  it('ek satır: departmanda düz "(kart X)" kırmızı, "OPS\'a iletildi (kart X)" geçer; tırnaklı kopya da geçer (F5)', () => {
    expect(k247.ekSatirKarar('(kart OPS-61)', dogrula, { departman: true }).durum).toBe('blok')
    expect(k247.ekSatirKarar("OPS'a iletildi (kart OPS-71)", dogrula, { departman: true }).durum).toBe('temiz')
    expect(k247.ekSatirKarar('"OPS\'a iletildi (kart OPS-71)"', dogrula, { departman: true }).durum).toBe('temiz')
    expect(k247.ekSatirKarar('(kart OPS-61)', dogrula).durum).toBe('temiz')
  })

  it('departmanMi: OPS dışı pencere rolü departman; OPS, alt ajan ve rolsüz pencere değil', () => {
    const eski = process.env.VENTHUB_PENCERE_AGENT
    try {
      delete process.env.VENTHUB_PENCERE_AGENT
      expect(k247.departmanMi({ agent_type: 'arac-pencere' })).toBe(true)
      expect(k247.departmanMi({ agent_type: 'ops-pencere' })).toBe(false)
      expect(k247.departmanMi({ agent_type: 'arac-pencere', agent_id: 'alt-1' })).toBe(false)
      expect(k247.departmanMi({})).toBe(false)
    } finally {
      if (eski === undefined) delete process.env.VENTHUB_PENCERE_AGENT
      else process.env.VENTHUB_PENCERE_AGENT = eski
    }
  })

  it('sekizinci RECEP YETKİSİ sınıfı bu PR\'da YOK (ARC-328: sekizinci sınıf Recep yolundan geçer); liste yedi kalır', () => {
    expect(kanca.yetkiDegerlendir('RECEP YETKİSİ: izin kapısı reddi (Recep sözü)').durum).toBe('liste-disi')
  })

  it('süreç: departmanda Recep isteği exit 2 ve OPS yolunu söyler; iletildi + SendMessage exit 0; OPS penceresinde eski davranış', () => {
    const kirmizi = calistir([insan('x'), asistan(recepIstegi)], { ajan: 'arac-pencere' })
    expect(kirmizi.kod).toBe(2)
    expect(kirmizi.stderr).toContain("departman penceresi Recep'e karar sorusu yazmaz")
    expect(kirmizi.stderr).toContain("OPS'a iletildi (kart")
    const soru = mesajGonder('ARC sorusu: birleştirme onayı, önerim evet (kart OPS-71)')
    expect(calistir([insan('x'), soru, asistan(iletildi('OPS-71'))], { ajan: 'arac-pencere' }).kod).toBe(0)
    // F2: SendMessage gitmeden "iletildi" öz-beyanı geçmez.
    expect(calistir([insan('x'), asistan(iletildi('OPS-71'))], { ajan: 'arac-pencere' }).kod).toBe(2)
    expect(calistir([insan('x'), mesajGonder('soru (kart OPS-70)'), asistan(iletildi('OPS-70'))], { ajan: 'arac-pencere' }).kod).toBe(2)
    expect(calistir([insan('x'), asistan(recepIstegi)], { ajan: 'ops-pencere' }).kod).toBe(0)
  })

  it('denetçi F6: departmanın OPS\'a giden SendMessage\'ı kendi açık kartıyla geçer (Recep\'e bağlılık aranmaz); kartsız madde kırmızı', () => {
    expect(calistir([insan('x'), mesajGonder('Senden istenen:\n- onay ver (kart OPS-71)\n'), asistan('Tamam.')], { ajan: 'arac-pencere' }).kod).toBe(0)
    expect(calistir([insan('x'), mesajGonder('Senden istenen:\n- onay ver\n'), asistan('Tamam.')], { ajan: 'arac-pencere' }).kod).toBe(2)
    // OPS penceresinde aynı mesaj eski kuralla kırmızı (OPS-71 Recep'e bağlı değil): OPS davranışı değişmedi.
    expect(calistir([insan('x'), mesajGonder('Senden istenen:\n- onay ver (kart OPS-71)\n'), asistan('Tamam.')], { ajan: 'ops-pencere' }).kod).toBe(2)
  })

  it('denetçi G1: OPS dışı alıcı ne iletim modu ne kanıt sayılır', () => {
    // Başka pencereye giden istek eski kuralla denetlenir (OPS-71 Recep'e bağlı değil → kırmızı).
    expect(calistir([insan('x'), mesajGonder('Senden istenen:\n- onay ver (kart OPS-71)\n', 'KATALOG'), asistan('Tamam.')], { ajan: 'arac-pencere' }).kod).toBe(2)
    // Soru OPS'a değil başka pencereye gittiyse "OPS'a iletildi" kanıtsızdır.
    expect(calistir([insan('x'), mesajGonder('soru (kart OPS-71)', 'KATALOG'), asistan(iletildi('OPS-71'))], { ajan: 'arac-pencere' }).kod).toBe(2)
    expect(calistir([insan('x'), mesajGonder('soru (kart OPS-71)', 'OPS'), asistan(iletildi('OPS-71'))], { ajan: 'arac-pencere' }).kod).toBe(0)
  })

  it('denetçi F4: ek satır süreç akışı departmanda — düz "(kart X)" kırmızı kalır, "OPS\'a iletildi (kart X)" + SendMessage kapatır', () => {
    const oturum = 'arc247-ek-' + process.pid + '-' + Date.now()
    const ilk = calistir([insan('x'), asistan(recepIstegi)], { ajan: 'arac-pencere', oturum })
    expect(ilk.kod).toBe(2)
    const duz = calistir([insan('x'), asistan(recepIstegi), asistan('(kart OPS-61)')], { ajan: 'arac-pencere', oturum, durdurAktif: true })
    expect(duz.kod).toBe(2)
    expect(duz.stderr).toContain('departman penceresi')
    // G4: SendMessage gitmeden "iletildi" ek satırı kırmızıyı kapatmaz.
    const kanitsiz = calistir([insan('x'), asistan(recepIstegi), asistan("OPS'a iletildi (kart OPS-71)")], { ajan: 'arac-pencere', oturum, durdurAktif: true })
    expect(kanitsiz.kod).toBe(2)
    // Olumlu kol AYRI oturumda (denetçi tur 3): aynı oturumda deneme sayacı 3'e varınca fail-open, olumlu kol sınanmazdı.
    const oturum2 = oturum + '-olumlu'
    expect(calistir([insan('x'), asistan(recepIstegi)], { ajan: 'arac-pencere', oturum: oturum2 }).kod).toBe(2)
    const soru = mesajGonder('soru, önerim evet (kart OPS-71)', 'OPS [d42fd9]')
    const kapanis = calistir([insan('x'), asistan(recepIstegi), soru, asistan("OPS'a iletildi (kart OPS-71)")], { ajan: 'arac-pencere', oturum: oturum2, durdurAktif: true })
    expect(kapanis.kod).toBe(0)
    expect(fs.existsSync(path.join(dizin, 'kartsiz-kapi-bekleyen-' + oturum2.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) + '.json'))).toBe(false)
  })

  it('⛔SABOTAJ: departman dalı sökülmüş kopya, departmandaki Recep isteğini GEÇİRİR (test bu kolu yakalar)', () => {
    const kok = fs.mkdtempSync(path.join(dizin, 'sabotaj-'))
    const hooks = path.join(kok, '.claude', 'hooks')
    const board = path.join(kok, 'scripts', 'board')
    fs.mkdirSync(hooks, { recursive: true })
    fs.mkdirSync(board, { recursive: true })
    const kaynak = fs.readFileSync(KANCA, 'utf8')
    const satir = 'if (departman) return departmanDegerlendir(maddeler, kartlariDogrula, { mesajlar, iletim })'
    expect(kaynak).toContain(satir)
    fs.writeFileSync(path.join(hooks, 'kartsiz-beklenti-kapisi.cjs'), kaynak.replace(satir, ''))
    fs.copyFileSync(path.resolve(path.dirname(KANCA), 'transkript-kuyrugu.cjs'), path.join(hooks, 'transkript-kuyrugu.cjs'))
    fs.copyFileSync(path.resolve(path.dirname(KANCA), '../../scripts/board/pencere-kimligi.cjs'), path.join(board, 'pencere-kimligi.cjs'))
    fs.copyFileSync(path.resolve(path.dirname(KANCA), '../../scripts/board/kart-no.cjs'), path.join(board, 'kart-no.cjs'))
    const sagKopya = path.join(hooks, 'sag.cjs')
    fs.writeFileSync(sagKopya, kaynak)
    // Sağlam kopya aynı ağaçta kırmızı verir: kopyalama düzeni doğru, fark yalnız sökülen satırdan.
    expect(calistir([insan('x'), asistan(recepIstegi)], { ajan: 'arac-pencere', kanca: sagKopya }).kod).toBe(2)
    const sabotajli = calistir([insan('x'), asistan(recepIstegi)], { ajan: 'arac-pencere', kanca: path.join(hooks, 'kartsiz-beklenti-kapisi.cjs') })
    expect(sabotajli.kod).toBe(0)
  })
})
