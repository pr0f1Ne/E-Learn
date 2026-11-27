import { randomUUID } from 'node:crypto';
import { Global, Inject, Injectable, Module, OnModuleInit, Optional } from '@nestjs/common';
import { filter, interval, map, merge, Observable, Subject } from 'rxjs';
import { RedisService } from '../common/redis.service.js';

export interface RealtimeEnvelope {
  originId: string;
  targetUserId: string | '*';
  eventType: 'NOTIFICATION_NEW' | 'ANNOUNCEMENT_PINNED' | 'PROCTOR_ALERT';
  payload: unknown;
  sentAt: string;
}

const REDIS_SSE_CHANNEL = 'learnflow:realtime:sse';

@Injectable()
export class RealtimeService implements OnModuleInit {
  private readonly instanceId = randomUUID();
  private readonly stream$ = new Subject<RealtimeEnvelope>();

  constructor(@Optional() @Inject(RedisService) private readonly redis?: RedisService) {}

  async onModuleInit(): Promise<void> {
    if (!this.redis) return;
    await this.redis.subscribe(REDIS_SSE_CHANNEL, (raw) => {
      try {
        const parsed = JSON.parse(raw) as RealtimeEnvelope;
        // Chỉ phát lại các sự kiện từ các API/Worker replica khác để tránh nhân đôi
        if (parsed.originId !== this.instanceId) {
          this.stream$.next(parsed);
        }
      } catch {
        // Bỏ qua gói tin hỏng
      }
    });
  }

  async emitToUser(
    userId: string,
    eventType: RealtimeEnvelope['eventType'],
    payload: unknown,
  ): Promise<void> {
    const envelope: RealtimeEnvelope = {
      originId: this.instanceId,
      targetUserId: userId,
      eventType,
      payload,
      sentAt: new Date().toISOString(),
    };
    this.stream$.next(envelope);
    if (this.redis) {
      await this.redis.publish(REDIS_SSE_CHANNEL, JSON.stringify(envelope));
    }
  }

  async broadcast(
    eventType: RealtimeEnvelope['eventType'],
    payload: unknown,
  ): Promise<void> {
    const envelope: RealtimeEnvelope = {
      originId: this.instanceId,
      targetUserId: '*',
      eventType,
      payload,
      sentAt: new Date().toISOString(),
    };
    this.stream$.next(envelope);
    if (this.redis) {
      await this.redis.publish(REDIS_SSE_CHANNEL, JSON.stringify(envelope));
    }
  }

  subscribeForUser(userId: string): Observable<{ data: string | object }> {
    const userEvents$ = this.stream$.pipe(
      filter((env) => env.targetUserId === userId || env.targetUserId === '*'),
      map((env) => ({
        data: {
          type: env.eventType,
          payload: env.payload,
          sentAt: env.sentAt,
        },
      })),
    );

    const heartbeat$ = interval(25_000).pipe(
      map(() => ({
        data: {
          type: 'HEARTBEAT',
          sentAt: new Date().toISOString(),
        },
      })),
    );

    return merge(userEvents$, heartbeat$);
  }
}

@Global()
@Module({
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
