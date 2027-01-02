// @vitest-environment node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KANBAN-TUTARLILIK-1..4 · Kanban tutarsızlık otomatik onarımı (ARC-125, OPS emri 13 Ekim 2026).
 *
 * ÖLÇÜLEN DERT: kokpit "22 tutarsız kart" gösterdi; 19'u Done'da hafta etiketi eksik, 2'si karar-verildi etiketli
 * Backlog kartıydı, her seferinde elle düzeltildi. Kural + kanca bunu kendiliğinden yapar.
 *
 * ⭐SINIR TESTLERİ ASIL İŞTİR: onarım kart içeriğine, notlara, başka etiketlere dokunmamalı ve Done'dan geri
 * taşımamalı. Yalnız "hafta etiketi ekledi" demek yetmez: eklerken mevcut etiketleri SİLMEDİĞİ ölçülür.
 * SABOTAJ: kural söküldüğünde test kırmızıya döner (PR gövdesindeki tablo).
 */

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const BETIK = path.join(KOK, 'scripts/board/kanban-tutarlilik.cjs')
const KANCA = path.join(KOK, '.claude/hooks/kanban-tutarlilik-onarimi.cjs')

interface Kart {
  id: string
  title: string
  columnId: string
  status: string
  labels?: string[]
  completedAt?: string
  updatedAt?: string
}
interface Sonuc {
  taranan: number
  tutarsiz: number
  kurallar: Record<string, number>
  ihlalli: { id: string; kurallar: string[] }[]
  onarilan: { id: string; islem: string }[]
  hatalar: string[]
}
interface Betik {
  ihlaller: (t: unknown) => string[]
  plan: (t: Kart, simdi?: Date) => { etiketEkle: string | null; todoyaTasi: boolean; yalnizRapor: string[] }
  isoHafta: (d: Date) => number
  haftaEtiketi: (t: Partial<Kart>, simdi?: Date) => string
  calistir: (p: {
    kartlar: Kart[]
    yaz?: { etiketle: (t: Kart, l: string[]) => Promise<void>; tasi: (t: Kart, k: string, n: string) => Promise<void> }
    simdi?: Date
    kartKimligi?: string
  }) => Promise<Sonuc>
}
interface Kanca {
  onarimGerekli: (g: unknown) => { gerekli: boolean; kartKimligi?: string; panoKimligi?: string; sebep: string }
  cagriBasarisizMi: (cevap: unknown) => boolean
}

const betik = require_(BETIK) as Betik
const kanca = require_(KANCA) as Kanca

const kart = (o: Partial<Kart>): Kart => ({
  id: 'k1',
  title: 'ARC-9 · Örnek kart',
  columnId: 'done',
  status: 'completed',
  labels: ['karar-219'],
  completedAt: '2026-10-12T09:00:00.000Z',
  ...o,
})

describe('INV-KANBAN-TUTARLILIK-1 · ISO hafta: kokpit hafta modunun takvimiyle aynı', () => {
  it('5-11 Ekim → 41, 12-18 Ekim → 42 (OPS elle düzeltmede aynı aralığı kullandı); yıl sınırı doğru', () => {
    expect(betik.isoHafta(new Date(2026, 9, 5))).toBe(41)
    expect(betik.isoHafta(new Date(2026, 9, 11))).toBe(41)
    expect(betik.isoHafta(new Date(2026, 9, 12))).toBe(42)
    expect(betik.isoHafta(new Date(2026, 9, 18))).toBe(42)
    // 2026-01-01 Perşembe → ISO hafta 1; 2025-12-29 (Pzt) de hafta 1
    expect(betik.isoHafta(new Date(2026, 0, 1))).toBe(1)
    expect(betik.isoHafta(new Date(2025, 11, 29))).toBe(1)
    expect(betik.isoHafta(new Date(2027, 0, 3))).toBe(53)
  })

  it('etiket tamamlanma gününden gelir; completedAt yoksa updatedAt, o da yoksa şimdi', () => {
    expect(betik.haftaEtiketi({ completedAt: '2026-10-07T12:00:00.000Z' })).toBe('hafta-41')
    expect(betik.haftaEtiketi({ updatedAt: '2026-10-14T12:00:00.000Z' })).toBe('hafta-42')
    expect(betik.haftaEtiketi({}, new Date(2026, 9, 20))).toBe('hafta-43')
    expect(betik.haftaEtiketi({ completedAt: 'bozuk', updatedAt: '2026-10-13T08:00:00.000Z' })).toBe('hafta-42')
  })
})

describe('INV-KANBAN-TUTARLILIK-2 · tespit kokpit kuralıyla aynı dört tanım', () => {
  it('her kural ayrı tanınır; temiz ve arşivli kart sayılmaz', () => {
    expect(betik.ihlaller(kart({ labels: ['hafta-42'] }))).toEqual([])
    // ARC-445: etiket yok ama bitiş tarihi var → hafta tarihten hesaplanır, ihlal DEĞİL; completedAt yoksa ya da bozuksa ihlal.
    expect(betik.ihlaller(kart({ labels: [] }))).toEqual([])
    // Kokpit (ops-kokpit 0.9.6) yalnız completedAt'e bakar; betik de aynı: updatedAt tek başına yetmez.
    expect(betik.ihlaller(kart({ labels: [], completedAt: undefined, updatedAt: '2026-10-12T09:00:00.000Z' }))).toEqual(['haftasiz'])
    expect(betik.ihlaller(kart({ labels: [], completedAt: '', updatedAt: '2026-10-12T09:00:00.000Z' }))).toEqual(['haftasiz'])
    expect(betik.ihlaller(kart({ labels: [], completedAt: 'bozuk' }))).toEqual(['haftasiz'])
    expect(betik.ihlaller(kart({ labels: [], completedAt: undefined }))).toEqual(['haftasiz'])
    expect(betik.ihlaller(kart({ labels: ['hafta-42', 'recep-bekliyor'] }))).toEqual(['bitenBekliyor'])
    expect(betik.ihlaller(kart({ labels: ['hafta-42'], title: 'Numarasız başlık' }))).toEqual(['numarasiz'])
    expect(betik.ihlaller(kart({ columnId: 'backlog', status: 'pending', labels: ['karar-verildi'] }))).toEqual(['kararAcik'])
    expect(betik.ihlaller(kart({ labels: [], status: 'archived' }))).toEqual([])
  })

  it('REC-nn ve 2-6 harfli kodlar departman kodudur (kokpit regex\'i)', () => {
    expect(betik.ihlaller(kart({ title: 'REC-488 · Eski kart', labels: ['hafta-41'] }))).toEqual([])
    expect(betik.ihlaller(kart({ title: 'GEO-SEO · ad', labels: ['hafta-41'] }))).toEqual(['numarasiz'])
  })
})

describe('INV-KANBAN-TUTARLILIK-5 · ARC-102 kapı 2: üç yeni kural, yalnız rapor', () => {
  const simdi = new Date('2026-11-15T12:00:00Z')
  const ik = (t: Partial<Kart> & { successCriteria?: unknown[]; dueDate?: string | null }) => (betik.ihlaller as (t: unknown, s: Date) => string[])(kart(t), simdi)

  it('kanıtsız Done: son 14 günde, kabul ölçütü yok, kanit-muaf yok → ihlal; kanıt/muaf/eski tarih → temiz', () => {
    const yeni = '2026-11-10T09:00:00Z'
    expect(ik({ labels: ['hafta-46'], completedAt: yeni })).toEqual(['kanitsizDone'])
    // SABOTAJ kolları: her koşul tek başına kuralı söndürür.
    expect(ik({ labels: ['hafta-46'], completedAt: yeni, successCriteria: [{ id: 'c1' }] })).toEqual([])
    expect(ik({ labels: ['hafta-46', 'kanit-muaf'], completedAt: yeni })).toEqual([])
    expect(ik({ labels: ['hafta-46'], completedAt: '2026-10-20T09:00:00Z' })).toEqual([])
    expect(ik({ labels: ['hafta-46'], completedAt: 'bozuk' })).toEqual([])
  })

  it('karar-bekliyor + ertelendi birlikte; ertelendi kartta vade yok → ihlal; biten kart sayılmaz', () => {
    const bekleyen = { columnId: 'backlog', status: 'pending', labels: ['karar-bekliyor', 'ertelendi'], dueDate: '2026-12-01' }
    expect(ik(bekleyen)).toEqual(['kararErtelendi'])
    expect(ik({ ...bekleyen, labels: ['ertelendi'], dueDate: null })).toEqual(['ertelendiVadesiz'])
    expect(ik({ ...bekleyen, labels: ['ertelendi'] })).toEqual([])
    expect(ik({ ...bekleyen, columnId: 'done', status: 'completed', labels: ['ertelendi', 'hafta-46'], dueDate: null, completedAt: '2026-10-01T00:00:00Z' })).toEqual([])
  })

  it('yeni üç kural ONARILMAZ: plan yalnız rapor yazar, etiket ya da taşıma üretmez', () => {
    const p = betik.plan(kart({ labels: ['hafta-46'], completedAt: new Date().toISOString() }), new Date())
    expect(p.yalnizRapor).toEqual(['kanitsizDone'])
    expect(p.etiketEkle).toBeNull()
    expect(p.todoyaTasi).toBe(false)
  })
})

describe('INV-KANBAN-TUTARLILIK-6 · ARC-402: PR-farkındalıklı bayatlık', () => {
  const simdi = new Date('2026-12-12T12:00:00Z')
  type Ek = Partial<Kart> & { description?: string; notes?: { content: string; createdAt: string }[]; createdAt?: string }
  const ac = (o: Ek): Kart & Ek => ({ ...kart({ columnId: 'backlog', status: 'pending', labels: [], completedAt: undefined, updatedAt: '2026-12-12T08:00:00Z', ...o }), ...o })
  const ihl = (t: unknown, baglam?: unknown) => (betik.ihlaller as (t: unknown, s: Date, b?: unknown) => string[])(t, simdi, baglam)
  const birlesti = (...pr: [number, string][]) => ({ prBirlesti: new Map(pr) })
  const prNo = (betik as unknown as { prNumaralari: (t: unknown) => number[] }).prNumaralari

  it('(a) PR numarası biçimleri: PR #N, PR N, PR N/M, NBSP, pulls/N; çıplak #N ve kısa sayı sayılmaz', () => {
    expect(prNo({ description: 'PR #2734 ve PR 2736' }).sort()).toEqual([2734, 2736])
    expect(prNo({ description: 'PR 2734/2736' }).sort()).toEqual([2734, 2736])
    expect(prNo({ description: 'PR 2734' })).toEqual([2734])
    expect(prNo({ notes: [{ content: 'gh api repos/x/y/pulls/2900/merge' }] })).toEqual([2900])
    expect(prNo({ description: 'sorun #2734, 5 PR açıldı, ARC-380' })).toEqual([])
  })

  it('(a) açık kartta anılan PR kart açıldıktan sonra birleşmişse kırmızı; açık PR, eski PR, biten kart yeşil', () => {
    const k = ac({ description: 'PR #2734 bekleniyor', createdAt: '2026-12-01T00:00:00Z' })
    expect(ihl(k, birlesti([2734, '2026-12-02T10:00:00Z']))).toEqual(['prBirlesmisAcik'])
    expect(ihl(k, birlesti())).toEqual([]) // birleşmemiş (haritada yok)
    expect(ihl(k, birlesti([2734, '2026-11-20T10:00:00Z']))).toEqual([]) // kart açılmadan önce birleşmiş: bağlam atfı
    expect(ihl(k)).toEqual([]) // bağlam yok (kanca tek kart modu): sessiz
    expect(ihl({ ...k, columnId: 'done', status: 'completed', labels: ['hafta-49', 'kanit-muaf'], completedAt: '2026-12-03T00:00:00Z' }, birlesti([2734, '2026-12-02T10:00:00Z']))).toEqual([])
    expect(ihl(ac({ description: 'PR 2734', createdAt: '2026-12-01T00:00:00Z' }), birlesti([2734, '2026-12-02T10:00:00Z']))).toEqual(['prBirlesmisAcik'])
  })

  it('(b) Recep cevabı soruyu izliyorsa recep-bekliyor kırmızı; yeni soru sonra geliyorsa yeşil; onarım etiketi düşürür', async () => {
    const not = (content: string, createdAt: string) => ({ content, createdAt })
    const cevapli = ac({ labels: ['recep-bekliyor', 'rafta'], notes: [not("Recep'te: menü yeri?", '2026-12-12T09:00:00Z'), not('Recep cevabı: tamam, Ürünler altında', '2026-12-12T10:00:00Z')] })
    expect(ihl(cevapli)).toEqual(['recepCevapli'])
    expect(ihl({ ...cevapli, notes: [...cevapli.notes!, not("Recep'te: ikinci soru", '2026-12-12T11:00:00Z')] })).toEqual([])
    expect(ihl({ ...cevapli, labels: ['rafta'] })).toEqual([])
    expect(ihl(ac({ labels: ['recep-bekliyor'], notes: [not("Recep'te: soru", '2026-12-12T09:00:00Z'), not('Recep onayladı', '2026-12-12T10:00:00Z')] }))).toEqual(['recepCevapli'])
    expect(ihl(ac({ labels: ['recep-bekliyor'], notes: [not('Recep onayladı', '2026-12-12T10:00:00Z')] }))).toEqual([]) // soru notu yok: cevap sayılmaz
    const yazilan: [string, string[]][] = []
    const s = await betik.calistir({ kartlar: [cevapli], simdi, yaz: { etiketle: async (t, l) => void yazilan.push([t.id, l]), tasi: async () => {} } })
    expect(yazilan).toEqual([['k1', ['rafta']]])
    expect(s.onarilan.map((o) => o.islem)).toEqual(['etiket-recep-bekliyor'])
  })

  it('B1 (denetçi): gerçek bekleyen kartın etiketi DÜŞMEZ: tek notta soru+cevap, soru cümlesinde cevap kalıbı, şartlı anlatım, sonra gelen yeni soru', () => {
    const bekleyen = (...icerik: string[]) => ac({ labels: ['recep-bekliyor'], notes: icerik.map((content, i) => ({ content, createdAt: `2026-12-12T0${i + 1}:00:00Z` })) })
    expect(ihl(bekleyen("Recep onayladı; Recep'te: yeni soru var"))).toEqual([])
    expect(ihl(bekleyen("Recep'e sor: Recep onayladı mı?"))).toEqual([])
    expect(ihl(bekleyen('Design kararı verdi mi? Recep onayladı mı'))).toEqual([])
    expect(ihl(bekleyen('Recep cevabı: evet', "Recep'in onayı gerekiyor yeni konu"))).toEqual([])
    expect(ihl(bekleyen("Recep cevabı: tamam. Recep'te: ikinci soru"))).toEqual([])
    expect(ihl(bekleyen('Recep onaylarsa; Design kabul etti'))).toEqual([])
    expect(ihl(bekleyen("REC-425 kapsamında Design önerisini kabul etti, Recep'te: son karar"))).toEqual([])
    expect(ihl(bekleyen('Recep henüz karar vermedi'))).toEqual([])
    // temiz cevap hâlâ yakalanır
    expect(ihl(bekleyen("Recep'te: menü yeri?", 'Recep cevabı: tamam, Ürünler altında'))).toEqual(['recepCevapli'])
  })

  it('B1 tur 2 (denetçi): «Recep cevabı:» ardından bekleme anlatımı cevap DEĞİL; yalnız karar sözcüğü + kartın SON notu', () => {
    const soruSonra = (cevap: string) => ac({ labels: ['recep-bekliyor'], notes: [{ content: "Recep'te: menü yeri", createdAt: '2026-12-12T01:00:00Z' }, { content: cevap, createdAt: '2026-12-12T02:00:00Z' }] })
    for (const k of ['Recep cevabı: bekleniyor', 'Recep cevabı - bekleniyor', 'Recep cevabı: yok', 'Recep cevabı: hâlâ yok', 'Recep cevabı: gelmedi', 'Recep cevabı: sorulacak', 'Recep cevabı: alınacak', 'Recep cevabı:', 'Recep cevabı: -', 'Recep kararı: bekleniyor', 'Recep sözü: tamamlanınca bakılacak', 'Recep onay verdi (taslak, geçersiz)', 'Recep onayladı varsayımıyla ilerledim', 'Recep karar verdi sanılıyordu ama verilmedi', 'Recep reddetti ama yeniden soruldu', 'Recep cevabı: pazartesi'])
      expect(ihl(soruSonra(k)), k).toEqual([])
    for (const k of ['Recep cevabı: evet', 'Recep cevabı: hayır', 'Recep cevabı: tamam, Ürünler altında', 'Recep onayladı', 'Recep kararı: olur'])
      expect(ihl(soruSonra(k)), k).toEqual(['recepCevapli'])
    // tur 3: karar sözcüğüyle başlayıp olumsuz/şartlı bitenler cevap DEĞİL; soru notu olmayan kartta cevap sayılmaz
    for (const k of ['Recep cevabı: tamam değil, bekle', 'Recep cevabı: olur mu belli değil', 'Recep cevabı: ret edilirse', 'Recep cevabı: ret gelirse kapat', 'Recep cevabı: uygun görülmedi', 'Recep cevabı: kabul edilmedi', 'OPS: Recep cevabı: tamam, ama PR hâlâ açık', 'Recep cevabı: evet demedi', 'Recep cevabı: olur denmedi', 'Recep cevabı: evet. Yeni konu: Recep önce bakmalı', 'Recep cevabı: hayır, vazgeçti; yerine yeni karar gerekiyor'])
      expect(ihl(soruSonra(k)), k).toEqual([])
    expect(ihl(ac({ labels: ['recep-bekliyor'], notes: [{ content: 'Recep cevabı: evet', createdAt: '2026-12-12T02:00:00Z' }] }))).toEqual([])
    // cevaptan SONRA herhangi bir not düşerse otomatik onarım susar (insan görsün)
    const sonraNot = ac({ labels: ['recep-bekliyor'], notes: [{ content: 'Recep cevabı: evet', createdAt: '2026-12-12T01:00:00Z' }, { content: 'ikinci aşama başladı', createdAt: '2026-12-12T02:00:00Z' }] })
    expect(ihl(sonraNot)).toEqual([])
    // uzun not cevap sayılmaz
    expect(ihl(soruSonra('Recep cevabı: evet. ' + 'x'.repeat(400)))).toEqual([])
  })

  it('PR biçimleri tur 2: «PR: N» ve «PR(N)» yakalanır', () => {
    expect(prNo({ description: 'PR: 2734' })).toEqual([2734])
    expect(prNo({ description: 'PR (2735) ve PR(2736)' }).sort()).toEqual([2735, 2736])
  })

  it('B1 (denetçi): not sırası createdAt\'in ZAMANINA göre (saat dilimi farkı), dizge sırasına göre değil; sıralama satırı sabotajı', () => {
    const k = ac({
      labels: ['recep-bekliyor'],
      notes: [
        { content: 'Recep cevabı: evet', createdAt: '2026-12-12T10:00:00Z' },
        { content: "Recep'te: yeni soru", createdAt: '2026-12-12T12:30:00+03:00' }, // 09:30Z: cevaptan ÖNCE
      ],
    })
    expect(ihl(k)).toEqual(['recepCevapli']) // soru cevaptan önce (UTC): cevap soruyu izliyor
    const ters = { ...k, notes: [k.notes![0], { content: "Recep'te: yeni soru", createdAt: '2026-12-12T14:30:00+03:00' }] } // 11:30Z: cevaptan SONRA
    expect(ihl(ters)).toEqual([])
  })

  it('B2 (denetçi): bağlam satırı ve «kapanmıyor» notu PR sayılmaz; «Not:» ile başlayan satır SAYILIR; PRD/Profil/Priz/print sayılmaz; ReDoS tavanı', () => {
    expect(prNo({ description: 'KAYNAK: PR #2734 denetçi\nÖNCEKİ ÇALIŞMA: PR 2735\nNE: PR 2736 bekleniyor' })).toEqual([2736])
    expect(prNo({ notes: [{ content: 'PR #2837 birleşti. KART KAPANMIYOR: (a) açık' }, { content: 'PR 2900' }] })).toEqual([2900])
    expect(prNo({ description: 'Not: PR 2734 birleşti' })).toEqual([2734])
    expect(prNo({ description: 'PRD 2026, Profil 500 mm, Priz 220, print 120, PROJE 2800' })).toEqual([])
    expect(prNo({ description: "PR'ı 2734 ve PR 2735, PR 2734 ve 12 kart" }).sort()).toEqual([2734, 2735])
    const t0 = Date.now()
    prNo({ description: 'PR' + ' '.repeat(60_000) + 'x' })
    expect(Date.now() - t0).toBeLessThan(500)
  })

  it('B3: createdAt yoksa PR birleşmesi bayrak kaldırmaz (taşınan kartta gürültü yok)', () => {
    const k = { ...ac({ description: 'PR #2734' }), createdAt: undefined }
    expect(ihl(k, birlesti([2734, '2026-12-02T10:00:00Z']))).toEqual([])
  })

  it('(c) 3 günü aşan in_progress/recep-bekliyor bayat (yalnız rapor); son not sayacı sıfırlar; üç gün içinde yeşil', async () => {
    const eski = '2026-12-08T09:00:00Z'
    expect(ihl(ac({ status: 'in_progress', columnId: 'in_progress', updatedAt: eski }))).toEqual(['bayatBekliyor'])
    expect(ihl(ac({ labels: ['recep-bekliyor'], updatedAt: eski }))).toEqual(['bayatBekliyor'])
    expect(ihl(ac({ status: 'in_progress', columnId: 'in_progress', updatedAt: eski, notes: [{ content: 'ilerleme', createdAt: '2026-12-11T09:00:00Z' }] }))).toEqual([])
    expect(ihl(ac({ status: 'in_progress', columnId: 'in_progress', updatedAt: '2026-12-10T09:00:00Z' }))).toEqual([])
    expect(ihl(ac({ updatedAt: eski }))).toEqual([]) // sıradan Backlog kartı bayat sayılmaz
    const yazilan: unknown[] = []
    await betik.calistir({ kartlar: [ac({ status: 'in_progress', columnId: 'in_progress', updatedAt: eski })], simdi, yaz: { etiketle: async (...a) => void yazilan.push(a), tasi: async (...a) => void yazilan.push(a) } })
    expect(yazilan).toEqual([]) // rapor: yazmaz
  })

  it('CLI eşlemesi: prBirlesmeHaritasi yalnız açık kartların PR\'ını sorar, birleşmemiş ve gh hatasını atlar', () => {
    const haritala = (betik as unknown as { prBirlesmeHaritasi: (k: unknown[], gh: (n: number) => string) => Map<number, string> }).prBirlesmeHaritasi
    const sorulan: number[] = []
    const h = haritala([ac({ description: 'PR 2734 PR 2735 PR 2736' }), { ...ac({ description: 'PR 2999' }), columnId: 'done', status: 'completed' }], (n) => {
      sorulan.push(n)
      return n === 2734 ? '2026-12-02T10:00:00Z' : n === 2735 ? 'null' : ''
    })
    expect(sorulan.sort()).toEqual([2734, 2735, 2736])
    expect([...h.keys()]).toEqual([2734])
  })
})

describe('INV-KANBAN-TUTARLILIK-3 · onarım planı SINIRI aşmaz', () => {
  it('haftasız biten kart: yalnız hafta etiketi eklenir, mevcut etiketler KORUNUR', async () => {
    const yazilan: { id: string; etiketler?: string[]; tasindi?: string }[] = []
    const k = kart({ id: 'a', labels: ['karar-219', 'rafta'], completedAt: undefined })
    const s = await betik.calistir({
      simdi: new Date(2026, 9, 13),
      kartlar: [k],
      yaz: {
        etiketle: async (t, l) => void yazilan.push({ id: t.id, etiketler: l }),
        tasi: async (t, kolon) => void yazilan.push({ id: t.id, tasindi: kolon }),
      },
    })
    expect(yazilan).toEqual([{ id: 'a', etiketler: ['karar-219', 'rafta', 'hafta-42'] }])
    expect(s.onarilan).toHaveLength(1)
  })

  it('karar-verildi Backlog kartı To Do\'ya taşınır; etiket EKLENMEZ, başka şeye dokunulmaz', async () => {
    const yazilan: { id: string; etiketler?: string[]; tasindi?: string }[] = []
    const k = kart({ id: 'b', columnId: 'backlog', status: 'pending', labels: ['karar-verildi'], completedAt: undefined })
    await betik.calistir({
      kartlar: [k],
      yaz: {
        etiketle: async (t, l) => void yazilan.push({ id: t.id, etiketler: l }),
        tasi: async (t, kolon) => void yazilan.push({ id: t.id, tasindi: kolon }),
      },
    })
    expect(yazilan).toEqual([{ id: 'b', tasindi: 'todo' }])
  })

  it('YALNIZ RAPOR kalan haller yazılmaz: numarasız; To Do\'daki karar-verildi kart ihlal DEĞİLDİR (ARC-141); biten+bekliyor ARC-402\'den beri onarılır', async () => {
    const yazilan: unknown[] = []
    const s = await betik.calistir({
      kartlar: [
        kart({ id: 'c', labels: ['hafta-42', 'karar-bekliyor'] }),
        kart({ id: 'd', title: 'Numarasız', labels: ['hafta-42'] }),
        kart({ id: 'e', columnId: 'todo', status: 'pending', labels: ['karar-verildi'] }),
      ],
      yaz: { etiketle: async (t, l) => void yazilan.push([t.id, l]), tasi: async (...a) => void yazilan.push(a) },
    })
    expect(yazilan).toEqual([['c', ['hafta-42']]])
    expect(s.tutarsiz).toBe(2)
    expect(s.ihlalli.map((i) => i.id)).toEqual(['c', 'd'])
    expect(s.onarilan).toEqual([{ id: 'c', kart: expect.any(String), islem: 'etiket-karar-bekliyor' }])
  })

  it('ARC-141 · 15 Ekim vakası: onarımdan sonra kart To Do + status pending kalır, aynı tarama 0 tutarsız bulur', async () => {
    // Taşıma sütunu değiştirir, status'u değiştirmez (OPS ölçümü: onarılan 6, kalan 9 — hepsi sütun todo / durum pending).
    const kartlar = [
      kart({ id: 'k1', columnId: 'backlog', status: 'pending', labels: ['karar-verildi'] }),
      kart({ id: 'k2', columnId: 'backlog', status: 'pending', labels: ['karar-verildi', 'hafta-42'] }),
    ]
    const yaz = {
      etiketle: async () => undefined,
      tasi: async (t: Kart, kolon: string) => {
        t.columnId = kolon // status bilerek DOKUNULMAZ
      },
    }
    const ilk = await betik.calistir({ kartlar, yaz })
    expect(ilk.onarilan.map((o) => o.islem)).toEqual(['backlog->todo', 'backlog->todo'])
    expect(kartlar.map((k) => [k.columnId, k.status])).toEqual([['todo', 'pending'], ['todo', 'pending']])
    const ikinci = await betik.calistir({ kartlar })
    expect(ikinci.tutarsiz).toBe(0)
    expect(ikinci.kurallar).toEqual({})
  })

  it('Done kartı geri TAŞINMAZ; onarım İKİNCİ koşuda iş bulmaz (idempotent)', async () => {
    const cagrilar: string[] = []
    const kartlar = [kart({ id: 'f', labels: [], completedAt: undefined }),kart({ id: 'g', columnId: 'backlog', status: 'pending', labels: ['karar-verildi'] })]
    const yaz = {
      etiketle: async (t: Kart, l: string[]) => { t.labels = l; cagrilar.push('etiket:' + t.id) },
      tasi: async (t: Kart, k: string) => { t.columnId = k; cagrilar.push('tasi:' + t.id) },
    }
    await betik.calistir({ kartlar, yaz })
    expect(cagrilar.sort()).toEqual(['etiket:f', 'tasi:g'])
    const ikinci = await betik.calistir({ kartlar, yaz })
    expect(ikinci.onarilan).toEqual([])
    expect(ikinci.tutarsiz).toBe(0) // ARC-141: onarılan kart tutarsız görünmeye DEVAM etmez
    expect(cagrilar).toHaveLength(2)
  })

  it('--kart tek kartı onarır, diğerlerine dokunmaz; yazıcı hata verirse hata raporlanır, koşu çökmez', async () => {
    const cagrilar: string[] = []
    const s = await betik.calistir({
      kartlar: [kart({ id: 'x', labels: [], completedAt: undefined }), kart({ id: 'y', labels: [], completedAt: undefined })],
      kartKimligi: 'y',
      yaz: { etiketle: async (t) => { cagrilar.push(t.id); throw new Error('sunucu yok') }, tasi: async () => undefined },
    })
    expect(cagrilar).toEqual(['y'])
    expect(s.hatalar[0]).toContain('sunucu yok')
  })
})

describe('INV-KANBAN-TUTARLILIK-4 · kanca yalnız ilgili çağrıda tetiklenir ve asla engellemez', () => {
  const cagri = (ti: Record<string, unknown>, ek: Record<string, unknown> = {}) => ({
    tool_name: 'mcp__wrongstack-kanban__kanban_manage',
    tool_input: { boardId: 'p1', taskId: 'k1', ...ti },
    tool_response: '{"ok":true}',
    ...ek,
  })

  it('Done\'a taşıma ve karar-verildi etiketi tetikler, kart ve pano kimliğini taşır', () => {
    expect(kanca.onarimGerekli(cagri({ action: 'move_task', targetColumnId: 'done' }))).toMatchObject({
      gerekli: true,
      kartKimligi: 'k1',
      panoKimligi: 'p1',
    })
    expect(kanca.onarimGerekli(cagri({ action: 'transition_task', lifecycleStage: 'done' })).gerekli).toBe(true)
    expect(kanca.onarimGerekli(cagri({ action: 'update_task', labels: ['karar-verildi'] })).gerekli).toBe(true)
  })

  it('ilgisiz çağrılar tetiklemez: başka araç, not ekleme, başarısız çağrı, etiket/sütun tetiği yok', () => {
    expect(kanca.onarimGerekli({ tool_name: 'Bash', tool_input: {} }).gerekli).toBe(false)
    expect(kanca.onarimGerekli(cagri({ action: 'add_note', note: 'done' })).gerekli).toBe(false)
    expect(kanca.onarimGerekli(cagri({ action: 'move_task', targetColumnId: 'done' }, { tool_response: '{"ok":false,"error":{}}' })).gerekli).toBe(false)
    expect(kanca.onarimGerekli(cagri({ action: 'move_task', targetColumnId: 'in-progress' })).gerekli).toBe(false)
    expect(kanca.onarimGerekli(cagri({ action: 'move_task', targetColumnId: 'done', taskId: '' })).gerekli).toBe(false)
  })

  it('başarısız çağrı HER cevap biçiminde tanınır: dizge, nesne, MCP içerik dizisi (JSON.stringify tırnağı kaçırır)', () => {
    const basarisiz = [
      '{"ok":false,"error":{"code":"X"}}',
      { ok: false, error: { code: 'X' } },
      { content: [{ type: 'text', text: '{"ok":false,"error":{"code":"X"}}' }] },
      { result: { content: [{ type: 'text', text: '{"ok": false}' }] } },
      [{ type: 'text', text: '{"ok":false}' }],
    ]
    for (const r of basarisiz) {
      expect(kanca.cagriBasarisizMi(r), JSON.stringify(r)).toBe(true)
      expect(kanca.onarimGerekli(cagri({ action: 'move_task', targetColumnId: 'done' }, { tool_response: r })).gerekli).toBe(false)
    }
    const basarili = [
      '{"ok":true}',
      { ok: true, task: { labels: ['ok'] } },
      { content: [{ type: 'text', text: '{"ok":true,"message":"Task moved."}' }] },
      'düz metin',
      null,
      undefined,
    ]
    for (const r of basarili) {
      expect(kanca.cagriBasarisizMi(r), JSON.stringify(r)).toBe(false)
    }
    expect(
      kanca.onarimGerekli(cagri({ action: 'move_task', targetColumnId: 'done' }, { tool_response: { content: [{ type: 'text', text: '{"ok":true}' }] } })).gerekli,
    ).toBe(true)
  })

  it('betik tek kartta get_task kullanır (pano taranmaz) ve iş bitince süreç açıkça çıkar', () => {
    const kaynak = fs.readFileSync(BETIK, 'utf8')
    expect(kaynak, 'tek kart için get_task yok: kanca her tetikte tüm panoyu okur').toMatch(/action: 'get_task'/)
    expect(kaynak, '60 sn zamanlayıcı süreci canlı tutar: açık çıkış yok').toMatch(/\.then\(\(\) => process\.exit\(process\.exitCode \|\| 0\)\)/)
  })

  it('kanca SÜRECİ: bozuk girdide ve vana açıkken çıkış 0, çıktı yok', () => {
    const kos = (girdi: string, env: Record<string, string> = {}) =>
      spawnSync(process.execPath, [KANCA], { input: girdi, encoding: 'utf8', env: { ...process.env, ...env } })
    const bozuk = kos('{bozuk json')
    expect(bozuk.status).toBe(0)
    expect(bozuk.stdout).toBe('')
    const vana = kos(JSON.stringify(cagri({ action: 'move_task', targetColumnId: 'done' })), { VENTHUB_KANBAN_ONARIM_KAPALI: '1' })
    expect(vana.status).toBe(0)
    expect(vana.stdout).toBe('')
  })
})
