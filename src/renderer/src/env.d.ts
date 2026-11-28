import type { JasmimApi } from '../../shared/types'

declare global {
  interface Window {
    jasmim: JasmimApi
  }
}

export {}
