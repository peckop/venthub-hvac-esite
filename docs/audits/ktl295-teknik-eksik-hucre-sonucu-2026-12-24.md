# KTL-295 (onay 899) teknik eksik hücre paketi sonucu, 24 Aralık 2026

> Ölçüm tarihi: 24 Aralık 2026 (salt okuma; canlı katalog_model.teknik, UnoPIM dökümü 23 Aralık, prototip 24 Aralık kopyası). Kart: KTL-295 (OPS onay 899). Sonuç: paket 0 hücre; KTL-294 ham "eksik" sayısı canlıdaki eşdeğer anahtarlar yüzünden şişmişti (gerçek boş 196, UnoPIM dökümünde değeri yok). Geri çekilen KTL-282 paketi ve kapı: scripts/db/product-data/onayli-duzeltme-kapisi.mjs.

KTL-294 ham "eksik 1.595" sayısı yanlış okundu: prototip alanlarının veritabanı anahtar listesi canlıdaki eşdeğer anahtarları kapsamıyordu. Canlıda aile anahtarlarıyla yeniden sayım:

| Alan | Ham eksik | Canlıda başka anahtarda dolu | Gerçek boş | UnoPIM dökümünde değer |
|---|---|---|---|---|
| Basınç | 549 | 549 (max_pressure_pa vb.; 546 değer eşit, 3 farklı) | 0 | – |
| Ölçü | 347 | 308 (size_a..d_mm vb.) | 39 | 0 |
| Lw | 127 | 127 (noise_lwa_db, 127 eşit) | 0 | – |
| Yalıtım | 227 | 227 (224 eşit, 3 farklı) | 0 | – |
| SEC | 80 | 80 (sec_kwh_m2_yil, eşit) | 0 | – |
| Ömür | 48 | 48 (motor_life_h, eşit) | 0 | – |
| Gerilim | 35 | 35 (canlıda aralık anahtarı; 33 satır prototip föyünde 3 ve 200 gibi anlamsız değer) | 0 | – |
| Montaj | 8 | 8 | 0 | – |
| Ses | 54 | 0 | 54 | 0 (ses gerekçeli: KTL-235) |
| Pervane | 43 | 0 | 43 | 0 |
| Besleme | 26 | 3 | 23 | 0 |
| Akım | 18 | 0 | 18 | 0 |
| Güç | 24 | 14 | 10 | 0 |
| Sıcaklık | 4 | 0 | 4 | 0 |
| Faz | 4 | 0 | 4 | 0 |
| ATEX | 1 | 0 | 1 | 0 |
| **Toplam** | **1.595** | **1.399** | **196** | **0** |

Sonuç: OPS kuralı (canlıda boş + UnoPIM dökümünde prototiple aynı değer) 0 hücre verir; paket 0 hücre, PR yok. 196 gerçek boş hücre UnoPIM dökümünde değerli değil; yazılacaksa prototip föy değeri tek kaynak olur (UnoPIM referansı kuralına aykırı), karar OPS'ta.

## Dolu-farklı 323 satır, UnoPIM ile üçlü sınıf

| Sınıf | Satır |
|---|---|
| Prototip yanlış (canlı = UnoPIM ≠ prototip) | 193 |
| Canlı yanlış görünen (UnoPIM = prototip ≠ canlı) | 6 |
| UnoPIM'de değer yok | 80 |
| Ölçek/biçim gürültüsü | 44 |

## Canlı yanlış görünen (6 hücre, UnoPIM = prototip)

| SKU | Alan | Prototip | Canlı | UnoPIM |
|---|---|---|---|---|
| VRT-17164 | ip | IP44 | IPX5 (ip_rating) | IP44 |
| VRT-17165 | ip | IP44 | IPX5 (ip_rating) | IP44 |
| VRT-17166 | ip | IP44 | IPX5 (ip_rating) | IP44 |
| VRT-65156 | gerilim | 400 | 380 (voltage_v) | 400 |
| VRT-65157 | gerilim | 400 | 380 (voltage_v) | 400 |
| VRT-65158 | gerilim | 400 | 380 (voltage_v) | 400 |

## Prototip yanlış (KTL-291 düzeltme paketine), alan sayımı

- guc: 15
- akim: 27
- gerilim: 10
- agirlik: 53
- devir: 15
- ses: 33
- esanjor: 1
- cap: 1
- debi: 5
- yalitim: 20
- ip: 3
- havaHizi: 8
- basinc: 2

## Prototip yanlış satırlar (tam liste)

| SKU | Alan | Prototip | Canlı=UnoPIM (anahtar) |
|---|---|---|---|
| NIC-11901 | guc | 147000 W | 456 (max_absorbed_power_w) |
| NIC-11902 | guc | 420000 W | 902 (max_absorbed_power_w) |
| NIC-11907 | guc | 550000 W | 1494 (max_absorbed_power_w) |
| NIC-11911 | guc | 300000 W | 811 (max_absorbed_power_w) |
| NIC-11912 | guc | 373000 W | 1165 (max_absorbed_power_w) |
| NIC-11913 | guc | 300000 W | 877 (max_absorbed_power_w) |
| NIC-11916 | guc | 373000 W | 1141 (max_absorbed_power_w) |
| NIC-11920 | guc | 1100000 W | 2132 (max_absorbed_power_w) |
| NIC-11921 | guc | 1500000 W | 3863 (max_absorbed_power_w) |
| SEA-51152000 | akim | 1.09 A | 0.63 (absorbed_current_a) |
| SEA-51153000 | akim | 1.64 A | 0.94 (absorbed_current_a) |
| SEA-51153003 | akim | 2.1 A | 1.2 (absorbed_current_a) |
| SEA-51201000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-51202000 | akim | 1.09 A | 0.63 (absorbed_current_a) |
| SEA-51203000 | akim | 2.85 A | 1.64 (absorbed_current_a) |
| SEA-51203001 | akim | 4.02 A | 2.31 (absorbed_current_a) |
| SEA-51203003 | akim | 3.46 A | 2 (absorbed_current_a) |
| SEA-51252000 | akim | 1.85 A | 1.06 (absorbed_current_a) |
| SEA-51252003 | akim | 1.94 A | 1.12 (absorbed_current_a) |
| SEA-51253000 | akim | 7.56 A | 4.35 (absorbed_current_a) |
| SEA-51253001 | akim | 5.32 A | 3.06 (absorbed_current_a) |
| SEA-51253003 | akim | 8.7 A | 5 (absorbed_current_a) |
| SEA-51301000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-51302000 | akim | 4.32 A | 2.48 (absorbed_current_a) |
| SEA-51351000 | akim | 8.85 A | 5.09 (absorbed_current_a) |
| SEA-51352400 | akim | 13.8 A | 7.95 (absorbed_current_a) |
| SEA-61102000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-61102000 | agirlik | 4.17 kg | 4 (weight_kg) |
| SEA-61102003 | agirlik | 6 kg | 4.33 (weight_kg) |
| SEA-61103000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-61103000 | agirlik | 4.17 kg | 4.33 (weight_kg) |
| SEA-61103003 | devir | 2800 d/dk | 2870 (rpm_max) |
| SEA-61103003 | guc | 120 W | 90 (max_absorbed_power_w) |
| SEA-61103003 | gerilim | 230 V | 400 (voltage_v) |
| SEA-61103003 | agirlik | 6.2 kg | 4.33 (weight_kg) |
| SEA-61103010 | agirlik | 3.8 kg | 4.43 (weight_kg) |
| SEA-61103110 | devir | 1200 d/dk | 1400 (rpm_max) |
| SEA-61103110 | agirlik | 2.75 kg | 2.7 (weight_kg) |
| SEA-61122000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-61122000 | agirlik | 7.5 kg | 7.3 (weight_kg) |
| SEA-61122003 | gerilim | 230 V | 400 (voltage_v) |
| SEA-61122003 | agirlik | 12 kg | 13.6 (weight_kg) |
| SEA-61122010 | devir | 1500 d/dk | 1450 (rpm_max) |
| SEA-61122010 | agirlik | 7.84 kg | 7.03 (weight_kg) |
| SEA-61123000 | agirlik | 7.54 kg | 7.4 (weight_kg) |
| SEA-61123003 | agirlik | 9.75 kg | 16.6 (weight_kg) |
| SEA-61123010 | agirlik | 7.54 kg | 7.53 (weight_kg) |
| SEA-61143000 | agirlik | 13.3 kg | 15.8 (weight_kg) |
| SEA-61143003 | agirlik | 13.2 kg | 23.1 (weight_kg) |
| SEA-61143010 | agirlik | 13.73 kg | 12.8 (weight_kg) |
| SEA-61163000 | agirlik | 23.2 kg | 20.59 (weight_kg) |
| SEA-61163003 | agirlik | 20.2 kg | 33.7 (weight_kg) |
| SEA-61183000 | agirlik | 70.4 kg | 22.6 (weight_kg) |
| SEA-61183003 | agirlik | 7.7 kg | 20.59 (weight_kg) |
| SEA-71201000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-71201000 | agirlik | 12.4 kg | 21.7 (weight_kg) |
| SEA-71201003 | agirlik | 22.3 kg | 20.5 (weight_kg) |
| SEA-71202000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-71202000 | agirlik | 12.5 kg | 21 (weight_kg) |
| SEA-71202003 | agirlik | 12 kg | 22.8 (weight_kg) |
| SEA-71202010 | agirlik | 12.75 kg | 35 (weight_kg) |
| SEA-71203000 | agirlik | 15.93 kg | 23.4 (weight_kg) |
| SEA-71203001 | agirlik | 16.93 kg | 26 (weight_kg) |
| SEA-71203003 | agirlik | 16.9 kg | 24 (weight_kg) |
| SEA-71203010 | agirlik | 13.93 kg | 42.65 (weight_kg) |
| SEA-71251000 | agirlik | 13.1 kg | 21.4 (weight_kg) |
| SEA-71251003 | agirlik | 29 kg | 25.5 (weight_kg) |
| SEA-71252000 | agirlik | 13.6 kg | 21.2 (weight_kg) |
| SEA-71252003 | agirlik | 14.6 kg | 25.5 (weight_kg) |
| SEA-71252010 | agirlik | 14.2 kg | 23 (weight_kg) |
| SEA-71252055 | agirlik | 14.7 kg | 35.75 (weight_kg) |
| SEA-71253000 | agirlik | 26.2 kg | 41.2 (weight_kg) |
| SEA-71253003 | akim | 8.7 A | 5 (absorbed_current_a) |
| SEA-71253003 | agirlik | 23.2 kg | 35 (weight_kg) |
| SEA-71301000 | gerilim | 230 V | 400 (voltage_v) |
| SEA-71301000 | agirlik | 21.3 kg | 43.5 (weight_kg) |
| SEA-71302000 | agirlik | 23.8 kg | 45.5 (weight_kg) |
| SEA-71302003 | agirlik | 23.3 kg | 42.65 (weight_kg) |
| SEA-71302010 | agirlik | 23.3 kg | 41.8 (weight_kg) |
| VRT-10911 | ses | 57 dB(A) | 23.1 (noise_lpa_3m_db) |
| VRT-10911 | agirlik | 23 kg | 22 (weight_kg) |
| VRT-10930 | ses | 57.2 dB(A) | 26.3 (noise_lpa_3m_db) |
| VRT-10930 | esanjor | 87 % | 87.9 (thermal_efficiency_pct) |
| VRT-10930 | agirlik | 14.7 kg | 15 (weight_kg) |
| VRT-11313 | agirlik | 1.5 kg | 0.6 (weight_kg) |
| VRT-12101 | ses | 57 dB(A) | 25.2 (noise_lpa_3m_db) |
| VRT-12106 | ses | 57 dB(A) | 23.1 (noise_lpa_3m_db) |
| VRT-12106 | agirlik | 23 kg | 22 (weight_kg) |
| VRT-12219 | ses | 46 dB(A) | 36 (noise_lpa_3m_db) |
| VRT-12219 | cap | 100 mm | 125 (diameter_mm) |
| VRT-15260 | debi | 5250 m³/h | 5260 (max_delivery_m3h) |
| VRT-15261 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15262 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15263 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15264 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15265 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15266 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15267 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15271 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15272 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15273 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15274 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15275 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15276 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15277 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15278 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15279 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-15301 | debi | 2580 m³/h | 2590 (max_delivery_m3h) |
| VRT-15301 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15302 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15303 | yalitim | sınıf F  | Class F (insulation_class) |
| VRT-15304 | guc | 220 W | 250 (rated_power_w) |
| VRT-15306 | guc | 560 W | 750 (rated_power_w) |
| VRT-15311 | yalitim | sınıf B  | Class F (insulation_class) |
| VRT-16257 | ses | 48.1 dB(A) | 58.9 (noise_lpa_3m_db) |
| VRT-16257 | devir | 2700 d/dk | 3300 (rpm_max) |
| VRT-16257 | agirlik | 8 kg | 7.5 (weight_kg) |
| VRT-16258 | ses | 48.1 dB(A) | 58.9 (noise_lpa_3m_db) |
| VRT-16258 | devir | 2700 d/dk | 3220 (rpm_max) |
| VRT-16258 | agirlik | 8 kg | 7.5 (weight_kg) |
| VRT-16259 | devir | 2700 d/dk | 3250 (rpm_max) |
| VRT-16277 | ses | 52 dB(A) | 42.6 (noise_lpa_3m_db) |
| VRT-16277 | devir | 2700 d/dk | 3335 (rpm_max) |
| VRT-16277 | agirlik | 3.5 kg | 4.8 (weight_kg) |
| VRT-16278 | ses | 47 dB(A) | 42.4 (noise_lpa_3m_db) |
| VRT-16278 | devir | 2700 d/dk | 3280 (rpm_max) |
| VRT-16278 | agirlik | 3.5 kg | 4.8 (weight_kg) |
| VRT-16279 | ses | 48.1 dB(A) | 47.4 (noise_lpa_3m_db) |
| VRT-16279 | devir | 2700 d/dk | 3365 (rpm_max) |
| VRT-16279 | agirlik | 5.3 kg | 7.5 (weight_kg) |
| VRT-16280 | devir | 2700 d/dk | 3280 (rpm_max) |
| VRT-16280 | akim | 1 A | 1.25 (absorbed_current_a) |
| VRT-16281 | ses | 53.2 dB(A) | 44.6 (noise_lpa_3m_db) |
| VRT-16281 | devir | 2700 d/dk | 3380 (rpm_max) |
| VRT-16281 | agirlik | 5.7 kg | 8 (weight_kg) |
| VRT-17143 | akim | 0.07 A | 0.11 (absorbed_current_a) |
| VRT-17144 | devir | 2030 d/dk | 2450 (rpm_max) |
| VRT-17158 | ses | 36.1 dB(A) | 68.2 (noise_lpa_3m_db) |
| VRT-17159 | ses | 31.8 dB(A) | 65.1 (noise_lpa_3m_db) |
| VRT-17160 | ses | 26.1 dB(A) | 35.3 (noise_lpa_3m_db) |
| VRT-17161 | ses | 25 dB(A) | 34.7 (noise_lpa_3m_db) |
| VRT-17162 | ses | 30.7 dB(A) | 40.8 (noise_lpa_3m_db) |
| VRT-17164 | ses | 40.2 dB(A) | 48 (noise_lpa_3m_db) |
| VRT-17164 | guc | 95 W | 110 (max_absorbed_power_w) |
| VRT-17165 | ses | 40.1 dB(A) | 53.4 (noise_lpa_3m_db) |
| VRT-17166 | ses | 45.4 dB(A) | 58.4 (noise_lpa_3m_db) |
| VRT-17167 | ses | 44.5 dB(A) | 71.9 (noise_lpa_3m_db) |
| VRT-17168 | ses | 43.4 dB(A) | 71.3 (noise_lpa_3m_db) |
| VRT-17169 | ses | 47.5 dB(A) | 75.3 (noise_lpa_3m_db) |
| VRT-17170 | ses | 27.4 dB(A) | 38.1 (noise_lpa_3m_db) |
| VRT-17171 | ses | 31.3 dB(A) | 37.5 (noise_lpa_3m_db) |
| VRT-17172 | ses | 30.2 dB(A) | 40.7 (noise_lpa_3m_db) |
| VRT-17174 | ses | 38.6 dB(A) | 48 (noise_lpa_3m_db) |
| VRT-17176 | ses | 44.8 dB(A) | 56.5 (noise_lpa_3m_db) |
| VRT-17178 | ses | 31.6 dB(A) | 63.9 (noise_lpa_3m_db) |
| VRT-17179 | ses | 41.9 dB(A) | 70.3 (noise_lpa_3m_db) |
| VRT-17180 | debi | 1060 m³/h | 1135 (max_delivery_m3h) |
| VRT-17180 | ses | 52.5 dB(A) | 55.4 (noise_lpa_3m_db) |
| VRT-17180 | devir | 2140 d/dk | 2710 (rpm_max) |
| VRT-17180 | guc | 145 W | 110 (max_absorbed_power_w) |
| VRT-17180 | akim | 0.64 A | 0.49 (absorbed_current_a) |
| VRT-17180 | ip | IP44  | IPX5 (ip_rating) |
| VRT-17181 | debi | 1350 m³/h | 1470 (max_delivery_m3h) |
| VRT-17181 | ses | 59.1 dB(A) | 58 (noise_lpa_3m_db) |
| VRT-17181 | devir | 2550 d/dk | 2730 (rpm_max) |
| VRT-17181 | guc | 180 W | 150 (max_absorbed_power_w) |
| VRT-17181 | akim | 0.78 A | 0.65 (absorbed_current_a) |
| VRT-17181 | ip | IP44  | IPX5 (ip_rating) |
| VRT-17182 | debi | 2590 m³/h | 2740 (max_delivery_m3h) |
| VRT-17182 | ses | 63.4 dB(A) | 62.2 (noise_lpa_3m_db) |
| VRT-17182 | devir | 2690 d/dk | 2710 (rpm_max) |
| VRT-17182 | ip | IP44  | IPX5 (ip_rating) |
| VRT-17183 | ses | 41.8 dB(A) | 70 (noise_lpa_3m_db) |
| VRT-40703 | akim | 0.44 A | 0.45 (absorbed_current_a) |
| VRT-40903 | akim | 0.9 A | 0.95 (absorbed_current_a) |
| VRT-41219 | akim | 0.9 A | 0.92 (absorbed_current_a) |
| VRT-65155 | havaHizi | 8.5 m/s | 9.5 (airflow_speed_max_ms) |
| VRT-65155 | akim | 26.78 A | 28 (absorbed_current_a) |
| VRT-65156 | havaHizi | 8.5 m/s | 9.5 (airflow_speed_max_ms) |
| VRT-65156 | akim | 8.89 A | 10 (absorbed_current_a) |
| VRT-65157 | havaHizi | 8.5 m/s | 9.5 (airflow_speed_max_ms) |
| VRT-65157 | akim | 11.84 A | 13 (absorbed_current_a) |
| VRT-65158 | havaHizi | 8.5 m/s | 9.5 (airflow_speed_max_ms) |
| VRT-65158 | akim | 14.77 A | 18 (absorbed_current_a) |
| VRT-65195 | havaHizi | 9 m/s | 11 (airflow_speed_max_ms) |
| VRT-65196 | havaHizi | 9 m/s | 11 (airflow_speed_max_ms) |
| VRT-65197 | havaHizi | 9 m/s | 11 (airflow_speed_max_ms) |
| VRT-65198 | havaHizi | 9 m/s | 11 (airflow_speed_max_ms) |
| VRT-CA-IL-4020-ES-RECT | agirlik | 11.5 kg | 7.5 (weight_kg) |
| VRT-CA-IL-6040-ES-RECT | agirlik | 25.5 kg | 20.5 (weight_kg) |
| VRT-CA-IL-8060-ES-RECT | agirlik | 48 kg | 42 (weight_kg) |
| VRT-HP-500-D | basinc | 29 Pa | 1092 (max_static_pressure_pa) |
| VRT-HP-630-D | basinc | 63 Pa | 2350 (max_static_pressure_pa) |

## UnoPIM'de değer olmayan dolu-farklı (80)

- AVE-30100 akim: prototip 1.2 A, canlı 0.71 (absorbed_current_a)
- AVE-30101 akim: prototip 1 A, canlı 0.55 (absorbed_current_a)
- AVE-30102 akim: prototip 3 A, canlı 1.75 (absorbed_current_a)
- AVE-80141 motorGucu: prototip 0.37 kW, canlı 370 (permissible_motor_power_w)
- AVE-ENKEC250 debi: prototip 1.64 m³/h, canlı 1640 (max_delivery_m3h)
- AVE-ENKEC310 debi: prototip 3.16 m³/h, canlı 3160 (max_delivery_m3h)
- AVE-ENKEC355 debi: prototip 4.89 m³/h, canlı 4890 (max_delivery_m3h)
- AVE-ENKEC450 debi: prototip 6.955 m³/h, canlı 6955 (max_delivery_m3h)
- AVE-ENKEC500 debi: prototip 13.85 m³/h, canlı 13850 (max_delivery_m3h)
- AVE-ENKEC560 debi: prototip 16.1 m³/h, canlı 16100 (max_delivery_m3h)
- AVE-ENKEC630 debi: prototip 18.6 m³/h, canlı 18600 (max_delivery_m3h)
- DAN-80101 motorGucu: prototip 0.37 kW, canlı 370 (permissible_motor_power_w)
- DAN-80102 motorGucu: prototip 1.5 kW, canlı 1500 (permissible_motor_power_w)
- DAN-80103 motorGucu: prototip 2.2 kW, canlı 2200 (permissible_motor_power_w)
- DAN-80104 motorGucu: prototip 3 kW, canlı 3000 (permissible_motor_power_w)
- DAN-80105 motorGucu: prototip 4 kW, canlı 4000 (permissible_motor_power_w)
- DAN-80106 motorGucu: prototip 5.5 kW, canlı 5500 (permissible_motor_power_w)
- DAN-80107 motorGucu: prototip 7.5 kW, canlı 7500 (permissible_motor_power_w)
- DAN-80108 motorGucu: prototip 11 kW, canlı 11000 (permissible_motor_power_w)
- DAN-80109 motorGucu: prototip 15 kW, canlı 15000 (permissible_motor_power_w)
- DAN-80110 motorGucu: prototip 18.5 kW, canlı 18500 (permissible_motor_power_w)
- DAN-80111 motorGucu: prototip 22 kW, canlı 22000 (permissible_motor_power_w)
- DAN-80112 motorGucu: prototip 30 kW, canlı 30000 (permissible_motor_power_w)
- DAN-80113 motorGucu: prototip 37 kW, canlı 37000 (permissible_motor_power_w)
- DAN-80114 motorGucu: prototip 45 kW, canlı 45000 (permissible_motor_power_w)
- DAN-80115 motorGucu: prototip 55 kW, canlı 55000 (permissible_motor_power_w)
- DAN-80116 motorGucu: prototip 75 kW, canlı 75000 (permissible_motor_power_w)
- DAN-80117 motorGucu: prototip 90 kW, canlı 90000 (permissible_motor_power_w)
- NIC-11909 yalitim: prototip F , canlı Class F (insulation_class)
- SEA-51151000 akim: prototip 1.22 A, canlı 0.7 (absorbed_current_a)
- SEA-51152003 akim: prototip 1.13 A, canlı 0.65 (absorbed_current_a)
- SEA-51201000 akim: prototip 1.22 A, canlı 0.7 (absorbed_current_a)
- SEA-51202003 akim: prototip 1.13 A, canlı 0.65 (absorbed_current_a)
- SEA-51251000 akim: prototip 1.22 A, canlı 0.7 (absorbed_current_a)
- SEA-51251003 akim: prototip 1.06 A, canlı 0.61 (absorbed_current_a)
- SEA-51301000 akim: prototip 2.72 A, canlı 1.57 (absorbed_current_a)
- SEA-51302003 akim: prototip 5.7 A, canlı 3.3 (absorbed_current_a)
- SEA-51350000 akim: prototip 7.45 A, canlı 4.3 (absorbed_current_a)
- SEA-51351003 akim: prototip 9.7 A, canlı 5.6 (absorbed_current_a)
- SEA-61102000 akim: prototip 0.79 A, canlı 0.45 (absorbed_current_a)
- SEA-61102003 akim: prototip 0.59 A, canlı 0.34 (absorbed_current_a)
- SEA-61103000 akim: prototip 0.63 A, canlı 0.45 (absorbed_current_a)
- SEA-61103003 akim: prototip 0.69 A, canlı 0.34 (absorbed_current_a)
- SEA-61122000 akim: prototip 1.09 A, canlı 0.63 (absorbed_current_a)
- SEA-61122003 akim: prototip 1.13 A, canlı 0.65 (absorbed_current_a)
- SEA-61123000 akim: prototip 1.64 A, canlı 0.63 (absorbed_current_a)
- SEA-61123003 akim: prototip 2.1 A, canlı 0.65 (absorbed_current_a)
- SEA-61143000 akim: prototip 4.02 A, canlı 2.31 (absorbed_current_a)
- SEA-61143003 akim: prototip 4.5 A, canlı 2.6 (absorbed_current_a)
- SEA-61163000 akim: prototip 7.56 A, canlı 4.35 (absorbed_current_a)
- SEA-61163003 akim: prototip 8.7 A, canlı 5 (absorbed_current_a)
- SEA-71201000 akim: prototip 1.22 A, canlı 0.7 (absorbed_current_a)
- SEA-71201003 akim: prototip 1.06 A, canlı 0.61 (absorbed_current_a)
- SEA-71202000 akim: prototip 1.09 A, canlı 0.7 (absorbed_current_a)
- SEA-71202003 akim: prototip 1.13 A, canlı 0.61 (absorbed_current_a)
- SEA-71203000 akim: prototip 2.85 A, canlı 0.7 (absorbed_current_a)
- SEA-71203001 akim: prototip 4.02 A, canlı 0.7 (absorbed_current_a)
- SEA-71203003 akim: prototip 3.46 A, canlı 0.61 (absorbed_current_a)
- SEA-71251000 akim: prototip 1.22 A, canlı 0.7 (absorbed_current_a)
- SEA-71251003 akim: prototip 1.5 A, canlı 0.85 (absorbed_current_a)
- SEA-71252000 akim: prototip 1.85 A, canlı 1.06 (absorbed_current_a)
- SEA-71252003 akim: prototip 1.94 A, canlı 1.12 (absorbed_current_a)
- SEA-71252010 akim: prototip 2.7 A, canlı 1.5 (absorbed_current_a)
- SEA-71252055 akim: prototip 2.59 A, canlı 1.49 (absorbed_current_a)
- SEA-71253000 akim: prototip 7.56 A, canlı 4.35 (absorbed_current_a)
- SEA-71301000 akim: prototip 2.72 A, canlı 1.57 (absorbed_current_a)
- SEA-71302000 akim: prototip 4.32 A, canlı 2.48 (absorbed_current_a)
- SEA-71302003 akim: prototip 5.7 A, canlı 3.3 (absorbed_current_a)
- SEA-71302010 akim: prototip 7.23 A, canlı 5.7 (absorbed_current_a)
- VRT-15260 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15268 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15269 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15270 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15304 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15305 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15306 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15307 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15308 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15309 yalitim: prototip sınıf F , canlı Class F (insulation_class)
- VRT-15310 yalitim: prototip sınıf F , canlı Class F (insulation_class)

## Gerçek boş 196 hücre (UnoPIM'de değer yok)

- AVE-248312106 ses: prototip 59 dB(A) [foy]
- AVE-248314106 ses: prototip 43 dB(A) [foy]
- AVE-248354106 ses: prototip 45 dB(A) [foy]
- AVE-248404106 ses: prototip 48 dB(A) [foy]
- AVE-248454106 ses: prototip 52 dB(A) [foy]
- AVE-248504106 ses: prototip 55 dB(A) [foy]
- AVE-248506106 ses: prototip 46 dB(A) [foy]
- AVE-248564106 ses: prototip 55 dB(A) [foy]
- AVE-248566106 ses: prototip 46 dB(A) [foy]
- AVE-248634106 ses: prototip 60 dB(A) [foy]
- AVE-248636106 ses: prototip 51 dB(A) [foy]
- AVE-30110 akim: prototip 1.9 A [foy]
- AVE-30111 akim: prototip 3.1 A [foy]
- AVE-80141 sicaklik: prototip en çok 50 (24 saat ortalaması en çok 40) °C [foy]
- AVE-ENKEC155 ses: prototip 46 dB(A) [foy]
- AVE-ENKEC155 guc: prototip 60 W [foy]
- AVE-ENKEC190 ses: prototip 49 dB(A) [foy]
- AVE-ENKEC190 guc: prototip 90 W [foy]
- AVE-ENKEC250 ses: prototip 51 dB(A) [foy]
- AVE-ENKEC250 guc: prototip 150 W [foy]
- AVE-ENKEC310 ses: prototip 55 dB(A) [foy]
- AVE-ENKEC310 guc: prototip 360 W [foy]
- AVE-ENKEC355 ses: prototip 55 dB(A) [foy]
- AVE-ENKEC355 guc: prototip 990 W [foy]
- AVE-ENKEC450 ses: prototip 48 dB(A) [foy]
- AVE-ENKEC450 guc: prototip 1010 W [foy]
- AVE-ENKEC500 ses: prototip 73 dB(A) [foy]
- AVE-ENKEC500 guc: prototip 3000 W [foy]
- AVE-ENKEC560 ses: prototip 85 dB(A) [foy]
- AVE-ENKEC560 guc: prototip 2770 W [foy]
- AVE-ENKEC630 ses: prototip 100 dB(A) [foy]
- AVE-ENKEC630 guc: prototip 2700 W [foy]
- AVE-NS10014225 ses: prototip 79 dB(A) [foy]
- AVE-NS311280 ses: prototip 58 dB(A) [foy]
- AVE-NS351290 ses: prototip 62 dB(A) [foy]
- AVE-NS351471 ses: prototip 47 dB(A) [foy]
- AVE-NS401480 ses: prototip 51 dB(A) [foy]
- AVE-NS4512132 ses: prototip 69 dB(A) [foy]
- AVE-NS451480 ses: prototip 54 dB(A) [foy]
- AVE-NS5012160 ses: prototip 73 dB(A) [foy]
- AVE-NS501490 ses: prototip 57 dB(A) [foy]
- AVE-NS5624100 ses: prototip 61 dB(A) [foy]
- AVE-NS6314112 ses: prototip 65 dB(A) [foy]
- AVE-NS7114132 ses: prototip 68 dB(A) [foy]
- AVE-NS8014160 ses: prototip 72 dB(A) [foy]
- AVE-NS9014200 ses: prototip 75 dB(A) [foy]
- AVE-NX10034250 ses: prototip 80 dB(A) [foy]
- AVE-NX313290 ses: prototip 60 dB(A) [foy]
- AVE-NX353290 ses: prototip 64 dB(A) [foy]
- AVE-NX353471 ses: prototip 49 dB(A) [foy]
- AVE-NX4032112 ses: prototip 67 dB(A) [foy]
- AVE-NX403480 ses: prototip 52 dB(A) [foy]
- AVE-NX4532132 ses: prototip 71 dB(A) [foy]
- AVE-NX453490 ses: prototip 56 dB(A) [foy]
- AVE-NX5032160 ses: prototip 74 dB(A) [foy]
- AVE-NX503490 ses: prototip 59 dB(A) [foy]
- AVE-NX5634100 ses: prototip 63 dB(A) [foy]
- AVE-NX6334132 ses: prototip 66 dB(A) [foy]
- AVE-NX7144160 ses: prototip 70 dB(A) [foy]
- AVE-NX8034180 ses: prototip 73 dB(A) [foy]
- AVE-NX9034200 ses: prototip 77 dB(A) [foy]
- DAN-80101 sicaklik: prototip en çok 50 (24 saat ortalaması en çok 40) °C [foy]
- NIC-11909 guc: prototip 736000 W [foy]
- SEA-51253300 akim: prototip 11.4 A [foy]
- SEA-61103110 akim: prototip 0.31 A [foy]
- SEA-61183003 atex: prototip Zone 2 · Kategori 3G (IE3 motor)  [foy]
- VRT-12412 sicaklik: prototip 50 (50 Hz) / 40 (60 Hz) °C [foy]
- VRT-12415 sicaklik: prototip 50 (50 Hz) / 40 (60 Hz) °C [foy]
- VRT-15260 olcu: prototip 755 / 610 / 550 / 325 / 210 / 40 / 575 mm [foy]
- VRT-15268 olcu: prototip 1,193 / 954 / 895 / 420 / 312 / 47.5 / 781 mm [foy]
- VRT-15269 olcu: prototip 1,193 / 954 / 895 / 420 / 350 / 47.5 / 818 mm [foy]
- VRT-15270 olcu: prototip 1,312 / 1,054 / 995 / 420 / 393 / 47.5 / 862 mm [foy]
- VRT-15304 olcu: prototip 755 / 610 / 550 / 325 / 210 / 40 / 575 mm [foy]
- VRT-15305 olcu: prototip 848 / 680 / 620 / 350 / 232 / 40 / 623 mm [foy]
- VRT-15306 olcu: prototip 848 / 680 / 620 / 350 / 255 / 40 / 646 mm [foy]
- VRT-15307 olcu: prototip 1,193 / 954 / 895 / 420 / 284 / 40 / 755 mm [foy]
- VRT-15308 olcu: prototip 1,193 / 954 / 895 / 420 / 312 / 47.5 / 781 mm [foy]
- VRT-15309 olcu: prototip 1,193 / 954 / 895 / 420 / 350 / 47.5 / 818 mm [foy]
- VRT-15310 olcu: prototip 1,312 / 1,054 / 995 / 420 / 393 / 47.5 / 862 mm [foy]
- VRT-25095 olcu: prototip 318 / 299 / 399 / 215 / 125 / 160 / 85 mm [foy]
- VRT-25096 olcu: prototip 578 / 722 / 366 / 148 / 125 mm [foy]
- VRT-30134 pervane: prototip 14 mm [foy]
- VRT-30135 pervane: prototip 16 mm [foy]
- VRT-30136 pervane: prototip 18 mm [foy]
- VRT-30138 pervane: prototip 20 mm [foy]
- VRT-30139 pervane: prototip 12 mm [foy]
- VRT-30140 pervane: prototip 14 mm [foy]
- VRT-30141 pervane: prototip 16 mm [foy]
- VRT-30142 pervane: prototip 14 mm [foy]
- VRT-30143 pervane: prototip 16 mm [foy]
- VRT-30144 pervane: prototip 18 mm [foy]
- VRT-30146 pervane: prototip 20 mm [foy]
- VRT-30147 pervane: prototip 12 mm [foy]
- VRT-30148 pervane: prototip 14 mm [foy]
- VRT-30149 pervane: prototip 16 mm [foy]
- VRT-30150 pervane: prototip 22 mm [foy]
- VRT-30151 pervane: prototip 22 mm [foy]
- VRT-30152 pervane: prototip 25 mm [foy]
- VRT-30153 pervane: prototip 25 mm [foy]
- VRT-30154 pervane: prototip 28 mm [foy]
- VRT-30155 pervane: prototip 22 mm [foy]
- VRT-30156 pervane: prototip 25 mm [foy]
- VRT-30157 pervane: prototip 28 mm [foy]
- VRT-30158 pervane: prototip 31 mm [foy]
- VRT-30159 pervane: prototip 35 mm [foy]
- VRT-30160 pervane: prototip 35 mm [foy]
- VRT-30161 pervane: prototip 40 mm [foy]
- VRT-30162 pervane: prototip 40 mm [foy]
- VRT-30163 pervane: prototip 45 mm [foy]
- VRT-30164 pervane: prototip 45 mm [foy]
- VRT-30165 pervane: prototip 35 mm [foy]
- VRT-30166 pervane: prototip 40 mm [foy]
- VRT-30167 pervane: prototip 40 mm [foy]
- VRT-30168 pervane: prototip 45 mm [foy]
- VRT-30185 pervane: prototip 22 mm [foy]
- VRT-30186 pervane: prototip 31 mm [foy]
- VRT-30187 pervane: prototip 35 mm [foy]
- VRT-30188 pervane: prototip 40 mm [foy]
- VRT-30189 pervane: prototip 45 mm [foy]
- VRT-30190 pervane: prototip 45 mm [foy]
- VRT-40203 akim: prototip 0.45 A [foy]
- VRT-40303 akim: prototip 0.31 A [foy]
- VRT-40356 akim: prototip 0.35 A [foy]
- VRT-40356 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-40403 akim: prototip 0.85 A [foy]
- VRT-40456 akim: prototip 0.78 A [foy]
- VRT-40456 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-40503 akim: prototip 0.33 A [foy]
- VRT-40556 akim: prototip 0.32 A [foy]
- VRT-40556 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-40756 akim: prototip 0.34 A [foy]
- VRT-40756 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-40956 akim: prototip 0.6 A [foy]
- VRT-40956 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-41153 akim: prototip 0.93 A [foy]
- VRT-41154 akim: prototip 0.69 A [foy]
- VRT-41154 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-41206 akim: prototip 0.43 A [foy]
- VRT-41206 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-41228 faz: prototip 1~  [foy]
- VRT-41228 pervane: prototip 550 mm [foy]
- VRT-41229 faz: prototip 3~  [foy]
- VRT-41229 pervane: prototip 550 mm [foy]
- VRT-41230 faz: prototip 1~  [foy]
- VRT-41230 pervane: prototip 630 mm [foy]
- VRT-41231 faz: prototip 3~  [foy]
- VRT-41231 pervane: prototip 630 mm [foy]
- VRT-41457 akim: prototip 1 A [foy]
- VRT-41457 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-41506 akim: prototip 0.44 A [foy]
- VRT-41506 besleme: prototip 220-380 · 240-415 V · 50 Hz · üç fazlı  [foy]
- VRT-42354 besleme: prototip 220/380 · 240/415 V · 50 Hz · üç fazlı  [foy]
- VRT-42364 besleme: prototip 220/380 · 240/415 V · 50 Hz · üç fazlı  [foy]
- VRT-45612 besleme: prototip 230 V (tek hızlı) · 400 V akım 1,36 A  [foy]
- VRT-45613 besleme: prototip 230 V (tek hızlı) · 400 V akım 1,36 A  [foy]
- VRT-45616 besleme: prototip 230 V (tek hızlı) · 400 V akım 2,36 A  [foy]
- VRT-45617 besleme: prototip 230 V (tek hızlı) · 400 V akım 2,36 A  [foy]
- VRT-45633 besleme: prototip 230 V (tek hızlı) · 400 V akım 4,14 A  [foy]
- VRT-45634 besleme: prototip 230 V (tek hızlı) · 400 V akım 4,14 A  [foy]
- VRT-45637 besleme: prototip 230 V (tek hızlı) · 400 V akım 4,14 A  [foy]
- VRT-45638 besleme: prototip 230 V (tek hızlı) · 400 V akım 4,14 A  [foy]
- VRT-45642 besleme: prototip 230 V (tek hızlı) · 400 V akım 4,14 A  [foy]
- VRT-45644 besleme: prototip 230 V (tek hızlı) · 400 V akım 4,14 A  [foy]
- VRT-45650 besleme: prototip 230 V (tek hızlı) · 400 V akım 5,83 A  [foy]
- VRT-45652 besleme: prototip 230 V (tek hızlı) · 400 V akım 5,83 A  [foy]
- VRT-45766 olcu: prototip 525 / 525 / 525 mm [foy]
- VRT-45767 olcu: prototip 585 / 585 / 585 mm [foy]
- VRT-45768 olcu: prototip 650 / 650 / 650 mm [foy]
- VRT-45769 olcu: prototip 725 / 725 / 725 mm [foy]
- VRT-45770 olcu: prototip 800 / 800 / 800 mm [foy]
- VRT-45772 olcu: prototip 525 / 525 / 525 mm [foy]
- VRT-45773 olcu: prototip 585 / 585 / 585 mm [foy]
- VRT-45774 olcu: prototip 650 / 650 / 650 mm [foy]
- VRT-45775 olcu: prototip 725 / 725 / 725 mm [foy]
- VRT-45776 olcu: prototip 800 / 800 / 800 mm [foy]
- VRT-45777 olcu: prototip 870 / 870 / 870 mm [foy]
- VRT-45778 olcu: prototip 945 / 945 / 945 mm [foy]
- VRT-45779 olcu: prototip 1020 / 1020 / 1020 mm [foy]
- VRT-45781 olcu: prototip 565 / 565 / 565 mm [foy]
- VRT-45782 olcu: prototip 625 / 625 / 625 mm [foy]
- VRT-45783 olcu: prototip 690 / 690 / 690 mm [foy]
- VRT-45784 olcu: prototip 765 / 765 / 765 mm [foy]
- VRT-45785 olcu: prototip 840 / 840 / 840 mm [foy]
- VRT-45787 olcu: prototip 565 / 565 / 565 mm [foy]
- VRT-45788 olcu: prototip 625 / 625 / 625 mm [foy]
- VRT-45789 olcu: prototip 690 / 690 / 690 mm [foy]
- VRT-45790 olcu: prototip 765 / 765 / 765 mm [foy]
- VRT-45791 olcu: prototip 867 / 840 / 840 mm [foy]
- VRT-45792 olcu: prototip 910 / 910 / 910 mm [foy]
- VRT-45793 olcu: prototip 985 / 985 / 985 mm [foy]
- VRT-45794 olcu: prototip 1060 / 1060 / 1060 mm [foy]
- VRT-CA-IL-4020-ES-RECT ses: prototip 54 dB(A) [db:noise_level_db_a]
- VRT-CA-IL-5035-ES-RECT ses: prototip 58 dB(A) [db:noise_level_db_a]
- VRT-CA-IL-6040-ES-RECT ses: prototip 62 dB(A) [db:noise_level_db_a]
- VRT-CA-IL-7050-ES-RECT ses: prototip 66 dB(A) [db:noise_level_db_a]
- VRT-CA-IL-8060-ES-RECT ses: prototip 70 dB(A) [db:noise_level_db_a]