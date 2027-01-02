# Satranç Kaşifi Pro 2.5.1

Satranç Kaşifi V19 kişisel akademisini, Okul V2'nin geliştirilmiş kurumsal altyapısıyla bir araya getiren bağımsız Türkçe pilot uygulama. Önceki depoları veya kayıtları değiştirmez.

## Sıfırdan üretim kurulumu

Boş bir Ubuntu sunucudan HTTPS, STUN/TURN, yönetici hesabı, SMTP, native Android APK, yedekleme ve güncelleme işlemlerine kadar: [Adım adım sıfırdan kurulum rehberi](docs/SIFIRDAN_KURULUM.md).

Mevcut sunucular için [Deployment Manager teknik rehberi](docs/DEPLOYMENT_MANAGER.md).

## Tek komutla Docker kurulumu (v2.4.0)

### Windows, macOS ve Linux: yerel test

Docker Desktop (Linux container modu) veya Linux Docker Engine 28+ ile güncel Compose v2 ve Node.js 24 gerekir. Docker çalışır durumdayken kaynak kodun kök klasöründe:

```sh
npm run docker:local
```

Bu komut Node bağımlılıklarını ana bilgisayara kurmadan Docker içinde uygulamayı derler; PostgreSQL, Redis, uygulama ve Coturn'i başlatır. İlk çalıştırmada benzersiz anahtarlarla `.env.local-docker` oluşturulur; sonraki başlatmalarda dosya ve veritabanı korunur. İlk derleme için internet erişimi gerekir. Tarayıcıda **http://127.0.0.1:8787** açılır. Başka bir tarayıcı profili veya gizli pencereyle ikinci deneme hesabı açılabilir. Bu paket yalnız aynı bilgisayardaki iki tarayıcı içindir; telefonlar veya uzak bilgisayarlar bağlantı kuramaz. TURN TCP 3478 ve uygulama 8787 yalnız loopback'e yayınlanır. Yerel relay ağında yalnız Coturn'in kendi IPv4 adresine yönelik peer aktarımı izinlidir; test modu genel internete açılmamalıdır. 172.29.253.0/28 ağınızla çakışıyorsa önce yerel Docker ağ ayarını düzenleyin.

```sh
npm run docker:local -- status
npm run docker:local -- check
npm run docker:local -- logs
npm run docker:local -- stop
```

`check` geçerli bir STUN Binding yanıtını ve Coturn içindeki iki test istemcisinin paket aktarımını sınamayı dener. Kamera/mikrofon kabul testi ayrıca gerekir. `stop` veritabanı volume'unu silmez. Yerel proje adı ayrıdır: `satranc-kasifi-local`; önceki SQLite veya üretim kayıtları otomatik olarak bu yeni test veritabanına aktarılmaz. Docker'ın güncel ve güvenilir sürümünü kullanın; yerel modda gerçek çocuk verisi kullanmayın.

**2.3.0 güncellemesi:** Coturn 4.19.2 ile uyumsuz `--no-dtls` kaldırıldı. Önceki yerel kurulumdan güncellemek için aynı proje dizininde `git pull` ve `node deploy/docker-start.mjs local` çalıştırın; mevcut ortam dosyası ve veritabanı volume'u korunur. Ardından `node deploy/docker-start.mjs local check` çalıştırın.

### Linux: internetten erişilebilir üretim kurulumu

Üretimde ayrı genel IPv4/DNS ve geçerli TURN TLS sertifikası, sunucuda uygun güvenlik duvarı, uygulama alan adı için 80/443 erişimi gerekir. Aşağıdaki değerleri **kendi gerçek bilgilerinizle** değiştirin:

```sh
npm run docker:prod -- https://satranc.example.org turn.example.org GENEL_IPV4 /etc/turn-certs
```

Komut mevcut olmayan ortam dosyalarını oluşturur, var olan dosyaları değiştirmez; Caddy, PostgreSQL, Redis, Pro ve Coturn'i başlatır. Caddy site için otomatik HTTPS alır; TURN'ün `fullchain.pem` ve `privkey.pem` dosyalarını ve yenilemesini sistem yöneticisi hazırlar. Mevcut üretim Docker projesinin aynı klasör/proje adı ile devam etmesi veritabanı volume'unun korunması için önemlidir. Zaten harici ters proxy kullanıyorsanız 80/443 çakışacağından bu yeni Caddy seçeneği yerine önceki compose kurulumunu kullanın.

Yeniden başlatmak: `npm run docker:prod` (mevcut dosyalarla).
Durum: `npm run docker:prod -- status`. Medya testi: `npm run docker:prod -- check` (güvenilir Linux makinede coturn-utils kurulu olmalı). Kapatmak: `npm run docker:prod -- stop` (volume silinmez).
TURN güvenlik duvarı ve dağıtım ayrıntıları aşağıdaki üretim bölümündedir. Bu paket üretim kabulü, güvenlik ve gerçek medya testlerinin yerine geçmez.

## 1. Hızlı yerel kurulum (Windows, Linux, macOS)

Node.js **24** ve npm gerekir. ZIP'i açın, terminalde proje dizinine girin:

```sh
npm ci
npm test
npm run pro
```

GitHub kopyasında 585 ses dosyası, Stockfish WASM motoru ve iki PNG görseli `assets-v19/` altında 9 doğrulanabilir ikili paket halinde saklanır. `npm test`, `npm run pro` (derleme) ve `npm start` bunları otomatik olarak SHA-256 kontrolüyle açar. Elle açmak için `npm run assets:restore` komutunu kullanabilirsiniz. İnternetten ek varlık indirilmez.

Tarayıcıda **http://127.0.0.1:8787** adresini açın. Gelişmiş ses kayıtları, dersler ve Stockfish 17.1 Lite motoru paketin içindedir; ilk npm kurulumu dışında bunlar için dış servis veya LLM API anahtarı gerekmez. `npm run pro:build` ile istemciyi derledikten sonra `npm start` ile başlatmak da mümkündür.

### Hesap türleri ve sadeleştirilmiş okul katılımı (v1.3)

1. İlk ekranda Öğrenciyim, Öğretmenim, Veliyim veya Okul yöneticisiyim seçeneklerinden birini seçin. Mevcut hesaplar kullanıcı adı ve parolayla kendi ekranlarına yönlendirilir.
2. Bireysel öğrenci davet olmadan hesap açabilir. Okul öğrencisi öğretmeninin davet koduyla kayıt olur. Veli ve öğretmen hesapları yalnız kendi rollerine ait davetle kaydedilir. Yeni okul yöneticisi okulunu kayıt sırasında oluşturur. Kurumsal hesap açarken yetişkin beyanı alınır; yetişkinin/kurumun kimliği bağımsız doğrulanmaz.
3. Okul yöneticisi **Üyelikler** ekranından öğretmeni için davet üretir. Öğretmen davetiyle kaydolur; ayrıca okul oluşturması gerekmez.
4. Öğretmen veya yönetici okul panelinden **Öğrenciler → Öğrenci ekle ve davet oluştur** düğmesine basar. Mevcut sınıfı seçer veya yeni bir sınıf açar, öğrencilerin takma adlarını satır satır girer ya da tek sütunlu UTF-8 CSV yükler (başlık “Takma ad”, azami 250 kayıt). İsterse her öğrenciye veli daveti de üretir. Tek işlemde sınıf, öğrenci kayıtları ve kişiye özel davetler oluşturulur; işlem başarısızsa hiçbir kayıt yarım kalmaz. Doğrudan XLSX desteği yoktur.
5. Öğretmen oluşan davet kartlarını (özel kod, bağlantı, indirilebilir QR) tek tek paylaşabilir veya CSV olarak indirebilir. Öğrenci bağlantıyı açıp kendi kullanıcı adı ve parolasını belirler ya da mevcut öğrenci hesabıyla daveti kabul eder. Öğretmen parolayı görmez; öğrenci listesinde hesap bağlantısının durumunu takip eder. Davetler yalnız ilgili kişiye güvenli biçimde gönderilmelidir. QR için mobil cihazdan erişilebilen HTTPS adresi gerekir; localhost başka cihazlardan erişilemez.
6. Davetler tek kullanımlık, yedi gün geçerli ve rol sınırına bağlıdır. Hesap ailesi kayıt anında sabitlenir: öğrenci, veli veya kurum personeli. Öğrenci/veli hesabı personel rolüne yükseltilemez; öğretmen/yönetici yetkileri ise gerçek okul üyeliği üzerinden belirlenir. Öğretmen öğrenci ve veli daveti oluşturabilir; öğretmen daveti ve kurum yönetimi yöneticiye aittir. Öğrenci yalnız kendi eğitimini, sınıfını, ödevlerini, maçlarını ve turnuvalarını görür. Yönetim ekranları, personel davetleri ve platform yönetimi öğrenci hesabına kapalıdır; API'lerde de hesap türü ve üyelik denetlenir.
7. Öğrenci sınıfı değiştirildiğinde aynı okul içindeki kimliği ve önceki kayıtları korunur. Başka okula uygun rol davetiyle katılmak mümkündür; önceki okulun özel eğitim kayıtları kopyalanmaz.
8. Hesap kurtarma tek kullanımlık kodla yapılır. Çocuk hesabı oluştururken yetişkin gözetimi beyanı alınır; bu bağımsız doğrulanmış veli kimliği değildir. Gerçek ad, e-posta ve telefon istenmez. E-posta doğrulaması, SMTP, otomatik e-posta kurtarma, okuldan okula tam veri taşıma bu sürümde yoktur.

**Önceki Pro veritabanından yükseltme:** Sunucu başlangıcında mevcut hesap türleri üyeliklerden belirlenir. Öğrenci ve personel rollerini birlikte taşıyan eski hesaplar en az yetkiyle öğrenci olarak, veli/personel karışımı veli olarak sabitlenir; eski üyelik ve ilerleme kayıtları silinmez, ancak uyuşmayan yetkiler kullanılamaz. Okulsuz eski hesaplar öğrenci kabul edilir. Karışık rol taşıyan eski yönetici hesaplarında okul yönetiminin güvenilir sunucu işletmecisi tarafından ayrı kurumsal hesaba aktarılması gerekebilir. Yükseltmeden önce veritabanını yedekleyin.

Misafir kullanıcı hesap açmadan dersleri ve demo okulu deneyebilir. Eğitim kayıtları hesabın kişisel ve okul çalışma alanlarında ayrı tutulur. Turnuva sistemi lig, İsviçre veya eleme; yüz yüze veya çevrimiçi maç, zaman kontrolü, hamle doğrulama, sonuç ve analiz sunar. 2–100 katılımcı. Resmî federasyon derecesi veya onayı iddia edilmez.

### Oyun Merkezi (v1.2)

Ana sayfadan **Oyun Merkezi / Satranç oyna** veya öğrenci okul panelinden **Arkadaşlarımla oyna** seçilir. Turnuva oluşturmadan maç yapılabilir. Çevrimiçi maçlar hesap ve bağlantı gerektirir; bilgisayar rakibi ve iki kişilik aynı cihaz oyununa misafir de erişebilir.

- **Arkadaşlık:** Öğrencilerin uygun kullanıcı adı, maçlarda ve izinli sıralamalarda varsayılan olarak gösterilir. Yeni kayıtta görünürlük seçimi varsayılan açık; Maç Yap ekranından gizlenebilir. Önceden açıkça gizlenen adlar ve telefon/domain biçimine benzeyen adlar gizli kalır. Karar kaydı olmayan eski profillere varsayılan uygulanır. Oyuncuların 32 karakterli özel arkadaş kodları bulunur; kodu tanıdığınız kişiye özel olarak verin. Karşı taraf arkadaşlığı kabul edince maç daveti gönderilebilir. Giriş adı görünürlük tercihine göre görünür; gerçek ad, iletişim bilgileri ve öğrenci profili ayrıca rakibe verilmez. Kod yenileme, arkadaşlıktan çıkarma ve engelleme vardır.
- **Dostluk maçı:** Arkadaşına süre seçip maç iste; kabul edince bağımsız oyun açılır. Rövanş, beraberlik teklifi, terk, sunucu kontrollü legal hamleler, mat, beraberlik ve süre sonucu. Davet iki dakika geçerlidir.
- **Hızlı maç:** 1+2, 3+2, 5, 10+5, 15+10 veya süresiz zaman kontrolü. İzinli rakipler arasından eşleşir; dereceli maçlarda en fazla 350 derece farkı ve süre zorunludur. Dereceli otomatik eşleşmeler Glicko-2 ile hesaplanır, en az iki yarım hamle gerekir; aynı rakiple 24 saatte en fazla üç dereceli sonuç. Dostluk maçları, bilgisayar ve yerel oyunlar puanı değiştirmez. Bu puan, federasyon derecesi değildir; hile tespit sistemi veya bilimsel eşleştirme doğrulaması yapılmış değildir.
- **Canlı oyun:** Sunucu saati ve hamle doğrulaması otoritatiftir. Kimlik doğrulamalı WebSocket bildirimleri + yaklaşık iki saniyelik HTTP yenileme yedeği kullanılır. Bir hesap aynı anda tek çevrimiçi serbest maç oynar; bağlantı kesilirse tekrar girişte aktif maçı açabilir. Maç saati işlemeye devam eder. Kurallar pilot sunucu sınırı olarak 1.000 yarım hamlede oyunu beraberlikle kapatır. Süre dolduğunda rakipte yalnız şah varsa beraberlik kabul edilir; tam FIDE özel mat olasılığı değerlendirmesi değildir.
- **Gelişim:** Son 30 çevrimiçi maç, PGN dışa aktarma, Stockfish ile tamamlanmış maç analizi, rövanş. Sınıf, okul ve izinli genel sıralama takma adlarla görünür; pilot sıralama son görülme zamanına göre en fazla 1.000 profil arasındaki ilk 50 sonucu gösterir. Yerel antrenmanlar çevrimiçi geçmişe yazılmaz; PGN indirilebilir.
- **Güvenlik:** Varsayılan çevrimiçi oyun aynı okuldaki öğrencilere açıktır. Okul yöneticisi okul genelinde, öğretmen sınıf bazında, bağlı veli ilgili çocuk için yeni maçları kısıtlayabilir. Okul dışı eşleşme için hesap tercihi, tüm ilgili okulların yönetici izni ve her okulda bağlı veli onayı gerekir; bireysel hesapta yetişkin gözetimi beyanı gerekir. Her iki rakibin izinleri sunucuda kontrol edilir. Varsayılan olarak okul dışı oyun kapalıdır. Bu izinler yeni eşleşmeleri ve mesajları sınırlar; başlamış maçın tamamlanmasına/terkine izin verilir. Çocukların kimliği/yaşı veya yetişkin kimliği bağımsız doğrulanmaz. Dört hazır mesaj, emoji, serbest yazışma, mesaj hız sınırı ve engelleme vardır; izinli maçlarda canlı görüşme ve derecesiz arkadaş maçlarında sesli mesaj aşağıda açıklanır. Oyun dışında özel mesaj ve açık kullanıcı araması yoktur. Bilinen arkadaş kodları dahi okul/veli izinlerini aşamaz.
- **Tek cihaz ve bilgisayar:** Taş seçimi, yasal hedefler, yön değiştirme, terfi, klavye ok gezinmesi. Stockfish yerel motoru ile dört zorluk, beyaz/siyah renk seçimi. Motor ve yerel maçlar derecesizdir.
- **Veriler:** Oyun tabloları eski hesap ve okul veritabanına geriye uyumlu eklenir. Hesap silindiğinde arkadaşlıklar, kuyruk, davetler ve kullanıcının her iki taraf olduğu oyun kayıtları da silinir; karşı tarafın önceden hesaplanan derecesi yeniden hesaplanmaz. Bu sürümde oyun geçmişinin veri saklama/anonimleştirme politikası ayrıca tasarlanmalıdır.

Pilot Oyun Merkezi işlemleri SQLite veya PostgreSQL'de ortak işlemsel kilitle korunur; Redis bağlıysa WebSocket yenilemeleri sunucular arası yayınlanır. PostgreSQL/Redis ortamında kapasite ve gecikme testleri ayrı yapılmalıdır. Özellikle Bullet için gerçek ağ gecikmesi ve mobil tarayıcı testleri gereklidir.

### Maç içinde iletişim (v2.3.4)

- Gelen ve giden görüşme çağrılarında farklı zil/çalma tonları kullanılır. Tarayıcı otomatik sesi engellerse maçta bir kez etkileşim kurun veya “Zil sesini etkinleştir” düğmesine basın. Çağrı sona erdiğinde, izin iptalinde veya 45 saniyelik zaman aşımında ses kesilir.
- Canlı görüşme paneli tahtanın yanında, sağ sütunun en üstündedir. Rakip ana görüntüde, kendi kameranız etiketli küçük bir önizlemededir. Sohbet ayrı kalır; dar ekranlarda görüşme kartı tahtanın hemen altına gelir.

- Bağımsız çevrimiçi maçlarda serbest yazışma (240 karakter), sesli mesaj (arayüzde 12 saniye, sunucuda 192 KiB ve biçim sınırı), sesli ve görüntülü görüşme tercihleri **varsayılan açıktır**. Yazılı sohbet ve karşılıklı onaylı canlı sesli/görüntülü görüşme, mevcut oyun izinleri kapsamında arkadaşlık şartı olmadan hem dereceli hem derecesiz bağımsız çevrimiçi maçlarda açıktır. Kaydedilen sesli mesaj, karşılıklı kabul edilmiş arkadaşlık ve derecesiz maç şartını korur. Her öğrencinin kendi tercihi, tüm ilgili okul yöneticileri, sınıf öğretmenleri ve varsa bağlı velilerin kaydettiği kısıtlamalar birlikte uygulanır; tek bir kapalı izin yeterlidir. Mevcut kayıtlı kapalı izinler değişmez. Veli henüz bağlanmamışsa okul yönetimi ve öğretmen denetimi uygulanır. Bireysel ve farklı okuldan arkadaşlar da mevcut okul dışı oyun izinleri kapsamında iletişim kurabilir. Dereceli maçlarda yazılı sohbet ve canlı görüşme kullanılabilir; kaydedilen sesli mesaj kapalıdır. Hazır mesaj ve emojiler yazışma izniyle kapatılır. Okul ve veli kapatınca oyun devam edebilir, iletişim durur.
- **Oyun Merkezi → Güvenlik** bölümünde dört bağımsız iletişim izni ve tek tıkla tüm iletişimi kapatma bulunur. Öğretmen/okul yönetimi ve veli ana ekranlarından doğrudan izinlere ulaşılır. Hesap tercihleri veli veya okul iznini aşamaz. Maçta istek kabul edilmeden kamera/mikrofon açılmaz; ayrıca cihaz bağlanma düğmesine basmak ve işletim sistemi/tarayıcı izni vermek gerekir. Ses kaydı gönderilmeden önce dinlenebilir veya silinebilir. Görüşme süresi sunucuda 15 dakika, bekleyen istek 45 saniye. Dereceli veya arkadaş olmayan oyuncuların maçında kişi başına 30 saniyede en fazla bir görüşme isteği gönderilebilir. Mikrofon/kamera kapatma, görüşmeyi sonlandırma, oyuncuyu engelleme ve yetkili yöneticiye bildirme vardır.
- Serbest mesajlar ve ses kayıtları maç sona erdiğinde silinir; açık maçta 24 saatlik saklama ve son 50 mesaj sınırı uygulanır (en fazla sekiz tutulan ses kaydı). Otomatik temizlik yaklaşık dakikada bir çalışır. Bildirimler 30 gün tutulur; okul yöneticisi yalnız kendi okulundaki bildirimleri ve varsa bildirilen yazılı mesajı görür. Ortak okulu olmayan oyuncuların bildirimleri yetkili platform operatörünün inceleme kuyruğuna kaydedilir. Canlı ses/video uygulamada kaydedilmez; karşı tarafın cihazda kayıt almasını engellemek mümkün değildir. Ses dosyasında sunucu boyut ve kapsayıcı başlığı denetler; gerçek süre/codec çözümleme veya içerik moderasyonu yapmaz. Metin filtreleri bazı açık bağlantı, telefon ve e-posta biçimlerini engeller; tüm kişisel bilgileri veya olumsuz içeriği tespit etmez. Yetişkin/öğrenci kimlik doğrulaması ve bağımsız çocuk güvenliği denetimi hâlâ gereklidir.
- Canlı görüşme WebRTC ve **sadece TURN üzerinden** bağlantı için hazırlanmıştır. Doğrudan eşler arası veya ortak STUN sunucusuna geri dönüş yoktur. TURN bulunmadığında canlı görüşme düğmeleri görünür fakat neden belirtilerek devre dışı bırakılır; mesaj ve ses kaydı çalışabilir. Kendi yönetiminizdeki TURN sunucusunda (ör. coturn) REST tabanlı geçici kullanıcı bilgisi, TLS, bant genişliği/kullanıcı kotaları, kötüye kullanım önlemleri ve özel ağ hedefleri için erişim engeli yapılandırılmalıdır. Gizli anahtar yalnız sunucu ortamında bulunur:

```sh
CHAT_TURN_URLS=turns:turn.example.org:5349?transport=tcp
CHAT_TURN_SECRET=<TURN-sunucusundaki-en-az-32-karakterlik-gizli-anahtar>
```

HTTPS üzerinden erişilen uygulamada bu iki ortam değişkenini ayarlayıp sunucuyu yeniden başlatın. TURN sunucusu otomatik kurulmaz; örnek alan adı gerçek bir hizmet değildir. Aktif görüşme izni kaldırıldığında sinyalleşme kapanır, normal istemciler yenilemede (yaklaşık iki saniye) veya izin denetimi bağlantısı kesildiğinde (10 saniye) yerel medya akışını durdurur. Değiştirilmiş istemcilerde zaten kurulmuş medya bağlantısını sunucu tek başına kesin olarak sonlandıramaz; gerçek üretimde merkezi medya sunucusu/oturum iptali ve ek güvenlik kontrolleri değerlendirilmelidir.
- Canlı görüşme sunucu izin/sinyal testi ile sınanır; gerçek TURN, mikrofon/kamera, tarayıcılar arası ses ve görüntü, mobil bağlantı ve saha güvenliği bu ortamda henüz doğrulanmamıştır. Okul içi turnuva masalarına özel iletişim henüz entegre değildir; özellik Oyun Merkezi'ndeki bağımsız maçlara aittir.

### Konulara ayrılmış ders kütüphanesi (v1.8)

Kütüphane ilk ekranında yalnızca altı ana konu gösterilir: Temel kurallar, Taktik ve mat, Açılışlar, Oyun sonları, Strateji ve maç analizi, Oyunlar ve tekrar. Konu seçilince ilgili alt başlıklar açılır; diğer konular aynı ekranda gösterilmez. Uzun ders listeleri sekizer öğelik sayfalara bölünür. Eski 103 animasyonlu ders, 57 sesli soru, 13 temel beceri ve 25 bağımsız çalışma aracı aynı katalogda erişilebilirdir. Türkçe arama dersleri, soruları ve çalışma araçlarını birlikte bulur; arama boşken sonuç listesi gösterilmez. Eski sesli ders adresleri yeni konu klasörlerine yönlenir. Kütüphaneden açılan temel beceri, rehberli eğitim sırasını değiştirmeden kendi konu listesine döner; tamamlanan gerçek çalışmalar öğrencinin kaydına yazılır.

### Tek girişli eğitim (v1.7)

Öğrenci ana sayfasında **Eğitime başla / devam et** tek öncelikli eylemdir. Akademi girişi, eski `#learn` ve `#home` adresleri artık arama ekranına değil, öğrencinin sıradaki dersini gösteren eğitim sayfasına açılır. Düzeyler ayrıca görüntülenebilir. **Ders kütüphanesi** (`#library`) eski çalışma odasını, filtreleri, günlük antrenmanı, macerayı ve diğer serbest araçları içerir. Temel dersler kısa kural açıklaması ve tek alıştırma sunar; doğru, yardımsız çözümden sonra bir sonraki ders doğrudan açılır. İpucuyla çözülmüş dersler ilerleme sayılmaz. Yönlendirilmiş sesli ders, teori, bulmaca ve sınav bitişleri de sıradaki gerçek hedefi açar. Kütüphanedeki bağımsız çalışmalar ve mevcut sınav/tekrar ölçütleri korunur.

### Yönlendirmeli öğrenme yolu (v1.6)

Öğrenci ana sayfasındaki **Öğrenme yolum** ve Akademi'nin ilk menüsü aynı yedi aşamalı planı açar. Yeni öğrenci doğrudan taş hareketleri ve temel kurallardan başlar. Sonraki altı aşama ilk maç, temel taktik, savunma ve oyun sonu, kombinasyon, konumsal karar ve turnuva hazırlığıdır. Her aşamada önerilen sesli dersler, teori testi, farklı yardımsız doğru konumlar, en az 24 saat arayla iki hatırlama çözümü ve beş konumlu (4/5 geçiş) seviye sınavı için ayrı durum gösterilir. Tekrar vakti gelmediyse tarih ve serbest uygulama önerisi gösterilir. Önerilen dersler sınav için ek bir zorunluluk değildir; önceki sınav kriterleri değiştirilmemiştir.

İlerleme, mevcut hesaba/okul kapsamına ait temel çalışma, ders ve sınav kayıtlarından hesaplanır. Önceki ilk seviye sınavı temel aşama için eşdeğer kabul edilir. Geçmiş seviyeler silinmez; yol ilk eksik aşamayı öne çıkarır. Serbest ders ve bulmaca kitaplığı erişilebilir kalır. Yolun tamamlanması resmî derece veya bilimsel olarak doğrulanmış ustalık belgesi değildir.

### Tek uygulama görünümü (v1.5)

Ana sayfa, Akademi, Oyun Merkezi, sınıf ve turnuvalar ortak Pro gezinme bileşenini ve marka tasarımını kullanır. Öğrenci, veli, personel ve misafir için farklı menüler sunulur; yetki denetimi sunucuda kalır. Akademide günlük antrenman, dersler, bulmacalar, açılışlar, oyun sonları, macera, seviyeler, turnuva hazırlığı, tüm çalışmalar ve çalışma ayarları alt menüdedir. Eski eğitim ekranlarında yer alan ayrı uygulama başlığı ve ana menü ortak başlıkla değiştirilmiştir. Varsayılan renk teması Pro'nun yeşil tonudur; mevcut eğitim görünüm tercihleri değiştirilmez. Akademinin kendi taş boyutu, kontrast ve yazı boyutu seçenekleri korunur.

Bireysel eğitim ile okul eğitim alanı birbirine karışmaz. Bir okulun akademisini açtığınızda ortak menü ilgili okul bağlamını korur. Kayıt durumu üst çubukta görülür, yeniden kaydetme ve çakışmayı çözme işlemleri korunmuştur. Eski sayfalar bağımsız HTML modülleri olarak çalışmaya devam eder; tek bir görsel kabuk oluşturulmuştur, bütün Akademi tek sayfalı React uygulamasına yeniden yazılmamıştır. Geçişler aynı sekmede gerçekleşir. Eğitim bankaları, ses dosyaları, satranç motoru ve mevcut hesap kayıtlarının biçimi değiştirilmemiştir.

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

Platform yöneticiliği varsayılan olarak kapalıdır. İlk olarak ayrı bir kurumsal (öğretmen veya okul yöneticisi) hesap oluşturun; öğrenci ve veli hesapları platform yöneticisi olamaz. Güvenilir sunucu terminalinde:

```sh
npm run pro:operator-id -- KULLANICI_ADI
```

Çıktıdaki `PRO_ADMIN_ACCOUNT_ID` değerini sunucu ortam değişkenine ekleyip yeniden başlatın. Başka kullanıcılar kendilerini platform yöneticisi olarak kaydedemez. Yetkili kurum hesabı Pro ana ekranındaki Yönetim paneli düğmesinden veya /?view=admin adresinden ayrı platform yönetim ekranını açabilir. Öğrenci özel kayıtlarının ham içeriğini göstermez. `LICENSE_KEY` en az 32 karakterlik gizli, rastgele değer olmalıdır. Yönetici kontenjanı ve son geçerlilik tarihini belirleyerek imzalı kod üretir; okul yöneticisi kodu kendi okulunda etkinleştirir. `REQUIRE_LICENSE=1` kurumsal kontenjan kontrolünü etkinleştirir. Ödeme sağlayıcısı ve otomatik faturalama entegrasyonu yoktur.

## 5. Mobil

Ana uygulama duyarlı web arayüzü ve kurulum manifesti içerir. `mobile/` altında HTTPS Pro sunucusuna bağlanan Capacitor kabuğunun kaynak hazırlama komutları bulunmaktadır. Android/iOS imzalama, cihaz testi ve mağaza yayını ayrıca gerekir.

## 6. Test ve pilot sınırları

`npm test`: satranç kuralları, 6.103 kanonik içerik, V19 kontrolleri, canlı WebSocket maçları, kurtarma, okul sınırları, turnuva algoritmaları, Stockfish, Pro kayıt/eşitleme/çakışma, veli kısıtları ve platform yetkilendirme. `npm run test:cluster` yalnız ayrılmış TEST_DB ve TEST_REDIS ile çalıştırılır.

v1.9’da 40 otomatik test (kayıt/davet, hesap türü, yetkisiz API istekleri, toplu öğrenci kaydı, Oyun Merkezi ve iletişim izinleri/sinyalleşme ortak gezinme, yönlendirmeli öğrenme yolu ve konu kütüphanesi dahil), V19 kontrolleri ve derleme başarılıdır. Oyun Merkezi testleri iki hesap, gerçek WebSocket bildirimleri, yasal/yasa dışı hamleler, mat, saat, Glicko-2, rövanş, hazır mesaj, engel, öğretmen/veli/okul izinleri ve dereceli eşleşmeleri kapsar. Gerçek tarayıcı ve cihaz uçtan uca testi bu ortamda tamamlanmadı. QR matris üretimi sınandı; kamera ile QR okuma ve gerçek cihaz/tarayıcı kullanıcı kabulü ayrıca gereklidir. Bu teslim bağımsız pilot sürümdür; gerçek öğrencilerle eğitim etkisi, Türkçe seslerin tüm cihazlarda dinlenmesi, erişilebilirlik, farklı tarayıcı/telefonlarda kullanıcı kabul, bağımsız güvenlik denetimi, PostgreSQL/Redis yük ve yedekten dönüş testleri yapılmadan ticari üretim ortamına hazır olduğu iddia edilmemelidir. Üyelik, çocuk verisi işleme, saklama ve kurumsal şartlar gerçek dağıtım öncesinde ayrıca değerlendirilmelidir. Resmî satranç antrenörü içerik onayı ve bilimsel geçerlik çalışması yapılmış değildir.

## 7. Dosya yapısı

- `platform/`: sunucu, React Pro ana ekranı, okul araçları, ortak ilerleme, kimlik ve lisans.
- `academy-v19/`: V19 akademisi ve özgün eğitim/ses/motor dosyaları.
- `app/panel.jsx`, `app/globals.css`: okul arayüzü.
- `lib/`: satranç kuralları, turnuva, gelişim ve puanlama.
- `content/`: önceki okul veri dışa aktarımı (uyumluluk için; etkin kaynak academy-v19).
- `licenses/`, `academy-v19/vendor/`: üçüncü taraf kaynak bilgileri ve lisanslar.
- `mobile/`: isteğe bağlı mobil uygulama kabuğu.

Stockfish 17.1 Lite ve chess.js lisansları dağıtımda korunur. Stockfish.js kaynak deposu: https://github.com/nmrugg/stockfish.js ; motor: https://github.com/official-stockfish/Stockfish . Bulmaca ve açılış verisi Lichess kaynaklıdır, kaynak bağlantıları ve CC0 bilgileri paket içindedir. Üçüncü taraf bileşenlerin dağıtım koşulları gerçek ticari yayından önce ayrıca incelenmelidir.

QR kod üretimi için paketlenmiş QRCode for JavaScript (Kazuhiko Arase, MIT) ve qrcode-terminal kaynak bildirimleri `vendor/qr/` altındadır.

Oyun Merkezi kaynakları: `platform/play-store.mjs` (izinler, otoritatif oyun, dereceler), `platform/play.jsx` ve `platform/play.css` (arayüz), `lib/play-rules.mjs` (ortak zaman ve mesaj seçenekleri), `platform/play.test.mjs` (entegrasyon testleri).

### 1.9.0 — Sade öğrenci deneyimi
Öğrenci menüsü: Ana Sayfa, Eğitimim, Maç Yap, Turnuvalar, Gelişimim, Ayarlar. Ders kütüphanesi altı konuya ayrılır; 1.9.0 sürümlü giriş dosyaları ve önbellek kontrolü eski kodun gösterilmesini önler. Eski #parent adresi Ayarlar ekranına açılır. Gelişimim gerçek eğitim kayıtlarından aşama, aktif gün, tekrar ve rozet durumunu gösterir. Kişisel analiz araçları açılır bölümde korunur. Okulun ayrıntılı 7/30/90 günlük raporları yalnızca yetkili okul personeline ve bağlı veliye gösterilir; bireysel çalışma alanı okul raporuna aktarılmaz. Mevcut veri şeması ve kayıt anahtarları değişmez.

### 1.10.0 — Seçilebilir taş temaları
Klasik set varsayılandır. Ayarlar > Görünüm ve erişilebilirlik > Taş temasını seç yolu ile Şahî fildişi/kahverengi, Şahî beyaz/gri, Chessnut ve Sahne setleri önizlenebilir. Kaydetmeden mevcut görünüm değişmez. Üye tercihi ayrı, hesap kapsamlı bir tabloda saklanır; eğitim kayıtları etkilenmez. Misafir tercihi oturum sekmesindedir. Tüm tema görselleri yerel sunucuda sunulur; yüklenemeyen set yerine klasik gösterim korunur. Çocuklar, öğretmenler ve veliler aynı seçiciyi kullanabilir.

Taş çizimleri orijinal dosyalar olarak (değiştirmeden) korunmuştur.
- Şahî (Shahi) — Tamer Karatekin / DeepSeaChess LLC, [kaynak ve lisans](https://github.com/TamerKaratekin/shahi-chess-shatranj-font), iki renk seti. Lisans şartları gereği dosya adları ve metadata korunur.
- Chessnut — Alexis Luengas, [Apache 2.0](https://github.com/LexLuengas/chessnut-pieces), SVG dosyaları [Lichess kaynak deposundan](https://github.com/lichess-org/lila/tree/master/public/piece/chessnut).
- Sahne — BarioIsCoding, [MIT No Attribution](https://github.com/BarioIsCoding/Sahne-Chess-Checkers-Pieces).
Her setin kendi lisans dosyası `public/piece-assets/` altında yer alır. `platform/piece-asset-hashes.json` menşe dosyaların Git blob karmalarını kaydeder.

### 1.11.0 — Eğitimim ve öğretmen ödevleri
Öğrencinin Eğitimim ekranında bağlı okullardan gelen bekleyen ve tamamlanan ödevler listelenir. Ödev doğrudan çözüm tahtasına açılır; okul antrenmanı öğrenci menüsünden kaldırılmıştır. Gelişimim ekranı öğretmen ödevlerinin tamamlanma durumunu da gösterir. Canlı sınıf dersleri, ek çalışmalar ve önceki okul eğitim kayıtları Eğitimim içindeki isteğe bağlı bağlantılarda korunur. Bireysel ve okul çalışma kayıtları yetki sınırları nedeniyle birleştirilmez; öğretmen ve veli raporları mevcut okul kayıtlarına dayanır. Sunucu yalnızca oturum açmış öğrenciye ait ödevleri ve sınıf dersinin açık olup olmadığını iletir.

### 1.12.0 — Kişiselleştirme, öğretmen iş akışı ve işletim
- Eğitimim rehberli bulmaca aşamasında son 30 gündeki farklı konumların en son sonuçlarını kullanır. En az üç örnek ve %75'in altında başarı varsa zayıf konudaki yeni alıştırmayı seçer; yakın dönem başarısı aynı seviyede hedef zorluğu etkiler. Sınav ve ölçüm konumları hariçtir. Mevcut ders, tekrar, 24 saat ve sınav koşulları değişmez. Bu davranış kural tabanlıdır; bilimsel olarak kalibre edilmiş öğrenci modeli değildir.
- Öğretmen 20 farklı çalışmayı seçip sınıfa tek işlemde gönderebilir; öğrenci sayısı önceden gösterilir. Geçersiz çalışma veya yetkisiz hesap için tüm işlem reddedilir. Ödev takip filtresi ve tamamlamayan öğrenciler listesi yetkili personel içindir. Öğrenci ana ekranında bağlı okulu varsa doğrudan ödev bağlantısı vardır.
- Oyun Merkezi ve okul tahtalarında cihaz bazlı büyük taş/yüksek tahta kontrastı, yön tuşları, yasal hedef etiketleri, ekran okuyucu için canlı hamle metni ve isteğe bağlı Türkçe sesli hamle bildirimi vardır. Akademinin kendi kontrast ve taş boyutu ayarları korunmuş, rehberli tahta odak koruması ve sesli hamle seçeneği eklenmiştir. Cihazda Türkçe ses yoksa görsel metin kullanılabilir. Gerçek ekran okuyucu ve cihaz testi gereklidir.
- Kurumsal izleme: `GET /health/live` süreç yanıtını, `GET /health/ready` veritabanı ve varsa Redis bağlantı durumunu kontrol eder. Hazır değilse 503 döner; yanıt bağlantı bilgilerini veya öğrenci verilerini içermez. Compose uygulaması sağlık kontrolüne ve yeniden başlatma politikasına sahiptir.
- SQLite çevrimiçi yedek: sunucu verisini ve WAL'daki tamamlanmış işlemleri tutarlı bir kopyaya almak için güvenilir sunucu terminalinde `npm run backup:sqlite -- /özel-yedekler/kasif-2026-12-21` kullanın. Üst dizin önceden açılmalı ve erişim kontrollü olmalıdır; hedef dizin **yeni** olmalı. Yedek bütünlüğü kontrol edilir, aynı dizinin üzerine yazılmaz. Yedeğin kendisi şifrelenmez; şifreli depolamada saklayın, Git'e koymayın. PostgreSQL için kurumun doğrulanmış pg_dump/yedekten dönüş ve saklama planını uygulayın. Otomatik zamanlama, uzak izleme/uyarı ve gerçek çok sunuculu yük testi bu sürümde kurulmamıştır.

### 2.0.0 — Merkezi kişisel eğitim
- Eğitimim ana eylemi artık ortak koç kararından gelir: sıralı ders ve sınav koşulları, zamanı gelen tekrar, yakın dönemde motorla saptanan kendi maç hatası ve mevcut alıştırma başarısı birlikte değerlendirilir. Günün ilk çalışmasında en fazla bir düzeltici öneri öncelik kazanır. Örnek maçlar ve sınav/ölçüm konumları normal önerilere katılmaz. Maçtaki hata türü, yetersiz bulmaca kanıtı varsa bir sonraki alıştırmanın temasını da etkileyebilir.
- Öğrenci isterse **Seviyemi tanı** ile her zorluk bandında üç farklı, daha önce pratik yapılmamış ve sınav dışı konumu çözer; en az iki doğruyla bir sonraki bandı dener. İlk başarısız bant kişisel çalışma başlangıcıdır (ilk bant başarısızsa temel kurallar). Sonuç isteğe bağlı ve yaklaşık bir öneridir; Elo, resmî seviye veya bilimsel ölçüm değildir. İsteyen öğrenci kişisel çalışma düzeyinden başlayabilir veya sıralı yola dönebilir. Geçmiş seviyeler, mevcut 24 saat tekrar ve sınav şartları olduğu gibi kalır.
- Öğrenci kısa, adım adım, açıklamalı ve ayrıntılı anlatım seçeneklerini yaş grubu örnekleriyle seçebilir; rehberli bulmaca açıklaması ve günlük öneri süresi değişir. Doğum tarihi istenmez; kayıtlı ders videoları yaşa göre yeniden seslendirilmemiştir.
- Tamamlanmış Oyun Merkezi maçından **Eğitimimde hataları çalış** bağlantısıyla kişisel eğitim alanındaki Stockfish hata kartı üreticisine geçilir. Mevcut oyuncu yetkisiyle yalnız kendi maçının hamleleri alınır; sohbet, rakip kimliği ve okul kayıtları aktarılmaz. Kullanıcı analizi kendisi başlatır. 400 hamlelik mevcut analiz sınırı geçerlidir; etkin maç analizine bu yoldan izin verilmez.
- Öğretmen seçili sınıfın sunucuda doğrulanan ödev/alıştırma sonuçlarından otomatik ders ve iki bulmaca önerisi alabilir; seçilen işleri kendisi onaylayıp gönderir. Öğrencinin kişisel kayıtları okula aktarılmaz. Veli haftalık özet ve açılır ayrıntılarla bağlı öğrencinin okul verisini görebilir.
- Okullar arası mevcut yüz yüze liglerin ev sahibi okul panelinde sezon bazlı takım puanı/maç oranı gösterilir. Bu yeni merkezi çevrimiçi okullar arası lig hizmeti değildir.
- Bilimsel öğrenci değerlendirmesi, profesyonel antrenör onayı, gerçek öğrenci pilotu ve bağımsız güvenlik/erişilebilirlik incelemesi ayrıca gereklidir.

### 2.1.0 — Çevrimiçi okul ligi ve canlı sınıf yayını
- Okul yöneticisi çevrimiçi **Lig** turnuvasına başka okulu tek kullanımlık kodla davet edebilir. Misafir okul yöneticisi bağlı öğrenci hesaplarını seçer; eşit takım büyüklüğü ve toplam 100 oyuncu sınırı korunur. Misafir öğrenci kendi Turnuvalar ekranındaki ayrı lig kartından yalnız kendi masasını görür. Host okul üyeliği, diğer öğrencilerin hesapları ve özel okul verileri paylaşılmaz. Hamle, süre ve sonuçlar mevcut sunucu hakem motoruyla doğrulanır; misafir masa yenilemesi 2,5 saniyelik HTTP sorgulamasıdır (Bullet için uygunluğu doğrulanmamıştır). Sohbet ve görüşme bu lig masalarında yoktur. Üyelik kaldırılırsa erişim kesilir; devam eden masada zaman aşımı veya ev sahibi hakem kararı uygulanır. Ev sahibi okul sonraki turları yönetir.
- Canlı sınıfta öğretmen önce mevcut tahtalı dersi başlatır, sonra sesli veya görüntülü yayın açabilir. **Okul yönetimi ve bağlı veli**, maç sohbetinden ayrı canlı sınıf iznini kendi panellerinden açar. Sadece ilgili sınıfın izinli öğrencileri kendi istekleriyle izleyebilir. Öğrenci tarafında kamera ve mikrofon talebi yoktur. En çok altı eşzamanlı izleyici, 30 dakika; küçük grup pilotudur, SFU'dan yararlanılmaz. İzin ve üyelik yeniden denetlenir; normal istemci bağlantısı/izin kaybından sonra en geç yaklaşık 12 saniyede medya akışını kapatır. Değiştirilmiş istemcilerin mevcut medya oturumunu kesin iptal etmek için merkezi SFU ve oturum denetimi gerekir. Yayın kaydedilmez; cihazda haricen kayıt alınması engellenemez.
- Mobil maç ve yayın düğmeleri, video boyutu ve sohbet alanı küçük ekranlara göre düzenlenmiştir. Gerçek cihaz testi yapılmadı.

#### İsteğe bağlı TURN (coturn) Docker kurulumu
Standart compose kurulumu değişmeden çalışır; görüşme için ek dosya kullanılır. Bu kurulum Linux ve doğrudan makineye atanmış ayrı genel IPv4 adresi içindir (NAT, Windows ve IPv6 sunucu topolojileri ayrıca yapılandırılmalıdır).
1. Uygulama HTTPS adresini ve TURN için ayrı DNS kaydını hazırlayın. Geçerli TLS sertifikasının `fullchain.pem` ve `privkey.pem` dosyaları, yalnız yetkili coturn sürecinin okuyabildiği özel bir dizinde bulunmalıdır. Yenileme sonrası coturn yeniden başlatılmalıdır.
2. Normal `.env` varsa değiştirmeyin. İlk kurulumsa `npm run config:init -- https://satranc.example.org`.
3. Örnek yer tutucuları gerçek DNS adı, makineye atanmış genel IPv4 ve sertifika klasörüyle değiştirin:
   `npm run config:turn -- turn.example.org GENEL_IPV4 /etc/turn-certs`
   Komut güçlü paylaşılan gizli anahtar içeren **yeni** `.env.turn` oluşturur; mevcut dosyayı ezmez. Dosyayı Git'e eklemeyin.
4. Sistem yöneticisi TCP 5349 ve UDP 49160–49259 portlarını yalnız TURN IP'sinde erişilebilir yapmalı; relay ağından yerel/özel ağlara, servis portlarına ve bulut metadata adreslerine çıkışı ayrıca firewall ile engellemelidir. TURN yapılandırması temel özel IP engelleri, kota, TLS ve geçici kimlik bilgisi kullanır. Genel IP üzerinden uygulama/veritabanı servislerine erişim açılmamalıdır. TURN'ü mümkünse ayrı, erişimi sınırlandırılmış VM/IP üzerinde çalıştırın.
5. `docker compose --env-file .env --env-file .env.turn -f compose.yaml -f compose.turn.yaml up --build -d`
6. `docker compose --env-file .env --env-file .env.turn -f compose.yaml -f compose.turn.yaml logs turn` ile sertifika ve bağlanma durumunu kontrol edin. İki gerçek HTTPS istemcisiyle farklı ağlarda kamera/mikrofon testi ve izin iptali şarttır. Uygulamanın 'yapılandırılmış' göstergesi TURN erişilebilirliğinin kanıtı değildir.

Coturn resmi Docker belgeleri: https://github.com/coturn/coturn/tree/master/docker/coturn
Bu düzenleme otomatik DNS, sertifika, genel IP veya uzak medya sunucusu sağlamaz; Docker/coturn gerçek çalıştırması bu ortamda yapılmadı.

### 2.1.1 — Varsayılan açık maç iletişimi
- Eksik tercih kayıtları açık kabul edilir, açıkça kaydedilmiş kapalı tercihler korunur. Kısıtlayıcı okul, öğretmen, veli ve öğrenci kuralları önceliklidir. Yazışma izni hazır mesaj ve emojileri de kapsar.
- İlgili kanal kapatıldığında mevcut görüşmenin sunucu sinyal kaydı aynı işlemde silinir; iki oyuncuya yenileme bildirimi gönderilir. Normal istemciler medya akışını yenilemede kapatır. Gerçek TURN bağlantısının sunucu tarafından kesin kesilmesi merkezi medya yönetimi gerektirir.
- Öğretmen canlı sınıf yayını (ayrı okul ve veli izinleri), okul dışı iletişim sınırları ve turnuva sohbeti kısıtları değiştirilmedi. Kamera/mikrofon hiçbir zaman otomatik açılmaz.

### 2.2.0 — Pilot hazırlığı ve işletim
- Öğretmen raporunda sınıf bazlı, en az 5 katılımcının 10 soruluk ön/son ölçüm toplamlarını kaydeden pilot alanı; gerçek kullanıcı ölçümü değildir.
- Platform operatörüne 6.103 içerik için arama, güncel FEN/çözüm/açıklama ve hash'e bağlı antrenör inceleme kaydı; gerçek uzman onayı henüz yapılmadı. `npm run test:content` katalog ve tüm yasal hamle kontrolü.
- Okul yönetimi iletişim bildirimlerini inceler, 24 saat veya 7 gün süreyle öğrencinin iletişimini durdurabilir; maç hakkı ve derecelendirme etkilenmez. Acil durumda `COMMUNICATION_PAUSED=1` ile iletişim/yayın sinyalleşmesi kapatılır. Bağımsız denetim ve merkezi medya iptali henüz yoktur.
- Hakem ekranında ilk 16 yarım hamleyi ve zorunlu/az seçenekli konumları eleyen medyan ve dağılım bazlı süre göstergeleri; en az 15 karar. Otomatik suçlama veya ceza yoktur.
- Kurumsal abonelik talebi, manuel banka/fatura ödeme doğrulaması, tekil referans ve lisans etkinleştirme/uzatma. Gerçek ödeme sağlayıcısı, kart tahsilatı ve otomatik yenileme dahil değildir.
- 240 eşzamanlı yerel test hesabı ve 120 maçla yük testi; `npm run test:load -- 240`. TURN TLS/paket kontrolü için `npm run test:media`. Mobil Capacitor hazırlığına kamera/mikrofon izinleri ve platform seçimi eklendi; gerçek native derlemeler veya SFU entegrasyonu yapılmadı.
- [Pilot, medya, mobil ve üretim kabul planı](docs/PILOT-AND-RELEASE.md).

### 2.2.1 — Arkadaş maçlarında varsayılan iletişim
- Ortak okul şartı kaldırıldı; kabul edilmiş arkadaşlık, derecesiz maç ve mevcut oyun/iletişim izinleri korunur. Görüşme düğmeleri görünür, izin ve TURN uygun olduğunda otomatik etkinleşir. Kamera/mikrofon otomatik açılmaz.
- Ortak okulu olmayan hesapların bildirimleri platform operatörünün (PRO_ADMIN_ACCOUNT_ID ile yapılandırılır) inceleme kuyruğunda tutulur. Yetkili operatör 24 saat/7 gün iletişim kısıtı uygulayabilir.
- Gerçek medya altyapısı ve kullanıcı pilotu ayrıca doğrulanmalıdır.

### 2.2.2 — Maç sohbeti
- Oyun izni bulunan dereceli ve derecesiz maçlarda yazılı sohbet varsayılan açıktır; arkadaşlık şartı yoktur. Önceden kaydedilmiş kapalı izinler ve tüm yetkili kısıtları korunur. Sesli mesaj/canlı görüşme sınırları değişmez.
- Sohbet kutusu ilk açıldığında ve mesajlar değiştiğinde otomatik en alta kayar; sayfa ve satranç tahtasının konumu değişmez. Saat veya ağ yenilemesinde aynı mesajlar gereksiz kaydırma oluşturmaz.

### 2.2.3 — Canlı görüşme izinleri
- Canlı sesli/görüntülü görüşme artık arkadaşlık veya derecesiz maç şartına bağlı değildir. Her iki oyuncunun mevcut oyun ve kanal izinleri, karşılıklı çağrı onayı, cihaz izni ve relay-only TURN yapılandırması zorunludur.
- Dereceli ve arkadaş olmayan oyuncuların maçlarında yeniden arama için oyuncu başına 30 saniye sınırı uygulanır. Kayıtlı sesli mesajların kısıtları değişmez. Çocuk güvenliği ve gerçek medya saha denetimi hâlâ gereklidir.

## 2.4.0 — Medya, yük testi ve Android dağıtım

### Farklı cihaz/ağ testi

Gerçek HTTPS deneme ortamında iki **sentetik** oyuncu hesabı kullanın. Yeni maç görüşmesinde
Bağlantı tanılama bölümünden aktarım türünü, gecikmeyi ve alınan ses/görüntü baytlarını
görebilirsiniz. Kopyalanan tanılama IP, kullanıcı adı veya ses/görüntü içeriği içermez.
Her iki cihazda baytların artmasını, görüntünün/sesin gerçekten duyulmasını, mikrofon/kamera
kapatmayı, izin iptalini, görüşme bitişini ve yeniden aramayı doğrulayın.

| Senaryo | Beklenen |
|---|---|
| Windows Chrome ↔ Edge, aynı ağ | Ses/görüntü, relay, iki yönlü akış |
| Android Chrome ↔ Windows, Wi-Fi ve mobil veri | Ayrı ağlarda gerçek medya aktarımı |
| Android uygulaması ↔ Chrome, mobil veri | Kamera/mikrofon izinleri ve yeniden bağlanma |
| iOS Safari ↔ Android Chrome, ayrı ağ | Ses ve video, kullanıcı etkileşimiyle oynatma |
| Kısıtlı okul ağı ↔ mobil veri | TURN TLS veya kontrollü bağlantı hatası |
| Veli/okul izni kapatılması | Görüşme/yayın kapanmalı; yeni bağlantı reddedilmeli |

Bu senaryolar gerçek cihazlarda yürütülmeden medya uyumluluğu onaylanmış sayılmaz.

### Üretime benzer izole yük testi

```powershell
node deploy/load-docker.mjs 240
node deploy/load-docker.mjs 1000
```

Her çalıştırmada ayrı rastgele Docker projesi, geçici PostgreSQL 17 ve Redis 7, iki uygulama
öğesi, sentetik oturumlar ve WebSocket bağlantıları kullanılır. Sonuçlarda p50/p95, maç/hamle
sayıları, bildirim alan istemciler ve hata sayısı raporlanır. Yalıtılmış proje sonunda silinir;
gerçek öğrenci veritabanına bağlanmaz. İstekler 64'lük dalgalar halinde, bağlantılar eşzamanlıdır.
Bu test WAN, gerçek kullanıcı davranışı, medya akışı veya uzun süreli üretim kapasitesi
ölçümü değildir. Üretime çıkmadan önce ayrı aynı donanımda 30–60 dakikalık yük ve bellek,
CPU, DB havuzu, TURN ve SFU bant genişliği takibi gereklidir.

### Merkezi sınıf yayını (opsiyonel LiveKit)

Varsayılan altı izleyicili mevcut yayın ve maç görüşmeleri korunur. Üretimde ayrı SFU
alan adı (örn. sfu.okulunuz.tld), DNS, Linux Docker, HTTPS, 7881 TCP ve 7882 UDP gerekir.
7880 içeride kalır; proxy üzerinden TLS ile sinyalleşme yapılır.

```sh
node deploy/sfu-config.mjs sfu.okulunuz.tld
node deploy/docker-start.mjs prod
```

Mevcut .env ve .env.turn ile birlikte .env.sfu algılanır; gizli anahtarı paylaşmayın.
Öğretmen yalnız kamera ve mikrofon yayımlar; öğrenci sadece alır, veri mesajı/ekran
paylaşımı/yayın izni yoktur. Uygulama oda üyeliğini ve okul/veli iznini kontrol eder;
yetkisiz katılımcıları periyodik olarak çıkarır. Yapılandırılmış üst sınır 100 izleyicidir
(kapasite garantisi değildir). SFU kontrol bağlantısı koparsa uzak çıkarma gecikebilir;
yeniden deneme ve kısa ömürlü ilk katılım belirteçleri uygulanır. Gerçek sınıf kapasitesi,
izin iptali, yeniden bağlantı ve ağ engelleri deneme ortamında doğrulanmadan açılmamalıdır.
HTTPS ve doğrudan medya portları gereklidir; kısıtlı ağlar için SFU TURN/TLS fallback ayrıca
kurulup test edilmelidir. CoTURN maç yapılandırması otomatik olarak SFU'ya aktarılmaz.

### Android mağaza paketi

Android SDK 36, JDK 21, Node 24 ve kendi Play upload anahtarınızla:
```sh
cd mobile
npm ci
# SCHOOL_ORIGIN, ANDROID_KEYSTORE, ANDROID_KEY_ALIAS, ANDROID_STORE_PASSWORD,
# ANDROID_KEY_PASSWORD (gerekiyorsa), ANDROID_VERSION_CODE ortam değişkenlerini ayarlayın.
node release-android.mjs
```

Çıktılar: `mobile/release/satranc-kasifi-pro-2.4.2.apk` (doğrudan kurulum) ve
`mobile/release/satranc-kasifi-pro-2.4.2.aab` (Google Play).

Alternatif: GitHub Actions > Android signed APK and AAB > Run workflow. Önceden
`android-release` ortamında SCHOOL_ORIGIN değişkeni ile ANDROID_KEYSTORE_BASE64,
ANDROID_KEY_ALIAS, ANDROID_STORE_PASSWORD ve gerekiyorsa ANDROID_KEY_PASSWORD secret
değerlerini tanımlayın. İş akışı hem imzalı APK hem AAB dosyasını artifact olarak verir.
Sürüm kodu her yüklemede artmalıdır. Anahtar ve parolalar GitHub kaynak koduna konmaz.
Bu bir Capacitor HTTPS istemcisidir; sunucu erişimi gerektirir. Gerçek Android cihaz,
Play Console test kanalı, veri güvenliği ve çocuklara yönelik içerik/iletişim politikaları,
uygulama işlevselliği ve inceleme tamamlanmadan mağazada yayımlanmış kabul edilemez.


### Android telefona test APK oluşturma (2.4.1)

Android SDK Platform 36, Build Tools 36.0.0, JDK 21 ve Node 24 kurulu olmalıdır.
Depo kökünde:

```powershell
npm --prefix mobile ci
npm run android:apk -- https://okulunuzun-alan-adi.tld
```

Çıktı: `mobile/release/satranc-kasifi-pro-2.4.2-test.apk`.
Test APK'sı SDK'nın debug anahtarıyla otomatik imzalanır; Play Store veya gerçek
öğrenci dağıtımı için değil, cihaz testi içindir. Önceki release uygulamasının
üzerine farklı imzalı bir APK kurulamayabilir. APK sunucu içermiyor;
telefonun erişebildiği ve geçerli TLS sertifikası bulunan gerçek HTTPS sunucusu
gereklidir. Bilgisayarın 127.0.0.1 adresi telefondaki uygulamaya erişim sağlamaz.

Bilgisayarınıza Android SDK kurmadan da GitHub > Actions > **Android test APK** >
Run workflow yoluyla HTTPS adresi girip test APK'sını artifact olarak indirebilirsiniz.
İş akışı başarılı olduğunda Artifacts altında `satranc-kasifi-pro-test-apk` görünür.
Üretim için önceki imzalama ayarlarıyla `npm run android:release` hem APK hem AAB üretir.

### Yerel Wi-Fi Android testi (2.4.2) — alan adı gerekmez

Windows Docker Desktop çalışırken, bilgisayar ve telefonu aynı güvenilir Wi-Fi ağına bağlayın.
Önce depo kökünde:

```powershell
git pull
node .\deploy\lan-start.mjs ips
# Listeden Wi-Fi/Ethernet adaptörünüzün gerçek IPv4 adresini kullanın:
node .\deploy\lan-start.mjs 192.168.1.25
```

192.168.1.25 örnektir. Komut gerçek yerel adresi seçmenizi ister (tek uygun adaptör varsa
parametresiz otomatik seçebilir). Başarılı başlangıçta örneğin `https://192.168.1.25:8443` ve
`.lan-test/root.crt` oluşur. HTTPS sağlık kontrolü, yalnız bu CA ile doğrulanır; ayrıca
LAN TURN TCP 3479 STUN kontrolü yapılır. Kamera/mikrofon paket aktarımı gerçek cihazda
ayrıca test edilmelidir. CA özel anahtarı Docker hacminde kalır, yalnız açık sertifika dışarı alınır.

**Bu ortam ayrı test veritabanı, farklı Docker ağı ve portlar kullanır.**
Normal `docker:local` verilerinizi değiştirmez. Test için ayrı sentetik hesaplar açın.
Özel IP üzerinde 8443/TCP (HTTPS) ve 3479/TCP (TURN) dinlenir; uygulamanın HTTP portu
dışa açılmaz. İnternete port yönlendirmeyin. Windows güvenlik duvarı gerekirse
yalnız Özel ağ profili ve Yerel Alt Ağ için bu iki TCP portuna izin vermelidir;
güvenlik duvarını kapatmayın.

**Yerel SDK ile APK:**

```powershell
npm --prefix mobile ci
npm run android:lan
```

Oluşan APK: `mobile/release/satranc-kasifi-pro-2.4.2-lan-test.apk`.
Android SDK 36, Build Tools 36.0.0 ve JDK 21 gereklidir.

**Android SDK olmadan GitHub Actions ile APK:**

1. Açık kök sertifikanın Base64 metnini panoya kopyalayın:
   `[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path ".lan-test/root.crt").Path)) | Set-Clipboard`
2. GitHub > Actions > Android test APK > Run workflow ekranını açın.
3. `school_origin` alanına komutun gösterdiği HTTPS adresini, `lan_ca_base64`
   alanına panodaki Base64 metnini girin. Bu yalnız açık CA sertifikasıdır;
   asla özel anahtar, .env, parola veya gerçek öğrenci bilgisi yüklemeyin.
4. Başarılı iş akışından APK içeren artifact'ı indirin, zip'i açıp APK'yı kurun.

APK yalnız seçilen LAN adresi için bu CA'ya güvenir; HTTP iletişimi veya geçersiz
sertifika kabul edilmez. Bu debug güveni release APK/AAB içinde bulunmaz.
Android sistemine genel CA kurulumu gerekmez. APK debug anahtarıyla imzalıdır;
farklı anahtarla imzalanmış önceki test paketini güncelleyemeyebilir.
Bilgisayarda tarayıcıdan aynı HTTPS adresini kullanmak için ayrı bir test tarayıcı
profilinde yalnız kendi LAN CA'nızı içe aktarın (sertifika parmak izini doğrulayın);
test sonunda kaldırın. Sertifika uyarısını atlamayın.

```powershell
node .\deploy\lan-start.mjs check
node .\deploy\lan-start.mjs status
node .\deploy\lan-start.mjs stop
```

Stop veritabanını ve sertifika hacmini silmez. IP değişirse önce stop yapın ve
`.env.lan-docker` dosyasında yalnız LAN_IP ve ORIGIN değerlerini yeni IP ile
düzenleyin (anahtarları değiştirmeyin); yeniden başlatın ve APK'yı yeniden üretin.

### Gerçek Android uygulaması (Kotlin / Jetpack Compose)

`native-android/` web sayfasını açan Capacitor paketinden ayrı bir Android projesidir.
İlk önizleme öğrenci hesabıyla giriş/kayıt, 103 ders ve 6.000 bulmaca kataloğu,
dokunmatik satranç tahtası, kişisel gelişim, ödev listesi ve onaylı arkadaşlarla
çevrimiçi dostluk maçını içerir. Eğitim hamleleri sunucuda doğrulanır ve sonuçlar
kişisel çalışma alanına kaydedilir. Mevcut web sürümünün rol ve iletişim kontrolleri
değişmez. Turnuva katılımı, ödev çözme, kamera/mikrofon, tam sohbet,
çevrimdışı eğitim, öğretmen/veli yönetimi ve yayın imzalama henüz native değil.

**APK (GitHub Actions):** Actions → Android Native APK → Run workflow.
`school_origin` alanına erişilebilen HTTPS sunucu adresini girin. LAN için yalnız
açık kök sertifika Base64 değeri `lan_ca_base64` olarak isteğe bağlı verilebilir.
Başarılı işin Artifacts bölümünden satranc-kasifi-native-test-apk alınır.
Debug APK üretir; Play Store için imzalı AAB değildir.

**Windows LAN testi:** sunucuyu önce güncel kodla başlatın. Örnek (IP'nizi uyarlayın):
```powershell
git pull
node .\deploy\lan-start.mjs 192.168.0.33
$env:SCHOOL_ORIGIN = "https://192.168.0.33:8443"
$env:KASIF_LAN_CA = (Resolve-Path .lan-test/root.crt).Path
node native-android/prepare.mjs
gradle -p native-android testDebugUnitTest assembleDebug
```
Yerel derleme için JDK 17, Android SDK 36 ve Gradle 8.14.3 gerekir.
APK: `native-android/app/build/outputs/apk/debug/app-debug.apk`.
LAN CA yalnız debug paketinde ve ilgili IP adresinde güvenilir olur; cihazın
genel sertifika deposuna yüklenmez. HTTPS doğrulaması devre dışı bırakılmaz.
Android proje kaynakları eklendi; gerçek cihaz/derleme doğrulaması ayrıca gerekir.

#### Native 0.2.0
Öğrenci için önerilen ders, aralıklı tekrar, okul daveti ve doğrulanan ödev çözümü;
çevrimdışı ders paketi, Türkçe Android sesli okuma, iki seviyeli basit bilgisayar
rakibi, okul turnuva masası, serbest mesaj, emoji ve sesli mesaj eklendi.
Veli/personel hesapları için rol bazlı okul ekranı ve iletişim izinleri, sınıf/öğrenci
ekleme, davet oluşturma, ödev ve turnuva oluşturma akışları eklendi.
Çevrimdışı çalışma sonuçları doğrulanmış okul raporuna yazılmaz. Bilgisayar rakibi
Stockfish değildir; sunucuda basit yasal hamle seçimi kullanır. Native canlı
kamera/mikrofon görüşmesi, arka plan push bildirimleri ve web müfredatının bütün
uzmanlık modülleri henüz tamamlanmadı.

### Native Android 0.3.0 — ileri eğitim ve görüşme (önizleme)
- Eğitimim: 36 ada, gerçek görevler ve ilerleme kaydı web ile ortak; iki görevden sonra Stockfish bölüm sonu rakibi.
- Uzmanlık: 57 ders, 6 seviyenin sınav soruları, 200 açılış, 200 usta maçı ve 440 oyun sonu. Cihazdaki kütüphane internet gerektirmeden okunabilir; bu yerel çalışmalar doğrulanmış okul puanına eklenmez. Açılış ve maçlar hamle hamle incelenebilir.
- Bilgisayar rakibi: sunucuda Stockfish 17.1 Lite; 4 zorluk, en fazla 2 eşzamanlı motor işlemi. İnternet/sunucu bağlantısı gerekir.
- Canlı görüşme: Android WebRTC, TURN-only, sunucudaki mevcut iletişim izinleri ve karşı tarafın açık kabulü. Kamera/mikrofon kullanıcı izni gerekir; arka planda görüşme sürdürülmez.
- Ayarlar: isteğe bağlı günlük eğitim hatırlatması (WorkManager). Bu yerel bildirimdir; sunucudan gerçek zamanlı davet/ödev/arama push bildirimi için ayrı FCM projesi ve sunucu entegrasyonu gerekir.
- APK: Actions → Android Native APK → Run workflow; HTTPS adresini ve gerekiyorsa yalnızca LAN açık kök CA sertifikasını girin. Derleme bitince Artifacts bölümünden test APK ZIP'ini indirin. Push derlemesi sadece CI kontrolüdür.
- Android fiziksel cihaz kabul testi: [NATIVE_DEVICE_TEST.md](NATIVE_DEVICE_TEST.md).

#### Native 0.3.4 — Eğitim akışı
Hesapla girilen 103 sesli ders, web kütüphanesindeki konu sırasıyla listelenir.
Ders sonunda sonraki derse geçiş, tekrar çalışma, tamamlanan / yardımsız
tamamlanan ders sayacı ve çalışma durumları gösterilir. Son açık normal
çalışma, yeni bir çalışma başlatılmadıysa sunucudaki aynı hamleden sürdürülür.
Eski Android kayıtları ve aynı kişisel alandaki web film kayıtları tanınır;
yeni Android film sonuçları web film ve tekrar kayıt biçiminde saklanır.
Ödev bitince sonraki genel derse otomatik geçilmez.
Bu sürüm hem yeni APK hem de güncel sunucu imajı gerektirir.
Çevrimdışı ve yerel uzmanlık çalışmaları bu hesap ilerlemesine dahil değildir.

#### Native 0.3.5 — Çevrimiçi oyun merkezi ve tam eğitim kütüphanesi
- Native çevrimiçi lobide süre seçimi, hızlı/dereceli maç, arkadaş kodunu kopyalama/yenileme,
  davetler, geçmiş, sıralama, oyun ve iletişim izinleri, engelleme ve rövanş bulunur.
- Yeni okul bağlantısı olmayan öğrenci hesaplarında tanıdık bireysel arkadaşlarla kod ve
  karşılıklı onay üzerinden oyun varsayılan açıktır. Rastgele okul dışı eşleşme için
  önceki yetişkin beyanı ve okul/veli izinleri korunur. Önceden kaydedilmiş tercihlerin
  yanlışlıkla değiştirilmemesi için eski hesaplarda Güvenlik ekranında bu yeni tercih açılabilir.
- Eğitimim → Tüm eğitimler, mevcut web eğitim modüllerini aynı HTTPS oturumu ve kişisel
  çalışma alanıyla uygulama içindeki kısıtlı WebView'da açar. Native ders ve oyun ekranları
  korunur. Dış bağlantılar, web yedek dosyası indirme/yükleme ve WebView kamera erişimi
  kapalıdır; bunlar için web tarayıcısı kullanılmalıdır. Bu modül bütün derslerin Kotlin'e
  yeniden yazıldığı anlamına gelmez. Gerçek cihazda WebView oturum/yerleşim testi gereklidir.
- Yeni APK ve güncel sunucu imajı birlikte kurulmalıdır.

#### Native 0.3.6 — Görsel tasarım yenilemesi
- Native giriş, ana sayfa, eğitim giriş noktaları, gelişim ve oyun merkezi yeni Material 3 görsel diliyle düzenlendi: orman yeşili/altın renkler, kartlar, okunaklı tipografi, uyarlanabilir menü ve süre seçimi.
- Canlı maçta kontrastlı başlık, ayrı saat kapsülleri ve iletişim kartları; yatayda bağımsız kayan yan panel ve tam yükseklikli tahta korunur.
- Hesap, kayıt, ders ilerlemesi, oyun kuralları, API ve medya izinleri değişmez. Tam eğitim kütüphanesindeki WebView içeriği mevcut web tasarımını kullanmaya devam eder.
- Bu sürüm için 0.3.5 ile uyumlu sunucu üzerinde yalnız yeni APK yeterlidir.

#### Native 0.3.7 — Android güvenli TURN bağlantısı
- Android WebRTC SDK M150.7871.10'a güncellendi.
- TURN/TLS için Android'in varsayılan güven deposu ve sunucu adı doğrulaması ile her görüşmede ön bağlantı yapılır. Native WebRTC özel doğrulayıcısı yalnız bu güvenli bağlantıda doğrulanan sunucu sertifikasının birebir eşini kabul eder. TLS doğrulaması kapatılmaz; açık TURN kullanan yerel geliştirme modu korunur.
- ICE hata kodları ve zaman aşımı daha anlaşılır bildirilir. Görüşme başarısız olduğunda medya kaynakları kapatılır.
- Uyumlu mevcut sunucuyla yeni APK yeterlidir; Chrome–Android ve iki Android cihaz arasında gerçek medya testi gereklidir.

#### Native 0.3.8 / sunucu 2.4.3 — Karma platform görüşmesi
- Android başlattığında ve güncel web istemcisi kabul ettiğinde medya SDP teklifini web hazırlar, Android yanıtlar. Çağrı sahibi, zil ve kullanıcı onayı değişmez. Bu, bildirilen tek yönlü ICE toplama sorununa yönelik uyumluluk düzenlemesidir. Eski istemciler ve aynı platformlar önceki davranışı korur.
- TURN zorunluluğu, TLS sertifika doğrulaması ve okul/veli izinleri korunur. Güncel sunucu ve yeni APK birlikte gereklidir; web sayfasını yenileyin.
- Fiziksel Android–Chrome ses/görüntü kabul testi gereklidir.

#### Native 0.3.9 / sunucu 2.4.4 — Görüşme kararlılığı
- Arama/yanıtlama cihazına özel oturum kimliği; diğer güncel cihazlar medya kimlik bilgisi veya SDP göndermede reddedilir, otomatik kapatma görüşmeyi etkilemez. Bilinçli bitirme her cihazda mümkündür. Android arka plana geçiş yalnız kendi onayladığı çağrıyı bitirir.
- Android geçici ICE adres toplama hatasında, SDP henüz sunucuya gönderilmemişken bir defa yeni PeerConnection ile dener. Kimlik, kota ve izin hatalarında otomatik tekrar yoktur. TLS ve yalnız TURN koşulu değişmez.
- İki tarafın güncel web/APK sürümü ve sunucu 2.4.4 gereklidir. Fiziksel cihaz testi beklenir; kurulmuş bağlantı sonrasında ICE restart/aktarım henüz eklenmedi.

#### Sunucu/web 2.4.5 — Tek adımlı görüşme
- Arama başlatma ve açıkça kamera/mikrofon açılacağını belirten kabul işlemi, sunucu tarafından onaylanan çağrı için mevcut web sayfasında medya onayı oluşturur. Rakip kabul edince ayrı bağlan düğmesi olmadan bağlantı başlar. Tarayıcı izin istemi, diğer cihazların medya yalıtımı, okul/veli kuralları ve TURN güvenliği korunur. Sayfayı yenilemek otomatik kamera/mikrofon onayı vermez.
- Native 0.3.9 değişmedi. Güncel sunucu ve tarayıcı yenilemesi yeterlidir.

#### Sunucu 2.4.7 / Native 0.3.10 — Varsayılan hibrit ICE (STUN + TURN)
- Onaylı, karşılıklı arkadaş, derecesiz maçlarda iki güncel istemci STUN ve TURN adaylarını birlikte toplar; ICE uygun doğrudan bağlantıyı tercih edebilir, TURN adayları yedektir. Doğrudan bağlantı garanti değildir.
- Karşılıklı arkadaş olan bireysel hesaplarda ve aynı okuldaki öğrencilerde P2P varsayılan açıktır; işletmeci hesabı tek tek yetkilendirmez. Öğrenci, bağlı veli, okul yöneticisi veya öğretmen güvenlik/iletişim ayarlarından doğrudan bağlantıyı kapatabilir. Kaydedilmiş açık retler korunur ve eski istemcinin diğer tercihleri kaydetmesi bu retleri kaldırmaz. Herhangi bir ret aktif hibrit görüşmeyi sonlandırır; sonraki görüşme yalnız TURN kullanır. Eski istemciler, dereceli maçlar ve bu arkadaşlık kapsamı dışındaki rakipler yalnız TURN kullanır. P2P rakibe ağ adresini gösterebilir.
- Web ve native ekrandaki P2P/TURN etiketi gerçekten seçilen ICE aday çiftinin iki ucunu ölçer; aktarımın türü doğrulanamıyorsa belirsiz olarak kalır. IP adresi, SDP ve TURN kimlik bilgileri tanılama etiketlerine yazılmaz.
- P2P rakibe ağ adresini açabilir; bu durum çağrı öncesinde ve izin ekranlarında açıklanır. TURN/TLS ve DTLS-SRTP koruması kaldırılmadı. Native hibrit çağrıda TURN TLS ön doğrulaması başarısız ise güvenli olmayan TURN kullanılmaz; yalnız yapılandırılmış STUN üzerinden bağlantı denenebilir.
- Linux VPS: mevcut TURN ve proxy katmanlarını koruyun; `compose.stun.yaml` katmanını ekleyin. `STUN_PUBLIC_IP` sunucuya atanmış genel IPv4; UDP 3478 erişimi gerekir. Başka STUN hizmetiniz varsa taban compose'da `CHAT_STUN_URLS=stun:alan-adı:3478` kullanılabilir. STUN dinleyicisi medyayı aktarmaz; mevcut TURN yedek olarak kalır. Ayrı STUN katmanı yalnız Linux host ağı için; Docker Desktop'ta varsayılan yerel yapılandırma değişmez.
- Native 0.3.10 zaten hibrit modu destekler; bu sürümde yeni APK gerekmez. Sunucuyu güncelleyin ve web sayfasını yenileyin. Önce gerçek farklı ağlarda STUN bağlantısı, TURN yedek aktarımı ve çoklu cihaz testleri yapılmalıdır.

#### Sunucu/web 2.4.8 / Native 0.3.11 — Tek çağrıda TURN yeniden bağlantısı
- İki güncel istemci hibrit çağrıyı başlatır. ICE toplama süresi dolduğunda mevcut adaylar varsa tam SDP ile kullanılır; aktarım kurulamazsa aynı kabul edilmiş çağrıda yalnız TURN ile bir defa yeni PeerConnection kurulur. Yeni çağrı/çaldırma gerekmez. Seçilen yol etiketi gerçek ICE çiftinden gelir.
- Eski istemcilerle önceki görüşme protokolü korunur. Yeniden bağlantı yalnız iki güncel, görüşmeyi başlatan/kabul eden cihazda desteklenir. Eski denemeye ait SDP ve otomatik kapatma isteği yeni denemeyi değiştiremez. Okul/veli/öğrenci engeli, izin, sertifika doğrulaması ve açık kapatma korunur.
- Web ve native bağlantı süresi sınırlıdır; geçici bağlantı kaybı için kısa bekleme ve en fazla bir hibrit → TURN yeniden denemesi. SDP parçalı/trickle ICE ve WebRTC restartIce() henüz uygulanmadı; bu sürüm sınırlı tam bağlantı yeniden kurmayı kullanır.
- Sunucu güncellemesi, web sayfasını yenileme ve yeni 0.3.11 APK gereklidir. Fiziksel cihazlarda aynı/ayrı ağda P2P ve gerçek TURN yeniden bağlantısı test edilmelidir.

#### Sunucu/web 2.4.9 / Native 0.3.12 — Trickle ICE ile hızlı görüşme
- İki güncel, cihaz kimliği doğrulanan istemci hibrit görüşmede ICE toplamanın bitmesini beklemeden aday içermeyen SDP teklif/yanıtını gönderir. Adaylar ayrı, sınırlı gruplarda, yalnız görüşmeyi kabul eden/başlatan cihazlar arasında aktarılır. Uzak SDP uygulanmadan gelen adaylar tamponlanır. Adaylar normal maç görünümüne eklenmez.
- P2P güvenlik politikası ve kullanıcı onayı değişmez. ICE iletileri çağrı ve deneme kimliğine bağlıdır; kapasite, hız sınırı ve süre sınırı vardır. Eski APK, yalnız TURN görüşmeleri ve hibrit başarısızlığından sonraki yeniden deneme önceki tam SDP akışını kullanır. Bir defalık TURN yeniden bağlantısı korunur; geçersiz eski adaylar yeni denemeye taşınmaz.
- Android TURN sertifika doğrulaması korunur. Yeni 0.3.12 APK ve güncellenmiş web sunucusu gereklidir; gerçek cihazda kabulden bağlantıya geçen süre ölçülmelidir. Tam ICE Restart / ağ değişiminde kesintisiz handover ayrı geliştirmedir.

### 2.5.1 / Android Native 0.3.14 — Bağımsız güvenli üyelik

Yeni öğrenci, veli ve kurum hesapları önce **kendi sunucumuzda çalışan ALTCHA** doğrulamasından geçer, sonra e-postaya gönderilen 6 haneli kodu girer. ALTCHA MIT lisanslı widget ve sunucu kütüphanesi doğrudan Docker imajına dahil edilir; tarayıcı/Android doğrulaması için dış CDN, CAPTCHA API anahtarı, Cloudflare hesabı veya ayrı alan adı gerekmez. Paket indirmeleri yalnız Docker imajı oluşturulurken yapılır. HTTPS (IP adresi de olabilir) veya yerel güvenli localhost bağlamı kullanılır.

- Görsel bulmaca yok; Türkçe, klavyeyle kullanılabilen doğrulama kutusu ve cihazda hesaplama. PBKDF2/SHA-256 tabanlı kanıt, imzalı amaç ve bağlantı kaynağı ile 5 dakikalık süre, veritabanında atomik tek kullanım. İmzalı doğrulama kodları yeniden başlatma ve birden fazla sunucu sürecinde ortak veritabanıyla geçerliliğini korur.
- Üç hatalı kullanıcı adı/parola girişinden sonra CAPTCHA gerekir; aynı bağlantı kaynağından farklı kullanıcı adlarıyla altı hatalı girişte de zorunlu olur. 15 dakikalık pencerede aynı kaynaktan 30 hatalı giriş geçici olarak engellenir; başarılı giriş hesap sayacını temizler. Eşik olayları gerçek kullanıcı adı veya IP yerine anahtarlı özetlerle tanılama için tutulur. Ortak okul bağlantılarında yanlış pozitifleri pilot uygulamada izleyin.
- E-posta kodu 10 dakika geçerli, en fazla 5 yanlış deneme, e-posta ve kullanıcı adına bağlı, tek kullanımlıktır. Aynı veli adresi farklı çocuk hesaplarında ayrı ayrı doğrulanabilir. Eski hesaplar ve eğitim verileri korunur. Önceki sürümden kalan tamamlanmamış e-posta kodları yeniden istenmelidir.
- Proof-of-work botlara maliyet yükler; insan olduğunu kesin olarak kanıtlamaz. Zorunlu e-posta doğrulama, giriş ve kod gönderim sınırları birlikte savunma sağlar. Cloudflare'ın davranış analiziyle eşdeğer değildir.

**Sunucu kurulumu** — Mevcut HTTPS Caddy/TURN/STUN yapılandırması ve `ORIGIN` aynen kalır. Eski `CAPTCHA_SITE_KEY`, `CAPTCHA_SECRET_KEY` ve `CAPTCHA_ORIGIN` artık kullanılmaz; .env dosyasından kaldırılabilir. CAPTCHA sıfır harici ayarla otomatik çalışır. Varsayılan kök anahtar veritabanında güvenli rastgele üretilir; istenirse `AUTH_SECURITY_SECRET` (64 hex karakter, örneğin `openssl rand -hex 32`) ile ayrı bir sunucu sırrı sağlanabilir. Anahtar sonradan değiştirilirse bekleyen doğrulamalar geçersiz olur; tüm uygulama süreçlerinde aynı değer kullanılmalıdır.

Gerçek e-posta teslimatı için mevcut `.env` dosyasına SMTP ayarları girilmelidir:

```dotenv
AUTH_SMTP_HOST=smtp.gmail.com
AUTH_SMTP_USER=your-sender@gmail.com
AUTH_SMTP_PASSWORD=YOUR_APP_PASSWORD
AUTH_SMTP_FROM=your-sender@gmail.com
```

SMTP sağlayıcısı değiştirilebilir (kurumun veya kendi posta sunucunuz dahil). TLS ile port 465 ve AUTH PLAIN desteklenmelidir. Gmail kullanılıyorsa iki adımlı doğrulama ve uygulama parolası gerekir; normal hesap parolası kullanılmamalıdır. Sunucunun SMTP hizmetine ulaşması gerekir. E-posta göndermek için posta hizmeti zorunludur; CAPTCHA bağımsızdır. SMTP ayarları yoksa yeni üyelik açılmaz, mevcut girişler ve ALTCHA çalışır. Gerçek anahtarları/şifreyi Git'e veya istemcilere koymayın; `chmod 600 .env`.

Caddy kullanan `compose.proxy.yaml` ve `compose.lan.yaml` varsayılan olarak `AUTH_TRUST_PROXY=1` ayarlar; Caddy iletilen adresleri temizler. Doğrudan sunulan uygulamada 0 kullanılmalıdır. Başka bir proxy/CDN varsa iletilen adreslerin güvenilirliğini ayrıca doğrulayın. Yalnız uygulama servisini, tüm mevcut Compose override dosyaları korunarak `up -d --build --no-deps app` ile güncelleyin. `GET /api/auth/settings` aynı sunucudaki `captchaUrl` değerini ve SMTP yapılandırmasının varlığını gösteren `registrationAvailable` alanını döndürür. Gerçek posta teslimatı ve fiziksel Android cihaz testi ayrı yapılmalıdır.

Güvenlik eşiklerinin yalnız anahtarlı takma kimlik özetleri için: `SELECT kind,count(*) FROM auth_guard_events GROUP BY kind;` (7 günlük temizleme, yeni eşik olayı yazılırken). Mevcut uygulama ve kurum verilerine erişim değişmez.

### v2.5.2 – Platform yönetim paneli

Yalnız sunucuda belirlenen kurum hesabı erişebilir. Genel bakış, sayfalı kullanıcı ve kurum dizinleri, maç/görüşme özeti, platform güvenlik bildirimleri, abonelik ve lisans işlemleri, içerik denetimi ve SMTP/STUN/TURN yapılandırma durumunu içerir. Geçerli oturum sayıları gerçek zamanlı çevrimiçi kullanıcı sayısı değildir; çağrı kayıtları medya bağlantısını doğrulamaz. Kullanıcı dizini parola, oturum anahtarı ya da e-posta adreslerini göstermez. Hesap silme veya genel hesap engelleme bu sürümde yoktur; mevcut süreli iletişim kısıtlama işlevi korunmuştur.

Docker sunucusunda mevcut kurum hesabı için `docker exec satranc-kasifi-pro-app-1 npm run pro:operator-id -- KULLANICI_ADI` komutuyla UUID alın. Çıktıyı yalnız özel sunucu ortam dosyasında `PRO_ADMIN_ACCOUNT_ID` olarak ayarlayın ve mevcut Compose katmanlarının tamamını koruyarak app servisini yeniden oluşturun. Yeni SMTP yapılandırması veya port değişikliği gerekmez.

### v2.5.3 – Okulsuz platform yönetici hesabı

Mevcut kurum hesabınız yoksa, güncel Docker imajını çalıştırdıktan sonra özel sunucu terminalinde `docker exec -it satranc-kasifi-pro-app-1 npm run pro:operator-create -- egemen.admin` komutunu kullanın. Yeni kullanıcı adı, rastgele güçlü parola ve kurtarma kodu üretilir. Parola ve kurtarma kodu yalnız bir kez gösterilir; paylaşmayın. Mevcut hesaplar değiştirilmez ve okul oluşturulmaz. Yalnız `PRO_ADMIN_ACCOUNT_ID=...` satırını sunucunun özel .env dosyasına ekleyin ve aynı Compose katmanlarıyla app servisini yeniden oluşturun. `/?view=admin` adresi özel yönetici giriş ekranını açar. Normal web ve mobil kayıtlarında e-posta doğrulaması aynen zorunludur. Konsol hesabı e-posta doğrulanmış olarak işaretlenmez; teknik hesap ailesi staff olup okul üyeliği ve okul oluşturma izni yoktur.

### v2.6.0 – Yönetim Merkezi 2.0, ilk aşama

- Kullanıcı askıya alma, yeniden etkinleştirme, tüm oturumları sonlandırma ve sabit gerekçe seçimi; yönetici kendi hesabını bu işlemlerle değiştiremez. Normal giriş/kurtarma, mevcut oturumlar ve oyun erişimi sunucuda denetlenir. Askıya alma, eğitim ve maç geçmişini silmez; turnuva sonuçlarını otomatik değiştirmez. Aktif çağrı sinyalleşmesi temizlenir; başka süreçlerdeki WebSocket bağlantıları heartbeat ile kapanır. Kurulmuş P2P bağlantısının fiziksel olarak anında kesilmesi garanti edilemez.
- Hesap yönetim işlemleri için tarih, yönetici, hedef ve gerekçe içeren sayfalı işlem geçmişi.
- Canlı maç ve çağrı kayıtları, son 30 saniyedeki oyun merkezi etkinliği, son 24 saatteki anonim CAPTCHA ve kaynak engelleme eşiği olayları. Hibrit/TURN modları yapılandırma/izin durumudur; gerçek ICE seçilen aday çifti veya bant genişliği değildir.
- Uygulama süreci bellek, ortalama CPU, çalışma süresi, konteyner dosya sistemi boş alanı, basit DB sorgu süresi ve Node.js sürümü. Docker socket veya sınırsız host yetkisi gerekmez; tam host/diğer servis metrikleri değildir.
- Yeni tablolar başlatma sırasında eklenir; mevcut kayıtlar taşınmaz veya silinmez.

### v2.6.1 / Native Android 0.3.16 – Arama uyarıları
- Web: görünür çağrı kartı, mevcut gelen/giden zil sesi ve kullanıcının izin verdiği arka plan sekme bildirimi. Açık maç sayfası gerekir; kapalı tarayıcı için Web Push yoktur.
- Android: aktif çevrimiçi maç sırasında başlatılan, görünür kalıcı bildirimli özel foreground service. Arka plana geçince aynı oturumla maç durumunu kontrol eder, geçerli gelen çağrıda yüksek önem düzeyli zil/titreşim bildirimi gösterir. Bildirim yalnız maç ekranına döner; kabul etmeden medya açılmaz. Maç tamamlanınca/oturum kapatılınca durur. İşletim sistemi izinleri, sessiz mod ve pil politikaları geçerlidir. Tam ekran zorlaması, uygulama zorla durdurulduğunda uyandırma, push ve arka planda kamera/mikrofon yoktur.
- Android 14+ specialUse foreground service bildirimi Google Play incelemesine tabidir. Bildirim izni ilk aktif maçta istenir; Ayarlar içinden yönetilebilir. APK fiziksel cihazda, ekran kilitli ve farklı ağlarda ayrıca test edilmelidir.

### Native Android 0.3.17 — Taş temaları

Ayarlar, Oyun Merkezi, bilgisayar maçları ve canlı maç işlemlerindeki **Taş teması** düğmesinden webdeki beş set önizlenip kaydedilebilir. Tercih mevcut `/api/piece-theme` hesabına yazılır; yerel eğitim, maç ve geçmiş tahtaları ortak çiziciyi kullanır. Eğitim web görünümü de aynı sunucu tercihini kullanır. Giriş yapmadan çevrimdışı dersler klasik seti kullanır. Görseller APK'ya dahil edilir ve maç sırasında indirilmez. Orijinal SVG'ler ve lisanslar aynen korunur; gösterim için 384 px PNG oluşturulur. Yerel APK derlemesinde `node native-android/prepare.mjs` öncesinde Inkscape kurulu ve PATH üzerinde olmalı (alternatif: `INKSCAPE` ortam değişkeniyle yürütülebilir dosyayı belirtin). GitHub Actions gerekli aracı otomatik kurar.

### v2.6.2 / Android 0.3.18 — Maç mesajı bildirimleri

Yeni gelen yazı, emoji, hazır mesaj ve sesli mesaj için kısa uyarı ve bildirim. Android'de mevcut aktif maç arka plan hizmeti aynı mesaj imlecini paylaşır; bildirim izni açıkken sistem bildirimi gösterir. Web Oyun Merkezi açıkken görünür sayfada kısa ses, gizli sekmede izinli tarayıcı bildirimi kullanılır. İlk yüklemede eski mesajlar ve kendi gönderilerin bildirilmez; iletişim izinleri korunur, bildirimde mesaj metni gösterilmez. Push altyapısı yoktur: tamamen kapatılan uygulama veya tarayıcı için garanti verilmez.

### v2.6.3 — Çok satırlı maç mesajları

Android klavyesinde Enter ile oluşturulan satır sonları artık sunucuda geçerlidir; CRLF standart LF biçimine dönüştürülür. 240 karakter sınırı ve iletişim izinleri korunur; satırlar arasına bölünmüş iletişim bilgileri de denetlenir. Web sohbeti alınan satırları olduğu gibi gösterir. Mevcut Android APK ile uyumludur; sunucu güncellemesi yeterlidir.

### v2.7.0 / Android 0.3.19 — Eşzamanlı süresiz maçlar

Oyuncu farklı rakiplerle en fazla sekiz süresiz ve derecesiz maç açabilir. Aynı rakiple ikinci açık maç veya süreli maçla eşzamanlı başka çevrimiçi maç açılamaz. Davetler ve hamleler sunucuda işlem kilidiyle denetlenir; her tahta ve sohbet kendi maç kimliğiyle çalışır. Oyun merkezinde maç listesi ve hamle sırası gösterilir. Android Maçlar düğmesi tahta sonucunu değiştirmeden listeye döner. Arama ve mesaj bildirimleri diğer aktif maçları da izler; bildirim ilgili maça yönlendirir. Aynı anda yalnız bir sesli/görüntülü görüşmeye izin verilir. Eski tek maç API alanı korunmuştur; tüm maçları görebilmek için yeni web sürümü ve Android APK gerekir.


### v2.8.0 / Native Android 0.3.23 — Yönetim Merkezi 3.0

Yeni yönetim merkezi: rol ve kurum ayrıntıları, haftalık analitik ve CSV, ek ders stüdyosu (FEN ve yasal hamle doğrulaması, taslak/yayın/arşiv), web duyuruları, destek talepleri, maç iletişimi acil durum engeli, işlem geçmişi ve aktif görüşmeler için cihazdan bildirilen P2P/TURN rota gözlemleri. Yerleşik akademi, kullanıcı kayıtları ve mevcut izinler korunur. Yeni ek ders, duyuru ve destek ekranları web içindir; APK güncellemesi rota telemetrisi içindir. Gerçek medya, PostgreSQL ve Android cihaz doğrulaması ayrıca gerekir. Web derleme ve 113 Node testi başarılı. Ayrıntılar ve kapsam sınırları: [Yönetim Merkezi 3.0 rehberi](docs/YONETIM_MERKEZI_3.md).

### v2.8.1 / Native Android 0.3.24 — Sade hesap yapısı

Veli kaydı, daveti ve paneli kaldırıldı. Öğrenci, öğretmen, okul yöneticisi ve platform yöneticisi rolleriyle devam edilir. Eski veli hesapları arşivlenir: giriş ve eski oturumlar geçersizdir, kayıtlar silinmez. Yeni veli daveti üretilemez; eski davetler kabul edilmez. Okul/öğretmen ve oyuncu güvenlik tercihleri, engelleme ve bildirme korunur. Önceden açıkça kaydedilmiş veli kısıtlamaları (maç, iletişim ve yayın) güvenlik için korunur; yeni veli onayı gerekmez. Sınıf yayını için okul yöneticisinin açık izni gerekir. E-posta doğrulaması ve yetişkin onayı beyanı değişmedi. Android kullanıcılarının yeni APK'yı kurması gerekir.
