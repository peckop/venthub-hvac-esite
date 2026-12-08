#!/usr/bin/env node
// son-soz-gate — Stop kapısı (2026-08-26, Recep'in 10+ kez tekrarlanan şikâyeti üzerine)
//
// KURAL: Turda gerçek bir KULLANICI mesajı varsa, tur SON SÖZ KULLANICIYA yazılmış bir
// metin bloğuyla bitmek ZORUNDADIR — araç çağrısıyla değil. Cevabın araç çıktıları
// arasına gömülmesi ("satır arası not") bu kapıyla mekanik olarak imkânsızlaşır.
// Not bir mekanizma değildir; bu dosya o notun mekanizmasıdır.
const fs = require('fs');
const path = require('path');
const { kuyrukSatirlari } = require('./transkript-kuyrugu.cjs');

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  // §9.7: bozuk/boş stdin → fail-OPEN ama SESSİZ DEĞİL (turu bloklamaz, ölçemediğini söyler).
  let input;
  if (!String(raw).trim()) {
    process.stderr.write('[son-soz-gate] stdin okunamadi (bos), karisilmadi\n');
    process.exit(0);
  }
  try { input = JSON.parse(raw); } catch {
    process.stderr.write('[son-soz-gate] stdin okunamadi (bozuk JSON), karisilmadi\n');
    process.exit(0);
  }
  if (input.stop_hook_active) process.exit(0); // döngü koruması: kapı zaten devrede
  const tp = input.transcript_path;
  if (!tp || !fs.existsSync(tp)) process.exit(0);

  // Transkriptin kuyruğunu oku (son ~400 satır yeter: bir turun içi). ARC-83: dosya BÜTÜN okunmaz,
  // 1,78 GB'lık kayıtta readFileSync dizge sınırını aşıp kancayı çökertiyordu (kapı hiç çalışmıyordu).
  let satirlar;
  try {
    satirlar = kuyrukSatirlari(tp);
  } catch (e) {
    // §9.7: okunamayan kayıt → fail-OPEN ama SESSİZ DEĞİL.
    process.stderr.write('[son-soz-gate] transkript okunamadi (' + ((e && e.code) || (e && e.message) || 'bilinmeyen') + '), karisilmadi\n');
    process.exit(0);
  }
  if (satirlar.length === 0) {
    if (fs.statSync(tp).size > 0) {
      process.stderr.write('[son-soz-gate] transkript kuyrugunda tam satir yok (tek satir pencereyi asiyor), karisilmadi\n');
    }
    process.exit(0);
  }
  const kayitlar = [];
  for (const s of satirlar) { try { kayitlar.push(JSON.parse(s)); } catch { /* yut */ } }

  // ARC-377: insan/makine kararı ortak sınıflayıcıda; makine turunda (bildirim, pencere mesajı, zamanlanmış görev) kapı
  // karışmaz. Slash komutu, yapıştırılan metin ve sıkıştırma özeti insandır. Yüklenemezse eski katı kural.
  let insanMesaji;
  try {
    insanMesaji = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'istem-sinifi.cjs')).kayitInsanMi;
  } catch { /* aşağıdaki yedek */ }
  if (typeof insanMesaji !== 'function') {
    process.stderr.write('[son-soz-gate] istem-sinifi yuklenemedi, kati kural\n');
    insanMesaji = (k) => !!k && k.type === 'user' && !k.isMeta;
  }

  // Son insan mesajının konumu; yoksa (salt bildirim/cron turu) kapı karışmaz.
  let sonInsan = -1;
  kayitlar.forEach((k, i) => { if (insanMesaji(k)) sonInsan = i; });
  if (sonInsan === -1) process.exit(0);

  // Son insan mesajından SONRAKİ son asistan kaydını bul.
  let sonAsistan = null;
  for (let i = kayitlar.length - 1; i > sonInsan; i--) {
    if (kayitlar[i].type === 'assistant') { sonAsistan = kayitlar[i]; break; }
  }
  if (!sonAsistan) process.exit(0); // hiç asistan çıkışı yok — karışma (harness zaten üretir)

  const icerik = (sonAsistan.message && sonAsistan.message.content) || [];
  const sonBlok = Array.isArray(icerik) ? icerik[icerik.length - 1] : null;
  const metinle_bitti = sonBlok && sonBlok.type === 'text' && String(sonBlok.text || '').trim().length >= 50;

  if (!metinle_bitti) {
    console.error(
      '[son-soz-gate] KIRMIZI — turda kullanıcı mesajı var ama tur ona yazılmış metinle ' +
      'BİTMİYOR (son blok: ' + (sonBlok ? sonBlok.type : 'yok') + '). Kural: SON SÖZ ' +
      'KULLANICIYA. Şimdi, bu turdaki kullanıcı mesajlarını numaralayıp birebir kapatan, ' +
      'kendi başına eksiksiz bir kapanış cevabı yaz ve turu öyle bitir.'
    );
    process.exit(2); // Stop'u blokla → ajan devam edip cevabı yazmak zorunda
  }
  process.exit(0);
});
