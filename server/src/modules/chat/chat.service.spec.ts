import { NotFoundException } from '@nestjs/common';
import { DbService } from './db.service';
import { LlmService, RankRow } from './llm.service';
import { ChatService } from './chat.service';

// `owns` decides whether the fake chat_sessions row belongs to the caller.
function fakeDb(dbCalled: string[], owns: boolean) {
  return {
    query: (text: string): Promise<{ rows: unknown[]; rowCount: number }> => {
      dbCalled.push(text);
      if (text.includes('from public.chat_sessions')) {
        return Promise.resolve({
          rows: owns ? [{ ok: 1 }] : [],
          rowCount: owns ? 1 : 0,
        });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    },
  } as unknown as DbService;
}

const fakeLlm = {
  extract: () => Promise.resolve({ tags: ['comfort'], memory: [] }),
  explain: (message: string, top: RankRow | null): Promise<string> =>
    Promise.resolve(top ? message : 'no match'),
} as unknown as LlmService;

describe('ChatService.send', () => {
  it('returns empty result when rank returns no rows', async () => {
    const dbCalled: string[] = [];
    const service = new ChatService(fakeDb(dbCalled, true), fakeLlm);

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

  it('rejects a session the user does not own, before any write', async () => {
    const dbCalled: string[] = [];
    const service = new ChatService(fakeDb(dbCalled, false), fakeLlm);

    await expect(
      service.send({
        userId: 'attacker',
        email: 'a@example.com',
        sessionId: 'someone-elses-session',
        content: 'hi',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(dbCalled.filter((t) => t.includes('insert into'))).toHaveLength(0);
  });
});
