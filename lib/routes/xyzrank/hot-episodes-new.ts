import type { Route } from '@/types';
import { ViewType } from '@/types';

import { handler } from './index';

export const route: Route = {
    path: '/hot-episodes-new',
    categories: ['multimedia'],
    example: '/xyzrank/hot-episodes-new',
    view: ViewType.Audios,
    features: { supportPodcast: true },
    description: '保留榜单统计，并将可公开播放的单集音频作为播客附件。',
    radar: [
        {
            source: ['xyzrank.com/'],
            target: '/hot-episodes-new',
        },
    ],
    name: '新锐节目',
    maintainers: ['nczitzk'],
    handler,
    url: 'xyzrank.com/',
};
