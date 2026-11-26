import { describe, expect, it } from 'vitest';
import { modulesResponseSchema } from './classes-schema';

const id = (n: number) => n.toString(36).padStart(24, 'a');
describe('modulesResponseSchema (09-03)', () => {
  it('accepts a module with more than 100 tests, as the contract allows', () => {
    const onlineTests = Array.from({ length: 150 }, (_, n) => ({ documentId: id(n), title: 'Cold definition test', testType: 'MODULE', deliveryMode: 'ONLINE' }));
    const parsed = modulesResponseSchema.safeParse({ data: [{ documentId: id(999), title: 'Big module', moduleType: 'LESSON', onlineTests }] });
    expect(parsed.success).toBe(true);
  });
});
