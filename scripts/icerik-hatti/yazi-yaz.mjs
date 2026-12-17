#!/usr/bin/env node
/**
 * KTL-161: rehber yazılarını yeni sitenin icerik_yazi ve icerik_yazi_aile tablolarına yazar.
 * Metin kaynağı `src/data/bilgiMerkezi/yazilar.ts` (değiştirilmez); okuma süresi ve seri bağı prototipin
 * `assets/ornek/rehber.json` dosyasından (özeti sabit). Tek yazım yolu `katalog_yukle` RPC'sidir.
 *
 * Varsayılan KURU KOŞU. `--yaz` yazar (taslak); `--yaz --yayinla` yazıları ve bağları yayına alır.
 * `--yerel` veritabanına bağlanmadan yalnız satırları üretir ve sayar (migration birleşmeden önce).
 * Silme yoktur: geri alma, satırların `durum` değerini 'arsiv' yapmaktır.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/yazi-yaz.mjs --kiraci <uuid> [--yerel] [--yaz [--yayinla]]
 */
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const KUNYE_ADRESI = 'https://onizleme.venthub.com.tr/vitrin/assets/ornek/rehber.json'
export const KUNYE_OZETI = 'e1c79dbc3d080d7b24b20e9d656a2ba024930e717f91b791139e27ed5f9b57b8'

export function kunyeCoz(icerik, beklenen = KUNYE_OZETI) {
  const ozet = createHash('sha256').update(icerik).digest('hex')
  if (ozet !== beklenen) throw new Error(`rehber.json özeti uyuşmuyor (${ozet.slice(0, 12)}); prototip değişmiş, önce farkı oku`)
  return JSON.parse(Buffer.from(icerik).toString('utf8')).rehber
}

/** Yazı satırları ve seri bağları (kod ile; kimlikler yazımda çözülür). Eksik alan sessiz geçilmez. */
export function yaziSatirlari(yazilar, kunye) {
  const kunyeler = new Map(kunye.map((k) => [k.id, k]))
  const satirlar = []
  const baglar = []
  for (const y of yazilar) {
    const tr = y.diller.tr
    const k = kunyeler.get(y.kimlik)
    if (!tr) throw new Error(`${y.kimlik}: Türkçe metin yok`)
    if (!k) throw new Error(`${y.kimlik}: prototip künyesinde yok`)
    const baslik = /^# (.+)$/m.exec(tr.govde)?.[1].trim()
    if (!baslik) throw new Error(`${y.kimlik}: gövdede başlık (# ) yok`)
    const okuma = Number.parseInt(k.okuma?.tr ?? '', 10)
    if (!(okuma > 0)) throw new Error(`${y.kimlik}: okuma süresi okunamadı`)
    satirlar.push({
      kod: y.kimlik, tur: 'rehber', raf: y.konu, slug_tr: tr.slug, baslik_tr: baslik, ozet_tr: tr.ozet,
      kart_ozeti_tr: tr.kartOzeti, govde: [{ t: 'md', x: tr.govde }], yayin_tarihi: y.yayinTarihi,
      guncelleme_tarihi: y.guncellemeTarihi, tarih_gizli: y.tarihGizli === true, okuma_dk: okuma, kaynak: 'depo-yazilar',
    })
    for (const [i, aile] of (k.aileler ?? []).entries()) baglar.push({ yazi: y.kimlik, aile, sira: (i + 1) * 10 })
  }
  return { satirlar, baglar }
}

export function argumanlar(argv) {
  const a = { yaz: false, yayinla: false, yerel: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].replace(/^--/, '')
    if (argv[i].startsWith('--') && ad in a) a[ad] = true
    else if (argv[i] === '--kiraci' && argv[i + 1]) a.kiraci = argv[++i]
    else throw new Error(`bilinmeyen argüman: ${argv[i]}`)
  }
  if (a.yayinla && !a.yaz) throw new Error('--yayinla yalnız --yaz ile')
  if (a.yerel && a.yaz) throw new Error('--yerel yazmaz; --yaz ile birlikte verilmez')
  if (!a.kiraci) throw new Error('--kiraci gerekli')
  return a
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { YAZILAR } = await import('../../src/data/bilgiMerkezi/yazilar.ts')
  const yanit = await fetch(KUNYE_ADRESI, { cache: 'no-store' })
  if (!yanit.ok) throw new Error(`rehber.json: HTTP ${yanit.status}`)
  const { satirlar, baglar } = yaziSatirlari(YAZILAR, kunyeCoz(Buffer.from(await yanit.arrayBuffer())))
  console.log(`${satirlar.length} yazı · ${baglar.length} seri bağı · ${a.yerel ? 'YEREL' : a.yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  if (a.yerel) return

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, {
      ...secenek, headers: { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' },
    })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const oku = (tablo, kolon) => istek(`${tablo}?select=${kolon}&tenant_id=eq.${encodeURIComponent(a.kiraci)}`)
  const yukle = async (tablo, rows, kuru) => {
    const r = await istek('rpc/katalog_yukle', {
      method: 'POST',
      body: JSON.stringify({ p_tenant_id: a.kiraci, p_tablo: tablo, p_satirlar: rows, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
    })
    console.log(`${tablo} ${kuru ? 'kuru' : 'yazım'}: ${JSON.stringify(r.ozet)}`)
    if (!r.ok || r.ozet?.hata) {
      throw new Error((r.satirlar ?? []).filter((s) => s.hatalar?.length).map((s) => `satır ${s.sira}: ${s.hatalar.join('; ')}`).join('\n') || 'rapor başarısız')
    }
    return r
  }

  const aileler = new Map((await oku('katalog_aile', 'id,kod')).map((s) => [s.kod, s.id]))
  const eksik = [...new Set(baglar.filter((b) => !aileler.has(b.aile)).map((b) => b.aile))]
  if (eksik.length) throw new Error(`katalog_aile'de olmayan seri kodu: ${eksik.join(', ')}`)

  await yukle('icerik_yazi', satirlar, !a.yaz)
  const kimlik = new Map((await oku('icerik_yazi', 'id,kod')).map((s) => [s.kod, s.id]))
  const bagSatirlari = baglar.filter((b) => kimlik.has(b.yazi))
    .map((b) => ({ yazi_id: kimlik.get(b.yazi), aile_id: aileler.get(b.aile), sira: b.sira, kaynak: 'depo-yazilar' }))
  if (bagSatirlari.length) await yukle('icerik_yazi_aile', bagSatirlari, !a.yaz)
  else console.log('seri bağları: yazılar henüz yok; bağlar --yaz sırasında yazılır')
  if (!a.yayinla) return

  await yukle('icerik_yazi', satirlar.map((s) => ({ kod: s.kod, durum: 'yayinda' })), false)
  await yukle('icerik_yazi_aile', bagSatirlari.map((s) => ({ yazi_id: s.yazi_id, aile_id: s.aile_id, durum: 'yayinda' })), false)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
