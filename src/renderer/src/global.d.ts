import type { PaperknifeAPI } from '../../shared/ipc'

declare global {
  interface Window {
    paperknife: PaperknifeAPI
  }
}

export {}
