#!/usr/bin/env node
/**
 * ALT-425 — master'da sırası gelen imaj derlemesi, AYNI iş akışının daha yeni bir master koşusu varken derlenmeli mi?
 *
 * Niçin: iki imaj iş akışı master push'ta `canli-db-imaj` grubunda `queue: max` ile FIFO sıralanır (ALT-380); her biri canlı veritabanını
 * okuyan bir `next build` koşar. Peş peşe birleşmede her commit'in imajı sırayla derlenirdi: 24 Aralık 13:00-13:05 UTC'de tek bir derleme 794 istek
 * attı. İş akışı düzeyinde en çok 1 çalışan + 1 bekleyen koşu kalır; sırası gelen koşunun arkasında daha yeni bir koşu bekliyorsa bu koşunun imajı o koşununkine
 * GİRER (master doğrusal): derlemek boşa yüktür ve bekleyenin yolunu tıkar. Kazanç: iş akışı başına, sırası gelen tek ara derleme.
 *
 * ⛔ DEĞİŞMEZLER (bekçi: INV-IMAJ-YENI-KOSU-1):
 *  1. EN YENİ koşu ASLA atlamaz: atlamak için kendisinden daha yeni, hâlâ bekleyen ya da çalışan bir koşu GEREKİR. Sonuç: siteye dokunan son sürüm her zaman derlenir.
 *  2. Yalnız `push` olayı ve `master` dalı atlar; PR, elle koşum ve başka dal her zaman derler.
 *  3. Yeni koşunun commit'i bu koşununkinin SOYUNDAN olmalı (GitHub compare: ahead). Doğrusal olmayan geçmişte (zorla itme) atlanmaz.
 *  4. KAPALI TARAF DERLEMEK: API hatası (15 sn zaman aşımı dahil), eksik girdi, ölçülemeyen her durum `atla=false`.
 *  4b. AÇLIK SINIRI: son BAŞARILI koşu 40 dakikadan eskiyse (ya da bilinmiyorsa) atlanmaz. Yoksa ortak sırada öteki akışın uzun derlemesi sürerken gelen her yeni push
 *     bekleyeni iptal ettirir ve hiçbir koşu derlemeyebilirdi. Bilinen bedel: A sağlam, B derlemeyi bozarsa ikisi de yayına çıkmaz (eski sürüm kalır; çare B'yi yeniden koşmak).
 *  5. Atlayan koşu BAŞARILI SAYILMAZ: koşu kendini iptal eder (`cancelled`). Başarılı sayılsaydı (a) `imaj-gerekli-mi.cjs` kıyas tabanı (son BAŞARILI koşu)
 *     derlenmemiş bir commit'e ilerler ve sonraki koşu o commit'in `src/` değişikliğini göremezdi; (b) `yeni-site-canli.yml` `workflow_run: success` ile tetiklenir
 *     ve hiç yayınlanmayacak bir sürümü 15 dakika beklerdi. İptal API'si başarısız olursa `atla=false` döner (derler).
 */
const fs = require('node:fs')

/** Hâlâ iş yapacak koşu durumları (completed hariç). */
const BEKLEYEN = new Set(['queued', 'in_progress', 'waiting', 'requested', 'pending'])

/** Son başarılı koşu bundan eskiyse atlanmaz (açlık sınırı, dakika). */
const ATLAMA_ESIGI_DK = 40

/** Her API çağrısının zaman aşımı (ms): asılı API ortak sırayı tutmasın; hata derlemeye düşer. */
const ISTEK_ZAMAN_ASIMI_MS = 15000

/**
 * SAF karar.
 * @param {{olay: string, dal: string, kosuNo: number, kosular: Array<{run_number:number,status:string,event:string,head_branch:string,head_sha:string}>, soyundan: (sha: string) => boolean}} g
 * @returns {{atla: boolean, neden: string, yeni?: {run_number:number, head_sha:string}}}
 */
function karar({ olay, dal, kosuNo, kosular, soyundan, sonBasariliYasDk = null }) {
  if (olay !== 'push') return { atla: false, neden: `olay ${olay}: her zaman derlenir` }
  if (dal !== 'master') return { atla: false, neden: `dal ${dal}: yalnız master atlar` }
  if (!Number.isInteger(kosuNo) || kosuNo <= 0) return { atla: false, neden: 'koşu numarası okunamadı' }
  if (!Array.isArray(kosular)) return { atla: false, neden: 'koşu listesi okunamadı' }
  const yeniler = kosular
    .filter((k) => k && k.event === 'push' && k.head_branch === 'master' && BEKLEYEN.has(k.status) && Number.isInteger(k.run_number) && k.run_number > kosuNo)
    .sort((a, b) => b.run_number - a.run_number)
  if (yeniler.length === 0) return { atla: false, neden: 'daha yeni bekleyen koşu yok: bu koşu en yeni, derlenir' }
  // AÇLIK SINIRI (bağımsız denetim, 24 Aralık): ortak sırada öteki akışın uzun derlemesi sürerken her yeni push bekleyeni iptal ettirirse hiçbir koşu derleyemezdi.
  // Son BAŞARILI koşu bu süreden eskiyse (ya da hiç yoksa/okunamadıysa) atlanmaz: en kötü durumda yayın bu süre kadar geride kalır.
  if (!Number.isFinite(sonBasariliYasDk) || sonBasariliYasDk > ATLAMA_ESIGI_DK) {
    return { atla: false, neden: `son başarılı koşu ${Number.isFinite(sonBasariliYasDk) ? Math.round(sonBasariliYasDk) + ' dk' : 'bilinmiyor'} önce (sınır ${ATLAMA_ESIGI_DK} dk): açlık önlemi, derlenir` }
  }
  const enYeni = yeniler[0]
  let soy = false
  try {
    soy = soyundan(enYeni.head_sha) === true
  } catch {
    soy = false
  }
  if (!soy) return { atla: false, neden: `koşu #${enYeni.run_number} bu commit'in soyundan doğrulanamadı: derlenir` }
  return { atla: true, neden: `daha yeni koşu #${enYeni.run_number} (${String(enYeni.head_sha).slice(0, 8)}) bekliyor ve bu commit'i içeriyor`, yeni: { run_number: enYeni.run_number, head_sha: enYeni.head_sha } }
}

const BASLIK = (token) => ({ authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' })

async function kosulariOku({ repo, token, dosya, fetchFn = fetch }) {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${dosya}/runs?branch=master&event=push&per_page=100`
  const yanit = await fetchFn(url, { headers: BASLIK(token), signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS) })
  if (!yanit.ok) throw new Error(`koşu listesi okunamadı: HTTP ${yanit.status}`)
  return (await yanit.json()).workflow_runs
}

/** `taban...yeni` karşılaştırması: yeni, tabanın ilerisindeyse (ya da aynıysa) soyundan sayılır. */
async function soyundanMi({ repo, token, taban, yeni, fetchFn = fetch }) {
  const yanit = await fetchFn(`https://api.github.com/repos/${repo}/compare/${taban}...${yeni}`, { headers: BASLIK(token), signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS) })
  if (!yanit.ok) throw new Error(`karşılaştırma okunamadı: HTTP ${yanit.status}`)
  const durum = (await yanit.json()).status
  return durum === 'ahead' || durum === 'identical'
}

async function iptalEt({ repo, token, kosuId, fetchFn = fetch }) {
  const yanit = await fetchFn(`https://api.github.com/repos/${repo}/actions/runs/${kosuId}/cancel`, { method: 'POST', headers: BASLIK(token), signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS) })
  return yanit.status === 202
}

/** Son BAŞARILI (tamamlanmış, conclusion=success) master koşusunun yaşı (dakika); yoksa ya da zaman okunamadıysa null. */
function sonBasariliYas(kosular, simdi) {
  const zamanlar = (Array.isArray(kosular) ? kosular : [])
    .filter((k) => k && k.event === 'push' && k.head_branch === 'master' && k.status === 'completed' && k.conclusion === 'success')
    .map((k) => Date.parse(k.updated_at))
    .filter(Number.isFinite)
  if (zamanlar.length === 0) return null
  return (simdi - Math.max(...zamanlar)) / 60000
}

async function olc(ortam, fetchFn = fetch, simdi = Date.now()) {
  const repo = ortam.GITHUB_REPOSITORY
  const token = ortam.GH_TOKEN
  const dosya = ortam.IMAJ_IS_AKISI_DOSYASI
  const olay = ortam.GITHUB_EVENT_NAME
  const dal = ortam.GITHUB_REF_NAME
  if (olay !== 'push' || dal !== 'master') return karar({ olay, dal, kosuNo: 0, kosular: [], soyundan: () => false })
  if (!repo || !token || !dosya) return { atla: false, neden: 'ortam eksik (repo, token ya da iş akışı dosyası)' }
  const kosuNo = Number(ortam.GITHUB_RUN_NUMBER)
  const kosular = await kosulariOku({ repo, token, dosya, fetchFn })
  // soyundan() eşzamanlı olmalı: önce karar için gereken tek commit'i bul, karşılaştırmayı bir kez yap.
  const aday = kosular
    .filter((k) => k && k.event === 'push' && k.head_branch === 'master' && BEKLEYEN.has(k.status) && k.run_number > kosuNo)
    .sort((a, b) => b.run_number - a.run_number)[0]
  let soy = false
  if (aday) soy = await soyundanMi({ repo, token, taban: ortam.GITHUB_SHA, yeni: aday.head_sha, fetchFn })
  const sonuc = karar({ olay, dal, kosuNo, kosular, soyundan: () => soy, sonBasariliYasDk: sonBasariliYas(kosular, simdi) })
  if (!sonuc.atla) return sonuc
  const iptalOldu = await iptalEt({ repo, token, kosuId: ortam.GITHUB_RUN_ID, fetchFn })
  if (!iptalOldu) return { atla: false, neden: `${sonuc.neden}; ama koşu iptal edilemedi, derlenir` }
  return sonuc
}

async function ana() {
  let sonuc
  try {
    sonuc = await olc(process.env)
  } catch (hata) {
    sonuc = { atla: false, neden: `ölçülemedi, derleniyor: ${hata.message}` }
  }
  console.log(`atla=${sonuc.atla} (${sonuc.neden})`)
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `atla=${sonuc.atla}\n`)
}

module.exports = { BEKLEYEN, ATLAMA_ESIGI_DK, ISTEK_ZAMAN_ASIMI_MS, sonBasariliYas, karar, kosulariOku, soyundanMi, iptalEt, olc }
if (require.main === module) ana()
