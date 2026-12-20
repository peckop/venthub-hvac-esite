#!/usr/bin/env bash
# apt-hardening.sh — koşucudaki apt'yi "sessizce asılmak" yerine "sınırlı sürede
# başarısız olmak" davranışına geçirir ve imajın hazır getirdiği Microsoft apt
# kaynağını devre dışı bırakır. Paket KURMAZ; yapılandırma yazar, kaynak dosyasını
# kenara alır (silmez).
#
# NİÇİN VAR (2026-08-19, ölçüldü — varsayılmadı)
# ---------------------------------------------
# admin-smoke işi üç bağımsız koşumda (32225114226 · 32225609438 · 32224496574)
# "Install Playwright Chromium" adımında ~24,5 dakika asılı kaldı ve 25 dakikalık
# iş bütçesini yiyip bitirdi. Günlük kökü açıkça gösteriyor: asılan şey tarayıcı
# indirmesi DEĞİL, `--with-deps` bayrağının çağırdığı apt.
#
#   Ign: http://azure.archive.ubuntu.com/ubuntu noble InRelease      (tekrar tekrar)
#   Hit: https://archive.ubuntu.com/ubuntu noble InRelease
#   Get:5 https://archive.ubuntu.com/ubuntu noble-security InRelease
#   ...  07:25:16'dan iptal anına kadar 24 dakika TEK SATIR ÇIKTI YOK
#
# Sağlıklı koşumda (32229863553) aynı adım 1 dakika 18 saniye sürüyor; içindeki
# ayrışma apt ~70 saniye, tarayıcı indirmesi ~8 saniye. Yani `ms-playwright`
# önbelleği toplam sürenin yalnız 8 saniyesine dokunur ve ASILMAYI ENGELLEMEZ —
# bu betik onun için var.
#
# AYNI SINIF BAŞKA İŞLERDE DE YAŞIYOR: supabase-migrate 2026-08-19'da
# "Install PostgreSQL client" adımında 27 dakika asılı kaldı ve prod migration'ı
# geciktirdi. Kusur bir iş akışının değil, KOŞUCUDAKİ apt'nin varsayılan
# davranışının: zaman aşımı yok, IPv6 önce deneniyor, tekrar yok.
#
# MICROSOFT KAYNAĞI NİÇİN DEVRE DIŞI (2026-12-17, ALT-334, ölçüldü)
# -----------------------------------------------------------------
# Koşucu imajı (ubuntu-26.04, sürüm 20261129.15) `packages.microsoft.com`'u apt
# kaynağı olarak hazır getiriyor. 2026-12-17'de `yeni-site` iş akışının `tarayici`
# işi (iş 154189351614, koşu 50019589377, ilgisiz bir PR) "Playwright Chromium
# (sistem bagimliliklariyla)" adımında iki denemede de `apt-get update` aşamasında
# düştü:
#
#   E: Failed to fetch https://packages.microsoft.com/ubuntu/26.04/prod/dists/resolute/InRelease  403  Forbidden
#   E: The repository 'https://packages.microsoft.com/ubuntu/26.04/prod resolute InRelease' is no longer signed.
#
# apt tek bir kaynağın alınamamasını `E:` hatası sayar ve `update` hata koduyla
# biter; yani bizim hiç kullanmadığımız bir depo bütün kurulum adımını kırmızı
# yapıyor (iki denemenin ikisinde de ölçüldü). Depo bu işin dışında kalmalı.
#
# Chromium bağımlılıklarının bu depoya ihtiyacı olmadığı:
#   - ÖLÇÜLDÜ: Playwright 1.65.2'nin `ubuntu26.04-x64` listesindeki chromium ve
#     tools paketleri (libnss3, libgbm1, libasound2t64, xvfb, fonts-liberation ...)
#     Ubuntu paket adlarıdır; listede Microsoft'a özgü (powershell, dotnet, msodbc
#     gibi) tek paket yok. Ayrıca e2e-smoke.yml içindeki ALT-38f ölçümü (88 başarılı
#     koşu): komutun YENİ kurduğu tek şey yazı tipleri, Chromium kütüphaneleri
#     imajda zaten var.
#   - TAHMİN: bu adların hepsi Ubuntu arşivinden çözülüyor (`apt-cache policy`
#     ile paket başına kaynak ÖLÇÜLMEDİ; günlük bu çalışmada indirilemedi).
#     Yanılıyorsak kurulum, eksik paketi ADIYLA söyleyerek düşer: sessiz yeşil yok.
#
# NE YAPAR: `sources.list.d` altındaki `.list` ve `.sources` dosyalarından etkin
# (yorum olmayan) bir satırında `packages.microsoft.com` geçenleri
# `<dosya>.venthub-devre-disi` adıyla kenara alır (apt yalnız `.list` ve `.sources`
# okur; dosya silinmez, geri almak için adı eski haline çevirmek yeter).
# `sources.list` içinde yalnız o satırlar yorumlanır, dosyanın kalanına dokunulmaz.
# Karma bir dosya (Microsoft + başka kaynak) bütünüyle kenara alınır ve uyarı
# basılır: yarım bırakılan dosya apt'yi yine kırardı. İkinci koşuda yapılacak iş
# kalmaz ("kaldirilacak kaynak yok"), betik idempotenttir.
#
# TEST KANCASI (dar): `VENTHUB_APT_DIZINI` apt kök dizinini değiştirir (varsayılan
# /etc/apt). Yalnız src/__tests__/conformance/ci-install-bounded.test.ts sahte bir
# kökle gerçek bash koşturmak için kullanır; iş akışlarında ayarlanmaz.
set -Eeuo pipefail

APT_DIZINI="${VENTHUB_APT_DIZINI:-/etc/apt}"
AYAR_DOSYASI="$APT_DIZINI/apt.conf.d/99-venthub-ci"
KAYNAK_DIZINI="$APT_DIZINI/sources.list.d"
SOURCES_LIST="$APT_DIZINI/sources.list"
MS_ANAHTAR='packages\.microsoft\.com'
KENAR_SONEKI='.venthub-devre-disi'

sudo tee "$AYAR_DOSYASI" >/dev/null <<'AYAR'
// VentHub CI — apt asılmasın, sınırlı sürede başarısız olsun (scripts/ci/apt-hardening.sh)
Acquire::ForceIPv4 "true";
Acquire::Retries "3";
Acquire::http::Timeout "20";
Acquire::https::Timeout "20";
Acquire::ftp::Timeout "20";
AYAR

echo "apt-hardening: $AYAR_DOSYASI yazildi"
sudo cat "$AYAR_DOSYASI"

# Etkin (ilk boşluksuz karakteri '#' olmayan) bir satırda Microsoft deposu geçiyor mu?
etkin_microsoft_var_mi() {
  grep -Eiq "^[[:space:]]*[^#[:space:]].*${MS_ANAHTAR}" "$1"
}

# Aynı dosyada Microsoft dışı etkin bir kaynak satırı (`deb ...` ya da deb822 `URIs:`) var mı?
baska_kaynak_var_mi() {
  # `grep -q` DEĞİL `-c`: pipefail altında -q erken çıkıp ilk grep'e SIGPIPE (141) bırakabilir.
  local sayi
  sayi="$(grep -Eiv "${MS_ANAHTAR}" "$1" | grep -Ec '^[[:space:]]*(deb|deb-src|URIs:)[[:space:]]' || true)"
  [ "${sayi:-0}" -gt 0 ]
}

kaldirilan=0

if [ -d "$KAYNAK_DIZINI" ]; then
  for dosya in "$KAYNAK_DIZINI"/*.list "$KAYNAK_DIZINI"/*.sources; do
    [ -f "$dosya" ] || continue
    etkin_microsoft_var_mi "$dosya" || continue
    if baska_kaynak_var_mi "$dosya"; then
      echo "::warning title=apt-hardening::$dosya Microsoft disinda kaynak da iceriyor; dosyanin tamami kenara aliniyor"
    fi
    sudo mv -f -- "$dosya" "$dosya$KENAR_SONEKI"
    echo "apt-hardening: Microsoft kaynagi kenara alindi: $dosya -> $dosya$KENAR_SONEKI"
    kaldirilan=$((kaldirilan + 1))
  done
fi

if [ -f "$SOURCES_LIST" ] && etkin_microsoft_var_mi "$SOURCES_LIST"; then
  satir_sayisi="$(grep -Eic "^[[:space:]]*[^#[:space:]].*${MS_ANAHTAR}" "$SOURCES_LIST")"
  sudo sed -i -E "/^[[:space:]]*[^#[:space:]].*${MS_ANAHTAR}/I s/^/# venthub-devre-disi: /" "$SOURCES_LIST"
  echo "apt-hardening: Microsoft kaynagi yorumlandi: $SOURCES_LIST ($satir_sayisi satir)"
  kaldirilan=$((kaldirilan + 1))
fi

if [ "$kaldirilan" -eq 0 ]; then
  echo "apt-hardening: kaldirilacak kaynak yok (packages.microsoft.com)"
else
  echo "apt-hardening: $kaldirilan Microsoft kaynagi devre disi birakildi"
fi
