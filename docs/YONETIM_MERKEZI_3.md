# Yönetim Merkezi 3.0 — v2.8.0

Platform yönetimi ayrı bir yetkili kurum hesabında, `/?view=admin` adresindedir.
Mevcut konsol yönetici oluşturma / yetkilendirme yöntemi değişmedi.
Yeni tablolar SQLite veya PostgreSQL başlangıcında eklenir; önceki eğitim, maç ve
kurum kayıtları silinmez. Güncellemeden önce Deployment Manager yedeği alın.

## Genel bakış ve analitik
- Hesap/kurum/maç sayıları ve iş bekleyen kayıtlar mevcut sayaçlardan gelir.
- Haftalık tamamlanmış çevrimiçi maçlar ve CAPTCHA eşik olayları Türkiye
  takvim günlerine göre sayılır. Analitik ekranında toplu CSV çıktısı alınabilir.
- Geçerli oturumu olan hesap sayısı çevrimiçi kişi sayısı değildir. Son 30
  saniyelik oyun merkezi aktivitesi de tüm uygulamanın canlı kullanıcı sayısı değildir.
- Eğitim kaydı güncellemesi, ders tamamlama veya doğrulanmış öğrenme başarısı değildir.

## Hesaplar ve kurumlar
Kullanıcı ayrıntıları: geçerli oturumların son geçerlilik tarihleri, kurum
üyelikleri, bitmiş/açık maç sayıları ve kayıtlı eğitim alanları. Oturum
anahtarları, parolalar, e-posta adresleri ve özel sohbet içerikleri gösterilmez.
Mevcut askıya alma ve oturum sonlandırma işlemleri korunur.

Kurum ayrıntılarından sınıflar, üye rolleri, öğrenci, ödev, turnuva sayıları
ve lisans durumu görülebilir; görünen kurum adı değiştirilebilir. Sürüm
çakışmaları reddedilir ve işlem kayda alınır. Kurum üyeleri, öğrencileri,
lisansları ve geçmişi değiştirilmez. Okul oluşturma, rol devri ve sınıf işlemleri
mevcut kurum yöneticisi ekranlarından yapılır.

## Medya
Sinyalleşme modu ile gerçek seçilen aday çiftinden bildirilen medya rotası ayrı
gösterilir. Uyumluluğu olan iki cihazın kabul edilmiş çağrısına ilişkin
heartbeat işlemi en fazla 30 saniyede bir rota gözlemi iletebilir. Yönetim ekranı
son 75 saniyede aynı bağlantı neslinden gelen iki doğrudan gözlemi P2P,
herhangi bir taze relay gözlemini TURN, diğerlerini belirsiz olarak sayar.
Cihaz adresi veya SDP bu ölçüm nedeniyle saklanmaz; gözlemler aktif çağrı
kaydındadır, kalıcı medya geçmişi oluşturulmaz. Bilgiler istemci raporudur,
bağımsız ağ ölçümü değildir. Eski APK veya eski web sürümünde bazı görüşmeler
belirsiz kalabilir. Yeni Android telemetrisi için APK 0.3.23 gerekir.
WebRTC video/ses içeriği yönetim panelinde izlenemez.

## Ek ders stüdyosu
1. Yeni ders: başlık, seviye, FEN (veya başlangıç dizilimi için `start`).
2. Boşlukla ayrılmış UCI hamleleri (örneğin `e2e4 e7e5`).
3. Başlangıç açıklaması ve ardından her hamle için bir açıklama; her biri ayrı satır.
4. Taslağı kaydedin; sunucu kurallara uygun FEN ve yasal hamle dizisini doğrular.
5. Tahta önizlemesinde adım adım inceleyin, sonra yayımlayın.
6. Yayımlanan ek dersler web öğrenci ana sayfasında **Ek satranç dersleri**
   bölümünde görünür (en yeni 100 ders). Yerleşik akademi ve okul ödevleri değişmez.
7. Arşivleme dersi yayından kaldırır. Düzeltme için kopyalayarak yeni taslak oluşturun.

Yasal hamle doğrulaması, pedagojik doğruluk veya profesyonel antrenör onayı
değildir. Ek dersler henüz ana akademi ustalık puanına veya native Android
müfredatına eklenmez. PGN içe aktarma, görsel konum düzenleyici ve bulmaca
puanlama sonraki aşamadadır.

## Duyurular, destek ve iletişim
- Duyurular hedef kitle ve 1–30 günlük yayın süresi ile web ana sayfasında
  gösterilir. Süresi dolan duyuru gösterilmez; erken yayından kaldırılabilir.
- Web Ayarlar > Destek taleplerim: öğrenci hazır konu başlıklarından seçim
  yapar, veli ve personel açıklama yazabilir. Kullanıcı yalnız kendi
  taleplerini görür. En fazla üç açık ve günde beş yeni talep açılabilir.
  Yönetici talebi çözüldü veya kapatıldı olarak sonuçlandırır. Bu sistem e-posta
  veya anlık destek sohbeti değildir; şikâyetler için maç bildirimi de korunur.
- Platform ayarları: maç sohbeti/medya için acil genel engel. Mevcut
  `COMMUNICATION_PAUSED=1` ortam ayarı yumuşatılamaz. Engeli kaldırmak
  öğrenci, veli, öğretmen ve okul denetimlerini geçersiz kılmaz.
  Sınıf canlı yayınlarına panel düğmesi uygulanmaz. Aktif P2P medyanın
  kesilmesi izin denetimine ve istemcinin davranışına bağlıdır.

## Sunucu ve denetim
Veritabanı basit sorgu ölçümü, uygulama/Redis bağımlılık hazır olma kontrolü,
süreç CPU/RAM ve disk ölçümü gösterilir. SMTP/STUN/TURN yapılandırma göstergeleri
uçtan uca servis testi değildir. Docker socket veya root yetkisi web uygulamasına
verilmez. SSL, disk, yedekleme ve medya dış ağ doğrulamalarını sunucuda
`./kasif doctor` ve kurulum rehberi ile yapın.
Kurum/içerik/duyuru/destek/iletişim işlemleri ayrı sayfalı denetim kaydında yer alır.

## Kapsam sınırı
Bu sürüm ikinci bir platform yöneticisi rolü, otomatik faturalama, hesap
silme/anonimleştirme, SMTP test gönderimi ya da root düzeyinde yedek geri yükleme
sağlamaz. Yeni panel modülleri web içindir; native APK değişikliği medya
rota bildirimi içindir. Gerçek cihaz, dış ağ, PostgreSQL ve yüksek yük testleri
yayına geçiş öncesinde hedef ortamda ayrıca yürütülmelidir.
