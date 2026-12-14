#!/usr/bin/env node
/**
 * KTL-148 · Gölgede üretilen katalog paketini (paket.json) canlı katalog_* tablolarına katalog_yukle ile yükler.
 * Bayraksız koşu yalnız KURU KOŞUDUR (hiçbir satır yazılmaz). Yazım sahibin "yaz" sözünden sonra OPS tarafından koşulur.
 *
 *   node scripts/icerik-hatti/katalog-m2-canli.mjs --paket <paket.json> --kiraci <uuid> --cikti <klasör> [--yaz] [--izinli-hata N]
 *
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY. Değerler basılmaz.
 *
 * Kilitler:
 *  - İlk yükleme içindir: katalog_model boş değilse --yaz durur.
 *  - Hatalı ya da üst kaydı bulunamayan satır sayısı --izinli-hata'yı (varsayılan 0) aşarsa o tablo yazılmadan durur.
 *  - Eğri listesi ve atlanan modeller paket üretilirken belirlenir; bu betik paketi değiştirmez.
 *
 * Geri alma: satır silme veritabanında engelli. Yüklenen satırlar durum=taslak doğar, vitrinde görünmez;
 * düzeltme aynı iş anahtarıyla yeniden yüklemedir. Silmek gerekirse ayrı migration (ALTYAPI, sahip onayı).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const KIMLIK_ALANI = {
  katalog_ozellik: 'anahtar', katalog_marka: 'kod', katalog_kategori: 'kod', katalog_ust_aile: 'kod', katalog_aile: 'kod',
  katalog_model: 'sku', uygulama_kumesi: 'kod', uygulama_alani: 'kod', uygulama_mahal: 'kod', uygulama_bolumu: 'alan/kod',
}
const PARCA = 400

/** $ref atıflarını kimlik haritasıyla çözer; null alanlar gönderilmez. */
export function atifCoz(satir, harita) {
  const yeni = {}
  const eksik = []
  for (const [k, v] of Object.entries(satir)) {
    if (v && typeof v === 'object' && v.$ref) {
      const id = harita(v.$ref).get(v.anahtar.join('/'))
      if (id) yeni[k] = id
      else eksik.push(`${k}: ${v.$ref} "${v.anahtar.join('/')}" yok`)
    } else if (v !== null) yeni[k] = v
  }
  return { yeni, eksik }
}

/**
 * @param {{tablo: string, satirlar: object[]}[]} paket
 * @param {{yukle: (tablo: string, satirlar: object[], kuru: boolean) => Promise<any>,
 *          kimlikler: (tablo: string) => Promise<Map<string, string>>}} kapi
 */
export async function paketiYukle(paket, kapi, { yaz = false, izinliHata = 0 } = {}) {
  const rapor = []
  const hatalar = []
  for (const { tablo, satirlar } of paket) {
    const gerekli = new Set(satirlar.flatMap((s) => Object.values(s).filter((v) => v?.$ref).map((v) => v.$ref)))
    const haritalar = new Map()
    for (const t of gerekli) haritalar.set(t, await kapi.kimlikler(t))
    let temiz = []
    const oz = { tablo, gelen: satirlar.length, atif_yok: 0, hata: 0, ekle: 0, guncelle: 0, degismez: 0 }
    for (const satir of satirlar) {
      const { yeni, eksik } = atifCoz(satir, (t) => haritalar.get(t))
      if (eksik.length) { oz.atif_yok++; hatalar.push({ tablo, hatalar: eksik }) } else temiz.push(yeni)
    }
    // Önce tablonun tamamı önizlenir; rapor en çok 50 hatalı satır döndürdüğü için temiz kalana dek yinelenir.
    const gecen = []
    for (let i = 0; i < temiz.length; i += PARCA) {
      let parca = temiz.slice(i, i + PARCA)
      while (parca.length) {
        const r = await kapi.yukle(tablo, parca, true)
        const kotu = new Set()
        ;(r.satirlar || []).forEach((x, n) => {
          if (!x.hatalar?.length) return
          const sira = Number.isInteger(x.sira) ? x.sira - 1 : n
          kotu.add(sira)
          hatalar.push({ tablo, satir: parca[sira]?.sku ?? parca[sira]?.kod, hatalar: x.hatalar })
        })
        if (!kotu.size) {
          if (r.ozet?.hata) throw new Error(`${tablo}: önizleme ${r.ozet.hata} hata bildirdi ama satır vermedi`)
          if (!yaz) { oz.ekle += r.ozet?.ekle ?? 0; oz.guncelle += r.ozet?.guncelle ?? 0; oz.degismez += r.ozet?.degismez ?? 0 }
          break
        }
        oz.hata += kotu.size
        parca = parca.filter((_, n) => !kotu.has(n))
      }
      gecen.push(parca)
    }
    rapor.push(oz)
    if (!yaz) continue
    if (hatalar.length > izinliHata) return { rapor, hatalar, durdu: `${tablo}: hata ${hatalar.length} > izinli ${izinliHata}` }
    for (const parca of gecen) {
      if (!parca.length) continue
      const r = await kapi.yukle(tablo, parca, false)
      if (r.ozet?.hata) return { rapor, hatalar, durdu: `${tablo}: yazımda ${r.ozet.hata} hata` }
      oz.ekle += r.ozet?.ekle ?? 0; oz.guncelle += r.ozet?.guncelle ?? 0; oz.degismez += r.ozet?.degismez ?? 0
    }
  }
  return { rapor, hatalar, durdu: null }
}

function restKapisi(adres, anahtar, kiraci) {
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  async function iste(yol, secenek = {}) {
    const r = await fetch(`${adres}/rest/v1/${yol}`, { ...secenek, headers: { ...baslik, ...secenek.headers } })
    const metin = await r.text()
    if (!r.ok) throw new Error(`${yol.split('?')[0]} ${r.status}: ${metin.slice(0, 300)}`)
    return metin ? JSON.parse(metin) : null
  }
  async function hepsi(yol) {
    const cikti = []
    for (let bas = 0; ; bas += 1000) {
      const parca = await iste(yol, { headers: { Range: `${bas}-${bas + 999}` } })
      cikti.push(...parca)
      if (parca.length < 1000) return cikti
    }
  }
  return {
    yukle: (tablo, satirlar, kuru) => iste('rpc/katalog_yukle', {
      method: 'POST',
      body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'unopim_paketi', p_kuru_kosu: kuru }),
    }),
    async kimlikler(tablo) {
      const alan = KIMLIK_ALANI[tablo]
      if (!alan) throw new Error(`atıf anahtarı bilinmiyor: ${tablo}`)
      const sec = tablo === 'uygulama_bolumu' ? 'id,kod,uygulama_alani(kod)' : `id,${alan}`
      const satirlar = await hepsi(`${tablo}?select=${sec}&tenant_id=eq.${kiraci}&order=id`)
      return new Map(satirlar.map((s) => [tablo === 'uygulama_bolumu' ? `${s.uygulama_alani.kod}/${s.kod}` : String(s[alan]), s.id]))
    },
    modelSayisi: async () => (await iste(`katalog_model?select=id&tenant_id=eq.${kiraci}&limit=1`)).length,
  }
}

async function main() {
  const arg = (ad) => { const i = process.argv.indexOf(`--${ad}`); return i > -1 ? process.argv[i + 1] : undefined }
  const paketYolu = arg('paket')
  const kiraci = arg('kiraci')
  const cikti = arg('cikti')
  const yaz = process.argv.includes('--yaz')
  const izinliHata = Number(arg('izinli-hata') ?? 0)
  if (!paketYolu || !/^[0-9a-f-]{36}$/.test(kiraci || '') || !cikti) throw new Error('--paket, --kiraci <uuid> ve --cikti zorunlu')
  const adres = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!adres || !anahtar) throw new Error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortamda olmalı')
  const kapi = restKapisi(adres, anahtar, kiraci)
  if (yaz && (await kapi.modelSayisi()) > 0) throw new Error('katalog_model boş değil: bu betik yalnız ilk yükleme içindir')
  const paket = JSON.parse(readFileSync(paketYolu, 'utf8'))
  const sonuc = await paketiYukle(paket, kapi, { yaz, izinliHata })
  mkdirSync(cikti, { recursive: true })
  const dosya = join(cikti, `${yaz ? 'yazim' : 'kuru'}-gunlugu-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  writeFileSync(dosya, JSON.stringify(sonuc, null, 1))
  for (const r of sonuc.rapor) console.log(JSON.stringify(r))
  console.log(`${yaz ? 'YAZIM' : 'KURU KOŞU'} · hata ${sonuc.hatalar.length} · ${sonuc.durdu ? `DURDU: ${sonuc.durdu}` : 'tamamlandı'} · günlük ${dosya}`)
  if (sonuc.durdu) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(2) })
}
