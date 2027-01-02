# Satranç Kaşifi Pro 3.0 — Tek oyuncu hesabı

Web ve native Android artık aynı modeli kullanır: tek oyuncu hesabı, topluluk üyeliğine bağlı yönetim ve ayrı platform yönetimi. Yeni kayıt sırasında okul/öğrenci/personel hesabı seçilmez. E-posta doğrulama ve CAPTCHA korunur.

- Oyuncu: eğitim, kişisel gelişim, bilgisayar ve çevrimiçi maçlar, turnuvalar.
- Topluluk yöneticisi: kendi kulübü, okulu veya arkadaş grubunda oyuncu davetleri, gruplar, ödevler, raporlar ve turnuvalar. Kurucu, başka bir yöneticiye tek kullanımlık yetki daveti verebilir; yönetim yetkisi diğer topluluklara taşınmaz.
- Platform yöneticisi: ayrı konsol hesabı ve sunucuda tanımlanan kimlik; mevcut web yönetim merkezi. Android oyuncu/topluluk işlevleri sunar, platform yönetim merkezi web'de kalır.

Yeni topluluk oluşturmak için Topluluklar > Topluluk oluştur. Hızlı oyuncu daveti, bir hafta geçerli tek kullanımlık kod üretir; oyuncu kendi hesabıyla katılırken grup kaydı oluşur. Mevcut grup/ödev/turnuva işlevleri ve lisans sınırları korunur. Aynı toplulukta bir üyelik rolü, farklı topluluklarda farklı roller mümkündür.

## Yükseltme

Sunucuda `cd /opt/satranc-kasifi-pro`, ardından `./kasif update` ve `./kasif doctor`. Güncellemeden önce yedek alın; mevcut PostgreSQL/Redis/Caddy/STUN/TURN ayarlarını değiştirmeyin. Android Native APK iş akışında sunucu kökü `https://satranckasifi.com` ile yeniden derleyin ve önceki APK üzerine kurun (aynı imza kullanıldığında).

Eski aktif öğrenci ve personel hesapları aynı kimlikle çalışır. Veli hesapları önceki sürümdeki gibi kapalıdır. Teknik veritabanı hesap türleri eski istemci uyumluluğu için saklanır. Açıkça önceden yetkisiz olan eski çelişkili üyelikler bir defalık geçişte `community_membership_archive` tablosuna aktarılır; geçerli üyelikler, maçlar ve eğitim kayıtları değişmez. Çocuk güvenliği, kişisel/topluluk iletişim sınırları ve ayrı platform yöneticisi doğrulaması korunur.
