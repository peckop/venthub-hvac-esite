#!/usr/bin/env node
/**
 * SKILL YÖNLENDİRME SINAVINI KOŞAR (REC-303).
 *
 * ÖLÇÜLEN KUSUR: `.claude/skills` 25/36 ve `.agent/skills` 35/35 dizininde `evals/evals.json`
 * var (12 should_trigger / 8 should_not_trigger) ama `skills-evaluator.py` bu sorguları yalnız
 * SAYIYOR — hiçbirini bir yönlendiriciye SORMUYOR. `pnpm skills:verify` de hiçbir workflow
 * dosyasında değildi. Yani 60 dosyalık yatırım kâğıt üstündeydi: yeşil görünen, bakmayan kapı.
 *
 * BU BETİK NE YAPAR: her skill için TEK istek atar — o ağacın tam kataloğu + o skill'in 20
 * sorgusu — ve modelden her sorgu için "hangi skill devreye girmeli" cevabını ister. Puanlama
 * ve eşik `scripts/skills-eval/lib.mjs` içinde SAF olarak durur (testle ölçülür, ağ gerekmez).
 *
 * ⭐NİÇİN SKILL BAŞINA TEK İSTEK: sorgu başına bir istek 60 x 20 = 1200 çağrı demekti; hem
 * pahalı hem hız sınırına takılır. Katalog zaten istemin büyük kısmı, sorgular ucuz.
 *
 * ÇIKIŞ KODLARI (cetvel: ölçemedi ile ihlal ayrı): 0 geçti · 1 ihlal (eşiğin altı) ·
 * 2 ölçemedi (model cevabı çözülemedi / ağ) · anahtar yoksa ATLANDI ve 0 (SARI, kırmızı değil).
 *
 * KULLANIM
 *   node scripts/skills-eval-run.mjs --etiket=YTN-41          # gerçek koşu (ANTHROPIC_API_KEY gerekir)
 *   node scripts/skills-eval-run.mjs --etiket=YTN-41 --kuru   # ağa ÇIKMAZ: istem sayısı + maliyet TAHMİNİ
 *   node scripts/skills-eval-run.mjs --etiket=YTN-41 --agac=.claude/skills
 *   pnpm skills:eval -- --etiket=YTN-41
 *
 * ALT AJAN KİPİ (YTN-72): `claude -p` girişi yokken ya da anahtarsız ortamda sınavı bir alt ajanla
 * (masaüstü oturumu, Haiku) koşmak için iki adım. Koşucu ağa ÇIKMAZ, yalnız dosya yazar/okur.
 *   1. node scripts/skills-eval-run.mjs --alt-ajan=istem --dizin=<cikis> --agac=.claude/skills --skill=a,b
 *      → <cikis>/istem-<skill>.txt yazar. Alt ajana: "bu dosyadaki istemi cevapla, cevabı
 *      <cikis>/cevap-<skill>-<tur>.txt dosyasına yaz" (3 tur önerilir; tur = 1, 2, 3).
 *   2. node scripts/skills-eval-run.mjs --alt-ajan=puan --dizin=<cikis> --agac=.claude/skills --skill=a,b \
 *        --etiket=YTN-72-a --model=claude-haiku-4-5
 *      → aynı puanlama ve eşikle rapor yazar (arkaUc: alt-ajan). Cevap dosyası olmayan skill
 *      OLCEMEDI sayılır (GECTI değil). ⚠Modeli koşucu BİLEMEZ: `--model=` elle verilir, rapora
 *      "beyan" olarak yazılır. CI sınavı yerine geçmez; CI'da anahtar yoksa sınav ATLANIR.
 *
 * ⭐--etiket ZORUNLU (ALT-160): rapor docs/audits/skills-eval-<tarih>-<etiket>.json olur; o dosya zaten
 * varsa betik hiçbir şey koşmadan çıkış 2 verir (eskiden aynı günün raporunu sessizce eziyordu).
 * CI `--etiket=pr-<PR no>` verir (skills-gate.yml).
 *
 * ⛔Anahtar ortam değişkeninden okunur ve HİÇBİR YERE basılmaz (repo PUBLIC).
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import {
  CLI_SADE_BAYRAKLAR,
  altAjanSonucu,
  cevabiCoz,
  cevapDosyalariniSec,
  etiketCoz,
  frontmatterCoz,
  istemKur,
  jetonTahmini,
  maliyetTahmini,
  ozet,
  puanla,
  raporAdi,
} from './skills-eval/lib.mjs'

const MODEL = 'claude-haiku-4-5-20251001'
// Fiyat tablosu burada AÇIK durur ki maliyet satırı "nereden çıktı" sorusuna cevap verebilsin.
const FIYAT = { girisUsdMilyon: 1, cikisUsdMilyon: 5 }
const AGACLAR = ['.claude/skills', '.agent/skills']

const bayraklar = process.argv.slice(2)
const kuru = bayraklar.includes('--kuru')
const agacBayragi = bayraklar.find((b) => b.startsWith('--agac='))
const ornekBayragi = bayraklar.find((b) => b.startsWith('--ornek='))
const altAjanBayragi = bayraklar.find((b) => b.startsWith('--alt-ajan='))
const altAjan = altAjanBayragi ? altAjanBayragi.split('=')[1] : null
const dizinBayragi = bayraklar.find((b) => b.startsWith('--dizin='))
const skillBayragi = bayraklar.find((b) => b.startsWith('--skill='))
const modelBayragi = bayraklar.find((b) => b.startsWith('--model='))
const depoKoku = path.resolve(import.meta.dirname, '..')

/**
 * İKİ ARKA UÇ, SIRAYLA (OPS hükmü 2026-09-12):
 *   1. `api` — ANTHROPIC_API_KEY varsa doğrudan Messages API. CI'da kullanılabilir tek yol;
 *      jeton kullanımını API kendisi bildirir, yani maliyet ÖLÇÜLÜR.
 *   2. `cli` — anahtar yoksa ve `claude` PATH'te ise yerel alt süreç (`claude -p`). Anahtar
 *      gerektirmez, mevcut abonelikten gider. ⚠Jeton kullanımı bu yolda OKUNAMAZ: maliyet
 *      satırı "ölçülmedi" der, uydurulmaz. CI'da yoktur (orada `claude` kurulu değil).
 *   3. yoksa ATLANDI ve çıkış 0 — SARI, kırmızı değil: anahtarın yokluğu skill kusuru değil.
 */
function arkaUcSec() {
  if (process.env.ANTHROPIC_API_KEY) return 'api'
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' })
  if (r.status === 0 && String(r.stdout || '').trim()) return 'cli'
  return 'yok'
}

/** SKILL.md frontmatter ayrıştırması saf çekirdekte: `frontmatterCoz` (lib.mjs). */
function frontmatter(dosya) {
  return frontmatterCoz(fs.readFileSync(dosya, 'utf8'))
}

/** Bir skill ağacını okur: katalog (hepsi) + sınavı olanlar (evals.json). */
function agaciOku(agac) {
  const kok = path.join(depoKoku, agac)
  if (!fs.existsSync(kok)) return { agac, katalog: [], sinavlilar: [], eksik: [] }
  const katalog = []
  const sinavlilar = []
  const eksik = []
  for (const giris of fs.readdirSync(kok, { withFileTypes: true })) {
    if (!giris.isDirectory()) continue
    const skillDosyasi = path.join(kok, giris.name, 'SKILL.md')
    if (!fs.existsSync(skillDosyasi)) continue
    const fm = frontmatter(skillDosyasi)
    const ad = (fm && fm.ad) || giris.name
    katalog.push({ ad, aciklama: (fm && fm.aciklama) || '(açıklama yok)' })

    const evalsDosyasi = path.join(kok, giris.name, 'evals', 'evals.json')
    if (!fs.existsSync(evalsDosyasi)) {
      eksik.push(ad)
      continue
    }
    try {
      const e = JSON.parse(fs.readFileSync(evalsDosyasi, 'utf8'))
      const tetik = Array.isArray(e.should_trigger) ? e.should_trigger : []
      const tetiklemez = Array.isArray(e.should_not_trigger) ? e.should_not_trigger : []
      if (tetik.length === 0 && tetiklemez.length === 0) {
        eksik.push(ad + ' (evals boş)')
        continue
      }
      sinavlilar.push({ ad, dizin: giris.name, should_trigger: tetik, should_not_trigger: tetiklemez })
    } catch (e) {
      // Bozuk evals.json SESSİZ kalmaz: sınavsız sayılır ve adı raporda geçer.
      eksik.push(ad + ' (evals bozuk: ' + (e && e.message) + ')')
    }
  }
  return { agac, katalog, sinavlilar, eksik }
}

/**
 * Yerel `claude -p` alt süreciyle tek istek. Jeton kullanımı okunamaz (kullanim: null).
 * Zaman aşımı ZORUNLU: takılan bir alt süreç sınavı sonsuza kilitler.
 */
function cliyeSor(istem) {
  // Sade bağlam (EK-1): bayraksız çağrı tam oturum açar, ölçümü kirletir — lib.mjs'teki gerekçe.
  const r = spawnSync('claude', ['-p', '--model', MODEL, ...CLI_SADE_BAYRAKLAR, '--max-budget-usd', '0.50'], {
    input: istem,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024,
  })
  if (r.error) return { hata: 'CLI: ' + r.error.message, metin: null, kullanim: null }
  if (r.status !== 0) {
    return { hata: 'CLI cikis ' + r.status + ': ' + String(r.stderr || '').slice(0, 200), metin: null, kullanim: null }
  }
  return { hata: null, metin: String(r.stdout || ''), kullanim: null }
}

/** Modele tek istek; ağ/oran hatasında bir kez yeniden dener, sonra ölçemedi der. */
async function modeleSor(anahtar, istem) {
  for (let deneme = 1; deneme <= 2; deneme++) {
    try {
      const y = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': anahtar,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 1024,
          messages: [{ role: 'user', content: istem }],
        }),
      })
      if (!y.ok) {
        // 4xx yeniden denemeyi hak etmez (anahtar/istem hatası); 5xx ve 429 dener.
        if (deneme === 2 || (y.status < 500 && y.status !== 429)) {
          return { hata: 'HTTP ' + y.status, metin: null, kullanim: null }
        }
        continue
      }
      const j = await y.json()
      const metin = Array.isArray(j.content) ? j.content.map((b) => b.text || '').join('\n') : ''
      return { hata: null, metin, kullanim: j.usage || null }
    } catch (e) {
      if (deneme === 2) return { hata: 'AG: ' + (e && e.message), metin: null, kullanim: null }
    }
  }
  return { hata: 'bilinmeyen', metin: null, kullanim: null }
}

/** Alt ajan kipi, adım 1: her skill için istem dosyasını yazar. Rapor yazmaz, etiket istemez. */
function altAjanIstemYaz(isler, dizin) {
  fs.mkdirSync(dizin, { recursive: true })
  for (const is of isler) {
    const yol = path.join(dizin, `istem-${is.skill.ad}.txt`)
    fs.writeFileSync(yol, is.istem, 'utf8')
    console.log(`  ${is.skill.ad} · sorgu ${is.sorgular.length} · istem ${Buffer.byteLength(is.istem)} bayt → ${yol}`)
  }
  console.log(
    `[skills-eval] ${isler.length} istem yazıldı. Alt ajan her istemi cevaplayıp ` +
      '<dizin>/cevap-<skill>-<tur>.txt yazsın (3 tur önerilir), sonra --alt-ajan=puan ile puanla.',
  )
}

/** Alt ajan kipi, adım 2: cevap dosyalarını okur, aynı eşikle puanlar. Cevapsız skill = OLCEMEDI. */
function altAjanPuanla(isler, dizin) {
  const dosyalar = fs.existsSync(dizin) ? fs.readdirSync(dizin) : []
  const sonuclar = []
  for (const is of isler) {
    const secilen = cevapDosyalariniSec(dosyalar, is.skill.ad)
    const metinler = secilen.map((ad) => fs.readFileSync(path.join(dizin, ad), 'utf8'))
    const sonuc = altAjanSonucu(is.skill, metinler)
    sonuc.agac = is.agac
    sonuclar.push(sonuc)
    console.log(
      `  ${sonuc.durum.padEnd(9)} ${sonuc.ad} · tur ${sonuc.tur} · tetik ${sonuc.tetik.dogru}/${sonuc.tetik.toplam} · ` +
        `tetiklemez ${sonuc.tetiklemez.dogru}/${sonuc.tetiklemez.toplam}` +
        (sonuc.olcemedi ? ` · OLCEMEDI ${sonuc.olcemedi}` : ''),
    )
  }
  return sonuclar
}

async function main() {
  if (altAjan && altAjan !== 'istem' && altAjan !== 'puan') {
    console.error('[skills-eval] --alt-ajan değeri istem ya da puan olmalı')
    process.exit(2)
  }
  if (altAjan && !dizinBayragi) {
    console.error('[skills-eval] --alt-ajan için --dizin=<klasör> ZORUNLU')
    process.exit(2)
  }
  // ETİKET + ÜZERİNE YAZMA KAPISI en başta: ağa ve kotaya dokunmadan önce (ALT-160).
  // İstem adımı rapor yazmaz; etiket yalnız rapor yazan koşularda zorunlu.
  const e = altAjan === 'istem' ? { etiket: 'istem' } : etiketCoz(bayraklar)
  if (e.hata) {
    console.error('[skills-eval] ' + e.hata)
    process.exit(2)
  }
  const damga = new Date().toISOString()
  const tarih = damga.slice(0, 10)
  const raporYolu = path.join(depoKoku, 'docs', 'audits', raporAdi(tarih, e.etiket))
  if (altAjan !== 'istem' && fs.existsSync(raporYolu)) {
    console.error(
      `[skills-eval] RAPOR ZATEN VAR, ÜZERİNE YAZILMAZ: docs/audits/${raporAdi(tarih, e.etiket)} — ` +
        'başka bir etiket ver ya da eski raporu bilerek taşı.',
    )
    process.exit(2)
  }
  const anahtar = process.env.ANTHROPIC_API_KEY || ''
  const agaclar = (agacBayragi ? [agacBayragi.split('=')[1]] : AGACLAR).map(agaciOku)

  const isler = []
  for (const a of agaclar) {
    for (const s of a.sinavlilar) {
      const sorgular = [...s.should_trigger, ...s.should_not_trigger]
      isler.push({ agac: a.agac, skill: s, sorgular, istem: istemKur(a.katalog, sorgular) })
    }
  }

  // ÖRNEKLEM: kota darken 71 skill yerine ilk N ile koş. Kesilen kısım SESSİZ kalmaz —
  // rapora `ornek` ve `atlanan` sayısı yazılır, yoksa "hepsi ölçüldü" sanılır.
  const tumIsSayisi = isler.length
  const ornek = ornekBayragi ? Math.max(1, Number(ornekBayragi.split('=')[1]) || 0) : 0
  let kosacak = ornek > 0 ? isler.slice(0, ornek) : isler

  // --skill=a,b: alt ajan kipinde yalnız verilen skill'ler. Var olmayan ad SESSİZ kalmaz.
  if (skillBayragi) {
    const istenen = skillBayragi.split('=')[1].split(',').map((s) => s.trim()).filter(Boolean)
    const mevcut = new Set(isler.map((i) => i.skill.ad))
    const yok = istenen.filter((s) => !mevcut.has(s))
    if (yok.length > 0) {
      console.error('[skills-eval] sınavlı skill bulunamadı (evals.json yok ya da ad yanlış): ' + yok.join(', '))
      process.exit(2)
    }
    kosacak = isler.filter((i) => istenen.includes(i.skill.ad))
  }

  if (altAjan === 'istem') {
    altAjanIstemYaz(kosacak, path.resolve(dizinBayragi.split('=')[1]))
    process.exit(0)
  }

  const arkaUc = altAjan === 'puan' ? 'alt-ajan' : arkaUcSec()
  const cikti = {
    damga,
    etiket: e.etiket,
    // Alt ajan kipinde modeli koşucu bilemez: elle verilen --model= BEYAN olarak yazılır, ölçüm sayılmaz.
    model: altAjan === 'puan' ? (modelBayragi ? modelBayragi.split('=')[1] : 'belirtilmedi') : MODEL,
    ...(altAjan === 'puan'
      ? {
          modelKaynagi: 'beyan (--model=), koşucu doğrulamadı',
          // Sınır (YTN-72): alt ajan, claude -p sade bayraklarının (araçsız, skill listesiz) tersine
          // oturumun skill listesini ve araçlarını taşıyabilir; sonuç CLI sınavıyla aynı sayılmaz,
          // yalnız aynı puanlama ve eşikle okunur.
          baglam: 'alt ajan oturum bağlamı (skill listesi/araçlar olabilir); claude -p sade bağlamından farklı',
        }
      : {}),
    arkaUc,
    kuru,
    ornek: ornek > 0 ? { kosan: kosacak.length, toplam: tumIsSayisi, atlanan: tumIsSayisi - kosacak.length } : null,
    agaclar: agaclar.map((a) => ({
      agac: a.agac,
      skill: a.katalog.length,
      sinavli: a.sinavlilar.length,
      sinavsiz: a.eksik,
    })),
    istek: isler.length,
    sonuclar: [],
  }

  if (isler.length === 0) {
    console.error('[skills-eval] SINAVLI SKILL YOK — ölçülecek bir şey bulunamadı.')
    yazRapor(cikti, raporYolu)
    process.exit(2)
  }

  if (kuru || arkaUc === 'yok') {
    const girisJetonu = kosacak.reduce((t, i) => t + jetonTahmini(i.istem), 0)
    const cikisJetonu = kosacak.reduce((t, i) => t + i.sorgular.length * 8, 0)
    cikti.tahmin = {
      istek: kosacak.length,
      girisJetonu,
      cikisJetonu,
      usd: maliyetTahmini({ girisJetonu, cikisJetonu, ...FIYAT }),
      not: 'TAHMIN (4 karakter ~ 1 jeton), olcum DEGIL',
    }
    const sebep = kuru ? 'KURU KOSU (--kuru)' : 'ATLANDI: ne ANTHROPIC_API_KEY var ne claude PATH te'
    cikti.atlandi = !kuru
    console.log(`[skills-eval] ${sebep}`)
    console.log(`  istek: ${kosacak.length} · giris jetonu ~${girisJetonu} · cikis ~${cikisJetonu}`)
    console.log(`  maliyet TAHMINI: ~$${cikti.tahmin.usd} / kosu (${MODEL})`)
    for (const a of cikti.agaclar) {
      console.log(`  ${a.agac}: skill ${a.skill} · sinavli ${a.sinavli} · sinavsiz ${a.sinavsiz.length}`)
    }
    yazRapor(cikti, raporYolu)
    // Anahtar yoksa SARI: kirmizi vermez (OPS hukmu 2026-09-12).
    process.exit(0)
  }

  let girisJetonu = 0
  let cikisJetonu = 0
  const basladi = Date.now()
  console.log(`[skills-eval] arka uc: ${arkaUc} · istek: ${kosacak.length}/${tumIsSayisi} · model: ${cikti.model}`)
  if (altAjan === 'puan') {
    cikti.sonuclar = altAjanPuanla(kosacak, path.resolve(dizinBayragi.split('=')[1]))
  }
  for (const is of altAjan === 'puan' ? [] : kosacak) {
    const y = arkaUc === 'api' ? await modeleSor(anahtar, is.istem) : cliyeSor(is.istem)
    if (y.kullanim) {
      girisJetonu += y.kullanim.input_tokens || 0
      cikisJetonu += y.kullanim.output_tokens || 0
    }
    const cevaplar = cevabiCoz(y.metin, is.sorgular.length)
    const n = is.skill.should_trigger.length
    const sonuc = puanla(is.skill, cevaplar.slice(0, n), cevaplar.slice(n))
    if (y.hata) sonuc.hata = y.hata
    sonuc.agac = is.agac
    cikti.sonuclar.push(sonuc)
    console.log(
      `  ${sonuc.durum.padEnd(9)} ${sonuc.ad} · tetik ${sonuc.tetik.dogru}/${sonuc.tetik.toplam} · ` +
        `tetiklemez ${sonuc.tetiklemez.dogru}/${sonuc.tetiklemez.toplam}` +
        (sonuc.olcemedi ? ` · OLCEMEDI ${sonuc.olcemedi}` : '') +
        (y.hata ? ` · ${y.hata}` : ''),
    )
  }

  const o = ozet(cikti.sonuclar)
  cikti.ozet = o
  cikti.sureSaniye = Number(((Date.now() - basladi) / 1000).toFixed(1))
  cikti.maliyet =
    arkaUc === 'api'
      ? {
          girisJetonu,
          cikisJetonu,
          usd: maliyetTahmini({ girisJetonu, cikisJetonu, ...FIYAT }),
          not: 'API usage alanlarindan OLCULDU',
        }
      : {
          girisJetonu: null,
          cikisJetonu: null,
          usd: null,
          // Uydurmak yerine "okunamadi" demek: CLI jeton kullanimini bildirmiyor.
          not:
            altAjan === 'puan'
              ? 'Alt ajan kipi jeton kullanimini bildirmez -> OLCULEMEDI'
              : 'CLI arka ucu jeton kullanimini bildirmez -> OLCULEMEDI (abonelikten gider)',
        }
  console.log(
    `[skills-eval] toplam ${o.toplam} · gecti ${o.gecti} · dustu ${o.dustu} · olcemedi ${o.olcemedi} · ` +
      `sure ${cikti.sureSaniye}s · maliyet ${cikti.maliyet.usd === null ? `olculemedi (${arkaUc})` : '$' + cikti.maliyet.usd}`,
  )
  yazRapor(cikti, raporYolu)
  process.exit(o.cikis)
}

function yazRapor(cikti, yol) {
  fs.mkdirSync(path.dirname(yol), { recursive: true })
  // 'wx': dosya bu arada (yarış) oluşmuşsa da üzerine YAZMAZ, hata verir.
  try {
    fs.writeFileSync(yol, JSON.stringify(cikti, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })
  } catch (err) {
    console.error('[skills-eval] rapor yazılamadı (üzerine yazma reddi ya da G/Ç): ' + (err && err.message))
    process.exit(2)
  }
  console.log('  rapor: ' + path.relative(depoKoku, yol).split(path.sep).join('/'))
}

main().catch((e) => {
  console.error('[skills-eval] BEKLENMEYEN: ' + (e && e.message))
  process.exit(2)
})
