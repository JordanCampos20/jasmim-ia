import { app } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import selfsigned from 'selfsigned'

/**
 * Certificado autoassinado para o app do celular rodar em HTTPS.
 * Sem HTTPS o navegador do celular bloqueia o microfone. O certificado cobre os IPs
 * locais deste PC e é refeito se o IP mudar (o celular mostra o aviso de novo nesse caso).
 */

interface Stored {
  key: string
  cert: string
  ips: string[]
  fingerprint: string
}

const file = (): string => path.join(app.getPath('userData'), 'companion-cert.json')

export function getCertificate(ips: string[]): Stored {
  try {
    const s = JSON.parse(fs.readFileSync(file(), 'utf8')) as Stored
    if (ips.every((ip) => s.ips.includes(ip))) return s
  } catch {
    /* ainda não existe ou ilegível: gera abaixo */
  }
  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 2, value: os.hostname() },
    { type: 7, ip: '127.0.0.1' },
    ...ips.map((ip) => ({ type: 7, ip }))
  ]
  const r = selfsigned.generate([{ name: 'commonName', value: 'Jasmim (este PC)' }], {
    days: 3650,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames }
    ]
  })
  const stored: Stored = { key: r.private, cert: r.cert, ips, fingerprint: r.fingerprint }
  fs.writeFileSync(file(), JSON.stringify(stored))
  return stored
}
