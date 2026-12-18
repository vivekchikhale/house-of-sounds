import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockDatabase = vi.hoisted(() => ({ rows: [], failWrites: false, channels: [] }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: async (_column, accountId) => ({
          data: mockDatabase.rows.filter((row) => row.user_id === accountId),
          error: null
        })
      }),
      upsert: async (rows) => {
        if (mockDatabase.failWrites) return { error: new Error('offline') };
        for (const row of rows) {
          const index = mockDatabase.rows.findIndex((saved) => saved.user_id === row.user_id && saved.key === row.key);
          if (index < 0) mockDatabase.rows.push(row);
          else mockDatabase.rows[index] = row;
        }
        return { error: null };
      }
    }),
    channel: (name) => {
      const channel = {
        name,
        handlers: [],
        on: (_type, filter, callback) => { channel.handlers.push({ filter, callback }); return channel; },
        subscribe: () => channel
      };
      mockDatabase.channels.push(channel);
      return channel;
    },
    removeChannel: async () => 'ok'
  }
}));

const { startCloudSync } = await import('./cloudSync.js');
const { storeJSON } = await import('./storage.js');

describe('cloud archive sync', () => {
  beforeEach(async () => {
    mockDatabase.failWrites = false;
    await startCloudSync(null);
    mockDatabase.rows = [];
    mockDatabase.channels = [];
    localStorage.clear();
  });

  it('uploads missing local archive keys to the signed-in listener only', async () => {
    localStorage.setItem('hos-session', JSON.stringify({ id: 'listener-a', username: 'listener-a' }));
    localStorage.setItem('hos-logs::listener-a', JSON.stringify({ one: { rating: 5 } }));
    localStorage.setItem('hos-search-recent::listener-a', JSON.stringify(['Radiohead', 'Björk']));

    const result = await startCloudSync({ id: 'listener-a', username: 'listener-a' });

    expect(result.ok).toBe(true);
    expect(mockDatabase.rows).toEqual([
      { user_id: 'listener-a', key: 'hos-logs', value: { one: { rating: 5 } } },
      { user_id: 'listener-a', key: 'hos-search-recent', value: ['Radiohead', 'Björk'] }
    ]);
  });

  it('restores private recent searches from the signed-in listener’s cloud archive', async () => {
    mockDatabase.rows.push({
      user_id: 'listener-a', key: 'hos-search-recent', value: ['Radiohead', 'Björk']
    });

    const result = await startCloudSync({ id: 'listener-a', username: 'listener-a' });

    expect(result.ok).toBe(true);
    expect(localStorage.getItem('hos-search-recent::listener-a')).toBe('["Radiohead","Björk"]');
  });

  it('applies another device’s private archive update to this device and the live app', async () => {
    const onArchiveChange = vi.fn();
    window.addEventListener('hos:archive-sync', onArchiveChange);
    await startCloudSync({ id: 'listener-a', username: 'listener-a' });
    const handler = mockDatabase.channels.at(-1).handlers[0].callback;

    handler({ new: { user_id: 'listener-a', key: 'hos-logs', value: { remote: { rating: 4 } } } });

    expect(localStorage.getItem('hos-logs::listener-a')).toBe('{"remote":{"rating":4}}');
    expect(onArchiveChange).toHaveBeenCalledWith(expect.objectContaining({
      detail: { key: 'hos-logs', value: { remote: { rating: 4 } }, updatedAt: null }
    }));
    window.removeEventListener('hos:archive-sync', onArchiveChange);
  });

  it('never retries one listener’s failed writes under a different account', async () => {
    localStorage.setItem('hos-session', JSON.stringify({ id: 'listener-a', username: 'listener-a' }));
    localStorage.setItem('hos-logs::listener-a', JSON.stringify({ private: 'A' }));
    mockDatabase.failWrites = true;

    await startCloudSync({ id: 'listener-a', username: 'listener-a' });
    expect(mockDatabase.rows).toHaveLength(0);

    mockDatabase.failWrites = false;
    localStorage.setItem('hos-session', JSON.stringify({ id: 'listener-b', username: 'listener-b' }));
    localStorage.setItem('hos-logs::listener-b', JSON.stringify({ private: 'B' }));
    await startCloudSync({ id: 'listener-b', username: 'listener-b' });

    expect(mockDatabase.rows).toContainEqual({
      user_id: 'listener-b', key: 'hos-logs', value: { private: 'B' }
    });
    expect(mockDatabase.rows).not.toContainEqual(expect.objectContaining({
      user_id: 'listener-b', value: { private: 'A' }
    }));
  });

  it('keeps profile edits in account-scoped local storage while the upload is queued', async () => {
    localStorage.setItem('hos-session', JSON.stringify({ id: 'listener-a', username: 'listener-a' }));
    mockDatabase.failWrites = true;
    await startCloudSync({ id: 'listener-a', username: 'listener-a' });

    storeJSON('hos-profile', { name: 'A', bio: '' });

    expect(localStorage.getItem('hos-profile::listener-a')).toContain('"name":"A"');
  });
});
