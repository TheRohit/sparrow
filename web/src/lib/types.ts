import type { Allowance } from './quota'

export type Draft = { id: string; text: string }

export type Length = 'short' | 'medium' | 'long'

export type Run = {
  id: string
  createdAt: number
  spark: string
  caption?: string
  prompt: string
  imageKey?: string
  temperature: number
  length?: Length
  condensed?: string
  drafts: Draft[]
}

export type Pending = {
  runId: string
  stage: 'captioning' | 'condensing' | 'drafting'
  done: number
  total: number
  spark: string
  caption?: string
}

export type TweetAgentState = {
  runs: Run[]
  pending: Pending | null
  allowance?: Allowance
}

export type GenerateInput = {
  spark: string
  count: number
  temperature: number
  length?: Length
  image?: { data: string; mime: string }
}
