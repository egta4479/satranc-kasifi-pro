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

## 2.2.0 — Pilot hazırlığı, güvenlik ve kurumsal abonelik
- Derleme, 60/60 Node testi ve V19 kontrol betiği başarılı; 588 eğitim varlığı doğrulandı. Son hakem ekranı düzenlemesi yeniden derlendi, 7/7 odaklı test geçti.
- İçerik denetleme komutu 103 ders ve 6.000 bulmacanın tamamını (6.103) yeniden oynattı; yinelenen kimlik veya yasa dışı hamle bulunmadı. Katalog SHA-256: e5ae7a9167f93ea203c6aef81d153d27911354e79a0ac82fad238a3747c517f5. Bu, uzman doğruluğu/onayı değildir.
- 240 sentetik oturum, 240 WebSocket, 120 aktif maç, 480 yasal hamle, 0 hata. Aynı yerel süreç/SQLite bellek içi testinde HTTP p95: lobi 845 ms, kuyruk 856 ms, dört hamle aşaması 467/299/259/385 ms, aktif maçlı lobi 595 ms. Üretim kapasitesi veya gerçek kullanıcı deneyimi değildir.
- Yeni testler okul/öğrenci/operatör yetkisi, talep ve tekrar ödeme engeli, lisans uzatma/etkinleştirme, içerik hash değişiminde onayın geçersizliği, pilot eşit örneklem koşulu, yetkisiz API, iletişim moderasyonu ve acil kapatma, hakem taraması, mobil izin yaması ve medya yapılandırıcı doğrulamasını kapsar. Sentetik değerlendirme kayıtları yalnız geçici test veritabanındadır.
- Gerçek pilot, profesyonel antrenör incelemesi, bağımsız güvenlik/erişilebilirlik denetimi, coturn TLS/relay ve gerçek kamera/mikrofon, PostgreSQL/Redis üretim yükü, native Android/iOS derleme/cihaz, online ödeme sağlayıcısı ve SFU entegrasyonu doğrulanmadı veya tamamlanmadı. Ayrıntılar docs/PILOT-AND-RELEASE.md.

## 2.2.1 — Varsayılan açık arkadaş iletişimi
- Üretim derlemesi, 61/61 Node testi, V19 kontrol betiği ve 588 varlık doğrulaması başarılı.
- Bireysel ve farklı okuldan izinli karşılıklı arkadaşların derecesiz maçlarında varsayılan açık iletişim; kayıtlı öğrenci/veli/öğretmen/okul engeli, dereceli maç sınırı, yetkisiz üçüncü kişi, TURN yapılandırma eşiği, görüşme kabulü ve platform bildirim kuyruğu/kısıtlaması sınandı.
- Gerçek cihazda ekran, kamera/mikrofon ve TURN aktarımı, PostgreSQL/Redis, bağımsız güvenlik denetimi ve saha pilotu doğrulanmadı. Testte kullanılan TURN adresi ve anahtarı sentetiktir.

## 2.2.2 — Varsayılan yazışma ve otomatik kaydırma
- Üretim derlemesi, 64/64 Node testi, V19 kontrol betiği ve 588 varlık doğrulaması başarılı.
- Arkadaş olmayan iki bireysel hesapla dereceli/derecesiz hızlı eşleşmede yazılı mesajın karşı tarafa ulaşması; öğrenci, veli, öğretmen ve yönetici engelleri, kişisel bilgi filtresi, yetkisiz üçüncü kişi, maç sonu temizlik ve medya kısıtları sınandı.
- Sohbet kaydırma anahtarının aynı mesajlarla değişmemesi, yeni mesajla ve sabit uzunluklu geçmişle değişmesi; kaydırma işlevinin yalnız hedef kapsayıcıya uygulanması birim testlerinde sınandı.
- Gerçek tarayıcı görsel kabul testi yapılamadı: Chromium çalıştırılabilir dosyası eksik. Gerçek TURN/kamera ve bağımsız güvenlik denetimi ayrıca gereklidir.

## 2.2.3 — Canlı görüşme
- Üretim derlemesi, 64/64 Node testi, V19 kontrol betiği ve 588 varlık doğrulaması başarılı.
- Karşılıklı arkadaşlığı olmayan iki bireysel hesabın dereceli ve derecesiz hızlı maçında TURN yokken düğmeler için kanal izninin açık fakat medya yeteneğinin kapalı olması; sentetik TURN yapılandırmasıyla sesli ve görüntülü çağrı isteği, ret, 30 saniye yeniden arama sınırı, üçüncü kişi reddi, karşılıklı kabul, relay-only kimlik bilgisi ve aktif görüşme iptali sınandı. Veli, öğretmen, okul ve oyuncu kanal engelleri ayrıca sınandı.
- Sesli mesaj kaydı için mevcut arkadaşlık/derecesiz maç şartı korunur. Gerçek kamera/mikrofon, TURN sunucusu, gerçek tarayıcı görsel kabulü ve çocuk güvenliği saha denetimi doğrulanmadı.

## 2.3.0 — Tek komutlu Docker kurulumu
- Üretim istemci derlemesi, 67/67 Node testi, V19 kontrol betiği ve 588 varlık doğrulaması başarılı. Yeni Docker testleri ayrı yerel proje adı, loopback adresleri, relay peer sınırları, üretim TLS ve kalıcı volume ayarları, yeni gizli anahtarlar, mevcut ortam dosyasının korunması ve HTTP bind/Host doğrulamasını kapsar.
- Dört Compose YAML dosyası PyYAML ile ayrıştırıldı; gerçek Docker Compose birleştirme/validasyon ve konteyner çalıştırması değildir. Docker'ın bulunmadığı ortamda başlatıcı anlaşılır hata ile durdu ve ortam dosyası oluşturmadı.
- Bu çalışma ortamında Docker Engine/Compose, Coturn, PostgreSQL/Redis konteynerleri ve gerçek tarayıcı yok. Konteynerlerin gerçek açılışı, TURN paket testi, HTTPS sertifikası, farklı ağlardan gerçek kamera/mikrofon ve güvenlik kabulü doğrulanmadı. Yerel mod yalnız sentetik test hesabı ve aynı bilgisayar için tasarlanmıştır.

## 2.3.1 — Coturn 4.19.2 uyumluluk düzeltmesi
- Windows Docker Desktop kullanıcısının gerçek logunda `--no-dtls` seçeneğinin tanınmadığı ve TURN konteynerinin yeniden başlatıldığı görüldü. Yerel ve üretim Compose seçenekleri 4.19 varsayılanlarıyla uyumlu hale getirildi; TLS/peer/kimlik doğrulama sınırlamaları korunuyor.
- Yerel başlatıcı artık iki ardışık geçerli STUN Binding yanıtını bekler. Sahte TCP sunucusuyla parçalı doğru cevap, yanlış işlem kimliği, eksik cevap, bağlantı kapanması ve zaman aşımı sınandı.
- İstemci derlemesi, 68/68 Node testi, V19 kontrol betiği ve 588 varlık doğrulaması başarılı. Gerçek Docker/Coturn çalıştırması bu ortamda doğrulanamadı; kullanıcının yeniden başlatma, paket testi ve iki tarayıcı kabul testi gerekiyor.

## 2.3.2 — PostgreSQL aktif maç iletişim düzeltmesi
- PostgreSQL sürücüsünün BIGINT sütunundaki sıfırı `"0"` olarak döndürmesi, iletişim katmanında aktif maçın bitmiş sayılmasına yol açıyordu. Aktif maç durumu artık SQLite ve PostgreSQL değer biçimlerini açıkça tanır. İzin ve moderasyon kuralları değişmedi.
- Yeni regresyon testi önce hatayı yeniden üretti; düzeltmeden sonra lobi, mesaj, görüşme isteği/kabul, TURN kimlik bilgisi, kanal iptali, aktif maçta bildirim ve bitmiş maç kısıtlamaları geçti. Gerçek pg int8 dönüştürücüsü ve SQLite test deposu kullanıldı; gerçek PostgreSQL sunucusu testi değildir.
- İstemci derlemesi, 69/69 Node testi, V19 kontrol betiği ve 588 varlık doğrulaması başarılı. Gerçek Docker ve iki tarayıcı kamera/mikrofon testi kullanıcının bilgisayarında yapılmalıdır.

## 2.3.3 — Maç görüşme paneli yerleşimi
- Canlı görüşme, sohbetten ayrılarak tahtanın yanındaki ilk karta taşındı. Rakip ana görüntü, etiketli ve aynalanmış yerel video küçük önizleme; mikrofon/kamera/bitiş kontrolleri aynı kartta. Mobil görünümde kart tahtadan sonra gelir. Görüşme izinleri, TURN sinyalleşmesi ve kayıt işlemleri değiştirilmedi.
- 70/70 Node testi, V19 kontrol betiği, 588 varlık doğrulaması ve istemci derlemesi başarılı. Yeni render testi panel sırasını, mesaj alanının korunmasını, çağrı onayını, medya elemanlarını, sesli görüşme, kapalı izin ve bitmiş maç durumlarını sınadı.
- Bu ortamda Chromium çalıştırılabilir dosyası eksik; gerçek ekran boyutlarında görsel kabul ve canlı kamera/mikrofon testi yapılmadı.

## 2.3.4 — Canlı çağrı zil / çalma sesi
- Gelen çağrı ve giden çağrı için özgün, tarayıcıda üretilen iki farklı kısa ses dizisi eklendi. Ses yalnız bekleyen çağrıda tekrarlanır; kabul/ret/iptal, çağrı veya maç kapanışı, bileşen kapanışı ve azami 45 saniyelik zaman aşımı sesi durdurur. Kamera, mikrofon ve sunucu izinleri değiştirilmedi.
- Tarayıcı otomatik oynatma engelinde kullanıcı etkileşimiyle ses bağlamı açılır; bekleyen çağrıda ayrıca zil etkinleştirme düğmesi görünür.
- 73/73 Node testi, V19 kontrolü, 588 varlık doğrulaması ve derleme başarılı. Yeni testler sahte ses bağlamı/saat ile farklı tonlar, tekrarlama, zaman aşımı, engellenen otomatik oynatma, geç açma ve durdurma; render testi ses düğmesini sınar. Gerçek tarayıcıda işitilebilir ses ve cihaz kabulü bu ortamda doğrulanamadı.

## 2.3.5 — Oyuncunun kendi kullanıcı adını gösterme seçeneği
- Maç Merkezi ve Güvenlik ekranında oyuncu kendi giriş adını görünür ad olarak açıkça seçebilir; yeni öğrenci kaydında da isteğe bağlı seçim var. Önceden gizli tutulan giriş adları otomatik yayımlanmadı. Eski takma ad geri alınabilir ve kişisel bilgiye benzeyen telefon/domain biçimleri reddedilir.
- Sunucu yalnız oturum sahibinin kendi adını kabul eder; rakip hesap ID'si, özel arkadaş kodu ve diğer profil verileri yayımlanmaz. Mevcut maç, arkadaşlık, puan ve kayıtlar korunur.
- 74/74 Node testi, V19 kontrolü, istemci derlemesi, 588 varlık doğrulaması başarılı. Yeni HTTP testi kayıt onayı, mevcut hesap onayı/iptali, aktif maçta ad değişikliği, başka hesabı taklit etme girişimi ve telefon biçimli ad reddini sınar. Gerçek tarayıcı görsel kabulü yapılmadı.

## 2.3.6 — Varsayılan görünen kullanıcı adı
- Uygun öğrenci kullanıcı adları yeni hesaplarda ve açık görünürlük tercihi bulunmayan eski profillerde varsayılan görünür. Açıkça kaydedilmiş gizleme tercihi, eski takma ad, hesap ID'si, puanlar ve maçlar korunur. Telefon/domain biçimi denetimi ve rol kontrolü uygulanır; kullanıcı adının gerçek kişiye ait olup olmadığı otomatik olarak saptanamaz.
- Yeni kayıt formunda görünürlük kutusu işaretli başlar; kaldırılırsa gizleme tercihi kayıt sırasında saklanır. Sıralama dahil profil okumasında eski tercih eksikse güvenli varsayılan uygulanır.
- 75/75 Node testi, V19 kontrolü, 588 varlık doğrulaması ve istemci derlemesi başarılı. Yeni test eski profil geçişini, yeni kayıt varsayılanını ve açık gizleme tercihinin korunmasını sınadı. Gerçek tarayıcı görsel kabulü yapılmadı.

## 2.4.0 — Yayın ve dağıtım altyapısı
- Pro derlemesi, 77/77 Node testi, temel testler ve V19 eğitim kontrolleri başarılı.
- SFU protokol denemesi: gerçek SDK ile imzalanan JWT yetkileri (öğretmen yayıncı; öğrenci sadece alıcı; veri yayınlama yok), sekiz izinli izleyici, yanlış kimlik ile katılım reddi, veli izni iptali ve uzak oda temizliği test edildi. SFU API istemcisi test çiftidir; gerçek LiveKit medya aktarımı ölçülmedi.
- Yerel SQLite yük testinde 240 WebSocket bağlantısı, 120 maç, 480 hamle ve 0 hata; tüm istemciler güncelleme aldı. PostgreSQL/Redis iki uygulama öğeli 1.000 oyuncu senaryosu eklendi, ancak bu ortamda Docker bulunmadığından çalıştırılmadı.
- Android Capacitor bağımlılıkları temiz kuruldu, Android platformu oluşturulup senkronize edildi; SDK hedefi 36 ve kamera/mikrofon manifest izinleri doğrulandı. Android SDK ve imza anahtarı bulunmadığından AAB derlenmedi/imzalanmadı, mağazaya gönderilmedi.
- Gerçek telefonlar, farklı fiziksel internet bağlantıları, dış üretim sunucusu, SFU gerçek yayın ve uzun süreli kapasite ölçümü henüz gerekli. Bunların kabul testleri README'de.

## 2.4.1 — Android APK üretimi
- Test APK'sı ve aynı imzalama anahtarıyla release APK + AAB üretme adımları eklendi. APK doğrulaması ve zipalign sırası, sahte SDK/Gradle çıktılarıyla otomatik test edildi; yanlış HTTPS adresi, eksik anahtar, yanlış sürüm kodu ve doğrulama hataları reddedildi.
- Gerçek Android SDK bu ortamda olmadığı ve erişilebilir HTTPS sunucu adresi verilmediği için gerçek APK henüz üretilmedi. GitHub Actions veya yerel SDK ile üretilebilir.

## 2.4.2 — Yerel ağ Android test modu
- Özel IPv4 doğrulama, ayrı Docker projesi/portlar, HTTPS doğrulama ayarları, açık kök CA doğrulaması, yalnız debug varyantında belirli IP için güven tanımı, normal/üretim paketlerinde LAN güveninin temizlenmesi ve yanlış sertifika reddi otomatik test edildi.
- Docker Engine, Android SDK ve fiziksel telefon bu çalışma ortamında bulunmadığından gerçek LAN HTTPS/TURN oturumu ve APK derleme/kurulum testi henüz yapılmadı.

### 2.4.2 LAN düzeltmesi
- Windows'tan bildirilen LAN testinde 8443 ve 3479 TCP erişimi, TURN/STUN ve Caddy sertifika üretimi başarılı; IP adresine TLS el sıkışması başarısızdı. SNI göndermeyen istemciler için Caddy default_sni ayarı eklendi, HTTPS ve TURN tanıları ayrıldı. İki LAN birim testi başarılı; gerçek kullanıcı ağı üzerinde tekrar doğrulama bekleniyor.

### Native Android önizleme 0.1.0
- Sunucu: öğrenciye özel katalog, hesap bazlı çalışma oturumu, yasal hamle doğrulama, yanlış hamle, hesaplar arası erişim reddi, tekrar tamamlamada tek kayıt ve ortak kişisel gelişim raporu testi eklendi.
- Mevcut Node test paketi: 81/81 başarılı. Çevrimiçi maçların native FEN ve yasal hamle izdüşümü de sınandı.
- Native Android projesi Kotlin/Compose olarak eklendi. Android SDK ve Gradle bu ortamda yok; JVM/Android derleme, APK ve gerçek cihaz testi henüz doğrulanmadı. GitHub Actions manuel test APK iş akışı eklendi.

### Native 0.2.0
Sunucu entegrasyon testine öneri, bilgisayar hamlesi, okul daveti, gerçek ödev
tamamlama ve okul raporunda sonuç doğrulaması eklendi. Çevrimdışı ders verileri
mevcut derslerden derleme sırasında oluşturulur. Android derlemesi GitHub Actions
ile kontrol edilmelidir; kamera/mikrofon aktarım ve fiziksel cihaz testi yapılmadı.

### Android native 0.3.0
- Sunucu tarafında gerçek Stockfish hamlesi, görev ilerlemesi ve ada erişim kontrolleri otomatik test kapsamına alınmıştır.
- Fiziksel cihaz, ağlar arası medya, erişilebilirlik ve Android bildirim kabul senaryoları NATIVE_DEVICE_TEST.md içindedir. Bunlar cihaz testi yapılmadan başarılı sayılmaz.

### Android native 0.3.4 — Ders ilerlemesi
- API regresyonu: 103 dersin web konu sırası, boş ve tamamlanmış katalog,
  yardımlı/yardımsız ayrımı, sonraki ders kimliği, yarım kalan dersin aynı
  denemeyle açılması, eski Android/web kayıtları, hesap ayrımı, ödev sonu
  ve yinelenen tamamlamada mükerrer rapor oluşmaması.
- Fiziksel cihazda yeni ders ekranı ve kaydırma davranışı henüz doğrulanmadı.

### Sunucu 2.4.3 / Native 0.3.8 — karma görüşme
- `node --test platform/play.test.mjs`: 9/9 başarılı. Android kaynaklı sesli/görüntülü karma çağrı, web kaynaklı çağrı, iki Android ve eski istemci sinyalleşmesi; izinsiz SDP rolü reddi ve önceki izin/engelleme senaryoları.
- `npm run okul:build`: başarılı (588 dosya doğrulandı).
- Fiziksel ses/görüntü aktarımı bu ortamda doğrulanmadı. Android ve Chrome birlikte güncellenip NATIVE_DEVICE_TEST.md senaryoları gerçek cihazlarda uygulanmalıdır.

### Sunucu 2.4.4 / native 0.3.9 — görüşme kararlılığı
- `node --test platform/play.test.mjs`: 10/10 başarılı; yeni cihaz sahipliği, başka cihazın SDP ve TURN erişim reddi, otomatik kapatmanın yalıtımı, açıkça bitirme ve önceki görüşme/izin regresyonları.
- `npm run okul:build`: başarılı (588 dosya). Android yeniden deneme politikası için JVM testi eklendi; Android CI ve gerçek cihaz aktarımı ayrıca doğrulanmalıdır.

### Sunucu/web 2.4.5 — tek adımlı görüşme
- Çağrı onayı, çağrı kimliği eşleşmesi, pasif sekmede bağlanmama, medya paneli ve zil regresyonları ile sunucu oyun/cihaz yalıtım testleri: 16/16 başarılı. Web derlemesi başarılı (588 dosya).
- Gerçek mikrofon/kamera izin pencereleri ve iki yönlü Chrome–Android bağlantısı fiziksel cihazda ayrıca kontrol edilmelidir.

### Sunucu 2.4.6 / native 0.3.10 — izinli hibrit ICE
- `node --test platform/play.test.mjs platform/media24.test.mjs platform/call-layout.test.mjs platform/call-consent.test.mjs`: 17/17 başarılı. İki güncel karma istemci ve onaylı bireysel/okul arkadaşları; eski istemci, izin reddi ve izin kaldırma; SDP türü reddi; seçilen çiftin doğrudan veya relay olarak saptanması.
- Web derlemesi başarılı (588 dosya). Android rota sınıflandırma JVM testi eklendi; Android CI, Linux STUN dinleyicisi ve gerçek cihazlar arası P2P/TURN fallback testi henüz doğrulanmadı.

### Sunucu 2.4.7 — varsayılan hibrit ICE
- `node --test platform/play.test.mjs platform/media24.test.mjs platform/call-layout.test.mjs platform/call-consent.test.mjs platform/docker.test.mjs`: 21/21 başarılı. Bireysel ve aynı okuldaki karşılıklı arkadaşlarda ek işletmeci onayı olmadan hibrit görüşme; STUN bulunmadığında ve eski istemcide yalnız TURN; öğrenci/okul/veli/öğretmen retleri ve eski kayıt işlemlerinde retlerin korunması; arkadaşlık kaldırıldığında P2P engeli.
- `npm run okul:build`: başarılı (588 dosya). Native 0.3.10 değişmedi; gerçek cihaz ve farklı ağlarda seçilen medya yolunun doğrulanması bekleniyor.

### Sunucu/web 2.4.8 / Native 0.3.11 — görüşme yeniden bağlantısı
- `node --test platform/play.test.mjs platform/media-attempt.test.mjs platform/call-layout.test.mjs platform/call-consent.test.mjs platform/media24.test.mjs platform/docker.test.mjs`: 24/24 başarılı. Yeni testler: ICE süre sınırında mevcut adayları koruma; iki istemci desteği olmadan yeniden denemenin reddi, bir defalık aynı çağrıda TURN yeniden bağlantısı, pasif cihaz reddi, yarışan retry istekleri, eski SDP/otomatik kapatma reddi ve ikinci denemede yalnız relay.
- `npm run okul:build`: başarılı (588 dosya). Android için birim testi eklendi; bu ortamda Android SDK/Gradle yok, GitHub CI ve gerçek cihaz testi gerekir.
- Gerçek STUN erişimi, seçilen P2P rotası, TURN yeniden bağlantısı, ağ değişimi ve fiziksel kamera/mikrofon bu otomatik testlerle kanıtlanmış değildir. Tam trickle ICE ve in-place ICE restart bu sürümde uygulanmadı.

### Sunucu/web 2.4.9 / Native 0.3.12 — Trickle ICE
- `node --test platform/play.test.mjs platform/trickle-ice.test.mjs platform/media-attempt.test.mjs platform/call-layout.test.mjs platform/call-consent.test.mjs platform/media24.test.mjs platform/docker.test.mjs`: 27/27 başarılı. Erken SDP, ICE adaylarının doğrulanması/sıralanması, uzak SDP öncesi tamponlama, cihaz sahipliği, bitiş/dedup, güvenlik tercihi iptali ve eski istemci/TURN tam SDP uyumu test edildi.
- `npm run okul:build`: başarılı (588 dosya). Gerçek Chromium döngü testi denendi; geliştirme ortamındaki Chromium ikilisi bulunmadığı için çalıştırılamadı. Android SDK/Gradle mevcut değil, Android GitHub CI ve gerçek cihaz testi gerekir.
- Bağlantı hızındaki iyileşme henüz ölçülmedi. Önceki sürümün kullanıcı tarafından bildirilen yaklaşık 20 saniyelik süresi karşılaştırma noktasıdır.

### Sunucu/web 2.5.0 / Native 0.3.13 — CAPTCHA ve e-posta
- `npm run okul:build` başarılı; `npm test`: 97/97 platform testi ve v19 regresyon kontrolleri başarılı.
- Yeni üretim akışı testlerinde sahte/eksik/yanlış amaçlı CAPTCHA, yinelenen CAPTCHA, doğrulamasız kayıt, e-posta/hesap uyuşmazlığı, süresi dolmuş kod ve 5 yanlış kod reddedildi. Tek kullanımlık kodla başarılı hesap oluşturma, aynı veli e-postasının ayrı doğrulama ile kullanımı, 3 hatalı hesap girişi/6 kaynak hatası, mevcut hesabın korunması ve eksik sağlayıcı yapılandırmasında kayıt reddi doğrulandı.
- Sağlayıcılar test doubles ile sınandı; gerçek Turnstile, SMTP teslimatı ve fiziksel Android cihaz üzerinde CAPTCHA henüz doğrulanmadı. Android SDK bu çalışma ortamında yok; Gradle derlemesi GitHub Actions'ta doğrulanmalıdır.

### Sunucu/web 2.5.1 / Native 0.3.14 — Kendi sunucusunda ALTCHA
- ALTCHA 3.9.2 + altcha-lib 2.10.0 (MIT, sabitlenen npm sürümleri); Türkçe widget ve worker'lar Docker build'de yerel web varlığı olarak kopyalanır. Cloudflare script/API/ayarları kaldırıldı.
- `npm run okul:build` başarılı; `npm test` 99/99 platform testi ve v19 regresyonları başarılı.
- Gerçek ALTCHA kriptografik çözümleriyle sahte kanıt, değiştirilmiş amaç, farklı bağlantı kaynağı, süresi geçmiş kanıt, eşzamanlı/yeniden kodlanmış tekrar kullanım ve sunucu yeniden başlatma sınandı. 30 kaynak hatasında geçici engel ve 15 dakika sonunda açılma, anahtarlı güvenlik olayları denetlendi.
- Headless Chromium: doğrudan Android benzeri doğrulama sayfasında Türkçe kutu, 0,53 s yerel çözüm ve başarılı kayıt başlangıcı; 400×900 web ekranında iframe → gerçek ALTCHA → test posta kodu → hesap oluşturma tamamlandı (HTTP 200). Her iki testte CAPTCHA/üyelik akışında 0 dış ağ isteği ve 0 tarayıcı çalışma zamanı hatası. SMTP test göndericisi kullanıldı; gerçek teslimat ve fiziksel Android cihazda WebView testi ayrıca yapılmalıdır. Gradle CI ayrı doğrulanır.
