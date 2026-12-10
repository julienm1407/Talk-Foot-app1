import { formatRelativeMinutesAgo } from '../utils/formatRelativeMinutes'
import { newsItemHasArticlePage } from './news'
import type { NewsItem } from './news'
import type { InboxItem } from '../types/inbox'

const MAX_NEWS_AGE_MINUTES = 48 * 60

/**
 * Notifications actu : uniquement les articles publiés en base (pas de seed fictif),
 * et uniquement s’ils ont moins de 48 h.
 */
export function buildInboxSeed(articles: NewsItem[]): InboxItem[] {
  return articles
    .filter(newsItemHasArticlePage)
    .filter((n) => Number.isFinite(n.minutesAgo) && n.minutesAgo <= MAX_NEWS_AGE_MINUTES)
    .slice(0, 2)
    .map((n) => ({
      kind: 'news' as const,
      id: `news-${n.id}`,
      title: n.title,
      excerpt: n.excerpt,
      href: `/article/${n.slug}`,
      createdAtLabel: formatRelativeMinutesAgo(n.minutesAgo, { sentenceCase: true }),
    }))
}
