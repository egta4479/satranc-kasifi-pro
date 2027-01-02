# Satranç Kaşifi Pro — sıfırdan sunucu kurulum rehberi

**Hedef:** Boş bir Ubuntu Linux sunucusuna Satranç Kaşifi Pro'yu kurmak; kendi alan adınızla HTTPS erişimi, güvenli üyelik, yönetim paneli, doğrudan P2P görüşme ve yedek TURN aktarımı sağlamak; Android APK üretmek.

Bu rehber, Pro 2.7.2 / Native Android 0.3.22 ve Deployment Manager'ın mevcut kurulum biçimine dayanır. Örnek alan adları ve adresleri kendi değerlerinizle değiştirin. Kurulum yöneticisinin değişmesi halinde güncel kaynak kodunu ve [Deployment Manager teknik rehberini](DEPLOYMENT_MANAGER.md) kontrol edin.

> **Önemli:** Bu ana akış yeni, boş bir üretim sunucusu içindir. Mevcut veritabanınız varsa yeni kurulum başlatmayın. [Mevcut sistemi devralma](#9-mevcut-sistemi-devralma) ve [yedekleme/taşıma](#10-yedekleme-geri-yükleme-ve-taşıma) bölümlerine gidin. Bu rehber fiziksel cihaz, güvenlik ve yük kabul testlerinin yerine geçmez.

## 1. İhtiyaç listesi

| Gereksinim | Açıklama |
| --- | --- |
| İşletim sistemi | Ubuntu Server 24.04 LTS önerilir. Debian tabanlı başka desteklenen dağıtımlarda dağıtıma uygun Docker paketlerini kullanın. |
| Sunucu | Küçük pilot için başlangıç önerisi 2–4 vCPU, 4–8 GB RAM, 40 GB boş SSD. Bunlar ölçülmüş kapasite garantisi değildir. Medya ve kullanıcı yoğunluğuna göre büyütün. |
| Genel IPv4 | Ana makine ağ arayüzüne doğrudan atanmış, sabit genel IPv4. NAT arkasındaki veya yalnız IPv6 sunucu otomatik kurulumla desteklenmez. |
| Alan adı | Ana site ve ayrı TURN adı. DNS yönetim yetkisi gerekir. |
| Araçlar | Docker Engine 28+, güncel Docker Compose eklentisi, Python 3.11+, Git, OpenSSL, iproute2, curl. |
| Erişim | SSH üzerinden sudo yetkisi; GitHub deposuna okuma erişimi. |
| SMTP | Genel üyelik açılacaksa kimlik doğrulamalı, sertifikalı SMTPS port 465 desteği olan posta hizmeti. |
| Yedek | Sunucudan bağımsız, şifreli ve erişim kontrollü depolama. |

Ana sunucuda Node.js veya Android SDK kurmak şart değildir: Node derleme ve çalıştırma işlemi Docker imajında gerçekleşir; Android APK GitHub Actions ile üretilebilir.

### Mimari

| Hizmet | Görev |
| --- | --- |
| Caddy | HTTPS sertifikası, reverse proxy |
| app (Node.js 24) | Web, API, eğitim, oyun, yönetim, WebRTC sinyalleşmesi |
| PostgreSQL 17 | Kalıcı kullanıcı, eğitim, okul ve maç verileri |
| Redis 7 | Çalışma zamanı altyapısı |
| Coturn STUN | P2P bağlantısı için dış ağ adresi keşfi |
| Coturn TURN | Doğrudan bağlantı kurulamadığında şifreli medya aktarımı |
| Deployment Manager | Kurulum, servis yönetimi, yedek, güncelleme, sertifika kontrolü |

Doğrudan bağlantı kurulduğunda ses/video sunucudan geçmez; oyun ve bağlantı sinyalleşmesi sunucuda kalır. P2P başarısızsa TURN bant genişliği kullanır. İzinler ve karşılıklı arama kabulü her zaman geçerlidir. P2P karşı tarafa ağ adresini gösterebilir; okul/veli/öğretmen izinleri devre dışı bırakılmamalıdır.

## 2. Sunucuyu hazırlayın ve Docker'ı kurun

### 2.1. SSH ve ilk hazırlık

Yerel bilgisayarınızda PowerShell, Terminal veya bir SSH istemcisinden bağlanın:

```bash
ssh KULLANICI_ADI@SUNUCU_IP_ADRESI
```

Sunucuda şu komutları çalıştırın. Örnekler Ubuntu 24.04 LTS içindir; başka bir işletim sistemine aynen uygulamayın.

```bash
cat /etc/os-release
ip -4 -br addr
sudo apt update
sudo apt install -y ca-certificates curl git python3 openssl iproute2
python3 --version
```

İşletim sistemi güvenlik güncellemelerini uygulayın. Yeniden başlatma gerekiyorsa SSH erişimini ve sağlayıcı konsolunu önceden doğrulayın. Parolalar yerine SSH anahtarı kullanılması önerilir. Yönetici erişimini yalnız güvenilen kaynaklardan sağlayın.

### 2.2. Docker Engine ve Compose

Docker zaten kuruluysa önce sürümünü kontrol edin; çalışan bir sisteme ikinci Docker kurulumu yapmayın. Yeni Ubuntu sunucuda Docker'ın resmi APT deposunu eklemek için aşağıdaki adımları kullanabilirsiniz. Dağıtım sürümü desteklenmiyorsa veya çakışan eski Docker paketleri varsa [resmi Ubuntu kurulum belgesine](https://docs.docker.com/engine/install/ubuntu/) göre ilerleyin.

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release
ARCH=$(dpkg --print-architecture)
CODENAME=${UBUNTU_CODENAME:-$VERSION_CODENAME}

printf 'Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: %s\nComponents: stable\nArchitectures: %s\nSigned-By: /etc/apt/keyrings/docker.asc\n' "$CODENAME" "$ARCH" | sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker version
sudo docker compose version
sudo docker run --rm hello-world
```

Docker Engine sunucu sürümü en az 28 olmalıdır; Compose eklentisi de mevcut olmalıdır. Docker erişimi yüksek yetki verir; sıradan hesaplara gereksiz Docker grup üyeliği vermeyin. Burada yönetim komutları sudo ile çalıştırılır.

## 3. Alan adı ve ağ ayarları

### 3.1. DNS kayıtları

Alan adı yönetim panelinde örnek olarak aşağıdaki iki A kaydını oluşturun. IP sütununa kendi genel IPv4 adresinizi yazın.

| Tip | Ad | Hedef |
| --- | --- | --- |
| A | `@` (örneğin satranc.example.org için tam ad) | SUNUCU_IP_ADRESI |
| A | `turn` (ana adın alt alanı) | SUNUCU_IP_ADRESI |

Örneğin ana siteniz `satranc.example.org` ise TURN adresiniz `turn.satranc.example.org` olur. Alan adı `satranckasifi.com` ise karşılığı `turn.satranckasifi.com` olur. DNS paneli bir alt alanı yönetiyorsa kayıt adlarını panelinizdeki DNS bölgesine göre girin.

- Her iki adın A kayıtları aynı, sunucuya bizzat atanmış IPv4'e yönelmelidir.
- Yanlış veya çalışmayan AAAA kayıtları varsa düzeltin. Bu yönetilen kurulum IPv4 içindir.
- CDN kullanıyorsanız özellikle TURN adını proxy yerine doğrudan DNS olarak çözümleyin; bu akış dış reverse proxy ile otomatik kurulum yapmaz.
- Mevcut MX/SPF/DKIM/DMARC kayıtlarını değiştirmeyin. Bunlar e-posta sağlayıcınızla ilişkilidir.
- `www` yönlendirmesi bu otomatik kurulumda oluşturulmaz; ana alan adını kullanın. Gerekirse daha sonra DNS ve Caddy yönlendirmesini ayrıca yapılandırın.

Sunucudan doğrulayın:

```bash
getent ahostsv4 satranc.example.org
getent ahostsv4 turn.satranc.example.org
ip -4 -br addr
```

Örnek adresleri değiştirmeyi unutmayın. İki ad da doğru IP'ye çözülmeden devam etmeyin.

### 3.2. Güvenlik duvarı

Yeni yönetilen kurulumda gereken erişimler:

| Port / protokol | Yön | Amaç |
| --- | --- | --- |
| 22/TCP (veya özel SSH portunuz) | Gelen | SSH — yalnız güvenilen kaynaklar |
| 80/TCP | Gelen | HTTP yönlendirmesi ve sertifika doğrulaması |
| 443/TCP | Gelen | HTTPS |
| 443/UDP | Gelen | İsteğe bağlı HTTP/3 |
| 3478/UDP | Gelen | STUN |
| 5349/TCP | Gelen | TLS üzerinden TURN |
| 49160–49259/UDP | Gelen | Coturn relay port aralığı |
| 465/TCP | Giden | SMTP sağlayıcısı üzerinden doğrulama e-postaları |
| 443/TCP, DNS vb. | Giden | İmaj/depo indirme, sertifika ve DNS erişimi |

5432 (PostgreSQL), 6379 (Redis), 8787 (uygulama) ve 2019 (Caddy yönetimi) internete açılmamalıdır. Uygulama portu 8787 ana makinede sadece loopback'e bağlanır; kullanıcılar HTTPS 443 üzerinden erişir.

Sağlayıcı güvenlik duvarı ve ana makine kurallarını birlikte kontrol edin. SSH erişimini kaybettirecek bir değişiklik yapmadan önce sağlayıcı konsoluna erişiminiz olduğundan emin olun. Docker, yayınlanan portları UFW'den farklı biçimde işler; yalnız UFW kontrolüne güvenmeyin. Bkz. [Docker güvenlik duvarı belgesi](https://docs.docker.com/engine/network/packet-filtering-firewalls/).

## 4. Depoyu indirin ve tek komutla kurun

### 4.1. Kaynak kodu

Yeni ve boş bir hedef dizin kullanın:

```bash
sudo git clone https://github.com/egta4479/satranc-kasifi-pro.git /opt/satranc-kasifi-pro
cd /opt/satranc-kasifi-pro
sudo git log -1 --oneline
```

Depo özel ise yetkili GitHub kimliğinizle güvenli şekilde erişim sağlayın; tercihen depoya özel, salt okunur deploy key kullanın. Anahtar veya erişim token'ını komut satırındaki URL'ye, rehbere, Git'e veya loglara yazmayın. Deployment Manager root çalıştığı için root hesabının sonraki `git pull` işlemlerinde de repo erişimi olmalıdır. Root zamanlayıcılarının çalıştırdığı kaynak kodu yetkisiz kullanıcılar değiştirememelidir.

Var olan bir klasörle karşılaşılırsa silmeyin veya üstüne klonlamayın. Kodun güvenilirliğini doğrulayın.

### 4.2. Kurulumu başlatın

Aşağıdaki komut etkileşimli olarak alan adını ve IP'yi sorar:

```bash
sudo bash install.sh
```

İsterseniz aynı bilgileri açık parametrelerle verin (örnekleri değiştirin):

```bash
sudo bash install.sh --domain satranc.example.org --turn turn.satranc.example.org --ip SUNUCU_IP_ADRESI
```

Bunlar iki alternatif yöntemdir; ikisini ardışık olarak çalıştırmayın.

Kurulum yöneticisi genel IPv4 ve DNS'i doğrular, rastgele DB/Redis/lisans/kimlik doğrulama/TURN anahtarları üretir, Docker servislerini kurar. Caddy ana site ve TURN adı için HTTPS sertifikası alır; doğrulanmış TURN sertifikası Coturn'e aktarılır. Uygun systemd sunucusunda günlük yedek ve saatlik sertifika kontrolü zamanlanır.

İlk imaj derlemesi ve sertifika alımı birkaç dakika veya daha uzun sürebilir. DNS, ağ veya paket indirme sorunu çıkarsa logları inceleyin. Durum dosyası oluşmuşsa aynı kurulumu `sudo bash kasif start` ile tamamlamayı deneyin; tekrar `install` çalıştırmayın. Durum dosyası oluşmadan yarıda kalmış bir kurulumda mevcut özel dosya ve volume'ları silmeden önce sorunu analiz edin.

### 4.3. Kurulumun oluşturduğu veriler

| Yol veya kaynak | İçerik |
| --- | --- |
| `/opt/satranc-kasifi-pro` | Kaynak kod |
| `.env`, `.env.turn` | Yeni yönetilen kurulumdaki özel ortam bilgileri |
| `/etc/satranc-kasifi-deploy/` | Manager durum dosyası, Caddy/Compose katmanı, TURN sertifikaları |
| Docker `db-data` | Kalıcı PostgreSQL verisi |
| Docker Caddy volume'ları | Sertifika ve Caddy verileri |
| `/var/backups/satranc-kasifi-pro/` | Özel yedekler |

Ortam dosyalarını ve sertifika özel anahtarlarını Git'e eklemeyin. İzinler korunmalıdır. Bir problem nedeniyle `chmod -R 777`, `docker compose down -v` veya volume silme yapmayın.

## 5. Sağlık kontrolü

```bash
cd /opt/satranc-kasifi-pro
sudo bash kasif status
sudo bash kasif doctor
curl -fsS https://satranc.example.org/health/ready
```

Son komutta alan adını değiştirin. Beklenen API cevabı:

```json
{"status":"ready"}
```

Beklenen Docker durumu: app, db, redis **healthy**; proxy, stun, turn **Up**. `doctor` HTTPS uygulama sağlık kontrolünü ve yapılandırılmışsa TURN TLS hostname/TCP bağlantısını denetler. Bu sonuç gerçek ses/video aktarımının veya STUN dış ağ erişiminin kanıtı değildir; bölüm 8'deki testleri ayrıca gerçekleştirin.

Dışarıdaki bir bilgisayardan veya telefonun mobil ağı üzerinden siteyi açın. Alan adı için geçerli HTTPS sertifikası olmalıdır. Tarayıcı güvenlik uyarısını kabul ederek geçici sertifika bypass'ı yapmayın.

## 6. Yönetici hesabı ve e-posta doğrulaması

### 6.1. Platform yönetici hesabı

Platform sahibi için ayrı kurum hesabı oluşturulur. Özel, etkileşimli sunucu terminalinde:

```bash
cd /opt/satranc-kasifi-pro
sudo bash kasif admin platform.admin
```

Komut bir kullanıcı adı, rastgele parola, kurtarma kodu ve `PRO_ADMIN_ACCOUNT_ID=...` satırı üretir. Parola ve kurtarma kodunu yalnız güvenli parola kasasında saklayın. Bu bilgiler ekran görüntülerinde, sohbetlerde veya loglarda paylaşılmamalıdır.

```bash
sudo nano .env
```

Dosyaya yalnızca komutun ürettiği gerçek `PRO_ADMIN_ACCOUNT_ID` satırını ekleyin; varsa eski satırı değiştirin, tekrar oluşturmayın. Dosyadaki diğer anahtarları değiştirmeyin.

```bash
sudo chmod 600 .env
sudo bash kasif start
sudo bash kasif doctor
```

`start` aynı Compose katmanlarıyla çalışır ve değişen ortamı uygulamaya geçirir; kısa kesinti olabilir. Sadece `restart` ortam değişkenlerini yeniden okumaz.

Yönetici giriş adresi: `https://satranc.example.org/?view=admin`. Normal öğretmen/öğrenci hesabı yerine bu ayrı konsol hesabını kullanın.

### 6.2. E-posta ile yeni üyelik

Yeni üye kaydı için e-posta doğrulaması zorunludur. Uygulamada kendi sunucusunda çalışan ALTCHA bulunur; ayrı CAPTCHA API anahtarı gerekmez. SMTP yapılandırılmadan yeni genel üyelik açılamaz; mevcut hesap girişi mümkündür.

Mevcut kod sertifika doğrulamalı, kimlik doğrulamalı **SMTPS (TCP 465, implicit TLS)** kullanır. Port 587/STARTTLS veya doğrudan posta gönderen port 25 bu SMTP istemcisi için eşdeğer değildir. Sağlayıcının gerçekten 465 ve TLS desteği sunduğunu doğrulayın.

Sunucudan, sağlayıcınızın gerçek SMTP adıyla (parola girmeden) TLS kontrolü yapın:

```bash
timeout 15 openssl s_client -connect smtp.example.org:465 -servername smtp.example.org -verify_hostname smtp.example.org -verify_return_error -brief </dev/null
```

SMTP bağlantısı kurulamıyorsa sağlayıcı ve VPS'in giden port kurallarını kontrol edin. Bağlantı hatası tek başına VPS firmasının portu kapattığını kanıtlamaz.

```bash
cd /opt/satranc-kasifi-pro
sudo nano .env
```

Şu dört değişkeni sağlayıcınızın gerçek SMTP bilgileriyle ayarlayın. Aşağıdakiler örnek/yer tutucudur, gerçek parola değildir:

```dotenv
AUTH_SMTP_HOST=smtp.example.org
AUTH_SMTP_USER=info@example.org
AUTH_SMTP_PASSWORD='GERCEK_SMTP_PAROLASINI_BURAYA_GIRIN'
AUTH_SMTP_FROM=info@example.org
```

Parolada özel karakter varsa Compose ortam dosyası sözdizimine uygun kaçış kullanın. Sağlayıcının gerekiyorsa uygulama parolasını kullanın. Alan adının posta için MX, SPF, DKIM ve DMARC değerlerini e-posta sağlayıcısının verdiği şekilde koruyun.

```bash
sudo chmod 600 .env
sudo bash kasif start
sudo bash kasif doctor
curl -fsS https://satranc.example.org/api/auth/settings
```

Örnek adresi değiştirin. `registrationAvailable: true` SMTP yapılandırmasının varlığını belirtir, posta teslimatını doğrulamaz. Yeni bir test hesabı açıp 6 haneli kodun ulaştığını ve kod olmadan kaydın tamamlanmadığını hem web hem Android'de kontrol edin. Uygulamanın SMTP kimlik bilgilerini GitHub Actions veya APK'ya eklemeyin.

## 7. Native Android APK üretimi

1. [Android Native APK workflow](https://github.com/egta4479/satranc-kasifi-pro/actions/workflows/android-native.yml) sayfasını açın.
2. GitHub Actions etkin olmalı; repo üzerinde workflow çalıştırma yetkiniz bulunmalı.
3. **Run workflow** seçin; kurulu sunucu ile aynı kod sürümünü seçin.
4. `school_origin` alanına kullanıcıların eriştiği HTTPS adresini girin (ör. `https://satranckasifi.com`). Port varsa HTTPS kök adresinin parçası olmalıdır; sayfa yolları veya kullanıcı/parola eklemeyin.
5. Geçerli genel HTTPS sertifikası kullanılan üretim sitesinde `lan_ca_base64` alanını boş bırakın.
6. Derleme ve testler tamamlanınca ilgili çalışmanın **Summary** sayfasındaki **Artifacts** bölümünden `satranc-kasifi-native-test-apk` ZIP dosyasını indirin.
7. ZIP'i açıp APK'yı güvenilir test telefonuna veya tablete yükleyin. Native uygulama en az Android 7.0 (API 24) gerektirir; gerçek cihaz uyumluluğunu kontrol edin.

Otomatik push çalışması derleme kontrolüdür; indirme artifact'i manuel `workflow_dispatch` çalışmasında yüklenir. Mevcut native workflow debug test APK üretir, Play Store'a hazır imzalı native sürüm değildir. Önceki APK farklı geliştirici anahtarıyla imzalanmışsa Android güncellemeyi reddedebilir. Veri kaybına yol açabileceğinden uygulamayı kaldırmadan önce kullanıcı bilgilerini ve senkronizasyonu kontrol edin; kalıcı dağıtım için aynı güvenli imzalama anahtarını kullanan native release süreci gerekir. Depodaki farklı mobil wrapper release workflow'u native APK ile karıştırılmamalıdır.

Yeni alan adı veya sunucu kökü değişirse APK'yı yeni `school_origin` ile derleyin. Yalnız sunucu Docker izinleri gibi Android kodunu/uyumluluğunu değiştirmeyen düzeltmelerde yeniden APK üretmek gerekmez.

## 8. Kabul testleri ve P2P

Gerçek öğrenci verisi kullanmadan, ayrı test hesapları ve mümkünse iki farklı cihaz/ağ ile:

- [ ] Web, dış ağdan HTTPS ile açılıyor.
- [ ] Yönetici giriş yapıyor; öğrenci rolü yönetim sayfalarına erişemiyor.
- [ ] CAPTCHA, e-posta doğrulaması, oturum açma/çıkış çalışıyor.
- [ ] Ders ilerlemesi, bulmaca ve bilgisayara karşı maç çalışıyor.
- [ ] İki karşılıklı arkadaş hesabıyla online maç, hamle ve metin mesajları çalışıyor.
- [ ] Web ↔ Android ve Android ↔ Android sesli/görüntülü aramalar her iki arama yönünde çalışıyor.
- [ ] P2P izinleri açık uygun maçta ekranda doğrudan bağlantı/P2P görülüyor; P2P mümkün değilse TURN devreye giriyor.
- [ ] Geçici ağ kesintisi ve Wi-Fi/mobil veri geçişinden sonra aynı kabul edilmiş görüşme yeniden bağlanıyor.
- [ ] Bir taraf görüşmeyi bitirince yeniden başlamıyor; mikrofon/kamera izinsiz açılmıyor.
- [ ] Android ana ekrana döndüğünde izin verilen arka plan bildirimleri çalışıyor; tekrar açıldığında oturum hatırlanıyor.
- [ ] Veli, öğretmen ve okul tarafından kapatılan iletişim ve doğrudan bağlantı izinleri uygulanıyor.
- [ ] Test yedeği alınıyor; ayrı test ortamında geri yükleme doğrulanıyor.

Yeni bağlantı stratejisinde uygun ve uyumlu iki istemci önce STUN ile doğrudan bağlantıyı dener. Gerekirse TURN yedek kanal kullanılır. Doğrudan yol koparsa tekrar doğrudan bağlantı denenir. Uygun bağlantının P2P olacağı garanti değildir; NAT, güvenlik duvarı, ağ ve kullanıcı izinleri sonucu belirler. Çalışan TURN görüşmesini sırf yol değiştirmek için kesmez. Android'in zorla durdurma, süreç sonlandırma ve arka plan kamera/mikrofon sınırlamaları geçerlidir.

`doctor` sonucu TLS ve port kontrolüdür. Gerçek P2P/relay doğrulamasında uygulamadaki bağlantı türüne, iki yönlü ses/video aktarımına ve görüşme sırasında gözlenen bağlantı davranışına bakın. Sorun olursa `sudo docker logs --tail 100 satranc-kasifi-pro-turn-1` ve `sudo docker logs --tail 100 satranc-kasifi-pro-stun-1` ile tanı koyun (logları paylaşmadan önce kişisel bilgileri maskeleyin).

## 9. Mevcut sistemi devralma

**Yeni boş sunucu akışından farklıdır.** Özel IP, alan adı, sertifika ve TURN/STUN yapılandırması olan mevcut uygulamada `install.sh` çalıştırmayın.

Yönetici kurulmamışsa, çalışan Compose projesine ait gerçekten kullanılan ortam dosyalarını doğru sırayla belirtin. Aşağıdaki komut, daha önce ayrı TURN ortam dosyası kullanan bir kurulum içindir:

```bash
cd /opt/satranc-kasifi-pro
sudo bash kasif adopt --env-file .env --env-file /etc/satranc-kasifi-turn/turn.env
sudo bash kasif doctor
```

Dosya/klasörler farklıysa kendi yollarınızı kullanın. Bu işlem mevcut konteyner yapılandırmasını kontrol eder; parolaları ekrana yazdırmaz. Var olan özel Compose ve sertifika zamanlayıcıları korunur. Zaten yönetilen sistemde `adopt` gerekmez. Bundan sonraki işlemlerde aynı depo dizininden Manager komutlarını kullanın.

## 10. Yedekleme, geri yükleme ve taşıma

### 10.1. Günlük operasyon

```bash
cd /opt/satranc-kasifi-pro
sudo bash kasif backup
sudo bash kasif status
sudo systemctl list-timers 'kasif-manager-*'
df -h
```

Otomatik zamanlama kurulumda atlandıysa ve güvenli root sahipliğindeki dizin koşulları sağlanıyorsa `sudo bash kasif schedule` çalıştırılabilir. Yönetilen sertifika yenilemesi için `sudo bash kasif cert-sync` kullanılır; devralınan sistemin mevcut yenileme mekanizmasını değiştirmez.

Yedeğin içinde PostgreSQL custom dump, bütünlük özeti, kullanılan commit ve özel ortam/Compose kopyaları bulunur. Bunların içinde çocuk verileri ve gizli bilgiler olabilir. Git'e yüklemeyin, dışarıya açık paylaşmayın. Şifreli ayrı bir depoda saklayın; periyodik geri yükleme testi yapın. Yerel yedekler otomatik silinmez, disk alanını takip edin.

### 10.2. Başka bir sunucuya taşınma

1. Kaynak sistemde yazmaları kontrollü olarak durdurun; yalnız app'i, mevcut Compose proje ve katmanları korunarak durdurun (db/redis açık kalsın). Kesinti planlayın.
2. `sudo bash kasif migrate` ile yedeği alın. Çıktıdaki yedek dizinini güvenli kanal üzerinden yeni sunucuya taşıyın.
3. Hedefte **yedek manifest'indeki aynı Git commit** ile yeni kurulum gerçekleştirin. Yeni IP ve ilgili hedef alan adını kullanın. Aynı alan adını taşıyorsanız DNS/sertifika geçişini ve kesintiyi planlayın; doğrulama ve geri dönüş için kaynak sunucuyu koruyun.
4. Eski özel ortamdan `LICENSE_KEY`, `AUTH_SECURITY_SECRET`, `PRO_ADMIN_ACCOUNT_ID` ve gerekli SMTP bilgilerini güvenli biçimde hedefte uygulayın. Yeni DB/Redis parolaları, IP, ORIGIN, sertifika yollarını eski değerlerle ezmeyin. Ortam dosyalarının tamamını kopyalamayın.
5. Hedefte mevcut verileri etkileyeceğini bilerek yedek geri yükleme komutunu kullanın:

```bash
sudo bash kasif restore /GUVENLI_YOL/YEDEK_KLASORU --yes
sudo bash kasif doctor
```

Komut önce geçici bir veritabanına aktarır; eski hedef veritabanını sorgusuz silmez. Yine de aktif veriler değişir. Sertifikalar, harici depolama ve SFU gibi ayrı servisler yedek kapsamında olmayabilir. Tüm kabul testleri bitene kadar eski sunucuyu silmeyin. Ayrıntı için [Deployment Manager rehberi](DEPLOYMENT_MANAGER.md) ve [pilot kabul notları](PILOT-AND-RELEASE.md).

## 11. Güncelleme ve sorun giderme

### 11.1. Normal güncelleme

```bash
cd /opt/satranc-kasifi-pro
sudo bash kasif update
sudo bash kasif doctor
```

Manager önce DB ve ortam yedeği alır, sonra `git pull --ff-only`, app rebuild ve HTTPS kontrolü yapar. Yerel takipli değişiklik varsa durur. Altyapı Compose katmanları değişen sürümlerde sürüm notlarını ayrıca okuyun. Sadece Android güncellemesi veya bu Markdown rehberinin değişmesi üretimde uygulama rebuild gerektirmez.

### 11.2. Sık karşılaşılan sorunlar

| Belirti | İlk kontrol |
| --- | --- |
| Docker bulunamadı | `sudo docker version`, `sudo docker compose version`, `sudo systemctl status docker` |
| GitHub repository not found | Repo adresi, yetkili hesap/deploy key, root kullanıcısının erişimi |
| DNS yanlış / HTTPS erişilemiyor | Her iki A kaydı, ana makine IPv4, 80/443 kuralları, proxy logları |
| App unhealthy / restarting | `sudo docker logs --tail 100 satranc-kasifi-pro-app-1` |
| `EACCES ... /srv/kasif/platform/server.mjs` | Güncel Dockerfile'ı çekip `kasif update` ile tekrar derleyin. Image içinde root:node ve okunabilir grup izinleri sağlanıyor; host `.env` izinlerini gevşetmeyin. |
| TURN sertifika hostname uyuşmazlığı | `CHAT_TURN_URLS` alan adı ile canlı 5349/TCP sertifikasının adı uyumlu olmalı; `kasif doctor` ve mevcut yenileme sürecini kontrol edin. |
| TURN medya adresi alınamadı | İzinler, yeni istemci APK'sı, DNS, 3478/UDP, 5349/TCP, relay UDP ve iki ağ testi |
| SMTP e-postası ulaşmıyor | SMTPS 465 giden erişimi ve sertifikayı kontrol edin; sağlayıcı kimlik bilgisi, gönderici, spam ve DNS kayıtları |
| Android artifact yok | Manuel Run workflow ve doğru `school_origin` değerini kontrol edin, push derlemesinde artifact yoktur. |
| Uygulama arka planda kapanıyor | Android bildirim, pil ve arka plan izinlerini kontrol edin. Zorla durdurma işletim sisteminin sınırlamasıdır. |

Log ve TLS tanılama komutları (örnek adları değiştirin):

```bash
sudo bash kasif logs
sudo docker logs --tail 100 satranc-kasifi-pro-app-1
sudo docker logs --tail 100 satranc-kasifi-pro-proxy-1
sudo docker logs --tail 100 satranc-kasifi-pro-turn-1
openssl s_client -connect turn.satranc.example.org:5349 -servername turn.satranc.example.org -verify_hostname turn.satranc.example.org -verify_return_error -brief </dev/null
```

Logları paylaşmadan önce kullanıcı kimliklerini, IP'leri, erişim anahtarlarını ve parolaları maskeleyin. `docker inspect` veya `docker compose config` çıktısının tamamı sır içerebilir; genel kanallara göndermeyin.

Başarısız güncellemede Manager önceki commit ve yedek yolunu bildirir; şema değişmiş olabileceğinden otomatik rollback gerçekleştirmez. Önce logları okuyun. `rollback YEDEK_DIZINI --yes` seçili eski veriyi aktif hale getirir ve sonraki kayıtları aktif sistemden çıkarır; gelişi güzel çalıştırmayın. Detaylı ve ayrı onaylı geri alma akışı için [Deployment Manager rehberini](DEPLOYMENT_MANAGER.md) kullanın.

## 12. Kısa yönetim komutları

Tüm komutlar `/opt/satranc-kasifi-pro` dizininden, sudo ile çalıştırılır:

| Komut | Sonuç |
| --- | --- |
| `sudo bash kasif doctor` | Sağlık, HTTPS, TURN TLS |
| `sudo bash kasif status` | Servis durumu |
| `sudo bash kasif logs` | Son loglar |
| `sudo bash kasif start` | Aynı ortamla başlat/yapılandır |
| `sudo bash kasif stop` | Volume silmeden durdur |
| `sudo bash kasif restart` | Mevcut konteynerleri yeniden başlat |
| `sudo bash kasif update` | Yedek + güncelleme + app derleme |
| `sudo bash kasif backup` | Özel DB/ortam yedeği |
| `sudo bash kasif cert-sync` | Yönetilen TURN sertifikasını eşitle |
| `sudo bash kasif firewall` | Port listesi (değişiklik yok) |
| `sudo bash kasif schedule` | Uygun sunucuda zamanlayıcılar |

`firewall --apply` sadece yeni yönetilen kurulumda ve **zaten etkin** UFW üzerinde kural ekler. Sağlayıcı güvenlik duvarını değiştirmez ve UFW'yi otomatik etkinleştirmez.

## 13. Üretim sorumlulukları

Bir okul veya gerçek çocuk kullanıcılarla çalışmadan önce kapsamlı güvenlik incelemesi, veri minimizasyonu, yetkili iletişim ayarları, doğrulanmış yedek geri yükleme, farklı ağ/cihaz medya testleri ve gerçekçi yük testleri gerekir. Pilot donanım önerisi veya `doctor` başarısı ticari kapasite garantisi değildir. TURN trafiği, disk, CPU/RAM ve hata sıklığını izleyin; güncellemeleri bakım penceresinde uygulayın. Kullanıcı verileri ve yedekler için gerekli saklama/erişim kurallarını kurumunuzca belirleyin.

**Ek belgeler:** [README](../README.md) · [Deployment Manager teknik rehberi](DEPLOYMENT_MANAGER.md) · [Pilot ve yayına alma](PILOT-AND-RELEASE.md) · [Docker Engine](https://docs.docker.com/engine/install/ubuntu/) · [Docker Compose](https://docs.docker.com/compose/install/linux/).
