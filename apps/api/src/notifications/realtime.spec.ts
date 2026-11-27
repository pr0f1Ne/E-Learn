import { firstValueFrom, take } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RealtimeService } from './realtime.service.js';

describe('Realtime SSE & Pub/Sub Stream Service (U7)', () => {
  it('chỉ gửi sự kiện đúng tới sinh viên mục tiêu hoặc sự kiện broadcast toàn trường', async () => {
    const realtime = new RealtimeService();

    const userAPromise = firstValueFrom(realtime.subscribeForUser('student-a').pipe(take(1)));

    // Phát cho student-b trước -> student-a không nhận gói tin này
    await realtime.emitToUser('student-b', 'NOTIFICATION_NEW', { title: 'Riêng cho B' });
    // Phát cho student-a -> student-a nhận ngay lập tức
    await realtime.emitToUser('student-a', 'NOTIFICATION_NEW', { title: 'Điểm bài tập của A' });

    const received = (await userAPromise) as { data: { type: string; payload: { title: string } } };
    expect(received.data.type).toBe('NOTIFICATION_NEW');
    expect(received.data.payload.title).toBe('Điểm bài tập của A');
  });
});
