import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
const site = new URL(process.argv[2] || 'about:blank')
if (site.protocol !== 'https:' || site.origin + '/' !== site.href) throw Error('HTTPS kök adresini girin.')
const key = () => randomBytes(36).toString('hex')
writeFileSync(
  '.env',
  'ORIGIN=' +
    site.origin +
    '\nDB_PASSWORD=' +
    key() +
    '\nREDIS_PASSWORD=' +
    key() +
    '\nLICENSE_KEY=' +
    key() +
    '\nREQUIRE_LICENSE=0\n',
  { flag: 'wx', mode: 0o600 },
)
