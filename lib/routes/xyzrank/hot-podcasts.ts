import type { Route } from '@/types';
import { ViewType } from '@/types';

import { handler } from './index';

export const route: Route = {
    path: '/hot-podcasts',
    categories: ['multimedia'],
    example: '/xyzrank/hot-podcasts',
    view: ViewType.Audios,
    features: { supportPodcast: true },
    description: '每个榜单电台保留统计信息，并附上小宇宙公开列表中最近一期可播放的节目。',
    radar: [
        {
            source: ['xyzrank.com/'],
            target: '/hot-podcasts',
        },
    ],
    name: '热门播客',
    maintainers: ['nczitzk'],
    handler,
    url: 'xyzrank.com/',
};
