# Satranç Kaşifi Pro Deployment Manager 1.0

Linux sunucuda Compose yönetimi. Uygulama kodu ve Android istemcisi değişmez.

## Mevcut kurulum (önerilen ilk kullanım)

Çalışan kurulumda **install çalıştırmayın**. Konsolda doğru repo dizininde:

```bash
cd /opt/satranc-kasifi-pro
sudo bash kasif adopt --env-file .env --env-file /etc/satranc-kasifi-turn/turn.env
sudo bash kasif doctor
```

`adopt` çalışan uygulama konteynerinin Compose dosyalarını ve proje adını okur. Bunları verdiğiniz ortam dosyalarıyla karşılaştırır. Uyuşmazlık varsa hiçbir konteyneri değiştirmez; eksik `STUN_PUBLIC_IP` gibi değerleri önce mevcut özel ortam dosyasında düzeltin. Docker yapılandırmasında dinamik değerler kullanılıyorsa bunlar ortam dosyalarında kalıcı olmalıdır. Özel Caddyfile, TURN ve STUN katmanlarını silmez. Var olan sertifika yenileme servisini korur; yeni bir tanesini üstüne kurmaz.

## Yeni Ubuntu/Debian sunucu

Ön koşullar: güvenilir Docker Engine 28+, Compose eklentisi, Python 3.11+, Git, OpenSSL, iproute2. Sunucuya atanmış genel IPv4, yönetilen DNS ve internet bağlantısı gereklidir. NAT, harici reverse proxy ve IPv6-only sunucular bu ilk sürümde otomatik kurulmaz. Repo root kontrolünde, `/opt/satranc-kasifi-pro` gibi boşluksuz güvenli bir yola alınmalı; root zamanlayıcıları için root sahipliği ve yazma güvenliği şarttır. Kaynak kodu ve bağımlılıkları çalıştırmadan önce güvenilirliğini kontrol edin.

1. Site alan adının ve ayrı `turn.` alt alan adının DNS A kayıtlarını sunucunun IPv4 adresine yönlendirin. Varsa yanlış AAAA kayıtlarını düzeltin. DNS yayılımını bekleyin.
2. 80/TCP, 443/TCP (HTTP/3 için UDP 443), 3478/UDP (STUN), 5349/TCP (TURN TLS), 49160–49259/UDP (relay) portlarını sağlayıcı güvenlik duvarında kontrol edin. SSH erişimini koruyun. Veritabanı ve Redis'i internete açmayın.
3. `sudo bash install.sh` çalıştırıp alan adı ve IP girin. Alternatif:

```bash
sudo bash install.sh --domain satranc.example.org --turn turn.satranc.example.org --ip SUNUCU_GENEL_IPV4
```

İlk çalıştırmada güvenli rastgele anahtarlar, Caddy yapılandırması, Postgres, Redis, uygulama, STUN ve TURN oluşturulur. Caddy'den RSA TURN sertifikası alınır, TLS alan adı/anahtar kontrol edilir ve Coturn'e aktarılır. Systemd varsa güvenli dizin koşullarında günlük yedek ve saatlik sertifika kontrolü zamanlanır (`--no-schedule` ile ertelenebilir). İlk kurulum başarısız olursa `sudo bash kasif start` ile aynı ayarları kullanarak tekrar deneyin; mevcut `.env` dosyası veya Docker volume varken sıfırdan install tekrar çalışmaz. DNS/HTTPS ve gerçek dış ağ testi önemlidir.

Docker ve işletim sistemi paketleri önceden hazırlanmalıdır; yükleyici otomatik olarak depo eklemez veya uzaktan paket kurulum betiği çalıştırmaz. UFW'yi otomatik etkinleştirmez (SSH kesintisini önlemek için). `sudo bash kasif firewall` gerekli portları gösterir; `--apply` yalnız yeni yönetilen kurulumda, zaten etkin UFW'ye izin ekler. Docker ve sağlayıcı güvenlik kuralları ayrıca denetlenmelidir.

## Yönetim komutları

| Komut (`sudo bash kasif ...`) | İşlev |
|---|---|
| `status` / `doctor` / `logs` | Compose durumu, HTTPS ve TURN TLS, son loglar |
| `start` / `stop` / `restart` | Servis yönetimi; volume silinmez |
| `update` | Önce yedek, ardından `git pull --ff-only`, yalnız app derleme/yenileme ve HTTPS kontrolü |
| `backup` | PostgreSQL custom dump, SHA-256, özel ortam/Compose dosya kopyaları |
| `migrate` | Taşıma için aynı özel yedek paketi |
| `restore YEDEK_DIZINI --yes` | Aynı commit üzerinde, yeni staging veritabanına içe aktar ve kontrollü ad değişimi |
| `rollback YEDEK_DIZINI --yes` | Önceki yönetici destekli commit ve seçili yedeğe geri dön (sonraki verileri aktif sistemden çıkarır) |
| `cert-sync` | Yeni yönetilen kurulumda Caddy sertifikasını yenile; değişmediyse TURN yeniden başlamaz |
| `schedule` | Günlük yedek, yönetilen TURN için saatlik sertifika zamanlayıcısı |
| `admin KULLANICI_ADI` | Özel terminalde yönetici hesabı aç |
| `firewall [--apply]` | Gerekli portları göster / desteklenen yönetilen kurulumda etkin UFW'ye ekle |

`admin` çıktısındaki parola ve kurtarma kodunu özel olarak saklayın. `PRO_ADMIN_ACCOUNT_ID` değerini `.env` dosyanızda ayarladıktan sonra app konteynerini yeniden oluşturun (`update` yerine, kaynak kodunu değiştirmeden mevcut Compose parametreleriyle `up -d --no-deps app`). SMTP için mevcut `AUTH_SMTP_*` değişkenlerini kendi sağlayıcınızla doldurun; doğrulama e-postası gerçek SMTP erişimi olmadan çalışmaz.

## Yedek ve taşıma

`/var/backups/satranc-kasifi-pro/` altındaki her klasör özel mod 0700; iç dosyalar 0600'dür. Veritabanı çocuklara ait kişisel veriler; ortam kopyaları ise parola, anahtar ve SMTP bilgisi içerebilir. **Git'e yüklemeyin.** Şifreli, erişim kontrollü, ayrı depolama kullanın. Yedekler otomatik silinmez; disk alanını izleyin. SHA-256 aktarım hatalarını yakalar, imza veya şifreleme değildir. Caddy sertifika volume'ları, dış medya/SFU servisleri ve ayrı yüklenen özel dosyalar yedek kapsamı dışındadır. Alan adı ve TLS sertifikaları yeni sunucuda yeniden üretilir; özel yapılandırma referansları manuel kontrol edilir.

Taşımada kaynak tarafta yazmaları durdurun (örneğin mevcut app'i `docker compose ... stop app` ile kapatın, db açık kalsın), `kasif migrate` alın. Klasörü güvenli kanal ile aktarın. Hedefi **aynı git commit** ile kurun, gerekli özel uygulama anahtarlarını (özellikle `LICENSE_KEY`, `AUTH_SECURITY_SECRET`, `PRO_ADMIN_ACCOUNT_ID` ve gerekiyorsa SMTP) eski ortam kopyasından hedef `.env` dosyasına yalnız ilgili değerler olarak aktarın; yeni sunucunun DB/Redis parolalarını, ORIGIN ve IP değerlerini ezmeyin. Ardından `restore` uygulayın. Yükleme önce ayrı bir veritabanına yapılır; eski veritabanı `kasif_before_*` olarak saklanır. Bu DB'ler disk kullanır; ancak doğrulanan harici yedek ve yönetici onayı sonrası manuel temizlenmelidir. DNS geçişi, yeni ortam, kullanıcı/öğretmen/admin girişi, eğitim, maç ve gerçek ses/video testi tamamlanmadan eski sunucuyu silmeyin.

Geri alma işleminde de aktif veritabanının ayrı bir yedeği alınır; eski sürümün kaynakları bulunmalı ve Deployment Manager içermelidir. Başarılı rollback sonrası Git detached HEAD durumundadır; yeni güncelleme için uygun dalı seçin. Şema uyumluluğu garanti edilmediği için başarısız güncellemede otomatik rollback yapılmaz. Güncelleme yalnız kaynak kodu ve app içindir; altyapı yapılandırması değişen sürümlerde özel kurulum notlarını inceleyin.

## Yerel test

```bash
python3 deploy/test-kasif-manager.py
sh -n install.sh kasif
```

Bunlar otomatik birim testleridir. Gerçek Docker, ACME, UFW, farklı ağ medya ve staging/restore kabul testleri ayrıdır. İlk sürümün canlı sunucuda kullanımından önce test VPS önerilir.
