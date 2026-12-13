/* 134X (134x.com)：推特长视频聚合，支持热门、精选、搜索与多清晰度原生播放。 */
(function () {
  'use strict';
  const BASE = 'https://134x.com';

  function validId(value) {
    const id = String(value || '').trim();
    if (!/^\d{10,25}$/.test(id)) throw Park.error('NOT_FOUND', '视频编号无效');
    return id;
  }

  function decodeJsString(raw) {
    if (!raw) return '';
    try {
      return JSON.parse('"' + raw.replace(/\\/g, '\\').replace(/\r/g, '\\r').replace(/\n/g, '\\n') + '"');
    } catch (_) {
      return raw
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '')
        .replace(/\\t/g, ' ')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\')
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    }
  }

  function extractStringField(block, field) {
    const re = new RegExp('\\b' + field + ':"((?:\\\\.|[^"\\\\])*)"');
    const m = re.exec(block);
    return m ? decodeJsString(m[1]) : '';
  }

  function extractNumberField(block, field) {
    const re = new RegExp('\\b' + field + ':(\\d+)');
    const m = re.exec(block);
    return m ? Number(m[1]) : 0;
  }

  function safeHttps(url) {
    try {
      const u = new URL(String(url || '').trim());
      return Park.url.parse(u.href, u.origin, [u.hostname])?.href || '';
    } catch (_) {
      return '';
    }
  }

  function cleanTitle(text, name, tweetId) {
    const firstLine = String(text || '')
      .replace(/https?:\/\/t\.co\/\S+/g, '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .find(Boolean) || '';
    const title = firstLine.replace(/\s+/g, ' ').trim();
    if (title) return title.slice(0, 120);
    return (name ? name + ' - ' : '') + tweetId;
  }

  function extractTags(text) {
    const out = [], seen = new Set();
    const re = /#([^\s#@/\\.,!?;:()\[\]{}"'<>]{1,32})/g;
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      const tag = m[1].trim();
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        out.push({ name: tag, keyword: tag });
      }
      if (out.length >= 20) break;
    }
    return out;
  }

  function parseTweetsFromHtml(html) {
    const items = [];
    const seen = new Set();
    // Locate each TanStack Start hydrated tweet object starting with id:"...",name:"...",...,tweetId:"..."
    const re = /\{id:"[0-9a-f]{16,32}",name:"/g;
    const starts = [];
    let m;
    while ((m = re.exec(html)) !== null) starts.push(m.index);

    for (let i = 0; i < starts.length; i++) {
      const start = starts[i];
      const end = Math.min(html.length, i + 1 < starts.length ? starts[i + 1] : start + 4000);
      const block = html.slice(start, end);
      const tweetId = extractStringField(block, 'tweetId');
      if (!/^\d{10,25}$/.test(tweetId) || seen.has(tweetId)) continue;
      seen.add(tweetId);

      const name = extractStringField(block, 'name');
      const screenName = extractStringField(block, 'screenName');
      const profileImage = safeHttps(extractStringField(block, 'profileImage'));
      const text = extractStringField(block, 'text');
      const media = safeHttps(extractStringField(block, 'media'));
      const posterUrl = safeHttps(extractStringField(block, 'posterUrl'));
      const durationMillis = extractNumberField(block, 'durationMillis');
      const playTimes = extractNumberField(block, 'playTimes');
      const postAt = extractStringField(block, 'postAt');

      // Extract videoVariants & hlsUrls inside this block
      const variants = [];
      const vRe = /url:"(https:\/\/video\.twimg\.com\/[^"]+)",width:(\d+),height:(\d+),bitrate:(\d+)/g;
      let vm;
      while ((vm = vRe.exec(block)) !== null) {
        const u = safeHttps(vm[1]);
        if (u) variants.push({ url: u, width: Number(vm[2]), height: Number(vm[3]), bitrate: Number(vm[4]) });
      }
      const hlsUrls = [];
      const hRe = /"(https:\/\/video\.twimg\.com\/[^"]+\.m3u8[^"]*)"/g;
      let hm;
      while ((hm = hRe.exec(block)) !== null) {
        const u = safeHttps(hm[1]);
        if (u && !hlsUrls.includes(u)) hlsUrls.push(u);
      }

      const cover = posterUrl || profileImage;
      items.push({
        id: tweetId,
        title: cleanTitle(text, name, tweetId),
        subtitle: screenName ? (name + ' (@' + screenName + ')') : name,
        cover,
        coverAspect: 16 / 9,
        url: BASE + '/video/' + tweetId,
        duration: durationMillis > 0 ? Math.round(durationMillis / 1000) : 0,
        views: playTimes || undefined,
        uploaded: postAt,
        description: text,
        tags: extractTags(text),
        mediaKind: 'video',
        chapters: null,
        _media: media,
        _variants: variants,
        _hlsUrls: hlsUrls,
      });
    }
    return items;
  }

  function stripInternal(item) {
    const out = { ...item };
    delete out._media;
    delete out._variants;
    delete out._hlsUrls;
    return out;
  }

  function parseDetailFromHtml(html, id) {
    // On /video/<id>, tweet object might appear without `name` right before `tweetId`
    const idx = html.indexOf('tweetId:"' + id + '"');
    if (idx === -1) return null;
    const block = html.slice(Math.max(0, idx - 600), Math.min(html.length, idx + 4500));
    const name = extractStringField(block, 'name');
    const screenName = extractStringField(block, 'screenName');
    const profileImage = safeHttps(extractStringField(block, 'profileImage'));
    const text = extractStringField(block, 'text');
    const media = safeHttps(extractStringField(block, 'media'));
    const posterUrl = safeHttps(extractStringField(block, 'posterUrl'));
    const durationMillis = extractNumberField(block, 'durationMillis');
    const playTimes = extractNumberField(block, 'playTimes');
    const postAt = extractStringField(block, 'postAt');

    const variants = [];
    const vRe = /url:"(https:\/\/video\.twimg\.com\/[^"]+)",width:(\d+),height:(\d+),bitrate:(\d+)/g;
    let vm;
    while ((vm = vRe.exec(block)) !== null) {
      const u = safeHttps(vm[1]);
      if (u) variants.push({ url: u, width: Number(vm[2]), height: Number(vm[3]), bitrate: Number(vm[4]) });
    }
    const hlsUrls = [];
    const hRe = /"(https:\/\/video\.twimg\.com\/[^"]+\.m3u8[^"]*)"/g;
    let hm;
    while ((hm = hRe.exec(block)) !== null) {
      const u = safeHttps(hm[1]);
      if (u && !hlsUrls.includes(u)) hlsUrls.push(u);
    }

    return {
      id,
      title: cleanTitle(text, name, id),
      subtitle: screenName ? (name + ' (@' + screenName + ')') : name,
      cover: posterUrl || profileImage,
      coverAspect: 16 / 9,
      url: BASE + '/video/' + id,
      duration: durationMillis > 0 ? Math.round(durationMillis / 1000) : 0,
      views: playTimes || undefined,
      uploaded: postAt,
      description: text,
      tags: extractTags(text),
      mediaKind: 'video',
      chapters: null,
      _media: media,
      _variants: variants,
      _hlsUrls: hlsUrls,
    };
  }

  Park.register({
    key: 'x134',
    name: '134X',
    version: '0.1.0',
    minAppVersion: '0.13.6',
    type: 'video',
    category: 'adult',
    color: '#1DA1F2',
    language: 'zh',
    description: '推特成人长视频聚合，支持热门、精选、搜索与多清晰度原生播放',
    homepage: BASE + '/',
    domains: ['134x.com'],
    network: { mode: 'auto', vpnHint: true },
    media: { mode: 'native', scope: 'session', origin: BASE },
    imageHeaders: { Referer: BASE + '/' },
    linkPatterns: ['134x\\.com/video/(\\d{10,25})'],
    idPattern: '^\\d{10,25}$',
    defaultFeed: 'popular',
    searchHint: '搜索关键词、番号、女优或标签',
    feeds: [
      { key: 'popular', label: '热门' },
      { key: 'featured', label: '精选' },
    ],

    async fetchHtml(path, params) {
      const r = await this.http.get(BASE + path, {
        params,
        timeout: 25000,
        headers: { Referer: BASE + '/' },
      });
      if (r.status === 404) throw Park.error('NOT_FOUND', '视频不存在');
      if (!r.ok) throw Park.error('HTTP', '134X 请求失败', { status: r.status });
      return r.body;
    },

    async feed(key, { page = 1 } = {}) {
      const p = Math.max(1, Math.floor(Number(page) || 1));
      const path = key === 'popular' ? '/popular' : key === 'featured' ? '/featured' : null;
      if (!path) throw Park.error('CONFIG', '未知列表');
      const html = await this.fetchHtml(path, p > 1 ? { page: p } : undefined);
      const items = parseTweetsFromHtml(html).map(stripInternal);
      if (!items.length && p === 1) throw Park.error('PARSE', '未解析到视频列表');
      return { items, page: p, hasNext: items.length >= 10 };
    },

    async search({ keyword = '', page = 1 } = {}) {
      const q = String(keyword || '').trim().slice(0, 100);
      if (!q) return { items: [], page: 1, hasNext: false };
      const p = Math.max(1, Math.floor(Number(page) || 1));
      const html = await this.fetchHtml('/search', p > 1 ? { q, page: p } : { q });
      const items = parseTweetsFromHtml(html).map(stripInternal);
      return { items, page: p, hasNext: items.length >= 10 };
    },

    async detail(value) {
      const id = validId(value);
      const html = await this.fetchHtml('/video/' + id);
      const parsed = parseDetailFromHtml(html, id);
      if (!parsed) throw Park.error('NOT_FOUND', '视频不存在');
      return stripInternal(parsed);
    },

    async videos(value) {
      const id = validId(value);
      const html = await this.fetchHtml('/video/' + id);
      const parsed = parseDetailFromHtml(html, id);
      if (!parsed) throw Park.error('NOT_FOUND', '视频不存在');

      const sources = [];
      const seen = new Set();
      const push = (url, format, label, quality) => {
        if (!url || seen.has(url)) return;
        seen.add(url);
        sources.push({ url, format, label, quality });
      };

      // Primary media URL (usually highest quality mp4 or m3u8)
      if (parsed._media) {
        const isHls = /\.m3u8(?:$|\?)/i.test(parsed._media);
        const dimMatch = parsed._media.match(/\/(\d{3,4})x(\d{3,4})\//);
        const q = dimMatch ? Math.min(Number(dimMatch[1]), Number(dimMatch[2])) : (isHls ? 1080 : 720);
        push(parsed._media, isHls ? 'hls' : 'mp4', isHls ? 'HLS 原画' : (q + 'p'), q);
      }

      // HLS streams
      for (const hls of parsed._hlsUrls) {
        push(hls, 'hls', 'HLS 自适应', 1080);
      }

      // Video variants sorted by bitrate/resolution
      const sortedVariants = [...parsed._variants].sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      for (const v of sortedVariants) {
        const q = Math.min(v.width || 0, v.height || 0) || v.height || 480;
        push(v.url, 'mp4', q + 'p', q);
      }

      if (!sources.length) throw Park.error('UNSUPPORTED', '此视频暂无可用播放地址');
      sources.sort((a, b) => (b.quality || 0) - (a.quality || 0));
      sources[0].preferred = true;
      return sources;
    },
  });
})();
