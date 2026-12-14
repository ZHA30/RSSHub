import { load } from 'cheerio';
import { renderToString } from 'hono/jsx/dom/server';
import pMap from 'p-map';

import type { DataItem, Route } from '@/types';
import { ViewType } from '@/types';
import cache from '@/utils/cache';
import { getSubPath } from '@/utils/common-utils';
import got from '@/utils/got';
import logger from '@/utils/logger';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';
import { parseDate, parseDateStrict } from '@/utils/time';

function parseSourceDate(value: string | undefined) {
    if (value === undefined || value === '') {
        return;
    }
    return parseDate(value) ?? parseDateStrict(value.replace(/ \(.+\)$/, ''), 'ddd MMM DD YYYY HH:mm:ss [GMT]ZZ');
}

type EpisodeAudio = Pick<DataItem, 'enclosure_url' | 'enclosure_type' | 'enclosure_length' | 'itunes_duration'>;

type XiaoyuzhouEpisode = {
    eid: string;
    title: string;
    pubDate: string;
    duration?: number;
    isPrivateMedia?: boolean;
    payType?: string;
    media?: { mimeType?: string; size?: number; source?: { mode?: string; url?: string } };
};

async function getXiaoyuzhouPageProps(link: string): Promise<{ episode?: XiaoyuzhouEpisode; podcast?: { episodes?: XiaoyuzhouEpisode[] } }> {
    const html = await ofetch<string>(link, { publicOnly: true, retry: 0, timeout: 8000 });
    const $ = load(html);
    const pageData = $('#__NEXT_DATA__').text();
    const props = pageData && JSON.parse(pageData).props?.pageProps;
    if (!props) {
        throw new Error('Missing Xiaoyuzhou page data');
    }
    return props;
}

function getPublicAudio(episode: XiaoyuzhouEpisode): EpisodeAudio | undefined {
    const { media } = episode;
    const audioUrl = media?.source?.url;
    if (episode.isPrivateMedia || (episode.payType && episode.payType !== 'FREE') || media?.source?.mode !== 'PUBLIC' || !audioUrl?.startsWith('https://') || !media.mimeType?.startsWith('audio/')) {
        return;
    }
    return {
        enclosure_url: audioUrl,
        enclosure_type: media.mimeType,
        enclosure_length: media.size,
        itunes_duration: episode.duration,
    };
}

async function getEpisodeAudio(link: string): Promise<EpisodeAudio> {
    if (!/^https:\/\/www\.xiaoyuzhoufm\.com\/episode\/[a-f0-9]{24}$/.test(link)) {
        return {};
    }

    try {
        return await cache.tryGet(`episode-audio:${link}`, async () => {
            const { episode } = await getXiaoyuzhouPageProps(link);
            if (!episode) {
                throw new Error('Missing Xiaoyuzhou episode data');
            }
            return getPublicAudio(episode) ?? {};
        });
    } catch (error) {
        logger.warn(`XYZ Rank could not fetch audio for ${link}: ${error}`);
        return {};
    }
}

async function loadLatestPublicEpisode(link: string) {
    const { podcast } = await getXiaoyuzhouPageProps(link);
    if (!Array.isArray(podcast?.episodes)) {
        throw new TypeError('Missing Xiaoyuzhou podcast episode list');
    }

    let latest: { eid: string; title: string; pubDate: string; audio: EpisodeAudio } | null = null;
    let latestTime = -Infinity;
    for (const episode of podcast.episodes) {
        const published = parseDate(episode.pubDate);
        if (!published || published.epochMilliseconds <= latestTime || !/^[a-f0-9]{24}$/.test(episode.eid)) {
            continue;
        }
        const audio = getPublicAudio(episode);
        if (!audio) {
            continue;
        }
        latest = { eid: episode.eid, title: episode.title, pubDate: episode.pubDate, audio };
        latestTime = published.epochMilliseconds;
    }
    return latest;
}

async function addLatestEpisode(item: DataItem & { link: string }): Promise<DataItem> {
    if (!/^https:\/\/www\.xiaoyuzhoufm\.com\/podcast\/[a-f0-9]{24}$/.test(item.link)) {
        return item;
    }

    try {
        const episode = await cache.tryGet(`latest-public-episode:${item.link}`, () => loadLatestPublicEpisode(item.link), undefined, false);
        if (!episode) {
            return item;
        }
        const episodeLink = `https://www.xiaoyuzhoufm.com/episode/${episode.eid}`;
        return {
            ...item,
            ...episode.audio,
            guid: `${item.link}:${episode.eid}`,
            title: `${item.title}｜${episode.title}`,
            pubDate: parseDate(episode.pubDate),
            description: `${renderToString(
                <p>
                    <a href={episodeLink}>查看单集</a>
                </p>
            )}${item.description}`,
        };
    } catch (error) {
        logger.warn(`XYZ Rank could not fetch the latest episode for ${item.link}: ${error}`);
        return item;
    }
}

export const route: Route = {
    path: '/',
    categories: ['multimedia'],
    example: '/xyzrank',
    view: ViewType.Audios,
    features: { supportPodcast: true },
    description: '保留榜单统计，并将可公开播放的单集音频作为播客附件。',
    radar: [
        {
            source: ['xyzrank.com/'],
            target: '/',
        },
    ],
    name: '热门节目',
    maintainers: ['nczitzk'],
    handler,
    url: 'xyzrank.com/',
};
export async function handler(ctx) {
    const category = getSubPath(ctx).slice(1);
    const rootUrl = 'https://xyzrank.com';
    const currentUrl = `${rootUrl}/#/${category}`;
    let response = await got({
        method: 'get',
        url: rootUrl,
    });
    const $ = load(response.data);
    const categories = {
        '': {
            url: `${rootUrl}/api/episodes`,
            title: '热门节目',
            type: 'episodes',
        },
        'hot-podcasts': {
            url: `${rootUrl}/api/podcasts`,
            title: '热门播客',
            type: 'podcasts',
        },
        'hot-episodes-new': {
            url: `${rootUrl}/api/new-episodes`,
            title: '新锐节目',
            type: 'episodes',
        },
        'new-podcasts': {
            url: `${rootUrl}/api/new-podcasts`,
            title: '新锐播客',
            type: 'podcasts',
        },
    };
    response = await got({
        method: 'get',
        url: categories[category].url,
    });
    const type = categories[category].type;
    const limit = getRouteLimit(ctx, 250);
    const items: Array<DataItem & { link: string }> = response.data.items.slice(0, limit).map((item, index) => ({
        title: `#${index + 1} ${item.title ?? item.name}`,
        category: [item.primaryGenreName],
        author: item.authorsText,
        link: item.link ?? item.links[0].url,
        pubDate: parseSourceDate(item.postTime ?? item.lastReleaseDate),
        description: renderToString(
            <>
                {item.logoURL ? <img src={item.logoURL} /> : null}
                <table>
                    {Object.entries(
                        type === 'podcasts'
                            ? {
                                  '#': index + 1,
                                  更新频率: `${(item.avgUpdateFreq / 24).toFixed(1)}天`,
                                  最近更新: `${item.lastReleaseDateDayCount.toFixed(1)}天前`,
                                  总集数: item.trackCount,
                                  平均时长: `${item.avgDuration}′`,
                                  平均播放量: item.avgPlayCount,
                                  平均评论量: item.avgCommentCount,
                                  千播互动量: (item.avgInteractIndicator * 1000).toFixed(0),
                                  平均打开率: `${(item.avgOpenRate * 100).toFixed(1)}%`,
                                  小宇宙: item.links[0].url,
                                  'Apple Podcasts': item.links[1].url,
                                  官方网站: item.links[2].url,
                                  'RSS 订阅': item.links[3].url,
                              }
                            : {
                                  '#': index + 1,
                                  播客电台: item.podcastName,
                                  播放量: item.playCount,
                                  评论量: item.commentCount,
                                  互动率: `${((item.commentCount / item.playCount) * 100).toFixed(1)}%`,
                                  打开率: `${(item.openRate * 100).toFixed(1)}%`,
                                  时长: `${item.duration}′`,
                                  链接: item.link,
                              }
                    ).map(([label, value]) =>
                        value ? (
                            <tr>
                                <td>
                                    <b>{label}</b>
                                </td>
                                <td>{value}</td>
                            </tr>
                        ) : null
                    )}
                </table>
            </>
        ),
    }));
    return {
        title: `${$('title').text()} - ${categories[category].title}`,
        link: currentUrl,
        item: await pMap(items, type === 'podcasts' ? addLatestEpisode : async (item) => ({ ...item, ...(await getEpisodeAudio(item.link)) }), { concurrency: 4 }),
        image: $('meta[property="og:image"]').attr('content'),
        language: 'zh-cn',
        description: $('meta[property="og:description"]').attr('content'),
    };
}
