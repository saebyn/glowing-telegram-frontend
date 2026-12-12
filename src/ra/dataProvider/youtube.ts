import type { DataProvider } from 'react-admin';
import { fetchYouTubeConnection, uploadEpisodesToYoutube } from '@/api';

const dataProvider = {
  async getOne() {
    const connection = await fetchYouTubeConnection();
    return { data: { id: 'youtubeConnection', connection } };
  },

  async createMany(_resource: string, params: { data: { id: string }[] }) {
    return uploadEpisodesToYoutube(params.data.map((episode) => episode.id));
  },
} as unknown as DataProvider;

export default dataProvider;
