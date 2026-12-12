import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  beginYouTubeAuthorization,
  fetchYouTubeConnection,
  handleOAuthCallback,
  uploadEpisodesToYoutube,
} from './api';

vi.mock('@/environment', () => ({
  API_URL: 'https://example.test/api/',
  MOCKS_ENABLED: true,
}));
vi.mock('@/utilities/auth', () => ({ userManager: {} }));

afterEach(() => vi.unstubAllGlobals());

describe('YouTube connections', () => {
  it('requests public status and excludes any extra fields from the cache', async () => {
    const record = {
      id: 'id',
      status: 'connected',
      channelId: 'channel',
      channelTitle: 'Example',
    };
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json({ connection: { ...record, accessToken: 'unused' } }),
      );
    vi.stubGlobal('fetch', fetch);
    expect(await fetchYouTubeConnection()).toEqual(record);
    expect(fetch.mock.calls[0][0]).toBe(
      'https://example.test/api/auth/youtube/connection',
    );
  });

  it('distinguishes missing, revoked and unavailable connections', async () => {
    const revoked = {
      id: 'id',
      status: 'reauthorization_required',
      channelId: 'ch',
      channelTitle: 'Example',
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ connection: null }))
        .mockResolvedValueOnce(Response.json({ connection: revoked }))
        .mockResolvedValueOnce(new Response(null, { status: 503 })),
    );
    expect(await fetchYouTubeConnection()).toBeNull();
    expect(await fetchYouTubeConnection()).toEqual(revoked);
    await expect(fetchYouTubeConnection()).rejects.toThrow('Could not check');
  });

  it('leaves the scopes, owner and redirect URI to the server', async () => {
    const url = 'https://accounts.google.com/o/oauth2/v2/auth?state=test';
    const fetch = vi.fn().mockResolvedValue(Response.json({ url }));
    vi.stubGlobal('fetch', fetch);
    expect(await beginYouTubeAuthorization()).toBe(url);
    expect(fetch.mock.calls[0][1].method).toBe('POST');
    expect(fetch.mock.calls[0][1].body).toBeUndefined();
  });

  it('surfaces a channel mismatch and only returns to the local profile on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ error: 'CHANNEL_MISMATCH' }, { status: 409 }),
        )
        .mockResolvedValueOnce(
          Response.json({ url: 'https://other.example/' }),
        ),
    );
    await expect(
      handleOAuthCallback('youtube', 'code', 'state'),
    ).rejects.toThrow('same YouTube channel');
    expect(await handleOAuthCallback('youtube', 'code', 'state')).toBe(
      '/profile',
    );
  });
});

it('distinguishes a reconnect from temporary provider unavailability at upload', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 })),
  );
  await expect(uploadEpisodesToYoutube(['episode'])).rejects.toThrow(
    'Reconnect YouTube',
  );
  await expect(uploadEpisodesToYoutube(['episode'])).rejects.toThrow(
    'Try again later',
  );
});
