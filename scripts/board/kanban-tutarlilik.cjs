#!/usr/bin/env node
'use strict'
/**
 * KANBAN TUTARSIZLIK ONARIMI — ARC-125 (OPS emri 13 Ekim 2026, Recep isteği: "çözüm geliştir").
 *
 * NİÇİN VAR: kokpit "N tutarsız kart" sayıyor (ops-kokpit `tutarsizlariBul`, karar 282), düzeltme her seferinde elle
 * yapılıyordu. 13 Ekim'de 22 tutarsızlığın 19'u Done'da hafta etiketi eksik kartlardı, 2'si `karar-verildi` etiketli
 * Backlog kartıydı; kural yazılmadığı sürece yeniden birikir.
 *
 * ⭐KURAL AYNASI: tespit, kokpitteki `tutarsizlariBul` ile AYNI dört tanımı kullanır (başlıkta departman kodu, bitmiş,
 * `hafta-NN`, `karar-verildi`). Kokpit sayacı ile bu betiğin sayısı ayrışırsa biri bayatlar; test iki tarafı da ölçer.
 *
 * NE ONARIR (SINIR — bunun dışında HİÇBİR şeye dokunmaz; kart içeriği, notlar, başka etiketler, Done'dan geri taşıma yok):
 *  1) `hafta-NN` etiketi olmayan BİTMİŞ kart → tamamlanma gününün ISO haftası eklenir (mevcut etiketler korunur).
 *  2) `karar-verildi` etiketli ve Backlog'da duran bitmemiş kart → To Do'ya taşınır (karar verildiyse iş sıradadır).
 *  3) ARC-402: biten kartta `recep-bekliyor`/`karar-bekliyor` etiketi (biten iş kimseyi beklemez) ve notunda Recep cevabı
 *     olan açık `recep-bekliyor` kartı → bu iki «bekliyor» etiketi düşer (başka etiket ve içerik korunur).
 * NE ONARMAZ, YALNIZ RAPORLAR (karar insan işidir): başlığında departman kodu olmayan kart (numarayı biz uyduramayız);
 *   ARC-402: açık kartta anılan PR kart açılışından sonra birleşmişse «kapat?» ve 3 gündür yazılmamış in_progress/recep-bekliyor kart.
 *
 * KULLANIM:
 *   node scripts/board/kanban-tutarlilik.cjs                 # tara + rapor (yazmaz)
 *   node scripts/board/kanban-tutarlilik.cjs --onar          # onar (yazar)
 *   node scripts/board/kanban-tutarlilik.cjs --onar --kart <taskId> [--pano <boardId>]   # tek kart (kanca bunu çağırır)
 *   --json: makine okur çıktı
 */

const path = require('node:path')

// Kokpit `DEPARTMAN_BASLIGI` ile aynı (mods/ops-kokpit/hooks/register.tsx).
const DEPARTMAN_BASLIGI = /^\s*[A-Za-zÇĞİÖŞÜçğıöşü][A-Za-zÇĞİÖŞÜçğıöşü0-9]{1,5}-\d{1,5}(?!\d)/

const KURAL = Object.freeze({
  bitenBekliyor: 'Biten kartta «bekliyor» etiketi duruyor',
  numarasiz: 'Başlığında departman kodu olmayan kart',
  haftasiz: 'Etiketi de bitiş tarihi de olmadığı için haftası belirsiz biten kart',
  kararAcik: "Karar verilmiş ama Backlog'da duran kart",
  // ARC-102 kapı 2: üçü de YALNIZ RAPOR (plan() onarmaz; karar insanda).
  kanitsizDone: 'Son 14 günde Done olmuş ama kanıt (kabul ölçütü) kaydı olmayan kart',
  kararErtelendi: 'Hem «karar-bekliyor» hem «ertelendi» etiketli kart',
  ertelendiVadesiz: '«ertelendi» etiketli ama vadesi (dueDate) olmayan kart',
  // ARC-402: ilk ikisi YALNIZ RAPOR; recepCevapli onarılır (etiket düşer).
  prBirlesmisAcik: 'Açık kartta anılan PR kart açıldıktan sonra birleşmiş: kapat?',
  bayatBekliyor: '3 gündür yazılmamış in_progress/recep-bekliyor kart',
  recepCevapli: '«recep-bekliyor» etiketli ama Recep cevabı notta (etiket düşer)',
})

const KANITSIZ_GUN = 14
const BAYAT_GUN = 3

/**
 * ARC-402 (11 Aralık kokpit denetimi: 89 kartın 55'i aslında yapılmıştı; OPS-524, PR 2734/2736 2 Aralık'ta birleşti, kart açık kaldı).
 * Karttaki (açıklama + notlar) PR numaraları: `PR #2734`, `PR 2734`, `PR 2734/2736`, `PR 2734` (NBSP), `pulls/2734`, `pull/2734`.
 * Çıplak `#2734` SAYILMAZ (sorun numarasıyla karışır). Saf.
 */
// Kaynak/bağlam atfı PR'ı kartın bitişini göstermez (kartın doğduğu denetçi PR'ı, önceki iş): bu başlıklı açıklama satırları atlanır;
// «KART KAPANMIYOR/kapanmıyor» diyen not (sahibi kasten açık tutuyor) sayılmaz. 12 Aralık ilk koşu: 105 uyarının çoğu bu gürültüydü.
const BAGLAM_SATIRI = /^\s*(?:KAYNAK(?:\/CETVEL)?|ÖNCEKİ ÇALIŞMA|KİM İSTEDİ|GEREKÇE|SORUN|YÖNTEM)\s*:/iu
const HARF = '(?<![\\p{L}\\d])'
// `PR` ayrı sözcük olmalı (PRD, Profil, Priz, print sayılmaz); araya en çok 8 boşluk/NBSP (ReDoS tavanı); numara 3-5 hane.
const PR_ARA = new RegExp(
  `${HARF}PR(?:'[\\p{L}]{1,4})?(?![\\p{L}\\d])[\\s\\u00a0]{0,8}[:(]?[\\s\\u00a0]{0,8}#?[\\s\\u00a0]{0,8}(\\d{3,5})((?:[\\s\\u00a0]{0,8}(?:[/,&]|ve)[\\s\\u00a0]{0,8}#?\\d{3,5}){0,8})`,
  'giu',
)
function prNumaralari(t) {
  const aciklama = typeof (t && t.description) === 'string' ? t.description.split(/\r?\n/).filter((s) => !BAGLAM_SATIRI.test(s)).join('\n') : ''
  const notlar = (Array.isArray(t && t.notes) ? t.notes.map((n) => n && n.content) : []).filter((x) => typeof x === 'string' && !/kapanm[ıi]yor/iu.test(x))
  const metin = [aciklama, ...notlar].join('\n')
  const bulunan = new Set()
  for (const m of metin.matchAll(PR_ARA)) {
    bulunan.add(Number(m[1]))
    for (const x of (m[2] || '').matchAll(/\d{3,5}/g)) bulunan.add(Number(x[0]))
  }
  for (const m of metin.matchAll(/\/pulls?\/(\d{3,5})/g)) bulunan.add(Number(m[1]))
  return [...bulunan]
}

// SORU kalıpları: bu notlar Recep'e soru ya da bekleme beyanıdır, ASLA cevap sayılmaz (soru işareti dahil).
const RECEP_SORULDU = /Recep'te\s*:|Recep'e\s+(?:sor|git)|Recep'in\s+(?:onay|karar|cevab)|Onayında|Önerim\s*:|karar\s+bekl|cevap\s+bekl|\?/iu
// Şartlı/olumsuz anlatım cevap değildir.
const RECEP_SARTLI = /(?:onaylarsa|isterse|olursa|verirse|ederse|henüz|onaylamadı|vermedi|bekliyor|bekleni|beklemede|yok|gelmedi|ulaşmadı|alınacak|sorulacak|sorulmadı|varsay|sanıl|taslak|geçersiz|verilmedi|yeniden\s+sor|bekle|edilirse|gelirse|değil|belli|görülmedi|edilmedi|\bama\b|ancak|fakat|şimdilik|sonra|demedi|denmedi|yeni\s+(?:karar|konu)|gerekiyor)/iu
// «Recep cevabı:» kalıbı yalnız arkasından OLUMLU/OLUMSUZ KARAR sözcüğü gelirse cevaptır (bekleme anlatımı değil).
const KARAR_SOZCUGU = /^\s*(?:evet|hayır|tamam|onay|ret|kabul|olur|uygun)(?![\p{L}\d])/iu
// JS `\b` yalnız ASCII sözcük sınırıdır: «onayladı» sonundaki `ı` ile bozulur; bu yüzden harf lookahead'i ve `u` bayrağı.
const RECEP_CEVAPLADI =
  /(?<![\p{L}\d])(?:Recep|REC-425)(?![\p{L}\d])[^.\n;,?]{0,60}?(?:cevap(?:ladı|ı| verdi)|onayladı|onay verdi|karar(?:ı)? verdi|evet dedi|hayır dedi|reddetti|kabul etti)(?![\p{L}\d])/iu

/**
 * Recep cevabı en son soruyu izliyor mu? YALNIZ temiz cevap notu sayılır: soru kalıbı/soru işareti/şartlı anlatım taşıyan not cevap SAYILMAZ
 * (denetçi B1: tek notta soru+cevap, soru cümlesinde «onayladı mı?», «onaylarsa» gerçek bekleyen kartın etiketini düşürüyordu).
 * Sıra createdAt'in Date.parse değerine göre (saat dilimi farkı), zaman yoksa dizi sırası. Saf.
 */
// Kısa not (uzun tartışma cevap sayılmaz); fiil kalıbı ya da «Recep cevabı/kararı/sözü: <karar sözcüğü>».
function cevapMi(metin) {
  if (metin.length > 300) return false
  if (RECEP_CEVAPLADI.test(metin)) return true
  const m = /(?<![\p{L}\d])Recep\s*(?:cevabı|kararı|sözü)\s*[:-]([\s\S]*)/iu.exec(metin)
  // Karar sözcüğünden sonra en çok 60 karakter (gerekçe/yer): uzun devam cümlesi şart/olumsuzluk taşıyabilir.
  return !!m && KARAR_SOZCUGU.test(m[1]) && m[1].length <= 80
}

function recepCevapladiMi(t) {
  const notlar = (Array.isArray(t.notes) ? t.notes : []).filter((n) => n && typeof n.content === 'string')
  const sirali = notlar
    .map((n, i) => ({ n, i, ts: Date.parse(n.createdAt) }))
    .sort((a, b) => (Number.isFinite(a.ts) && Number.isFinite(b.ts) && a.ts !== b.ts ? a.ts - b.ts : a.i - b.i))
    .map((x) => x.n)
  let soru = -1
  let cevap = -1
  sirali.forEach((n, i) => {
    if (RECEP_SORULDU.test(n.content)) soru = i
    else if (!RECEP_SARTLI.test(n.content) && cevapMi(n.content)) cevap = i
  })
  // soru >= 0: Recep'e hiç soru notlanmamış kartta cevap sayılmaz (etiket başka sebeple konmuş olabilir).
  return soru >= 0 && cevap > soru && cevap === sirali.length - 1
}

function sonYazma(t) {
  let en = Date.parse(t.updatedAt)
  if (!Number.isFinite(en)) en = 0
  for (const n of Array.isArray(t.notes) ? t.notes : []) {
    const x = Date.parse(n && n.createdAt)
    if (Number.isFinite(x) && x > en) en = x
  }
  return en
}

function etiketler(t) {
  return (Array.isArray(t.labels) ? t.labels : []).map((l) => String(typeof l === 'string' ? l : (l && l.name) || '').toLowerCase())
}

function bitmisMi(t) {
  return t.status === 'completed' || t.columnId === 'done'
}

const tarihVar = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s))

/** Kartın ihlal ettiği kurallar (kokpit `tutarsizlariBul` ile aynı tanım). Arşivli/başlıksız kart sayılmaz. */
function ihlaller(t, simdi = new Date(), baglam = {}) {
  if (!t || typeof t.title !== 'string' || t.status === 'archived') return []
  const e = etiketler(t)
  const bitmis = bitmisMi(t)
  const o = []
  if (bitmis && (e.includes('recep-bekliyor') || e.includes('karar-bekliyor'))) o.push('bitenBekliyor')
  if (!DEPARTMAN_BASLIGI.test(t.title)) o.push('numarasiz')
  // ARC-445: hafta etiketi şart DEĞİL; hafta bitiş tarihinden (completedAt, yoksa updatedAt) hesaplanır. Yalnız ikisi de okunamazsa ihlal.
  if (bitmis && !e.some((x) => /^hafta-\d+$/.test(x)) && !tarihVar(t.completedAt) && !tarihVar(t.updatedAt)) o.push('haftasiz')
  // ARC-141 (15 Ekim): yalnız SÜTUNA bakar. Eskiden `|| status === 'pending'` de sayılıyordu; To Do kartları da pending
  // olduğundan onarımdan sonra bile 9 kart tutarsız görünüyordu (To Do'daki karar-verildi kart zaten sıradadır).
  if (!bitmis && e.includes('karar-verildi') && t.columnId === 'backlog') o.push('kararAcik')
  // ARC-102 kapı 2 (12 Ekim: kopya kart update_task columnId=done ile Done'a girdi, sunucu engellemedi). Eski tarih sayılmaz (geçmiş).
  const bitis = typeof t.completedAt === 'string' ? Date.parse(t.completedAt) : NaN
  const kabulYok = !(Array.isArray(t.successCriteria) ? t.successCriteria : []).length
  if (bitmis && kabulYok && !e.includes('kanit-muaf') && Number.isFinite(bitis) && simdi.getTime() - bitis <= KANITSIZ_GUN * 86_400_000) o.push('kanitsizDone')
  if (!bitmis && e.includes('karar-bekliyor') && e.includes('ertelendi')) o.push('kararErtelendi')
  if (!bitmis && e.includes('ertelendi') && !t.dueDate) o.push('ertelendiVadesiz')
  // ARC-402 (a): PR birleşme zamanı kart açılışından SONRA ise (önceki işe bağlam atfı değil). prBirlesti: Map<PR no, merged_at ISO>.
  if (!bitmis && baglam.prBirlesti instanceof Map) {
    const acilis = Date.parse(t.createdAt)
    const var_ = prNumaralari(t).some((n) => {
      const m = Date.parse(baglam.prBirlesti.get(n))
      return Number.isFinite(m) && Number.isFinite(acilis) && m >= acilis
    })
    if (var_) o.push('prBirlesmisAcik')
  }
  // (b) Recep cevabı notta ama bekliyor etiketi duruyor.
  if (!bitmis && e.includes('recep-bekliyor') && recepCevapladiMi(t)) o.push('recepCevapli')
  // (c) 3 gün yazmasız in_progress / recep-bekliyor. Yazma = updatedAt ya da son not.
  if (!bitmis && (t.status === 'in_progress' || e.includes('recep-bekliyor'))) {
    const son = sonYazma(t)
    if (son > 0 && simdi.getTime() - son > BAYAT_GUN * 86_400_000) o.push('bayatBekliyor')
  }
  return o
}

/** ISO 8601 hafta numarası, YEREL saatle (kokpit hafta modu da yerel gün kullanır). */
function isoHafta(tarih) {
  const d = new Date(tarih.getFullYear(), tarih.getMonth(), tarih.getDate())
  const gun = (d.getDay() + 6) % 7 // Pzt=0 … Paz=6
  d.setDate(d.getDate() - gun + 3) // haftanın Perşembesi
  const ilkPersembe = new Date(d.getFullYear(), 0, 4)
  const ilkGun = (ilkPersembe.getDay() + 6) % 7
  ilkPersembe.setDate(ilkPersembe.getDate() - ilkGun + 3)
  return 1 + Math.round((d.getTime() - ilkPersembe.getTime()) / (7 * 24 * 3600 * 1000))
}

/** Tamamlanma gününden `hafta-NN` (completedAt, yoksa updatedAt, yoksa şimdi). */
function haftaEtiketi(t, simdi = new Date()) {
  for (const alan of [t.completedAt, t.updatedAt]) {
    const d = typeof alan === 'string' ? new Date(alan) : null
    if (d && !Number.isNaN(d.getTime())) return 'hafta-' + String(isoHafta(d)).padStart(2, '0')
  }
  return 'hafta-' + String(isoHafta(simdi)).padStart(2, '0')
}

/**
 * Bir kart için ONARIM PLANI (saf): { etiketEkle: string|null, todoyaTasi: boolean, yalnizRapor: string[] }.
 * `todoyaTasi` yalnız columnId === 'backlog' iken. Kural da (ARC-141) yalnız Backlog sütununa bakar: To Do'daki
 * karar-verildi kart zaten sıradadır, ihlal sayılmaz; onarımdan sonra aynı tarama 0 kararAcik bulur.
 */
function plan(t, simdi = new Date(), baglam = {}) {
  const ih = ihlaller(t, simdi, baglam)
  const p = { etiketEkle: null, etiketCikar: [], todoyaTasi: false, yalnizRapor: [] }
  for (const k of ih) {
    if (k === 'haftasiz') p.etiketEkle = haftaEtiketi(t, simdi)
    else if (k === 'kararAcik' && t.columnId === 'backlog') p.todoyaTasi = true
    // ARC-402: biten kart artık kimseyi beklemez; Recep cevabı notta olan kart da beklemez. Yalnız bu iki «bekliyor» etiketi düşer.
    else if (k === 'bitenBekliyor' || k === 'recepCevapli') p.etiketCikar.push('recep-bekliyor', 'karar-bekliyor')
    else p.yalnizRapor.push(k)
  }
  p.etiketCikar = [...new Set(p.etiketCikar)]
  return p
}

/**
 * Kartları tarar; `yaz` verilirse planı uygular. `yaz` enjekte edilir (test sahte yazıcıyla koşar).
 * @param {{kartlar: any[], yaz?: {etiketle: Function, tasi: Function}, simdi?: Date, kartKimligi?: string}} p
 * @returns {Promise<{taranan: number, tutarsiz: number, kurallar: Record<string, number>, onarilan: object[], hatalar: string[]}>}
 */
async function calistir({ kartlar, yaz, simdi = new Date(), kartKimligi, baglam = {} } = {}) {
  const sonuc = { taranan: 0, tutarsiz: 0, kurallar: {}, ihlalli: [], onarilan: [], hatalar: [] }
  for (const t of kartlar || []) {
    if (kartKimligi && t.id !== kartKimligi) continue
    sonuc.taranan++
    const ih = ihlaller(t, simdi, baglam)
    if (ih.length === 0) continue
    sonuc.tutarsiz++
    for (const k of ih) sonuc.kurallar[k] = (sonuc.kurallar[k] || 0) + 1
    sonuc.ihlalli.push({ id: t.id, kart: String(t.title).slice(0, 60), sutun: t.columnId, durum: t.status, kurallar: ih })
    if (!yaz) continue
    const p = plan(t, simdi, baglam)
    const ad = String(t.title).slice(0, 60)
    try {
      if (p.etiketEkle || p.etiketCikar.length) {
        const mevcut = Array.isArray(t.labels) ? t.labels.map((l) => (typeof l === 'string' ? l : l && l.name)).filter(Boolean) : []
        const yeni = [...new Set([...mevcut, ...(p.etiketEkle ? [p.etiketEkle] : [])])].filter((l) => !p.etiketCikar.includes(String(l).toLowerCase()))
        await yaz.etiketle(t, yeni)
        if (p.etiketEkle) sonuc.onarilan.push({ id: t.id, kart: ad, islem: 'etiket+' + p.etiketEkle })
        const dusen = p.etiketCikar.filter((l) => mevcut.some((m) => String(m).toLowerCase() === l))
        if (dusen.length) sonuc.onarilan.push({ id: t.id, kart: ad, islem: 'etiket-' + dusen.join(',') })
      }
      if (p.todoyaTasi) {
        await yaz.tasi(t, 'todo', "ARC-125 otomatik: karar-verildi etiketli kart Backlog'dan To Do'ya taşındı (karar verildiyse iş sıradadır).")
        sonuc.onarilan.push({ id: t.id, kart: ad, islem: 'backlog->todo' })
      }
    } catch (e) {
      sonuc.hatalar.push(`${ad}: ${(e && e.message) || e}`)
    }
  }
  return sonuc
}

// ───────────────────────── CLI (MCP istemcisi: kanban-toplu.cjs ile aynı sunucu) ─────────────────────────

function argumanlar(argv) {
  const a = { onar: false, kart: null, pano: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--onar') a.onar = true
    else if (argv[i] === '--kart') a.kart = argv[++i] || null
    else if (argv[i] === '--pano') a.pano = argv[++i] || null
    else if (argv[i] === '--json') a.json = true
  }
  return a
}

const PR_SORGU_TAVANI = 200
const PR_SORGU_SURESI_MS = 120_000

/** Açık kartlarda anılan PR'ların birleşme zamanı: Map<no, merged_at>. gh yoksa/başarısızsa o PR atlanır (fail-open). */
function prBirlesmeHaritasi(kartlar, calistirGh) {
  const sor =
    calistirGh ||
    ((no) => {
      const r = require('node:child_process').spawnSync('gh', ['api', `repos/peckop/venthub-hvac-esite/pulls/${no}`, '--jq', '.merged_at'], { encoding: 'utf8', timeout: 8000 })
      return r.status === 0 ? String(r.stdout).trim() : ''
    })
  const adaylar = new Set()
  for (const t of kartlar) if (!bitmisMi(t) && t.status !== 'archived') for (const n of prNumaralari(t)) adaylar.add(n)
  const harita = new Map()
  // Toplam süre tavanı (denetçi B4): sıralı gh çağrıları en kötü 200 x 8 sn = 27 dk sürmesin; süre dolunca kalan PR'lar sorulmaz.
  const bitis = Date.now() + PR_SORGU_SURESI_MS
  for (const n of [...adaylar].slice(0, PR_SORGU_TAVANI)) {
    if (Date.now() > bitis) break
    const m = sor(n)
    if (m && m !== 'null' && Number.isFinite(Date.parse(m))) harita.set(n, m)
  }
  return harita
}

async function cli(argv) {
  const a = argumanlar(argv)
  const { anaKok } = require(path.join(__dirname, '..', 'hijyen', 'ana-kok.cjs'))
  const { istemci, mcpHatasi } = require(path.join(__dirname, '..', 'hijyen', 'kanban-toplu.cjs'))
  const c = istemci(anaKok())
  const cagir = async (arac, args) => {
    const { mesaj } = await c.istek('tools/call', { name: arac, arguments: args })
    const h = mcpHatasi(mesaj, args.action)
    if (h) throw h
    const veri = JSON.parse(mesaj.result.content[0].text)
    if (veri && veri.ok === false) throw new Error(`${args.action}: ${JSON.stringify(veri.error).slice(0, 160)}`)
    return veri
  }
  try {
    await c.istek('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kanban-tutarlilik', version: '1' } })
    c.bildir('notifications/initialized', {})
    const panolar = a.pano ? [{ id: a.pano }] : (await cagir('kanban_read', { action: 'list_boards' })).boards
    const kartlar = []
    if (a.kart) {
      // Tek kart (kanca her tetikte bunu çağırır): pano tüm kartlarıyla OKUNMAZ (16 pano / ~1100 kart), yalnız get_task.
      // Pano verilmediyse kart her panoda denenir (get_task hafif; bulunamayan pano hata verir, sıradakine geçilir).
      for (const b of panolar) {
        try {
          const g = await cagir('kanban_read', { action: 'get_task', boardId: b.id, taskId: a.kart })
          if (g.task) {
            kartlar.push({ ...g.task, boardId: b.id })
            break
          }
        } catch {
          /* bu panoda kart yok */
        }
      }
    } else {
      for (const b of panolar) {
        const g = await cagir('kanban_read', { action: 'get_board', boardId: b.id, includeTasks: true })
        for (const t of (g.board && g.board.tasks) || []) kartlar.push({ ...t, boardId: b.id })
      }
    }
    const yaz = a.onar
      ? {
          etiketle: (t, labels) => cagir('kanban_manage', { action: 'update_task', boardId: t.boardId, taskId: t.id, labels }),
          tasi: (t, kolon, note) => cagir('kanban_manage', { action: 'move_task', boardId: t.boardId, taskId: t.id, targetColumnId: kolon, note, author: 'ARC-125' }),
        }
      : undefined
    // ARC-402: PR birleşme sorgusu yalnız TAM taramada (tek kart modu kancada çağrılır, gh gecikmesi eklenmez); hata = sessiz atla.
    const baglam = a.kart ? {} : { prBirlesti: prBirlesmeHaritasi(kartlar) }
    const sonuc = await calistir({ kartlar, yaz, kartKimligi: a.kart || undefined, baglam })
    if (a.json) process.stdout.write(JSON.stringify(sonuc) + '\n')
    else {
      process.stdout.write(`[kanban-tutarlilik] taranan ${sonuc.taranan} · tutarsiz ${sonuc.tutarsiz}${a.onar ? ` · onarilan ${sonuc.onarilan.length}` : ' (yalniz rapor; --onar ile yazar)'}\n`)
      for (const [k, n] of Object.entries(sonuc.kurallar)) process.stdout.write(`  ${n} x ${KURAL[k] || k}\n`)
      // ARC-141: tek tek kart listesi (OPS "düzelt" deyince hangi kart olduğunu görsün; onarılmayan kurallar için şart).
      for (const i of sonuc.ihlalli) {
        process.stdout.write(`  KART ${i.kart} [${i.sutun}/${i.durum}]: ${i.kurallar.map((k) => KURAL[k] || k).join('; ')}\n`)
      }
      for (const o of sonuc.onarilan) process.stdout.write(`  ONARILDI ${o.islem}: ${o.kart}\n`)
      for (const h of sonuc.hatalar) process.stdout.write(`  HATA ${h}\n`)
    }
    process.exitCode = sonuc.hatalar.length ? 1 : 0
  } finally {
    try { c.surec.kill() } catch { /* kapalı */ }
  }
}

if (require.main === module) {
  // İş bitince süreç AÇIKÇA çıkar: MCP istemcisinin 60 sn'lik zamanlayıcısı temizlenmiyor, çıkış çağrılmazsa süreç
  // iş bittikten sonra ~60 sn yaşar (OPS ölçümü, #1932). Çıkış kodu cli'nin process.exitCode'undan gelir.
  cli(process.argv.slice(2))
    .then(() => process.exit(process.exitCode || 0))
    .catch((e) => {
      process.stderr.write(`[kanban-tutarlilik] ${(e && e.message) || e}\n`)
      process.exit(1)
    })
}

module.exports = { KURAL, DEPARTMAN_BASLIGI, ihlaller, plan, isoHafta, haftaEtiketi, calistir, bitmisMi, prNumaralari, recepCevapladiMi, prBirlesmeHaritasi }
