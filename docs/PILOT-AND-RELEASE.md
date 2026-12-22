# Pilot ve üretim kabul planı (2.2.0)

Bu belge tamamlanmış gerçek öğrenci deneyi, bağımsız denetim veya antrenör onayı değildir. İşletmeci ve okul, gerçek kullanım başlamadan önce aşağıdaki maddeleri ayrı ayrı tamamlamalıdır. Gerçek çocuk verisini GitHub'a, test loguna veya hata kaydına koymayın.

## 1. Okul pilotu
- Bir okul, 20–30 gönüllü öğrenci, 2 öğretmen; 4 hafta. Okulun ve velilerin uygun bilgilendirme/izin süreçleri, katılımın gönüllü olması ve vazgeçme yöntemi önceden belirlenir.
- İlk hafta temel kurallar, taş hareketleri ve 10 soruluk ön ölçüm; sonraki haftalarda Eğitimim, ödev, derecesiz arkadaş maçı, turnuva. Son hafta eşdeğer 10 soruluk son ölçüm. Aynı katılımcı grubunu takip edin, eksilen öğrenci sayısını ayrıca belgeleyin. Öğretmen panelindeki Pilot eğitim ölçümü sadece grup toplamlarını tutar (en az 5 katılımcı); bireysel test verisi yüklemez.
- Öğretmen gözlemleri: ilk derse bağımsız başlama, hata sonrası tekrar, ders tamamlama, doğru hamle, ödev verme süresi, erişilebilirlik. Öğrenciye uygun kısa sözlü geribildirim; öğretmen anonimleştirilmiş toplu not tutar.
- Başarı eşikleri pilot öncesi kararlaştırılır; örnek hedef: ilk başlatma görevlerinin %90'ı yardımsız, kritik güvenlik hatası 0, öğretmen ödev oluşturma medyanı 2 dakika altında. Bunlar ölçülmüş sonuçlar değildir. Küçük ve kontrol grubu olmayan pilot nedensel etkiyi kanıtlamaz.

## 2. Güvenlik kabulü
- Ayrı bir bağımsız denetçi: yetki sınırları (okul, sınıf, veli, öğrenci, operatör), oturum/kurtarma, CSRF/origin, rate limiting, WebSocket ve TURN, veri silme/yedekten dönüş, bağımlılık ve container taraması, kötüye kullanım, XSS, kişisel bilgi sızıntısı.
- Örnek saldırgan hesaplarla çapraz okul ve rol API erişimi, izin iptali ve yeniden bağlanma, rapor sahteciliği, hesap silme ve dışarıdan doğrudan sinyal isteği test edilir. Gerçek çocuklarla saldırı denemesi yapılmaz.
- İletişim vakasında yönetici bildirimi görür, incelemeyi kaydeder; 24 saat/7 gün iletişim kısıtı yalnız insan kararıdır, maç hakkını kaldırmaz. Veli/öğretmen izinleri daha öncelikli kalır. Sistem çapında acil durumda `COMMUNICATION_PAUSED=1` ve uygulama yeniden başlatılır. Bu seçenek hazır mesaj, emoji, ses/yazı ve sınıf yayınının yeni sinyallerini durdurur; normal istemci akışı kapatır. Modifiye istemcide canlı TURN akışını kesin kesmek için medya servisi karantina/iptali gerekir.
- Açık çocuk güvenliği, gizlilik, kritik güvenlik ve medya iptali bulguları kapatılmadan gerçek dağıtım yapılmamalıdır. Otomatik test, bağımsız denetim değildir.

## 3. İçerik
- 103 animasyonlu ders ve 6.000 bulmaca katalog kimliği, içerik karması, FEN, çözüm ve açıklamalar ile antrenör inceleme ekranında bulunur. Antrenör doğrulaması kurum dışında gerçekleştirilir, platform operatörü gerçek sonucu notuyla girer.
- İnceleme: yasal hamle, hedef ve çözüm uyumu, alternatif kabul edilebilir çözümler, yaş/dil, tempo, pedagojik sıralama, görüntü/ses, erişilebilirlik, lisans. Düzeltme gerektiren içerik kaydedilir; uygulama içinde mevcut içerikleri otomatik yayından kaldırmaz. İçerik değişince hash farklı olur ve önceki onay bekleyene döner. Gerçek uzman adı/unvanı ve imzalı kabul belgesi kurumun özel arşivinde saklanır.
- `npm run test:content` tüm çözüm dizileri için yasal hamle ve katalog kimliği/karması kontrolüdür; en iyi hamle ve pedagojik doğruluğun kanıtı değildir.

## 4. Medya
- TURN kurulumundan sonra güvenilir test makinesine coturn-utils kurun. `npm run test:media` TLS sertifikası ve iki test istemcisinin paket aktarmasını dener; gerçek ortak anahtarı çıktılamaz. Kısa ömürlü test kimlik bilgisi proses komut satırında bulunacağından yalnız güvenilir makinede çalıştırın. Çıktı biçimi coturn sürümüne göre değişirse test güvenli biçimde başarısız olur.
- Gerçek kabul: iki ayrı ağda (Wi-Fi ve mobil) 2 test hesabı; çağrı kabul/ret, mikrofon/kamera ayrı kapatma, iki yönlü ses/görüntü, TURN relay-only ICE, 15 dk süre, izin iptali ve engelleme, ağ kesilmesi, cihaz izin reddi, uygulamanın arkaya alınması. Öğretmen yayını 6 alıcıyla, öğrenci mikrofon/kamera yayınlamadan test edilir.
- **Büyük sınıflar için SFU üretim tasarımı (henüz entegre değil):** self-hosted LiveKit veya eşdeğer merkezi SFU, ayrı sunucu ve ağ. Uygulama yalnız rolde ve mevcut sınıfta olan izinli hesaba kısa ömürlü oda tokenı üretir. Rastgele oda kimliği, takma katılımcı kimliği; öğretmen yalnız publish, öğrenciler subscribe, öğrenci publish/data ve kayıt kapalı. Sunucu izin iptalinde anında katılımcıyı çıkarır; self-hosted tokenın geçerliliği dolana kadar yeniden bağlanma riskine karşı yeni bağlantı yetkisi ayrıca denetlenmelidir. Oda sonlandığında tüm katılımcılar çıkarılır, token yenileme kesilir. 30/50/100 izleyici, yayıncı uplink, SFU egress, CPU, paket kaybı ve kısıt iptali koşulları saha testinde ölçülür. Şu an mevcut mesh sınırı 6 ve bilerek artırılmadı.
- LiveKit API dokümanı: https://docs.livekit.io/reference/other/roomservice-api/
- coturn test aracı: https://github.com/coturn/coturn/blob/master/README.turnutils

## 5. Mobil
- `cd mobile && npm ci`; `npm run prepare:apps -- https://okul.example.org android` (ya da `ios`). HTTPS kök adresini kendi sunucunuza değiştirin. Mevcut Capacitor kabuğu web uygulamasını yükler; yeni native Swift/Kotlin kullanıcı arayüzü değildir. Oluşturulan projeler yereldir, imza anahtarını repoya koymayın.
- Android: Android Studio/SDK ve Gradle ile üretilen android projesini açın, gerçek cihazda test edin; imzalı AAB için size ait yayın hesabı gerekir. iOS: macOS, Xcode, Apple Developer hesabı ve imzalama profili gerekir.
- Kamera/mikrofon izin açıklamaları hazırlanır; runtime izinleri, ses yönlendirmesi, arka plan, WebView davranışı ve mağaza uygunluğu cihazda doğrulanmalıdır. Uzak URL ile web kabuğu mağaza kabulünü garanti etmez; yerel uygulama gereksinimleri için ayrı ürün çalışması yapılmalıdır.
- Capacitor iOS yapılandırma dokümanı: https://capacitorjs.com/docs/v8/ios/configuration

## 6. Kurumsal abonelik
Okul yönetiminden 30/365 gün ve kontenjanla talep; platform operatörü yalnız gerçekten alınmış banka/fatura ödemesini tutar (kuruş) ve tekil belge referansıyla doğrular; lisans otomatik etkinleşir/uzatılır. Kart verisi, online tahsilat, otomatik yenileme, resmi e-fatura veya iade entegrasyonu yoktur. Ödeme sağlayıcı, ücret planı, sözleşme ve faturalandırma şartları işletmeci tarafından belirlenmeden onay vermeyin. Kullanıcı hesabı veya okul verisini ödeme sistemine aktarmayın.

## 7. Yük
`npm run test:load -- 240` sadece tek kullanımlık bellek içi SQLite ile gerçek HTTP/WebSocket istemcileri çalıştırır. Üretim adresi kabul etmez. PostgreSQL/Redis küme testi için ayrı test ortamında mevcut `npm run test:cluster` komutu; ayrıca TLS/reverse proxy, gerçek ağ, video ve yedekten dönüş yükü şarttır. Raporlanan p95 değerleri yerel sentetik test ve bu makineye özgüdür.

### 2.2.1 ek kabul adımları
- Ortak okulu olmayan, karşılıklı arkadaş iki hesapla derecesiz maç başlatın; varsayılan açık iletişimi ve tek taraflı öğrenci/veli/okul/öğretmen engelinin önceliğini doğrulayın. Okul dışı oyun için önce mevcut yetkiler sağlanmalıdır.
- PRO_ADMIN_ACCOUNT_ID ile yetkili personel hesabını yapılandırın; ortak okulu olmayan oyuncuların bildirim kuyruğunu düzenli inceleyin. Başka normal hesaplar kuyruğa erişememelidir.
- TURN yapılandırılmadığında görüşme düğmeleri görünür ama devre dışıdır; yapılandırıldığında uygun maçta etkinleşir. Medya yalnız açık kabul ve cihaz izniyle başlar.

### 2.2.3 ek kabul adımları
- Hızlı eşleşen iki arkadaş olmayan hesapla hem dereceli hem derecesiz maçlarda dört izin ayrı ayrı denetlenir. Sesli/görüntülü çağrı için iki tarafın açık katılımı; ret, yeniden istek hız sınırı, izin iptali, gerçek TURN ve cihaz izinleri sınanır. Sesli mesaj kaydı aynı önceki şartlara tabidir.

### 2.3.0 Docker kabul adımları
- Windows/macOS/Linux'ta Docker Engine 28+ ile `npm run docker:local`; iki farklı tarayıcı profiliyle 127.0.0.1:8787 üzerinden test hesabı aç. `npm run docker:local -- check`, görüşme kabul/ret, iki yönlü gerçek görüntü/ses, izin iptali, durdur ve tekrar başlat (kayıtlar korunmalı). Yerel bağlantının uzaktan erişilemediğini ve sadece kendi relay adresine izin verildiğini doğrula.
- Linux üretim sunucusunda gerçek DNS, genel IPv4, güvenlik duvarı ve TURN sertifikasıyla `npm run docker:prod -- HTTPS_ORIGIN TURN_HOST TURN_PUBLIC_IP TURN_CERT_DIR`; Caddy HTTPS, WebSocket, PostgreSQL/Redis sağlık, `npm run docker:prod -- check`, farklı ağlar, yedek ve geri yükleme, sertifika yenileme ve TURN kötüye kullanım denetimlerini tamamla. Mevcut dış proxy veya farklı proje adı varsa otomatik geçiş yapma.
