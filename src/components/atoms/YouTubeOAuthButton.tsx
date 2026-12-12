import CheckIcon from '@mui/icons-material/Check';
import Button from '@mui/material/Button';
import { useState } from 'react';
import { useGetOne, useNotify, useTranslate } from 'react-admin';
import { beginYouTubeAuthorization, type YouTubeConnection } from '@/api';

function YouTubeOAuthButton() {
  const translate = useTranslate();
  const notify = useNotify();
  const [starting, setStarting] = useState(false);
  const { data, error, isPending, refetch } = useGetOne<{
    id: string;
    connection: YouTubeConnection | null;
  }>('youtube', { id: 'youtubeConnection' }, { retry: false });

  const handleConnect = async () => {
    setStarting(true);
    try {
      window.location.assign(await beginYouTubeAuthorization());
    } catch {
      setStarting(false);
      notify('gt.profile.youtubeUnavailable', {
        type: 'error',
        messageArgs: { _: 'Could not start YouTube authorization. Try again.' },
      });
    }
  };

  if (error) {
    return (
      <Button color="warning" onClick={() => refetch()}>
        {translate('gt.profile.youtubeRetry', {
          _: 'Retry YouTube status check',
        })}
      </Button>
    );
  }

  const connection = data?.connection;
  const connected = connection?.status === 'connected';
  const label = connected
    ? translate('gt.profile.connectedToYouTube', { _: 'Connected to YouTube' })
    : connection
      ? translate('gt.profile.reconnectYouTube', { _: 'Reconnect YouTube' })
      : translate('gt.profile.connectYouTube', { _: 'Connect to YouTube' });

  return (
    <Button
      variant="contained"
      disabled={isPending || starting}
      color={connected ? 'success' : connection ? 'warning' : 'primary'}
      startIcon={connected ? <CheckIcon /> : undefined}
      title={
        connected
          ? translate('gt.profile.reauthorizeYouTube', {
              _: 'Click to reauthorize YouTube',
            })
          : undefined
      }
      onClick={handleConnect}
    >
      {label}
      {connection && ` · ${connection.channelTitle}`}
    </Button>
  );
}

export default YouTubeOAuthButton;
