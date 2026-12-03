export type Draft = { id: string; text: string }

export type Run = {
  id: string
  createdAt: number
  spark: string
  caption?: string
  prompt: string
  imageKey?: string
  temperature: number
  drafts: Draft[]
}

export type Pending = {
  runId: string
  stage: 'captioning' | 'drafting'
  done: number
  total: number
  spark: string
  caption?: string
}

export type TweetAgentState = {
  runs: Run[]
  pending: Pending | null
}

export type GenerateInput = {
  spark: string
  count: number
  temperature: number
  image?: { data: string; mime: string }
}
