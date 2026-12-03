import { useAgent } from 'agents/react'
import { useEffect, useState } from 'react'

import type { TweetAgent } from '#/agents/tweet-agent'
import type { TweetAgentState } from './types'

const KEY = 'kindling:session'
const LEGACY_KEY = 'tweetsmith:session'

function sessionId() {
  try {
    const existing = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY)
    if (existing) {
      localStorage.setItem(KEY, existing)
      return existing
    }
    const id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

export function useTweetAgent() {
  const [name] = useState(sessionId)
  return useAgent<TweetAgent, TweetAgentState>({ agent: 'TweetAgent', name })
}

type Socket = Pick<WebSocket, 'addEventListener' | 'removeEventListener'> & { readyState: number }

/** False only after the socket has been down for a moment, so a normal reconnect doesn't flash. */
export function useConnected(socket: Socket) {
  const [connected, setConnected] = useState(true)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const up = () => {
      clearTimeout(timer)
      setConnected(true)
    }
    const down = () => {
      clearTimeout(timer)
      timer = setTimeout(() => setConnected(false), 1500)
    }
    if (socket.readyState !== WebSocket.OPEN) down()
    socket.addEventListener('open', up)
    socket.addEventListener('close', down)
    return () => {
      clearTimeout(timer)
      socket.removeEventListener('open', up)
      socket.removeEventListener('close', down)
    }
  }, [socket])

  return connected
}
