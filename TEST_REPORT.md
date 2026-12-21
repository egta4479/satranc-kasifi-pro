# Satranç Kaşifi Pro 1.0.0 — doğrulama raporu

20 Aralık 2026

- `npm run pro:build`: başarılı.
- `npm test`: temel test dosyası OK; Node test çalıştırıcısı 20 başarılı, 0 başarısız. 103 ders ve 6.000 bulmacanın kayıtlı hamleleri yasal. V19 kontrolleri (arama, filtreleme, klavye, 200 çalışma girdisi, sınav koruması ve derse devam) başarılı.
- Hesap kapsamı, yetkisiz erişim, veli kısıtı, farklı öğrenci kayıtlarının ayrılması, silme, kaydı tekrar gönderme, revizyon çakışması, istemci köprüsünde sekme değişimi ve özel platform yöneticisi erişimi test edildi.
- Canlı maç ve WebSocket kopma/yeniden bağlanma, okul ödevi, davet ve kurtarma akışları, 2–100 oyunculu lig eşleşmeleri ve Stockfish yasal hamlesi test edildi.
- Yerel testler SQLite üzerinde ve önceden kurulu Node bağımlılıklarıyla yapıldı; npm lockfile kuru kurulum kontrolü başarılı. Tam temiz çevrimdışı npm kurulumu paket önbelleği eksikliği nedeniyle yapılamadı; normal ilk kurulum internet gerektirir.
- Gerçek tarayıcı görsel kabul testi: yerel Chromium yürütülebilir dosyası yoktu; ayrı bulut tarayıcısı da yerel sunucuya bağlanamadı. Kullanıcı tarafından hedef cihazlarda doğrulanmalıdır.
- PostgreSQL, Redis, Docker üretim kurulumu, cihaz/mağaza testleri, kullanıcı pilotu, eşzamanlı yük testi ve bağımsız güvenlik incelemesi bu çalışmada doğrulanmadı.
- Türkçe ses dosyaları paket içinde; her birinin dinleyerek nitelik kontrolü yapılmadı.
- Herkese açık yayın, önceki uygulamalarda veri göçü, ödeme ve faturalama sağlayıcısı kurulumu yapılmadı.

## 1.9.0 — Öğrenci arayüzü ve erişim kontrolleri
- Derleme ve 40/40 Node testi başarılı. 588 varlık doğrulandı; V19 kontrol betiği başarılı.
- HTTP testleri eğitim HTML, JS, CSS ve hesap başlangıç dosyasının önbelleksiz servis edildiğini doğrular. Altı konu, alt klasörler, sayfalama ve Türkçe arama gerçek render fonksiyonlarının DOM benzetiminde çalıştırılmasıyla sınandı.
- Yeni altı menü bağlantısı, okul kapsamı, ayar değişikliklerinin mevcut veri anahtarlarıyla kaydedilmesi, gelişim göstergeleri ve gizli ayrıntılı bölümler sınandı. Öğrencinin okul rapor API'si ayrıntılı dönem/konu verisi döndürmez; veli yalnızca bağlı çocuğunu görür.
- Gerçek tarayıcı, telefon ve kullanıcının kurulu sunucusunda görsel kabul testi yapılmadı.

## 1.10.0 — Seçilebilir taş temaları
- Önceki 40 test ve V19 kontrolleri başarılı; üç yeni test: 52 orijinal dosya karması, dört tam SVG seti, tüm dosyaların HTTP sunumu, hesap bazlı tema kayıtları, profil silme, yetkisiz/kapsam dışı istekler, önizleme ve tahta bağlantıları.
- SVG dosyalarında komut, dış referans veya olay işleyicisi bulunmadığı doğrulandı. Gerçek tarayıcıda görsel kabul testi bu ortamda yapılmadı.

## 1.11.0 — Eğitimim ve ödevler
- 45/45 Node testi, derleme ve V19 kontrol betiği başarılı.
- Öğrenciye özel ödev API'sinin oturum, rol ve okul yetkisi; diğer öğrencinin tamamlanma durumundan ayrım; üyeliğin kaldırılması ve önbellek kontrolü sınandı.
- Eğitimim ve Gelişimim ekranlarının gerçek ödev render fonksiyonları DOM benzetiminde çalıştırıldı. Ödev açma bağlantısı, geri dönüş kapsamı, bekleyen/tamamlanan ayrımı ve misafir kısıtı doğrulandı.
- Gerçek tarayıcıda ve hedef sunucuda görsel kabul testi yapılmadı.

## 1.12.0 — Kişiselleştirme, erişilebilir tahta ve kurumsal iş akışı
- Derleme, 49/49 Node testi ve V19 kontrol betiği başarılı; 588 özgün varlık doğrulandı.
- Farklı konum bazlı adaptif seçim, az örneğin yetersiz sayılması, eski/ölçme konumlarının dışlanması, aynı seviye sınırı ve başarı sonrası odak güncellemesi sınandı.
- Toplu ödevin sınıf kapsamı ve yetkisi, hatalı veya tekrarlı kimliklerin atomik reddi; Türkçe hamle metni ve yön tuşu kenar koşulları; sağlık uçlarının yanıtları ve mevcut WAL işlemlerini içeren SQLite yedeği, dosya izinleri ve üzerine yazmama sınandı.
- Son öğretmen arayüzü düzenlemesi yeniden derlendi; odaklı altı test geçti. Gerçek cihaz, ekran okuyucu, ses motoru, PostgreSQL/Redis, Docker ve saha kabul testi yapılmadı. Yerel Chromium başlatıcısının yürütülebilir dosyası mevcut değil.

## 2.0.0 — Merkezi eğitim
- 53 Node testi başarıyla geçti; V19 kontrolleri ve 588 varlık doğrulaması başarılı. Yeni testler seviye örneklemesinin sınav/önceki pratik konumlarını elemesini, temel düzey önerisini, resmî sınav durumunun değişmemesini, hata ve tekrar önceliğini, sınıfa bağlı öğretmen önerisini, veri yokken veli özetini ve yüz yüze takım liglerinin sezon toplamını kapsar.
- Son çevrimiçi maç bağlantısı, rapor görünümü ve seçenek stili derlendi. Gerçek tarayıcı/cihaz, kullanıcı pilotu, ses ve ekran okuyucu, PostgreSQL/Redis çoklu kullanıcı yük testi, pedagojik ve güvenlik denetimleri doğrulanmadı.

## 2.1.0 — Çevrimiçi lig, canlı sınıf ve TURN
- Derleme ve 57/57 Node testi başarılı; V19 kontrol betiği ile 588 özgün medya ve motor varlığı doğrulandı.
- Çevrimiçi misafir lig hesabının yalnız kendi masasını görmesi ve hamle yapması, farklı okul/hesap sınırı ve üyelik iptali; ayrı sınıf yayını izinleri, tek yönlü relay sinyalleşmesi, öğrenci/öğretmen rol ayrımı, izleyici izni iptali ve oturum süresi sınandı.
- TURN yapılandırıcı gizli anahtarı üretir ve hatalı alan adı/özel IP örneklerini reddeder; compose dosyasında TLS relay seçenekleri kontrol edildi. Yeni API'lerde oturumsuz erişimin reddi ve 20 eşzamanlı yerel sağlık isteği başarılıdır; bu bir üretim yük testi değildir.
- Docker/coturn, farklı ağlarda gerçek kamera/mikrofon, PostgreSQL/Redis, gerçek tarayıcı ve mobil cihaz, ekran okuyucu, bağımsız güvenlik denetimi ve gerçek öğrenci pilotu doğrulanmadı. Altı izleyicili öğretmen yayını pilot kapsamındadır; merkezi SFU ile kesin akış iptali ve büyük sınıf testi ayrıca gereklidir.

## 2.1.1 — Varsayılan iletişim tercihleri
- 57/57 Node testi, V19 kontrol betiği ve üretim derlemesi başarılı.
- Tercih kaydı olmayan öğrenci/veli/yönetici/öğretmen için açık varsayılan, açıkça kapatılmış hesap ve okul/sınıf/veli kurallarının önceliği, diğer velinin kapalı izni aşamaması, yazışma izni kapalıyken emoji/hazır mesajın reddi ve aktif görüşme kaydının aynı işlemde iptali sınandı. Veli henüz bağlanmamış aynı okul arkadaş maçında serbest yazışma sınandı.
- Canlı medya istemcisi, gerçek TURN sunucusu, PostgreSQL/Redis ve gerçek tarayıcı/cihaz üzerinde kabul testi yapılmadı. Canlı sınıf izinleri ayrı tutuldu.
