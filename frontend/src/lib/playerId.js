const KEY = 'kachuful:playerId'

export function getPlayerId() {
  try {
    let id = localStorage.getItem(KEY)
    if (!id) {
      id = (crypto.randomUUID?.() || Math.random().toString(36).slice(2)).slice(0, 18)
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return Math.random().toString(36).slice(2, 20)   // private browsing
  }
}
