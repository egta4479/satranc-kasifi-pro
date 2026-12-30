#!/usr/bin/env python3
"""Linux deployment manager. No third-party Python dependencies."""
import argparse
import datetime as dt
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
STATE = Path('/etc/satranc-kasifi-deploy')
BACKUPS = Path('/var/backups/satranc-kasifi-pro')
PROJECT = 'satranc-kasifi-pro'


def run(*args, capture=False, **kw):
    return subprocess.run([str(x) for x in args], cwd=ROOT, check=True,
                          stdout=subprocess.PIPE if capture else kw.pop('stdout', None), **kw).stdout


def private_dir(path):
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    if path.is_symlink() or path.stat().st_uid != os.geteuid():
        raise RuntimeError(f'Güvenli olmayan klasör: {path}')
    path.chmod(0o700)


def private_write(path, data, replace=False):
    if not replace:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f:
            f.write(data)
        return
    fd, name = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, 'w') as f:
            f.write(data)
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def domain(value):
    value = value.lower().rstrip('.')
    if len(value) > 253 or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}', value):
        raise ValueError('Geçerli DNS adı gerekli.')
    return value


def public_ip(value):
    ip = ipaddress.IPv4Address(value)
    if not ip.is_global or ip.is_multicast:
        raise ValueError('Genel IPv4 adresi gerekli.')
    return str(ip)


def host_preflight(site, turn, ip):
    addresses = json.loads(run('ip', '-j', '-4', 'addr', capture=True))
    if not any(a['local'] == ip for i in addresses for a in i.get('addr_info', [])):
        raise RuntimeError('Genel IPv4 doğrudan sunucuya atanmalı (NAT kurulumu desteklenmiyor).')
    for name in (site, turn):
        results = {x[4][0] for x in socket.getaddrinfo(name, None, socket.AF_INET)}
        if results != {ip}:
            raise RuntimeError(f'{name} DNS A kaydı yalnız {ip} adresine işaret etmeli.')


def compose_args(state):
    args = ['docker', 'compose', '-p', state['project'], '--project-directory', str(ROOT)]
    for path in state['env']:
        args += ['--env-file', path]
    for path in state['files']:
        args += ['-f', path]
    return args


def compose(state, *args, **kw):
    # Host environment must not unexpectedly override persisted credentials/addresses.
    env = {k: v for k, v in os.environ.items() if k in {'PATH','HOME','USER','LOGNAME','LANG','LC_ALL','TERM','XDG_RUNTIME_DIR'}}
    return run(*compose_args(state), *args, env=env, **kw)


def state_file():
    return STATE / 'state.json'


def save_state(s):
    private_write(state_file(), json.dumps(s, indent=2), replace=True)


def load_state():
    s = json.loads(state_file().read_text())
    if s['root'] != str(ROOT):
        raise RuntimeError('Kurulum dizini değişmiş. Önce yapılandırmayı kontrol edin.')
    return s


def ready(site, attempts=30):
    for _ in range(attempts):
        try:
            with urllib.request.urlopen('https://' + site + '/health/ready', timeout=5) as r:
                if json.load(r).get('status') == 'ready':
                    return
        except (OSError, ValueError):
            pass
        time.sleep(2)
    raise RuntimeError('HTTPS sağlık kontrolü başarısız.')


def config(s):
    compose(s, 'config', '--quiet')


def running_project():
    return bool(run('docker', 'ps', '-aq', '--filter', f'label=com.docker.compose.project={PROJECT}', capture=True).strip() or run('docker','volume','ls','-q','--filter',f'label=com.docker.compose.project={PROJECT}',capture=True).strip())


def install(a):
    if state_file().exists():
        raise RuntimeError('Yönetilen kurulum zaten var. start veya doctor kullanın.')
    if running_project() or (ROOT / '.env').exists() or (ROOT / '.env.turn').exists():
        raise RuntimeError('Mevcut kurulum algılandı. install yerine adopt kullanın.')
    engine=run('docker','version','--format','{{.Server.Version}}',capture=True).decode().strip()
    if int(engine.split('.')[0])<28:
        raise RuntimeError('Docker Engine 28 veya üstü gerekli.')
    site = domain(a.domain or input('Web alan adı: ').strip())
    turn = domain(a.turn or 'turn.' + site)
    if site == turn:
        raise ValueError('TURN alan adı ayrı olmalı.')
    ip = public_ip(a.ip or input('Sunucunun genel IPv4 adresi: ').strip())
    host_preflight(site, turn, ip)
    certs = STATE / 'turn-certs'
    private_dir(certs)
    env = ROOT / '.env'
    turnenv = ROOT / '.env.turn'
    proxy = STATE / 'Caddyfile'
    overlay = STATE / 'compose.manager.yaml'
    private_write(env, f'ORIGIN=https://{site}\nDB_PASSWORD={secrets.token_hex(36)}\nREDIS_PASSWORD={secrets.token_hex(36)}\nLICENSE_KEY={secrets.token_hex(36)}\nAUTH_SECURITY_SECRET={secrets.token_hex(32)}\nAUTH_TRUST_PROXY=1\nSTUN_PUBLIC_IP={ip}\nREQUIRE_LICENSE=0\n')
    private_write(turnenv, f'TURN_HOST={turn}\nTURN_PUBLIC_IP={ip}\nTURN_CERT_DIR={certs}\nCHAT_TURN_SECRET={secrets.token_hex(36)}\n')
    private_write(proxy, f'{site} {{\n    reverse_proxy app:8787\n}}\n{turn} {{\n    tls {{\n        ca https://acme-v02.api.letsencrypt.org/directory\n        key_type rsa2048\n    }}\n    respond "TURN TLS" 200\n}}\n')
    private_write(overlay, f'services:\n  proxy:\n    volumes:\n      - {proxy}:/etc/caddy/Caddyfile:ro\n')
    s = dict(root=str(ROOT), project=PROJECT, site=site, turn=turn, ip=ip,
             env=[str(env), str(turnenv)], files=[str(ROOT / f) for f in ('compose.yaml','compose.proxy.yaml','compose.turn.yaml','compose.stun.yaml')] + [str(overlay)], managed_cert=True)
    save_state(s)
    config(s)
    print('Uygulama ve HTTPS hazırlanıyor...', flush=True)
    start(s)
    if not a.no_schedule and Path('/run/systemd/system').exists():
        schedule(s)
    print('Kurulum tamamlandı. Yönetici için: sudo ./kasif admin KULLANICI_ADI')


def adopt(a):
    if state_file().exists():
        raise RuntimeError('Yönetilen kurulum zaten var.')
    info = json.loads(run('docker','inspect',PROJECT+'-app-1',capture=True))[0]
    labels = info['Config']['Labels']
    if labels.get('com.docker.compose.project') != PROJECT or Path(labels['com.docker.compose.project.working_dir']).resolve() != ROOT:
        raise RuntimeError('Çalışan proje bu depo ile eşleşmiyor.')
    files = labels['com.docker.compose.project.config_files'].split(',')
    env = a.env_file or labels.get('com.docker.compose.project.environment_file','').split(',')
    env = [str(Path(p).resolve()) for p in env if p]
    if not env:
        raise RuntimeError('Ortam dosyalarını --env-file ile sıralı olarak belirtin (.env ilk).')
    if any(not Path(p).is_file() for p in files+env):
        raise RuntimeError('Compose veya ortam dosyası eksik.')
    effective = dict(x.split('=',1) for x in info['Config']['Env'] if '=' in x)
    site = domain(effective['ORIGIN'].removeprefix('https://'))
    s = dict(root=str(ROOT), project=PROJECT, site=site, env=env, files=files, managed_cert=False)
    config(s)
    # Check effective config without printing any credentials.
    rendered = json.loads(compose(s, 'config', '--format', 'json', capture=True))
    want = rendered['services']['app']['environment']
    for k in ('ORIGIN','DATABASE_URL','REDIS_URL','LICENSE_KEY','CHAT_TURN_SECRET','CHAT_TURN_URLS','CHAT_STUN_URLS','PRO_ADMIN_ACCOUNT_ID','AUTH_SECURITY_SECRET','AUTH_SMTP_HOST','AUTH_SMTP_USER','AUTH_SMTP_PASSWORD','AUTH_SMTP_FROM','AUTH_TRUST_PROXY','REQUIRE_LICENSE','COMMUNICATION_PAUSED'):
        if (want.get(k) or '') != (effective.get(k) or ''):
            raise RuntimeError(f'{k} çalışan konteyner ile uyuşmuyor. Ortam/Compose dosyanızı düzeltin; devralma yapılmadı.')
    save_state(s)
    print('Mevcut sistem değişiklik yapılmadan devralındı. Önceki sertifika yenileme düzeni korunur.')


def sync_cert(s, restart=True):
    if not s.get('managed_cert'):
        print('Devralınan sistem: mevcut sertifika yenileme yöntemi korunuyor.')
        return
    turn = s['turn']
    proxy = compose(s,'ps','-q','proxy',capture=True).decode().strip()
    if not proxy:
        raise RuntimeError('Caddy çalışmıyor.')
    src = f'/data/caddy/certificates/acme-v02.api.letsencrypt.org-directory/{turn}/{turn}'
    dest = STATE / 'turn-certs'
    with tempfile.TemporaryDirectory(dir=STATE) as t:
        crt, key = Path(t)/'fullchain.pem', Path(t)/'privkey.pem'
        for suffix, target in (('.crt',crt),('.key',key)):
            for attempt in range(30):
                try:
                    run('docker','cp',proxy+':'+src+suffix,target,stderr=subprocess.DEVNULL)
                    break
                except subprocess.CalledProcessError:
                    if attempt == 29:
                        raise RuntimeError('TURN sertifikası Caddy tarafından üretilemedi.')
                    time.sleep(2)
        run('openssl','x509','-in',crt,'-noout','-checkhost',turn,'-checkend','3600')
        # checkhost output alone isn't a reliable exit code on all OpenSSL versions.
        import ssl
        # Verify live HTTPS certificate and hostname before distributing the cert.
        with socket.create_connection((turn,443),timeout=10) as raw:
            with ssl.create_default_context().wrap_socket(raw,server_hostname=turn) as tls:
                if tls.getpeercert(binary_form=True) != run('openssl','x509','-in',crt,'-outform','DER',capture=True):
                    raise RuntimeError('Caddy canlı sertifikası ile kopyalanan sertifika farklı.')
        pub1 = run('openssl','x509','-in',crt,'-pubkey','-noout',capture=True)
        pub2 = run('openssl','pkey','-in',key,'-pubout',capture=True)
        if pub1 != pub2:
            raise RuntimeError('TURN sertifika ve anahtar uyuşmuyor.')
        if all((dest/p.name).exists() and (dest/p.name).read_bytes()==p.read_bytes() for p in (crt,key)):
            return
        identity = run('docker','run','--rm','--entrypoint','sh','coturn/coturn:4.19.2-r0','-c','for u in turnserver coturn; do if id "$u" >/dev/null 2>&1; then echo "$(id -u "$u"):$(id -g "$u")"; exit; fi; done; echo "$(id -u):$(id -g)"',capture=True).decode().strip()
        uid,gid = map(int,identity.split(':'))
        for p in (crt,key):
            target = dest/p.name
            os.chmod(p,0o600)
            os.chown(p,uid,gid)
            os.replace(p,target)
        os.chown(dest,uid,gid)
        if restart and compose(s,'ps','-q','turn',capture=True).strip():
            compose(s,'restart','turn')


def start(s):
    config(s)
    if s.get('managed_cert'):
        compose(s,'up','-d','--build','--wait','--wait-timeout','180','db','redis','app','proxy')
        sync_cert(s)
    compose(s,'up','-d','--wait','--wait-timeout','180')
    ready(s['site'])


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def backup(s):
    private_dir(BACKUPS)
    folder = Path(tempfile.mkdtemp(prefix=dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ-'),dir=BACKUPS))
    try:
        dump = folder/'database.dump'
        with dump.open('xb') as f:
            compose(s,'exec','-T','db','pg_dump','-U','kasif','-d','kasif','-Fc','--no-owner','--no-acl',stdout=f)
        # A valid archive list is required before publishing the backup.
        with dump.open('rb') as f:
            compose(s,'exec','-T','db','pg_restore','--list',stdin=f,capture=True)
        for i,p in enumerate(s['env']):
            shutil.copyfile(p,folder/f'env-{i}.private')
        for i,p in enumerate(s['files']):
            shutil.copyfile(p,folder/f'compose-{i}.private')
        sha = {p.name:digest(p) for p in folder.iterdir() if p.is_file()}
        private_write(folder/'manifest.json',json.dumps({'version':1,'site':s['site'],'commit':run('git','rev-parse','HEAD',capture=True).decode().strip(),'sha256':sha},indent=2))
        for p in folder.iterdir():
            p.chmod(0o600)
    except Exception:
        shutil.rmtree(folder)
        raise
    print('Özel yedek:',folder)
    return folder


def validated_backup(folder):
    folder = Path(folder).resolve()
    manifest = json.loads((folder/'manifest.json').read_text())
    dump = folder/'database.dump'
    if manifest.get('version') != 1 or digest(dump) != manifest['sha256']['database.dump']:
        raise RuntimeError('Yedek bütünlüğü doğrulanamadı.')
    if not re.fullmatch(r'[0-9a-f]{40,64}',manifest.get('commit','')):
        raise RuntimeError('Yedek commit bilgisi geçersiz.')
    return dump,manifest


def psql(s, sql):
    compose(s,'exec','-T','db','psql','-X','-v','ON_ERROR_STOP=1','-U','kasif','-d','postgres','-c',sql)


def replace_database(s, dump):
    # Import into a new database first. Never drop or overwrite the live database.
    suffix=secrets.token_hex(6)
    staging='kasif_restore_'+suffix
    preserved='kasif_before_'+suffix
    psql(s,'CREATE DATABASE '+staging)
    try:
        with dump.open('rb') as f:
            compose(s,'exec','-T','db','pg_restore','-U','kasif','-d',staging,'--single-transaction','--exit-on-error','--no-owner','--no-acl',stdin=f)
    except Exception:
        print('İçe aktarma başarısız. Canlı veritabanı değişmedi; inceleme için '+staging+' korundu.',file=sys.stderr)
        raise
    psql(s,'ALTER DATABASE kasif RENAME TO '+preserved)
    try:
        psql(s,'ALTER DATABASE '+staging+' RENAME TO kasif')
    except Exception:
        psql(s,'ALTER DATABASE '+preserved+' RENAME TO kasif')
        raise
    print('Önceki veritabanı korundu:',preserved)


def restore(s, folder, confirmed):
    if not confirmed:
        raise RuntimeError('Geri yükleme mevcut verileri değiştirebilir. --yes ile açıkça onaylayın.')
    dump,manifest=validated_backup(folder)
    if manifest['commit'] != run('git','rev-parse','HEAD',capture=True).decode().strip():
        raise RuntimeError('Yedek ve hedef kaynak kod sürümü farklı. Aynı commit ile geri yükleyin.')
    compose(s,'stop','app')
    try:
        backup(s)
        replace_database(s,dump)
    finally:
        compose(s,'up','-d','--no-deps','app')
    ready(s['site'])
    print('Veritabanı aktarıldı. Hedef .env, yönetici ID ve e-posta ayarlarını doğrulayın.')


def rollback(s, folder, confirmed):
    if not confirmed:
        raise RuntimeError('Geri alma seçilen yedekten sonraki verileri değiştirecek. --yes gerekli.')
    dump,manifest=validated_backup(folder)
    if run('git','status','--porcelain','--untracked-files=no',capture=True).strip():
        raise RuntimeError('Takip edilen kaynaklarda yerel değişiklik var.')
    revision=manifest['commit']
    # The target revision must retain the deployment manager and must exist locally.
    run('git','cat-file','-e',revision+':deploy/kasif-manager.py')
    current=run('git','rev-parse','HEAD',capture=True).decode().strip()
    safety=backup(s)
    compose(s,'stop','app')
    try:
        run('git','switch','--detach',revision)
        config(s)
        compose(s,'build','app')
        replace_database(s,dump)
        compose(s,'up','-d','--no-deps','app')
        ready(s['site'])
    except Exception:
        print(f'Geri alma tamamlanmadı. Önceki commit: {current}; güvenlik yedeği: {safety}. Uygulama durumunu kontrol edin.',file=sys.stderr)
        raise
    print('Geri alma tamamlandı. Kod seçilen commit üzerinde (detached HEAD); yeni güncellemeden önce doğru dalı seçin.')


def firewall(s, apply):
    ports=['80/tcp','443/tcp','443/udp','3478/udp','5349/tcp','49160:49259/udp']
    if not apply:
        print('Üretim host ağı için gereken portlar: '+', '.join(ports))
        print('SSH ve sağlayıcı güvenlik duvarını ayrıca doğrulayın. --apply sadece etkin UFW üzerinde kural ekler.')
        return
    if not s.get('managed_cert'):
        raise RuntimeError('Devralınan özel medya yapılandırmasına otomatik güvenlik duvarı uygulanmaz.')
    if not shutil.which('ufw'):
        raise RuntimeError('UFW kurulu değil.')
    result=run('ufw','status',capture=True).decode()
    if not any(line.strip()=='Status: active' for line in result.splitlines()):
        raise RuntimeError('UFW etkin değil; SSH bağlantısı riski nedeniyle otomatik etkinleştirilmedi.')
    for port in ports:
        run('ufw','allow',port)
    print('UFW kuralları eklendi. Sağlayıcı güvenlik duvarı ayrı kontrol edilmelidir.')


def update(s):
    if run('git','status','--porcelain','--untracked-files=no',capture=True).strip():
        raise RuntimeError('Takip edilen kaynaklarda yerel değişiklik var. Güncelleme iptal edildi.')
    run('git','symbolic-ref','--quiet','HEAD',capture=True)
    old = run('git','rev-parse','HEAD',capture=True).decode().strip()
    folder = backup(s)
    run('git','pull','--ff-only')
    try:
        config(s)
        compose(s,'up','-d','--no-deps','--build','--wait','--wait-timeout','180','app')
        ready(s['site'])
    except Exception:
        print(f'Güncelleme başarısız. Önceki commit: {old}; yedek: {folder}. Şema değişmiş olabileceği için otomatik geri alma yapılmadı.',file=sys.stderr)
        raise


def doctor(s):
    config(s)
    compose(s,'ps')
    ready(s['site'],attempts=2)
    rendered=json.loads(compose(s,'config','--format','json',capture=True))
    services=rendered['services']
    url=services['app']['environment'].get('CHAT_TURN_URLS','')
    m=re.search(r'turns:([A-Za-z0-9.-]+):(\d+)',url)
    if m:
        import ssl
        with socket.create_connection((m[1],int(m[2])),timeout=8) as raw:
            with ssl.create_default_context().wrap_socket(raw,server_hostname=m[1]):
                print('TURN TLS sertifikası ve TCP bağlantısı doğrulandı.')
    print('HTTPS sağlık kontrolü başarılı. Canlı medya aktarımı iki ayrı cihaz/ağ ile ayrıca test edilmeli.')


def schedule(s):
    if not Path('/run/systemd/system').exists():
        raise RuntimeError('systemd çalışmıyor.')
    if not re.fullmatch(r'/[a-zA-Z0-9_./-]+',str(ROOT)):
        raise RuntimeError('Otomatik zamanlama için boşluksuz güvenli kurulum yolu gerekli.')
    # root timers must never run code writable by an unprivileged account.
    for path in [ROOT, *ROOT.parents, ROOT/'deploy', ROOT/'deploy/kasif-manager.py']:
        info=path.stat()
        if info.st_uid!=0 or info.st_mode & 0o022:
            raise RuntimeError(f'Zamanlama için root sahipliği ve güvenli izinler gerekli: {path}')
    for name,command,calendar in [('backup','backup','daily'),('cert','cert-sync','hourly')]:
        if name=='cert' and not s.get('managed_cert'):
            continue
        unit='kasif-manager-'+name
        service=Path('/etc/systemd/system')/(unit+'.service')
        timer=Path('/etc/systemd/system')/(unit+'.timer')
        private_write(service,f'[Unit]\nDescription=Kasif {name}\n[Service]\nType=oneshot\nUMask=0077\nExecStart=/usr/bin/python3 {ROOT}/deploy/kasif-manager.py {command}\n',replace=True)
        private_write(timer,f'[Unit]\nDescription=Kasif {name} timer\n[Timer]\nOnCalendar={calendar}\nPersistent=true\n[Install]\nWantedBy=timers.target\n',replace=True)
        run('systemctl','daemon-reload')
        run('systemctl','enable','--now',unit+'.timer')
    print('Zamanlama etkin. Yedekler otomatik silinmez; disk alanını izleyin.')


def main():
    parser = argparse.ArgumentParser(description='Satranç Kaşifi Pro Deployment Manager')
    p = parser.add_subparsers(dest='cmd',required=True)
    i=p.add_parser('install');i.add_argument('--domain');i.add_argument('--turn');i.add_argument('--ip');i.add_argument('--no-schedule',action='store_true')
    i=p.add_parser('adopt');i.add_argument('--env-file',action='append')
    for c in ('restore','rollback'):
        i=p.add_parser(c);i.add_argument('folder');i.add_argument('--yes',action='store_true')
    i=p.add_parser('firewall');i.add_argument('--apply',action='store_true')
    i=p.add_parser('admin');i.add_argument('handle')
    for c in ('start','stop','restart','status','update','backup','migrate','doctor','cert-sync','schedule','logs'):
        p.add_parser(c)
    a=parser.parse_args()
    if os.geteuid()!=0:
        parser.error('sudo ile çalıştırın.')
    os.umask(0o077)
    private_dir(STATE)
    with (STATE/'operation.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        run('docker','compose','version')
        if a.cmd=='install': return install(a)
        if a.cmd=='adopt': return adopt(a)
        s=load_state()
        if a.cmd=='start': return start(s)
        if a.cmd=='stop': return compose(s,'stop')
        if a.cmd=='restart': return compose(s,'restart')
        if a.cmd=='status': return compose(s,'ps')
        if a.cmd=='logs': return compose(s,'logs','--tail','100')
        if a.cmd=='update': return update(s)
        if a.cmd in ('backup','migrate'): return backup(s)
        if a.cmd=='restore': return restore(s,a.folder,a.yes)
        if a.cmd=='rollback': return rollback(s,a.folder,a.yes)
        if a.cmd=='firewall': return firewall(s,a.apply)
        if a.cmd=='doctor': return doctor(s)
        if a.cmd=='cert-sync': return sync_cert(s)
        if a.cmd=='schedule': return schedule(s)
        if a.cmd=='admin': return compose(s,'exec','app','npm','run','pro:operator-create','--',a.handle)


if __name__=='__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, KeyError, subprocess.CalledProcessError) as e:
        # Do not print command arguments; they may contain sensitive information.
        print('Hata:', 'Alt işlem başarısız.' if isinstance(e,subprocess.CalledProcessError) else str(e),file=sys.stderr)
        sys.exit(1)
