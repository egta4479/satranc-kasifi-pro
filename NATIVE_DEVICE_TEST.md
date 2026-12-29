# Native Android 0.3.0 — fiziksel cihaz kabul testi
Durum: cihazda uygulanmadı. Her satırın sonucunu, model/Android sürümü, ağ ve hata ile kaydedin. Çocuk hesabı yerine yetkili yetişkin test hesapları kullanın; kamera görüntülerini kaydetmeyin.

| Senaryo | Beklenen |
| --- | --- |
| İki Android cihaz, aynı Wi-Fi, HTTPS ve güvenilen LAN CA | Giriş, arkadaşlık ve maç, beyaz/siyah hamleleri eşleşir. |
| Android ve web, aynı Wi-Fi | Görüntülü arama, karşı cihaz zil sesi, kabul, iki yönlü video ve ses. |
| Android ve web, farklı ağlar (mobil veri + Wi-Fi) | Her ikisinin erişebildiği HTTPS/TURN kurulumu, gerçek relay akışı; özel LAN adresi ile bu test yapılamaz. |
| Kamera/mikrofon iznini reddetmek | Görüşme başlamaz, anlaşılır durum gösterilir. |
| Görüşmede kamera/mikrofon kapatmak ve bitirmek | Karşı tarafta medya kesilir; kamera/mikrofon göstergeleri görüşme bitince kapanır. |
| Öğretmen/veli görüşme iznini kapatır | Aktif çağrı kapanır; yeniden arama yapılamaz. |
| Arka plana geçiş, ekran dönmesi, ağ kopması | Kamera/mikrofon kapatılır; takılma ve yanlış arama durumu olmamalı. |
| Android 13+ bildirim izni, uygulama kapalı | İzin verilirse günlük hatırlatma; reddedilirse bildirim gösterilmez. Android zamanlaması kesin değildir. |
| Küçük telefon/tablet, yatay/dikey, büyük sistem yazısı, TalkBack | Tahta hamleleri ve tüm kontroller erişilebilir; taşma veya örtüşme olmamalı. |
| Eğitim/macerada 2 görev ve bölüm sonu | Kilitler açılır, ilerleme web hesabına yansır. |
| Dört Stockfish seviyesi | Geçerli karşı hamle, mat/pat/terfi, yeni oyun. |
| Uzmanlık kütüphanesi | 57 ders, 6 seviye, 200 açılış, 200 maç, 440 final; doğru hamle ve pozisyon gösterimi. |

Cihaz kabulü, mağaza yayımlama onayı veya gerçek medya testi başarı iddiası değildir.

## 0.3.1 ekran yerleşimi regresyonu
- Canlı maçta portre → yatay → portre dönüşünde 64 kare eksiksiz görünmeli. Taş seçimi ve aktif görüşme korunmalı.
- Küçük telefon, büyük ekran ve tablet: tahta sabit; yan/alt iletişim paneli bağımsız kayar. Sistem çubukları ve klavye ile kesilme kontrol edilmeli.
- En az 10 otomatik güncelleme boyunca seçilen taş, sohbet metni ve panel konumu değişmemeli. Rakip hamlesi/mesajı geldiğinde yalnız içerik güncellenmeli.
- Bir hamle gönderilirken gecikmiş sorgu eski pozisyona döndürmemeli. Ağ kopmasından sonra tekrar bağlanabilmeli.
- Bunlar fiziksel cihaz kabul senaryolarıdır; test edilmiş cihaz sonucu değildir.

## 0.3.2 görsel kabul
- Yatay canlı maçta durum ve dönüş düğmesi sağ paneldedir. Tahta, kullanılabilir yüksekliğin tamamına yakınını kaplar; Tam ekran/Pencere ile sistem çubukları açılıp kapanır.
- Beyaz/siyah klasik taşlar webdeki açık/koyu renk ve kontur yaklaşımını kullanır. Android sistem glifleri nedeniyle örnek web ekranıyla piksel düzeyinde aynı değildir.
- Koordinatlar yalnız sol ve alt kenarda; TalkBack her kareyi hâlâ tam koordinatıyla tanımlar. Beyaz ve siyah açısından kontrol edilir.
- Kamera/mikrofon, son hamle vurgusu, kaydırma ve döndürme senaryolarını yeniden kontrol edin.

## 0.3.3 uygulama içi çağrı
- İki hesapla devam eden dostluk maçında alıcı Eğitimim, Macera, Ayarlar, Ana Sayfa veya bilgisayar oyunundayken karşı taraf sesli/görüntülü arar. Alıcıda tek zil ve çağrı penceresi görünmeli.
- Reddet: ders/pozisyon aynı kalmalı, çağrı iki tarafta kapanmalı. Yanıtla: maç ekranına geçip gerekiyorsa Android iznini istemeli; izin verilmeden medya açılmamalı.
- Arayan vazgeçer veya süre biter: pencere/zil kapanmalı; yeni çağrı tekrar bildirilmelidir.
- Aktif çağrıda tek zil, ebeveyn/okul iletişim izni kapalıyken hiç uyarı, oturum kapanınca zil durmalı.
- Bu özellik uygulama ön plandayken çalışır; kapalı uygulama/arka plan push testi değildir.

## Native 0.3.5 kabul senaryoları (cihazda çalıştırılmalı)
- İki yeni bireysel öğrenci: arkadaş kodunu kopyala, diğer cihazdan isteği gönder,
  karşılıklı kabul et, süreli dostluk maçı aç, yazılı mesaj ve emoji gönder.
- Genel eşleşme onayı yokken rastgele eşleşme gerçekleşmemeli; okul/veli yasağı
  ve açıkça kapatılan oyun/iletişim izni bu yeni seçenekle aşılamamalı.
- Eski öğrencide Güvenlik → Tanıdığım bireysel arkadaşlarla seçeneği açılabilmeli.
- Eğitimim → Tüm eğitimler: ikinci giriş istememeli; yönlendirmeli ders yolu,
  kütüphane, animasyon, sınav, macera, açılış, oyun sonu ve tekrar ekranları
  açılmalı. Kaydedilen ilerleme, web'de aynı kişisel hesapta görünmeli.
- Eğitimdeyken karşılıklı maç daveti/arama kabul et; native maç ekranına geç;
  eğitim sekmesine dönünce aynı web eğitim görünümü korunmalı.
- Oturum kapatıp başka hesapla giriş: eski öğrencinin eğitim sayfası açılmamalı.

## Native 0.3.6 görsel kabul (cihazda çalıştırılmalı)
- Giriş, kayıt ve çevrimdışı ders girişi; altı sekmenin erişimi ve personel/veli rol menüsü.
- Küçük telefon, tablet ve %130/%200 yazı ölçeği: kartlar ve menüde etiketler okunmalı; dokunma hedefleri erişilebilir olmalı.
- Canlı maçta portre/yatay döndürme, oyun saatleri, son hamle ve kontrast; görüşme sırasında yan panel kaydırma konumu sabit kalmalı.
- APK yükseltmesinden sonra aynı hesapla ders ilerlemesi ve maç geçmişi korunmalı.

## Native 0.3.7 TURN/TLS kabul senaryoları (fiziksel cihazda yapılmalı)
- Geçerli genel DNS adı/TLS zinciri ile Chrome → Android, Android → Chrome ve Android → Android arama. İki yönlü ses, görüntü, mikrofon/kamera kapatma ve aramayı bitirme doğrulanmalı.
- Ayrı Wi-Fi ve mobil internet bağlantılarında aynı testler. Hatalı sertifika, isim uyuşmazlığı ve değişmiş sertifika ile görüşme başarısız olmalı; sertifika doğrulaması atlanmamalı.
- TLS hatası, ICE hata kodu ve cevap/gathering zaman aşımı sonrasında anlaşılır durum görülmeli; yeniden arama mümkün olmalı. TURN kimlik bilgileri, SDP veya öğrenci verileri günlüklenmemeli.
- Yerel düz TURN test modunun ve öğretmen/veli izinlerinin davranışı değişmemeli.

## Native 0.3.8 / sunucu 2.4.3 — Android kaynaklı karma görüşme
- Güncel Android APK ile Chrome tarafını arayın; Chrome kabul edip kamera/mikrofonla bağlansın. Sunucu teklif rolünü Chrome tarafına vermeli, Android yanıtlamalı ve iki yönlü medya en az 60 saniye sürmelidir. Sesli ve görüntülü ayrı ayrı deneyin.
- Chrome → Android, Android → Android, Chrome → Chrome ve eski istemci regresyonlarını deneyin. Kamera/mikrofon kullanıcı onayı ve okul/veli engeli değişmemelidir.
- Fiziksel cihazda gözlenen hata ve ICE kodunu not edin; öğrenci verisi, TURN parolası veya SDP paylaşmayın.

## Native 0.3.9 / sunucu 2.4.4 — kararlılık ve birden çok cihaz
- İki ayrı hesapla Chrome→Android ve Android→Chrome 10 kez ses ve görüntü deneyin; en az 60 saniye karşılıklı aktarım. Başarısız deneme ve KasifRTC kodlarını not edin.
- Aynı hesap Chrome ve Android açıkken diğer cihazın maç ekranına girip çıkın veya arka plana alın; görüşme sahibi cihaz etkilenmemeli. Diğer cihazın medya katılımı reddedilmeli; açıkça görüşmeyi bitirme çalışmalı.
- Geçici ICE toplama hatası sonrası bir yeniden deneme; iki başarısız deneme sonrası anlaşılır hata, kamera/mikrofon serbest. Okul/veli engeli, geçersiz sertifika ve aktarma zorunluluğu değişmemeli.

## Native 0.3.10 / sunucu 2.4.7 — STUN + TURN
- Ek işletmeci onayı olmadan karşılıklı arkadaş iki hesapla aynı Wi-Fi ve ayrı internet ağlarında web/web, web/Android ve Android/Android. Etiketin her iki uçta gerçek seçilen rotayı göstermesini kontrol edin; TURN adayının toplanması TURN medya kullanıldığı anlamına gelmez.
- Doğrudan ulaşım mümkün olmayan iki ayrı ağda TURN fallback, onaysız rakipte yalnız TURN, eski APK ile yalnız TURN. Öğrenci tercihi veya bağlı veli/öğretmen engeli aktif çağrıyı sona erdirmeli; çağrı başında kamera/mikrofon izni şartı korunmalı.
- STUN portu kapalı veya TURN sertifikası geçersizken hata/kalan güvenli rota test edilir. Sertifika kontrolü atlanmamalı; tanılamada IP/SDP/kimlik bilgisi gösterilmemeli.

## Native 0.3.11 / sunucu 2.4.8 — otomatik TURN yeniden bağlantısı
- İki güncel cihazla hibrit görüşme başlat; doğrudan bağlantıya uygun ağda P2P etiketi, seyrek/engellenmiş UDP ağında TURN etiketi; ilk deneme başarısız olursa tek bir TURN yeniden denemesi, aynı çağrı ve aynı kullanıcı onayı.
- Chrome→Android ve Android→Chrome ses/video; aynı ve farklı ağlar, Wi-Fi/mobil ağ geçişi. Bekleme ekranı ve en fazla bir yeniden deneme, başarısızlık durumunda kaynakların kapanması. Mikrofon/kamera kapalı tercihleri, açık kapatma, aynı hesabın diğer cihazı, okul/veli/öğrenci engeli ve eski APK uyumu kontrol edilir.
- Android CI derlemesi ve fiziksel cihaz medya aktarımı ayrı ayrı doğrulanmalı; tanılama çıktısında SDP, IP ve TURN kimlik bilgisi paylaşılmamalı.

## Native 0.3.12 / sunucu 2.4.9 — Trickle ICE
- Aynı Wi-Fi ve ayrı ağlarda karşılıklı güncel Chrome/Android ile kabulden medya bağlantısına geçen süreyi en az 5 defa ölç; 0.3.11 tam SDP süresiyle karşılaştır. Aday toplama bitmeden P2P kurulabildiğini ve doğru rota etiketini kontrol et.
- İlk hibrit aday aktarımı başarısız olursa aynı kabul edilmiş çağrının bir kez yalnız TURN tam SDP moduna geçtiğini doğrula. Eski APK ile tam SDP, güvenlik reddinde yalnız TURN, iptal/engelleme, başka cihazın aday erişim reddi ve kamera/mikrofon denetimini test et.
