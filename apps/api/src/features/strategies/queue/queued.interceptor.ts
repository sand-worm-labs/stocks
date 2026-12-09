import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  UseInterceptors,
} from "@nestjs/common";
import { from, lastValueFrom, type Observable } from "rxjs";

import type { CallerRequest } from "@/core/decorators/asking.decorator";

import { StrategyQueue } from "./strategy-queue.service";

// Runs an edit to a strategy (the `:id` of its route) in the strategy's queue, after what was asked for before it. The app's own agent is
// let straight through: its edits are part of the chat answer or step that is running, which would otherwise wait on itself.
@Injectable()
export class QueuedInterceptor implements NestInterceptor {
  constructor(private readonly queue: StrategyQueue) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<CallerRequest & { params: { id?: string } }>();
    const strategyId = request.params.id;
    const isPartOfRunningWork = request.caller?.isAppAgent ?? false;
    if (!strategyId || isPartOfRunningWork) return next.handle();

    const edit = () => lastValueFrom(next.handle(), { defaultValue: undefined });
    return from(this.queue.add(strategyId, "edit", edit));
  }
}

/// An edit to the strategy named by the route's `:id`, made in its queue
export const Queued = () => UseInterceptors(QueuedInterceptor);
