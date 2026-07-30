import { ConfigService } from '@nestjs/config';
import { DbService } from './db.service';
import { LlmService, RankRow } from './llm.service';
import { ChatService } from './chat.service';

describe('ChatService.send', () => {
  it('returns empty result when rank returns no rows', async () => {
    const dbCalled: string[] = [];
    const db = {
      query: (text: string): Promise<{ rows: unknown[] }> => {
        dbCalled.push(text);
        return Promise.resolve({ rows: [] });
      },
    } as unknown as DbService;

    const llm = {
      extract: () => Promise.resolve({ tags: ['comfort'], memory: [] }),
      explain: (message: string, top: RankRow | null): Promise<string> =>
        Promise.resolve(top ? message : 'no match'),
    } as unknown as LlmService;

    const config = { get: () => null } as unknown as ConfigService;
    const service = new ChatService(db, llm, config);

    const result = await service.send({
      userId: 'u1',
      email: 'u1@example.com',
      sessionId: 's1',
      content: 'hi',
    });

    expect(result.food).toBeNull();
    expect(result.candidates).toHaveLength(0);
    expect(result.message).toBe('no match');
    const insertMessages = dbCalled.filter((t) =>
      t.includes('insert into public.chat_messages'),
    );
    expect(insertMessages.length).toBeGreaterThanOrEqual(2);
  });
});
