import path from 'node:path'

/**
 * No app instalado, os arquivos ficam dentro de app.asar. A pasta resources/ é extraída
 * para app.asar.unpacked (ver electron-builder.yml) porque processos externos (PowerShell)
 * e as notificações do Windows precisam de um caminho real em disco.
 */
export const unpacked = (p: string): string =>
  p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`)
