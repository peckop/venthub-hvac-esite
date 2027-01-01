#!/usr/bin/env node
/**
 * OPS-1018: yeni sitenin `icerik_yazi` satırından TEK bağ satırını çıkarır (en küçük yazım paketi).
 * Amaç: 7 CA MD modeli ve seri taslağa çekilince `kanal-tipi-fan-nedir` yazısındaki "yuvarlak kanal fanları" liste satırı kalmasın.
 * Yalnız o satır ve `guncelleme_tarihi` değişir; başka cümle, başlık, özet, durum dokunulmaz. Tek yazım yolu `katalog_yukle` RPC'si.
 * Metin kaynağı `src/data/bilgiMerkezi/yazilar.ts` ile aynı satır silinir (aynı PR: rehber bağı PR'ı); bu betik yayındaki satırı ona eşitler.
 *
 * Varsayılan KURU KOŞU (RPC p_kuru_kosu=true, yedek yazılmaz, yazım yok). `--yaz` özgün satırı yedek dosyasına yazar, sonra günceller, sonra okuyup doğrular.
 * `--geri-al <yedek.json>` özgün satırı aynen geri yazar (silme yoktur).
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/yazi-baglanti-cikar.mjs --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const YAZI_KODU = 'kanal-tipi-fan-nedir'
export const HEDEF = 'vh:aile/vortice-vort-commercial-in-line-yuvarlak-kanal-fanlari'
export const YENI_TARIH = '2027-01-01'
export const KOLONLAR = [
  'kod', 'tur', 'raf', 'slug_tr', 'baslik_tr', 'ozet_tr', 'kart_ozeti_tr', 'govde',
  'yayin_tarihi', 'guncelleme_tarihi', 'tarih_gizli', 'okuma_dk', 'kaynak',
]

/** Gövde bloklarında HEDEF bağını taşıyan satırı çıkarır; tam olarak bir satır yoksa hata (sessiz geçilmez). Girdi değişmez. */
export function baglantiyiCikar(govde, hedef = HEDEF) {
  let silinen = 0
  const yeni = govde.map((blok) => {
    if (blok?.t !== 'md' || typeof blok.x !== 'string') return blok
    const satirlar = blok.x.split('\n')
    const kalan = satirlar.filter((s) => !s.includes(`(${hedef})`))
    silinen += satirlar.length - kalan.length
    return kalan.length === satirlar.length ? blok : { ...blok, x: kalan.join('\n') }
  })
  if (silinen !== 1) throw new Error(`${hedef}: gövdede ${silinen} satırda geçiyor (1 bekleniyordu)`)
  return yeni
}

/** Satır -> güncellenecek satır: yalnız `govde` ve `guncelleme_tarihi` değişir. */
export function guncelSatir(satir) {
  return { ...satir, govde: baglantiyiCikar(satir.govde), guncelleme_tarihi: YENI_TARIH }
}

export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--yaz') a.yaz = true
    else if (argv[i] === '--kiraci' && argv[i + 1]) a.kiraci = argv[++i]
    else if (argv[i] === '--cikti' && argv[i + 1]) a.cikti = argv[++i]
    else if (argv[i] === '--geri-al' && argv[i + 1]) a.geriAl = argv[++i]
    else throw new Error(`bilinmeyen argüman: ${argv[i]}`)
  }
  if (!a.kiraci) throw new Error('--kiraci gerekli')
  if (!a.cikti) throw new Error('--cikti gerekli (yedek dizini)')
  if (a.yaz && a.geriAl) throw new Error('--yaz ve --geri-al birlikte verilmez')
  return a
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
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
  const oku = async () => {
    const s = await istek(`icerik_yazi?select=${KOLONLAR.join(',')}&tenant_id=eq.${encodeURIComponent(a.kiraci)}&kod=eq.${YAZI_KODU}`)
    if (s.length !== 1) throw new Error(`${YAZI_KODU}: ${s.length} satır (1 bekleniyordu)`)
    return s[0]
  }
  const yukle = async (satir, kuru) => {
    const r = await istek('rpc/katalog_yukle', {
      method: 'POST',
      body: JSON.stringify({ p_tenant_id: a.kiraci, p_tablo: 'icerik_yazi', p_satirlar: [satir], p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
    })
    console.log(`icerik_yazi ${kuru ? 'kuru' : 'yazım'}: ${JSON.stringify(r.ozet)}`)
    if (!r.ok || r.ozet?.hata) {
      throw new Error((r.satirlar ?? []).filter((s) => s.hatalar?.length).map((s) => `satır ${s.sira}: ${s.hatalar.join('; ')}`).join('\n') || 'rapor başarısız')
    }
  }

  if (a.geriAl) {
    const yedek = JSON.parse(readFileSync(resolve(a.geriAl), 'utf8'))
    await yukle(yedek, false)
    const sonra = await oku()
    const tamam = JSON.stringify(sonra.govde) === JSON.stringify(yedek.govde) && sonra.guncelleme_tarihi === yedek.guncelleme_tarihi
    console.log(tamam ? 'GERİ ALMA DOĞRULANDI: gövde ve tarih yedekle aynı' : 'UYARI: geri alma sonrası satır yedekle aynı değil')
    if (!tamam) process.exitCode = 1
    return
  }

  const ozgun = await oku()
  const yeni = guncelSatir(ozgun)
  const once = ozgun.govde.map((b) => b.x ?? '').join('\n').split('\n').length
  const sonra = yeni.govde.map((b) => b.x ?? '').join('\n').split('\n').length
  console.log(`${YAZI_KODU}: ${once} satır → ${sonra} satır; tarih ${ozgun.guncelleme_tarihi} → ${yeni.guncelleme_tarihi}`)
  if (!a.yaz) {
    await yukle(yeni, true)
    console.log('KURU KOŞU: yazılmadı')
    return
  }
  mkdirSync(resolve(a.cikti), { recursive: true })
  const yedekYolu = join(resolve(a.cikti), `yedek-icerik-yazi-${YAZI_KODU}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  writeFileSync(yedekYolu, JSON.stringify(ozgun, null, 2))
  console.log(`yedek: ${yedekYolu}`)
  await yukle(yeni, false)
  const dogrula = await oku()
  const gecerli = !JSON.stringify(dogrula.govde).includes(HEDEF) && dogrula.guncelleme_tarihi === YENI_TARIH
  console.log(gecerli ? 'DOĞRULANDI: bağ satırı yok, tarih güncel' : 'UYARI: yazım sonrası satır beklenen gibi değil')
  if (!gecerli) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
