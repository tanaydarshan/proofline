import { beforeEach, describe, expect, it, vi } from 'vitest';

const set = vi.fn();
const getMany = vi.fn();
const where = vi.fn();
const cursor = vi.fn();

vi.mock('@forge/kvs', () => {
  class ForgeKvsAPIError extends Error {
    constructor(
      public responseDetails: { status: number },
      public code = 'ERR'
    ) {
      super('kvs error');
    }
  }
  const builder = {
    where: (...args: unknown[]) => {
      where(...args);
      return builder;
    },
    limit: () => builder,
    cursor: (value: string) => {
      cursor(value);
      return builder;
    },
    getMany: () => getMany()
  };
  return {
    kvs: { set, query: () => builder },
    ForgeKvsAPIError,
    WhereConditions: { beginsWith: (value: string) => ({ condition: 'BEGINS_WITH', values: [value] }) }
  };
});

const { kvsPolicyStore, policyKey } = await import('./kvsPolicyStore');
const { ForgeKvsAPIError } = await import('@forge/kvs');

const version = { policyId: 'standard-change', version: 2 } as never;

beforeEach(() => {
  set.mockReset();
  getMany.mockReset();
  where.mockReset();
  cursor.mockReset();
});

describe('kvsPolicyStore', () => {
  it('uses the key policy:<policyId>:<version>', () => {
    expect(policyKey('standard-change', 2)).toBe('policy:standard-change:2');
  });

  it('writes create-once', async () => {
    set.mockResolvedValue(undefined);
    expect(await kvsPolicyStore.createVersion(version)).toBe('CREATED');
    expect(set).toHaveBeenCalledWith('policy:standard-change:2', version, { keyPolicy: 'FAIL_IF_EXISTS' });
  });

  it('turns a 409 into EXISTS', async () => {
    set.mockRejectedValue(new ForgeKvsAPIError({ status: 409 } as never, {} as never));
    expect(await kvsPolicyStore.createVersion(version)).toBe('EXISTS');
  });

  it('rethrows every other storage error', async () => {
    set.mockRejectedValue(new ForgeKvsAPIError({ status: 500 } as never, {} as never));
    await expect(kvsPolicyStore.createVersion(version)).rejects.toThrow('kvs error');
    set.mockRejectedValue(new Error('network'));
    await expect(kvsPolicyStore.createVersion(version)).rejects.toThrow('network');
  });

  it('lists one policy by its own prefix and follows cursors', async () => {
    getMany
      .mockResolvedValueOnce({ results: [{ key: 'a', value: { version: 1 } }], nextCursor: 'next' })
      .mockResolvedValueOnce({ results: [{ key: 'b', value: { version: 2 } }] });
    const versions = await kvsPolicyStore.listVersions('standard-change');
    expect(versions).toEqual([{ version: 1 }, { version: 2 }]);
    expect(where).toHaveBeenCalledWith('key', { condition: 'BEGINS_WITH', values: ['policy:standard-change:'] });
    expect(cursor).toHaveBeenCalledWith('next');
  });
});
