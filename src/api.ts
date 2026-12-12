import type {
  TwitchAuthRequest,
  TwitchCallbackRequest,
  YouTubeCallbackRequest,
} from '@saebyn/glowing-telegram-types';
import { API_URL, MOCKS_ENABLED } from '@/environment';
import { userManager } from '@/utilities/auth';

export interface SubscribeChatResponse {
  success: boolean;
  message?: string;
  subscription?: EventSubSubscription;
}

export interface EventSubSubscription {
  id: string;
  status: string;
  type: string;
  version: string;
  condition: Record<string, unknown>;
  transport: {
    method: string;
    callback: string;
  };
  created_at: string;
}

export interface ChatSubscriptionStatusResponse {
  has_active_subscription: boolean;
  subscriptions: EventSubSubscription[];
}

// Mock user for development when mocks are enabled
const mockUser = {
  profile: {
    sub: 'mock-user-id',
    name: 'Mock User',
    email: 'mock@example.com',
  },
  access_token: 'mock-access-token',
  id_token: 'mock-id-token',
};

export async function authenticatedFetch(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  // If mocks are enabled, return mock user and let MSW handle the request
  if (MOCKS_ENABLED) {
    return fetch(url, {
      ...options,
      headers: {
        Authorization: mockUser.id_token,
        Accept: 'application/json',
        ...options.headers,
      },
    });
  }

  const user = await userManager.getUser();

  if (!user) {
    throw new Error('User not found');
  }

  const token = user.id_token;

  if (token === undefined) {
    throw new Error('User not authenticated');
  }

  return fetch(url, {
    ...options,
    headers: {
      Authorization: token,
      Accept: 'application/json',
      ...options.headers,
    },
  });
}

export async function fetchAccessToken(
  provider: 'twitch',
): Promise<
  | { id: string; valid: true; accessToken: string; login: string }
  | { id: string; valid: false }
> {
  const url = new URL(`auth/${provider}/token`, API_URL);

  try {
    const res = await authenticatedFetch(url.toString());

    const data = await res.json();

    return {
      valid: true,
      id: data.broadcaster_id,
      accessToken: data.access_token,
      login: data.login,
    };
  } catch (_error) {
    return {
      id: 'twitchToken',
      valid: false,
    };
  }
}

export interface YouTubeConnection {
  id: string;
  channelId: string;
  channelTitle: string;
  status: 'connected' | 'reauthorization_required' | 'disconnected';
}

export async function fetchYouTubeConnection(): Promise<YouTubeConnection | null> {
  const response = await authenticatedFetch(
    new URL('auth/youtube/connection', API_URL).toString(),
  );
  if (!response.ok) throw new Error('Could not check your YouTube connection.');
  const { connection } = await response.json();
  if (connection === null) return null;
  if (
    !connection ||
    !['connected', 'reauthorization_required', 'disconnected'].includes(
      connection.status,
    ) ||
    typeof connection.id !== 'string' ||
    typeof connection.channelId !== 'string' ||
    typeof connection.channelTitle !== 'string'
  ) {
    throw new Error('Invalid YouTube connection response.');
  }
  const { id, channelId, channelTitle, status } = connection;
  return { id, channelId, channelTitle, status };
}

export async function beginYouTubeAuthorization(): Promise<string> {
  const response = await authenticatedFetch(
    new URL('auth/youtube/url', API_URL).toString(),
    {
      method: 'POST',
    },
  );
  if (!response.ok) throw new Error('Could not start YouTube authorization.');
  const { url } = await response.json();
  if (
    typeof url !== 'string' ||
    new URL(url).origin !== 'https://accounts.google.com'
  ) {
    throw new Error('Invalid YouTube authorization URL.');
  }
  return url;
}

export async function generateAuthorizeUri(
  provider: 'twitch',
  scopes: string[],
): Promise<string> {
  const url = new URL(`auth/${provider}/url`, API_URL);

  const body: TwitchAuthRequest = {
    scopes,
    redirect_uri: window.location.href,
  };

  const res = await authenticatedFetch(url.toString(), {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const data = await res.json();

  return data.url;
}

export async function handleOAuthCallback(
  provider: 'twitch' | 'youtube',
  code: string,
  state: string,
): Promise<string> {
  const body: TwitchCallbackRequest | YouTubeCallbackRequest = {
    code,
    state,
    scope: [],
  };

  const res = await authenticatedFetch(
    new URL(`auth/${provider}/callback`, API_URL).toString(),
    {
      method: 'POST',
      body: JSON.stringify(body),
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );

  if (provider === 'youtube') {
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.error === 'CHANNEL_MISMATCH') {
        throw new Error(
          'Choose the same YouTube channel you originally connected.',
        );
      }
      throw new Error(
        'YouTube authorization failed. Start again from your profile.',
      );
    }
    return '/profile';
  }

  const data = await res.json();

  return data.url;
}

export async function uploadEpisodesToYoutube(
  episodeIds: string[],
): Promise<void> {
  const url = new URL('upload/youtube', API_URL);

  const res = await authenticatedFetch(url.toString(), {
    method: 'POST',
    body: JSON.stringify({
      episode_ids: episodeIds,
    }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (res.status === 403) {
    throw new Error('Reconnect YouTube in your profile before uploading.');
  }
  if (res.status === 409) {
    throw new Error(
      'Check the selected episodes and your YouTube connection before trying again.',
    );
  }
  if (res.status === 503) {
    throw new Error('Could not verify YouTube access. Try again later.');
  }
  if (!res.ok) {
    throw new Error('Failed to upload episode to YouTube');
  }
}

export async function getEventSubChatStatus(): Promise<ChatSubscriptionStatusResponse> {
  const url = new URL('eventsub/chat/status', API_URL);

  const res = await authenticatedFetch(url.toString());

  if (!res.ok) {
    if (res.status === 401) {
      // Handle 401 unauthorized - return default response
      return { has_active_subscription: false, subscriptions: [] };
    }
    throw new Error('Failed to get EventSub chat status');
  }

  return res.json();
}

export async function subscribeToEventSubChat(): Promise<SubscribeChatResponse> {
  const url = new URL('eventsub/chat/subscribe', API_URL);

  const res = await authenticatedFetch(url.toString(), {
    method: 'POST',
  });

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Unauthorized - invalid or missing access token');
    }
    throw new Error('Failed to subscribe to EventSub chat');
  }

  return res.json();
}
