import { DurableObject } from 'cloudflare:workers'

import { allowanceOf, giveBack, spend, type Usage } from '#/lib/quota'

/** One per visitor (a hash of their IP) plus one for everyone, counting writes per UTC day. Storage calls hold the input
    gate, so two writes from the same visitor can't both slip past the limit. */
export class Quota extends DurableObject<Env> {
  async take(now: number, limit?: number) {
    const result = spend(await this.ctx.storage.get<Usage>('usage'), now, limit)
    if (result.ok) await this.ctx.storage.put('usage', result.usage)
    return { ok: result.ok, day: result.usage.day, allowance: result.allowance }
  }

  async refund(day: string, now: number) {
    const usage = giveBack(await this.ctx.storage.get<Usage>('usage'), day, now)
    if (usage) await this.ctx.storage.put('usage', usage)
    return allowanceOf(usage, now)
  }

  async peek(now: number) {
    return allowanceOf(await this.ctx.storage.get<Usage>('usage'), now)
  }
}
