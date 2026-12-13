/* SexBJCam (sexbjcam.com)：韩国/亚洲 BJ 录播，支持最新、热门、分类、搜索与原生 HLS 播放。 */
(function () {
  'use strict';
  const BASE = 'https://sexbjcam.com';

  function encodeId(year, month, day, slug) {
    return `${year}-${month}-${day}--${slug}`;
  }

  function decodeId(value) {
    const raw = String(value || '').trim();
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})--([A-Za-z0-9%._~-]{1,220})$/);
    if (m) return { id: raw, path: `/${m[1]}/${m[2]}/${m[3]}/${m[4]}/` };
    const m2 = raw.match(/^(\d{4})\/(\d{2})\/(\d{2})\/([A-Za-z0-9%._~-]{1,220})\/?$/);
    if (m2) return { id: encodeId(m2[1], m2[2], m2[3], m2[4]), path: `/${m2[1]}/${m2[2]}/${m2[3]}/${m2[4]}/` };
    throw Park.error('NOT_FOUND', '录播编号无效');
  }

  function safeHttps(value, base = BASE) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const u = new URL(raw, base);
      return Park.url.parse(u.href, u.origin, [u.hostname])?.href || '';
    } catch (_) {
      return '';
    }
  }

  function safeSiteUrl(value) {
    try {
      const u = new URL(String(value || '').trim(), BASE + '/');
      if (u.protocol !== 'https:' || u.username || u.password || u.port ||
          !/(^|\.)sexbjcam\.com$/i.test(u.hostname)) return null;
      return u;
    } catch (_) {
      return null;
    }
  }

  // Standard Dean Edwards p,a,c,k,e,d unpacker (safe, no eval)
  function unpackPacker(source) {
    const out = [];
    const re = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\('((?:\\.|[^'\\])*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:\\.|[^'\\])*)'\.split\('\|'\)/g;
    const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const encodeBase = (num, base) => {
      if (num === 0) return '0';
      let n = num, s = '';
      while (n > 0) {
        s = chars[n % base] + s;
        n = Math.floor(n / base);
      }
      return s;
    };
    let m;
    while ((m = re.exec(source)) !== null) {
      let p = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
      const a = Number(m[2]);
      const c = Number(m[3]);
      const k = m[4].replace(/\\'/g, "'").split('|');
      if (!Number.isFinite(a) || a < 2 || a > 62 || !Number.isFinite(c) || c > 20000) continue;
      for (let i = c - 1; i >= 0; i--) {
        const word = k[i];
        if (!word) continue;
        const tok = encodeBase(i, a);
        p = p.replace(new RegExp('\\b' + tok + '\\b', 'g'), word);
      }
      out.push(p);
    }
    return out.join('\n');
  }

  function extractStreamsFromText(text, embedUrl) {
    const results = [];
    const seen = new Set();
    const add = (rawUrl, label, preferred = false) => {
      const cleaned = String(rawUrl || '').replace(/\\\//g, '/').trim();
      const url = safeHttps(cleaned, embedUrl);
      if (!url || seen.has(url)) return;
      if (/\/(?:ads|vast|pop|track|banner)\b/i.test(url)) return;
      const pathname = new URL(url).pathname;
      const isHls = /\.(?:m3u8|txt)(?:$|\?)/i.test(pathname) || /\/hls\d*\//i.test(pathname);
      const isMp4 = /\.mp4(?:$|\?)/i.test(pathname);
      if (!isHls && !isMp4) return;
      seen.add(url);
      results.push({
        url,
        format: isHls ? 'hls' : 'mp4',
        label: label || (isHls ? 'HLS 原画' : 'MP4 原画'),
        preferred,
        headers: { Referer: embedUrl },
      });
    };

    // 1. Check `var links = {...}` (StreamHG / recordplay.biz)
    const linksMatch = text.match(/var\s+links\s*=\s*(\{[^;]{10,4000}\})/);
    if (linksMatch) {
      try {
        const obj = JSON.parse(linksMatch[1]);
        for (const key of ['hls4', 'hls2', 'hls3', 'hls', 'mp4']) {
          if (obj[key]) add(obj[key], key.toUpperCase(), results.length === 0);
        }
      } catch (_) {}
    }

    // 2. Check jwplayer / generic file:"https://..."
    const fileRe = /\b(?:file|src|hls|mp4)\s*[:=]\s*["'](https?:\\?\/\\?\/[^"']+)["']/gi;
    let fm;
    while ((fm = fileRe.exec(text)) !== null) {
      add(fm[1], '', results.length === 0);
    }

    // 3. Direct https m3u8 / mp4 URLs
    const urlRe = /https:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/gi;
    let um;
    while ((um = urlRe.exec(text)) !== null) {
      add(um[0], '', results.length === 0);
    }

    return results;
  }

  Park.register({
    key: 'sexbjcam',
    name: 'SexBJCam',
    version: '0.1.0',
    minAppVersion: '0.13.6',
    type: 'video',
    category: 'recording',
    color: '#C92A4F',
    language: 'ko',
    description: '韩国与亚洲主播录播，支持最新、热门、分类、搜索与原生 HLS 播放',
    homepage: BASE + '/',
    domains: ['sexbjcam.com'],
    network: { mode: 'auto', origin: BASE, vpnHint: true },
    media: {
      mode: 'native',
      scope: 'session',
      origin: BASE,
      referrerDomains: ['recordplay.biz', 'video.playerrecord.cfd', 'playerrecord.cfd'],
    },
    imageHeaders: { Referer: BASE + '/' },
    linkPatterns: ['sexbjcam\\.com/(\\d{4}/\\d{2}/\\d{2}/[^/?#]+)'],
    idPattern: '^\\d{4}-\\d{2}-\\d{2}--[A-Za-z0-9%._~-]{1,220}$',
    defaultFeed: 'latest',
    searchHint: '搜索主播名、编号或关键词',
    feeds: [
      { key: 'latest', label: '最新' },
      { key: 'popular', label: '热门' },
      { key: 'korean', label: '韩国 BJ' },
      { key: 'chinese', label: '中文主播' },
    ],

    resolveLink(raw) {
      return decodeId(raw).id;
    },

    async fetchText(url, referer = BASE + '/') {
      const r = await this.http.get(url, {
        timeout: 25000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: referer,
        },
      });
      if (r.status === 404) throw Park.error('NOT_FOUND', '录播不存在');
      if (!r.ok) throw Park.error('HTTP', 'SexBJCam 请求失败', { status: r.status });
      return r.body;
    },

    parseCards(doc) {
      const items = [], seen = new Set();
      for (const article of doc.querySelectorAll('article.loop-video, article.thumb-block')) {
        const a = article.querySelector('a[href]');
        const u = safeSiteUrl(a?.getAttribute('href'));
        const m = u?.pathname.match(/^\/(\d{4})\/(\d{2})\/(\d{2})\/([^/]+)\/?$/);
        if (!u || !m) continue;
        const id = encodeId(m[1], m[2], m[3], m[4]);
        if (seen.has(id)) continue;
        seen.add(id);

        const img = article.querySelector('img');
        const cover = safeHttps(
          article.getAttribute('data-main-thumb') ||
          img?.getAttribute('data-src') ||
          img?.getAttribute('data-original') ||
          img?.getAttribute('src')
        );
        const title = String(
          a.getAttribute('title') ||
          Park.html.text(article.querySelector('.entry-header')) ||
          img?.getAttribute('alt') ||
          m[4]
        ).trim();
        const duration = Park.html.text(article.querySelector('.duration'));
        const viewsText = Park.html.text(article.querySelector('.views')).replace(/[^\d]/g, '');
        items.push({
          id,
          title,
          cover,
          coverAspect: 16 / 9,
          url: u.href,
          mediaKind: 'video',
          uploaded: `${m[1]}-${m[2]}-${m[3]}`,
          ...(duration ? { duration } : {}),
          ...(viewsText ? { views: Number(viewsText) } : {}),
        });
      }
      return items;
    },

    async listPage(basePath, query, page) {
      const p = Math.max(1, Math.floor(Number(page) || 1));
      let url = BASE + basePath.replace(/\/$/, '') + (p > 1 ? '/page/' + p + '/' : '/');
      if (query) url += (url.includes('?') ? '&' : '?') + query;
      const html = await this.fetchText(url);
      const doc = Park.html.parse(html);
      const items = this.parseCards(doc);
      if (!items.length && p === 1 && !query?.startsWith('s=')) {
        throw Park.error('PARSE', '未解析到录播列表');
      }
      const hasNext =
        !!doc.querySelector('link[rel="next"], .pagination a.next, a.next.page-numbers') ||
        html.includes('/page/' + (p + 1) + '/');
      return { items, page: p, hasNext: hasNext && items.length > 0 };
    },

    async feed(key, { page = 1 } = {}) {
      if (key === 'latest') return this.listPage('/', 'filter=latest', page);
      if (key === 'popular') return this.listPage('/', 'filter=most-viewed', page);
      if (key === 'korean') return this.listPage('/category/korean-bj/', '', page);
      if (key === 'chinese') return this.listPage('/category/chinese-gril/', '', page);
      throw Park.error('CONFIG', '未知列表');
    },

    async search({ keyword = '', page = 1 } = {}) {
      const q = String(keyword || '').trim().slice(0, 80);
      if (!q) return { items: [], page: 1, hasNext: false };
      const params = new URLSearchParams({ s: q });
      return this.listPage('/', params.toString(), page);
    },

    async detail(value, preview) {
      const { id, path } = decodeId(value);
      const url = BASE + path;
      const html = await this.fetchText(url);
      const doc = Park.html.parse(html);
      const title = Park.html.text(doc.querySelector('h1.entry-title, h1')) || preview?.title || id;
      const cover = safeHttps(
        doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
        preview?.cover
      );
      const tags = [...doc.querySelectorAll('.tags-list a, a[rel="tag"], .video-tags a')]
        .map(el => Park.html.text(el))
        .filter(Boolean)
        .map(name => ({ name, keyword: name }));
      return {
        id,
        title,
        cover,
        coverAspect: 16 / 9,
        url,
        mediaKind: 'video',
        chapters: null,
        ...(preview?.duration ? { duration: preview.duration } : {}),
        ...(tags.length ? { tags } : {}),
      };
    },

    async resolveEmbed(embedUrl, detailUrl) {
      const html = await this.fetchText(embedUrl, detailUrl);
      const u = new URL(embedUrl);

      // Case 1: StreamOrigin (e.g. video.playerrecord.cfd/e/<code>)
      if (/streamorigin|so-play/i.test(html) || /playerrecord/i.test(u.hostname)) {
        const soMatch = html.match(/<script[^>]+id=["']so-play["'][^>]*>([\s\S]*?)<\/script>/i);
        if (soMatch?.[1]) {
          try {
            const j = JSON.parse(soMatch[1]);
            const hls = safeHttps(j?.data?.hls, embedUrl);
            const mp4 = safeHttps(j?.data?.mp4, embedUrl);
            const list = [];
            if (hls) list.push({ url: hls, format: 'hls', label: 'HLS 原画', preferred: true, headers: { Referer: embedUrl } });
            if (mp4) list.push({ url: mp4, format: 'mp4', label: 'MP4 原画', preferred: !hls, headers: { Referer: embedUrl } });
            if (list.length) return list;
          } catch (_) {}
        }
        // Two-step StreamOrigin ad-gate token -> /e/<code>?ad=<token>
        const adMatch = html.match(/\\"ad\\":\\"([^\\"]+)\\"/) || html.match(/"ad":"([^"]+)"/);
        if (adMatch?.[1]) {
          const nextUrl = `${u.origin}${u.pathname}?ad=${encodeURIComponent(adMatch[1])}`;
          const html2 = await this.fetchText(nextUrl, embedUrl);
          const soMatch2 = html2.match(/<script[^>]+id=["']so-play["'][^>]*>([\s\S]*?)<\/script>/i);
          if (soMatch2?.[1]) {
            try {
              const j2 = JSON.parse(soMatch2[1]);
              const hls = safeHttps(j2?.data?.hls, embedUrl);
              const mp4 = safeHttps(j2?.data?.mp4, embedUrl);
              const list = [];
              if (hls) list.push({ url: hls, format: 'hls', label: 'HLS 原画', preferred: true, headers: { Referer: embedUrl } });
              if (mp4) list.push({ url: mp4, format: 'mp4', label: 'MP4 原画', preferred: !hls, headers: { Referer: embedUrl } });
              if (list.length) return list;
            } catch (_) {}
          }
          const direct2 = extractStreamsFromText(html2, embedUrl);
          if (direct2.length) return direct2;
        }
      }

      // Case 2: StreamHG / XFileSharing (e.g. recordplay.biz/e/<code>)
      const unpacked = unpackPacker(html);
      if (unpacked) {
        const streams = extractStreamsFromText(unpacked, embedUrl);
        if (streams.length) return streams;
      }

      // Case 3: Direct fallback in embed HTML
      return extractStreamsFromText(html, embedUrl);
    },

    async videos(value) {
      const { path } = decodeId(value);
      const detailUrl = BASE + path;
      const html = await this.fetchText(detailUrl);
      const doc = Park.html.parse(html);

      // Collect candidate player iframes (case-insensitive to handle uppercase <IFRAME SRC=...>)
      const embeds = [];
      const addEmbed = raw => {
        const src = String(raw || '').trim();
        if (!src || src.startsWith('javascript:')) return;
        const u = safeHttps(src, detailUrl);
        if (!u) return;
        if (/trackwilltrk|magsrv|exoclick|doubleclick|googlesyndication/i.test(u)) return;
        if (!embeds.includes(u)) embeds.push(u);
      };
      for (const iframe of doc.querySelectorAll('iframe')) {
        addEmbed(iframe.getAttribute('src') || iframe.getAttribute('SRC') || iframe.getAttribute('data-src'));
      }
      const iframeRe = /<iframe\b[^>]*\bsrc\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/gi;
      let im;
      while ((im = iframeRe.exec(html)) !== null) {
        addEmbed(im[1] || im[2]);
      }

      for (const embedUrl of embeds) {
        try {
          const streams = await this.resolveEmbed(embedUrl, detailUrl);
          if (streams.length) return streams;
        } catch (_) {}
      }

      // Fallback: check inline video tags on detail page
      const inlineStreams = extractStreamsFromText(html, detailUrl);
      if (inlineStreams.length) return inlineStreams;

      throw Park.error('UNSUPPORTED', '此录播暂无可用播放地址');
    },
  });
})();
