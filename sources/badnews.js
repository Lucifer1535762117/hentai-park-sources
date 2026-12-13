/* Bad.news (bad.news)：成人视频聚合，支持热门、最新、长视频、短视频、搜索与原生 HLS/MP4 播放。 */
(function () {
  'use strict';
  const BASE = 'https://bad.news';

  function validId(value) {
    const id = String(value || '').trim();
    if (!/^\d{3,12}$/.test(id)) throw Park.error('NOT_FOUND', '视频编号无效');
    return id;
  }

  function safeHttps(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const u = new URL(raw, BASE);
      return Park.url.parse(u.href, u.origin, [u.hostname])?.href || '';
    } catch (_) {
      return '';
    }
  }

  function cleanText(node) {
    return Park.html.text(node).replace(/\s+/g, ' ').trim();
  }

  function parseList(doc) {
    const items = [];
    const seen = new Set();

    // Primary extraction: every video element with data-id & data-source
    for (const video of doc.querySelectorAll('video[data-id]')) {
      const id = String(video.getAttribute('data-id') || '').trim();
      if (!/^\d{3,12}$/.test(id) || seen.has(id)) continue;

      // Climb up to post container
      let box = video.parentElement;
      for (let step = 0; step < 8 && box; step++) {
        if (box.querySelector(`a[href="/t/${id}"]`) || box.querySelector('.share-icon[share-url*="/t/"]')) break;
        box = box.parentElement;
      }

      const share = box?.querySelector(`.share-icon[share-url$="/t/${id}"]`) || box?.querySelector('.share-icon');
      const titleLink = box?.querySelector(`a[href="/t/${id}"][onmousedown], h3 a[href="/t/${id}"], .title a[href="/t/${id}"], a.title`);
      const title = String(
        share?.getAttribute('title') ||
        cleanText(titleLink) ||
        ''
      ).replace(/\s+/g, ' ').trim();
      if (!title) continue;

      seen.add(id);
      const cover = safeHttps(video.getAttribute('poster'));
      const duration = cleanText(box?.querySelector('.ct-time'));
      const author = cleanText(box?.querySelector('a.author'));
      const uploaded = box?.querySelector('time')?.getAttribute('datetime') || '';
      const tags = [...(box?.querySelectorAll('a[href^="/tag/"]') || [])]
        .map(el => cleanText(el))
        .filter(Boolean)
        .map(name => ({ name, keyword: name }));

      items.push({
        id,
        title: title.slice(0, 140),
        subtitle: author,
        cover,
        coverAspect: 16 / 9,
        url: BASE + '/t/' + id,
        mediaKind: 'video',
        chapters: null,
        ...(duration ? { duration } : {}),
        ...(uploaded ? { uploaded } : {}),
        ...(tags.length ? { tags } : {}),
      });
    }

    return items;
  }

  Park.register({
    key: 'badnews',
    name: 'Bad.news',
    version: '0.1.0',
    minAppVersion: '0.13.6',
    type: 'video',
    category: 'adult',
    color: '#D9383A',
    language: 'zh',
    description: '成人视频与推特视频精选，支持热门、最新、长视频、搜索与原生播放',
    homepage: BASE + '/',
    domains: ['bad.news'],
    network: { mode: 'auto', origin: BASE, vpnHint: true },
    media: { mode: 'native', scope: 'session', origin: BASE },
    imageHeaders: { Referer: BASE + '/' },
    linkPatterns: ['bad\\.news/t/(\\d{3,12})'],
    idPattern: '^\\d{3,12}$',
    defaultFeed: 'hot',
    searchHint: '搜索关键词或标签',
    feeds: [
      { key: 'hot', label: '热门' },
      { key: 'new', label: '最新' },
      { key: 'better', label: '精选' },
      { key: 'score', label: '高分' },
      { key: 'long', label: '长视频' },
      { key: 'short', label: '短视频' },
    ],

    async fetchHtml(path) {
      const r = await this.http.get(BASE + path, {
        timeout: 25000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: BASE + '/',
        },
      });
      if (r.status === 404) throw Park.error('NOT_FOUND', '视频不存在');
      if (!r.ok) throw Park.error('HTTP', 'Bad.news 请求失败', { status: r.status });
      return r.body;
    },

    async feed(key, { page = 1 } = {}) {
      const p = Math.max(1, Math.floor(Number(page) || 1));
      const baseMap = {
        hot: '/sort-hot',
        new: '/sort-new',
        better: '/sort-better',
        score: '/sort-score',
        long: '/tag/long-porn',
        short: '/tag/porn',
      };
      const prefix = baseMap[key];
      if (!prefix) throw Park.error('CONFIG', '未知列表');
      const path = p === 1 ? prefix : `${prefix}/page-${p}`;
      const html = await this.fetchHtml(path);
      const doc = Park.html.parse(html);
      const items = parseList(doc);
      if (!items.length && p === 1) throw Park.error('PARSE', '未解析到视频列表');
      const hasNext = html.includes('/page-' + (p + 1));
      return { items, page: p, hasNext: hasNext && items.length > 0 };
    },

    async search({ keyword = '', page = 1 } = {}) {
      const q = String(keyword || '').trim().slice(0, 80);
      if (!q) return { items: [], page: 1, hasNext: false };
      const p = Math.max(1, Math.floor(Number(page) || 1));
      const base = '/search/q-' + encodeURIComponent(q);
      const path = p === 1 ? base : `${base}/page-${p}`;
      const html = await this.fetchHtml(path);
      const doc = Park.html.parse(html);
      const items = parseList(doc);
      const hasNext = html.includes('/page-' + (p + 1));
      return { items, page: p, hasNext: hasNext && items.length > 0 };
    },

    async detail(value, preview) {
      const id = validId(value);
      const html = await this.fetchHtml('/t/' + id);
      const doc = Park.html.parse(html);
      const video = doc.querySelector(`video[data-id="${id}"]`) || doc.querySelector('video[data-source]');
      const title =
        cleanText(doc.querySelector('h1, h3.title, .title a')) ||
        String(doc.querySelector('.share-icon')?.getAttribute('title') || '').replace(/\s+/g, ' ').trim() ||
        preview?.title ||
        ('视频 #' + id);
      const cover = safeHttps(
        video?.getAttribute('poster') ||
        doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
        preview?.cover
      );
      const author = cleanText(doc.querySelector('a.author')) || preview?.subtitle || '';
      const uploaded = doc.querySelector('time')?.getAttribute('datetime') || preview?.uploaded || '';
      const tags = [...doc.querySelectorAll('a[href^="/tag/"]')]
        .map(el => cleanText(el))
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .map(name => ({ name, keyword: name }));
      return {
        id,
        title: title.slice(0, 140),
        subtitle: author,
        cover,
        coverAspect: 16 / 9,
        url: BASE + '/t/' + id,
        mediaKind: 'video',
        chapters: null,
        ...(uploaded ? { uploaded } : {}),
        ...(tags.length ? { tags } : {}),
      };
    },

    async videos(value) {
      const id = validId(value);
      const html = await this.fetchHtml('/t/' + id);
      const doc = Park.html.parse(html);

      const sources = [];
      const seen = new Set();
      const push = (rawUrl, hintType = '') => {
        const url = safeHttps(rawUrl);
        if (!url || seen.has(url)) return;
        const isHls = hintType === 'm3u8' || /\.m3u8(?:$|\?)/i.test(url);
        const isMp4 = hintType === 'mp4' || /\.mp4(?:$|\?)/i.test(url);
        if (!isHls && !isMp4) return;
        seen.add(url);
        sources.push({
          url,
          format: isHls ? 'hls' : 'mp4',
          label: isHls ? 'HLS 原画' : 'MP4 原画',
          preferred: sources.length === 0,
        });
      };

      const targetVideo = doc.querySelector(`video[data-id="${id}"]`) || doc.querySelector('video[data-source]');
      if (targetVideo) {
        push(targetVideo.getAttribute('data-source'), String(targetVideo.getAttribute('data-type') || '').toLowerCase());
        for (const s of targetVideo.querySelectorAll('source[src]')) {
          push(s.getAttribute('src'));
        }
      }

      if (!sources.length) {
        const re = /https:\/\/video\.twimg\.com\/[^\s"'<>]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>]*)?/gi;
        let m;
        while ((m = re.exec(html)) !== null) {
          push(m[0]);
          if (sources.length >= 3) break;
        }
      }

      if (!sources.length) throw Park.error('UNSUPPORTED', '此视频暂无可用播放地址');
      return sources;
    },
  });
})();
