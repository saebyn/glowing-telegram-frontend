import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { handleOAuthCallback } from '@/api';

function OAuthCallbackPage() {
  const searchParams = new URLSearchParams(window.location.search);
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  const code = searchParams.get('code');
  const state = searchParams.get('state');

  const { provider } = useParams<{
    provider: 'twitch' | 'youtube';
  }>();

  const started = useRef(false);
  const [loading, setLoading] = useState(true);
  const [finalError, setFinalError] = useState<string | null>(null);

  useEffect(() => {
    if (error) {
      setLoading(false);
      return;
    }

    if ((provider !== 'youtube' && provider !== 'twitch') || !code || !state) {
      setFinalError('Invalid authorization callback. Please start again.');
      setLoading(false);
      return;
    }

    // Consent codes are single-use, including under React StrictMode.
    if (started.current) return;
    started.current = true;
    handleOAuthCallback(provider, code, state)
      .then((url) => window.location.replace(url))
      .catch((err) => {
        setFinalError(err.message);
        setLoading(false);
      });
  }, [code, state, error, provider]);

  if (!provider) {
    return (
      <div>
        <h1>Error</h1>
        <p>Missing provider</p>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h1>Error</h1>
        <p>{errorDescription}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div>
        <h1>Loading</h1>
      </div>
    );
  }

  if (finalError) {
    return (
      <div>
        <h1>Error</h1>
        <p>{finalError}</p>
      </div>
    );
  }

  return (
    <div>
      <h1>Success</h1>
    </div>
  );
}

export default OAuthCallbackPage;
