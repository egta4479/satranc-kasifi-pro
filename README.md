# Satranç Kaşifi Pro 1.0.0

Satranç Kaşifi V19 kişisel akademisini, Okul V2'nin geliştirilmiş kurumsal altyapısıyla bir araya getiren bağımsız Türkçe pilot uygulama. Önceki depoları veya kayıtları değiştirmez.

## 1. Hızlı yerel kurulum (Windows, Linux, macOS)

Node.js **24** ve npm gerekir. ZIP'i açın, terminalde proje dizinine girin:

```sh
npm ci
npm test
npm run pro
```

GitHub kopyasında 585 ses dosyası, Stockfish WASM motoru ve iki PNG görseli `assets-v19/` altında 9 doğrulanabilir ikili paket halinde saklanır. `npm test`, `npm run pro` (derleme) ve `npm start` bunları otomatik olarak SHA-256 kontrolüyle açar. Elle açmak için `npm run assets:restore` komutunu kullanabilirsiniz. İnternetten ek varlık indirilmez.

Tarayıcıda **http://127.0.0.1:8787** adresini açın. Gelişmiş ses kayıtları, dersler ve Stockfish 17.1 Lite motoru paketin içindedir; ilk npm kurulumu dışında bunlar için dış servis veya LLM API anahtarı gerekmez. `npm run pro:build` ile istemciyi derledikten sonra `npm start` ile başlatmak da mümkündür.

- **Misafir:** Üye olmadan Türkçe dersleri ve örnek okulu deneyin. Misafir çalışmaları yalnız o sekmenin oturumunda saklanır.
- **Bireysel oyuncu:** Hesap oluşturun, tek kullanımlık kurtarma kodunu saklayın. Kişisel antrenör ve gelişim panelini kullanın.
- **Okul yöneticisi:** Okul paneline geçin, okul, sınıf ve takma adlı öğrenci oluşturun. Üyelikler ekranından ayrı öğretmen, oyuncu veya veli davetleri üretin. Davetler bir defa kullanılabilir ve yedi gün geçerlidir.
- **Öğrenci:** Davetle okula katılın. Okul panelinde Kişisel antrenör veya Akademi üzerinden gelişmiş dersleri açın. Bu kayıtlar okul öğrenci kapsamına yazılır. Öğretmenin verdiği ödevler okul Akademisi ekranından sunucu tarafında doğrulanarak teslim edilir.
- **Veli/öğretmen:** Gelişim ekranında ilgili V19 çalışma özetlerini ve doğrulanmış ödevleri ayrı ayrı izleyin. Veli yalnız bağlı öğrenciyi, okul personeli kendi okulunu görür.
- **Turnuva:** Lig, İsviçre veya eleme; yüz yüze veya çevrimiçi maç, zaman kontrolü, hamle doğrulama, sonuç, maç analizi. 2–100 katılımcı. Resmî federasyon derecesi veya onayı iddia edilmez.

## 2. Eğitim ve ortak veri yapısı

- V19: 103 anlatımlı ders, Lichess kaynaklı 6.000 bulmaca, 36 adalı macera, altı yeterlilik seviyesi, 200 açılış varyantı, 440 oyun sonu konumu, kişisel antrenman, 12 aylık program, 1/3/7/14/30/60 günlük tekrar, maç analizi, erişilebilirlik ayarları ve hazır Türkçe sesler.
- İçerik tek kaynaktan gelir: `academy-v19/lessons12.mjs` ve `academy-v19/real-puzzles.mjs` hem bireysel akademi hem okul ödev kataloğu tarafından kullanılır. Hamle doğrulama ve lisanslar korunur.
- Kimlik: bir kullanıcı hesabı, bireysel çalışma alanı ve davetle yetkili okul rolleri. Kişisel çalışmalar bir okula kendiliğinden aktarılmaz. Öğrencinin okul eğitim alanı ayrı tutulur. Okul ekranında yalnız özetler gösterilir.
- Ders kaydı: hesap doğrulamalı sunucu kaydı, her kayıtta revizyon kontrolü. Bağlantı yoksa açık sekmede bekleyen kayıt korunur ve yeniden denenebilir; tamamen çevrimdışı yeni hesap oturumu, canlı maç veya ödev teslimi desteklenmez. Tarayıcı depolama sınırları vardır.
- Eski V19 aile profili, bağımsız aile ses kaydı ve eski eşitleme servisleri Pro'da kullanılmaz. Hazır Türkçe sesler korunmuştur. Pro yedeğini bireysel alana içe aktarabilirsiniz; okul kapsamına kişisel yedek yüklenemez. Eski hesaplar ve veritabanları otomatik taşınmaz; yeni pilot için ayrı veri dizini kullanın.
- V19 ölçümleri istemci kaynaklı eğitim denemeleridir; güvenilir turnuva sonucu veya sunucuda doğrulanmış ödev yerine geçmez.

## 3. Veritabanı ve sunucu

Varsayılan yerel sunucu yalnız 127.0.0.1 adresini dinler. SQLite WAL verisi `school-data/kasif.sqlite` dosyasında saklanır. Sunucuyu kapatıp veri klasörünün tamamını şifreli/erişim kontrollü ortamda yedekleyin ve dönüşü ayrı test veritabanında doğrulayın. Gerçek öğrenci kayıtlarını GitHub'a koymayın.

Kurumsal pilot için `DATABASE_URL` ile PostgreSQL, `REDIS_URL` ile ortak canlı yayın ve istek sınırı desteği mevcuttur. `Dockerfile` ve `compose.yaml` PostgreSQL 17, Redis 7 ve Node 24 örnek kurulumunu sağlar:

```sh
npm run config:init -- https://satranc.example.org
docker compose up --build -d
```

Örnekteki adresi kendi HTTPS alan adınızla değiştirin. TLS sonlandıran ters vekili 127.0.0.1:8787 adresine yönlendirin ve WebSocket yükseltmelerini iletin. `ORIGIN` dış HTTPS kök adresiyle aynı olmalıdır. `.env` içinde rastgele veritabanı, Redis ve lisans anahtarları üretilir; bunları paylaşmayın ve Git'e eklemeyin. Dışarıdan doğrudan iç porta erişimi açmayın. Docker ve çoklu sunucu dağıtımının hedef ortamda ayrıca sınanması gerekir.

Gelişmiş akademi için 5 MB hesap kaydı sınırı ve revizyon kontrolü bulunur. SQLite tek Node süreci için uygundur. PostgreSQL/Redis kurulumu ve çok sunuculu dayanıklılık hedef ortamda doğrulanmadan üretime geçilmemelidir.

## 4. Platform yöneticisi ve lisans

Platform yöneticiliği varsayılan olarak kapalıdır. İlk olarak normal hesap oluşturun. Güvenilir sunucu terminalinde:

```sh
npm run pro:operator-id -- KULLANICI_ADI
```

Çıktıdaki `PRO_ADMIN_ACCOUNT_ID` değerini sunucu ortam değişkenine ekleyip yeniden başlatın. Başka kullanıcılar kendilerini platform yöneticisi olarak kaydedemez. Yetkili hesap Pro ana ekranındaki Platform menüsünden okul ve hesap sayılarını, kurumsal lisans durumunu görebilir. Öğrenci özel kayıtlarının ham içeriğini göstermez. `LICENSE_KEY` en az 32 karakterlik gizli, rastgele değer olmalıdır. Yönetici kontenjanı ve son geçerlilik tarihini belirleyerek imzalı kod üretir; okul yöneticisi kodu kendi okulunda etkinleştirir. `REQUIRE_LICENSE=1` kurumsal kontenjan kontrolünü etkinleştirir. Ödeme sağlayıcısı ve otomatik faturalama entegrasyonu yoktur.

## 5. Mobil

Ana uygulama duyarlı web arayüzü ve kurulum manifesti içerir. `mobile/` altında HTTPS Pro sunucusuna bağlanan Capacitor kabuğunun kaynak hazırlama komutları bulunmaktadır. Android/iOS imzalama, cihaz testi ve mağaza yayını ayrıca gerekir.

## 6. Test ve pilot sınırları

`npm test`: satranç kuralları, 6.103 kanonik içerik, V19 kontrolleri, canlı WebSocket maçları, kurtarma, okul sınırları, turnuva algoritmaları, Stockfish, Pro kayıt/eşitleme/çakışma, veli kısıtları ve platform yetkilendirme. `npm run test:cluster` yalnız ayrılmış TEST_DB ve TEST_REDIS ile çalıştırılır.

Bu teslim bağımsız pilot sürümdür; gerçek öğrencilerle eğitim etkisi, Türkçe seslerin tüm cihazlarda dinlenmesi, erişilebilirlik, farklı tarayıcı/telefonlarda kullanıcı kabul, bağımsız güvenlik denetimi, PostgreSQL/Redis yük ve yedekten dönüş testleri yapılmadan ticari üretim ortamına hazır olduğu iddia edilmemelidir. Üyelik, çocuk verisi işleme, saklama ve kurumsal şartlar gerçek dağıtım öncesinde ayrıca değerlendirilmelidir. Resmî satranç antrenörü içerik onayı ve bilimsel geçerlik çalışması yapılmış değildir.

## 7. Dosya yapısı

- `platform/`: sunucu, React Pro ana ekranı, okul araçları, ortak ilerleme, kimlik ve lisans.
- `academy-v19/`: V19 akademisi ve özgün eğitim/ses/motor dosyaları.
- `app/panel.jsx`, `app/globals.css`: okul arayüzü.
- `lib/`: satranç kuralları, turnuva, gelişim ve puanlama.
- `content/`: önceki okul veri dışa aktarımı (uyumluluk için; etkin kaynak academy-v19).
- `licenses/`, `academy-v19/vendor/`: üçüncü taraf kaynak bilgileri ve lisanslar.
- `mobile/`: isteğe bağlı mobil uygulama kabuğu.

Stockfish 17.1 Lite ve chess.js lisansları dağıtımda korunur. Stockfish.js kaynak deposu: https://github.com/nmrugg/stockfish.js ; motor: https://github.com/official-stockfish/Stockfish . Bulmaca ve açılış verisi Lichess kaynaklıdır, kaynak bağlantıları ve CC0 bilgileri paket içindedir. Üçüncü taraf bileşenlerin dağıtım koşulları gerçek ticari yayından önce ayrıca incelenmelidir.
