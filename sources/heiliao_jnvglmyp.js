/* 黑料网 jnvglmyp.cc 独立线路插件：支持吃瓜图文、分类、标签、搜索、加密图片解码与多线路 HLS 视频播放。 */
(function () {
  'use strict';
  const BASE = 'https://www.jnvglmyp.cc';
  const DOMAIN = 'jnvglmyp.cc';
  const catalogCache = new Map();
  const text = node => Park.html.text(node);

  function imageUrl(value, base = BASE) {
    try {
      if (!value) return '';
      const url = new URL(String(value || '').trim(), base);
      return Park.url.parse(url.href, base, [url.hostname])?.href || '';
    } catch (_) {
      return '';
    }
  }

  function idValue(value) {
    const id = String(value || '').trim();
    if (!/^[1-9]\d{0,14}$/.test(id)) throw Park.error('NOT_FOUND', '内容不存在');
    return id;
  }

  function pageValue(value) {
    const page = Number(value ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw Park.error('CONFIG', '页码无效');
    return page;
  }

  function itemId(href) {
    try {
      const url = new URL(href, BASE);
      if (url.origin !== BASE) return '';
      return /^\/archives\/([1-9]\d{0,14})(?:\.html|\/)$/i.exec(url.pathname)?.[1] || '';
    } catch (_) {
      return '';
    }
  }

  function image(node) {
    if (!node) return '';
    const preferred = ['x-bg-loader-url', 'z-bg-loader-url', 'z-image-loader-url', 'data-src', 'data-original', 'src'];
    for (const name of preferred) {
      const value = node.getAttribute(name);
      if (value && !/\/(?:zw|placeholder)\.(?:png|gif)/i.test(value)) {
        const url = imageUrl(value);
        if (url) return url;
      }
    }
    return '';
  }

  const playerSelector = '.dplayer, [data-video_id][config], [data-video_id][data-config]';
  const ignoredContent = 'script, style, iframe, nav, form, template, noscript, svg, .post-actions, .post-near, .hot-news-section, .content-tabs, .tags, .article-download, .article-ads-btn, .txt-apps';

  function parsePlayer(node) {
    const id = node.getAttribute('data-video_id') || '';
    if (!/^[1-9]\d{0,20}(?:_\d{1,8})?$/.test(id)) throw Park.error('PARSE', '视频参数无效');
    let data = {};
    try {
      data = JSON.parse(node.getAttribute('data-config') || node.getAttribute('config') || '{}');
    } catch (_) {}
    const lines = [];
    const seen = new Set();
    const pushLine = (rawUrl, label) => {
      const url = imageUrl(rawUrl);
      if (!url || seen.has(url)) return;
      const pathname = new URL(url).pathname;
      const format = /\.m3u8$/i.test(pathname) ? 'hls' : /\.mp4$/i.test(pathname) ? 'mp4' : '';
      if (!format) return;
      seen.add(url);
      lines.push({ url, format, label: label || ('线路 ' + (lines.length + 1)) });
    };
    pushLine(data?.video?.url, '默认线路');
    if (Array.isArray(data?.video?.urls)) {
      for (const entry of data.video.urls) {
        pushLine(entry?.url, entry?.name || '');
      }
    }
    const preview = imageUrl(
      data?.video?.pic || data?.video?.poster || data?.pic || data?.poster ||
      node.getAttribute('poster') || node.getAttribute('data-poster')
    );
    return { id, lines, preview };
  }

  function articleBody(doc) {
    const root = doc.querySelector('.detail-page .editormd-preview') || doc.querySelector('.editormd-preview');
    if (!root) throw Park.error('PARSE', '正文解析失败');
    const blocks = [], videos = new Map();
    let ended = false, pending = '';

    function flush() {
      const value = pending.replace(/\s+/g, ' ').trim();
      if (value) blocks.push({ type: 'text', text: value });
      pending = '';
    }

    function walk(node, inText = false) {
      if (node.nodeType === 3) {
        if (inText) pending += node.textContent || '';
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.hasAttribute('data-reading-content-end')) { ended = true; return; }
      if (node.matches(ignoredContent)) return;
      const tag = node.tagName.toUpperCase();
      if (tag === 'BLOCKQUOTE' && node.querySelectorAll('a[href^="https://"]').length > 1) return;
      if (node.matches(playerSelector)) {
        flush();
        try {
          const video = parsePlayer(node);
          videos.set(video.id, video);
          blocks.push({ type: 'video', id: video.id, preview: video.preview });
        } catch (_) {}
        return;
      }
      if (tag === 'IMG') {
        if (!inText && node.parentElement !== root && !node.closest('figure') && !node.closest('p')) return;
        flush();
        const url = image(node);
        if (url) blocks.push({ type: 'image', url });
        return;
      }
      if (inText && tag === 'BR') { pending += ' '; return; }
      const paragraph = /^(P|BLOCKQUOTE|H[1-6]|LI|FIGCAPTION)$/.test(tag);
      if (paragraph) flush();
      for (const child of node.childNodes || []) {
        walk(child, inText || paragraph);
        if (ended) break;
      }
      if (paragraph) flush();
    }

    for (const child of root.children || []) {
      walk(child);
      if (ended) break;
    }
    flush();
    return { root, blocks, videos };
  }

  Park.register({
    key: 'heiliao_jnvglmyp',
    name: '黑料网 (jnvglmyp)',
    version: '0.1.0',
    minAppVersion: '0.13.6',
    type: 'article',
    category: 'feed',
    color: '#3B7A6E',
    language: 'zh',
    description: '黑料网 jnvglmyp.cc 独立镜像线路，支持分类、标签、搜索、加密图解码与视频',
    homepage: BASE + '/',
    domains: [DOMAIN],
    network: { mode: 'native', vpnHint: true },
    imageDecrypt: { type: 'aes-cbc', key: 'f5d965df75336270', iv: '97b60394abc2fbe1' },
    media: { mode: 'native', scope: 'session', origin: BASE },
    linkPatterns: ['(?:www\\.)?jnvglmyp\\.cc/archives/([1-9]\\d{0,14})(?:\\.html|/)(?:[?#]|$)'],
    idPattern: '^([1-9]\\d{0,14})$',
    defaultFeed: 'recommend',
    searchHint: '搜索网红、关键词或吃瓜事件',
    feeds: [
      { key: 'recommend', label: '推荐' },
      {
        key: 'category',
        label: '分类',
        options: [{ key: 'category', label: '分类', type: 'select', default: '/hlcg/', dynamic: true, values: [] }],
      },
    ],

    async document(path) {
      const url = new URL(path, BASE).href;
      const res = await this.http.get(url, {
        timeout: 20000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: BASE + '/',
        },
      });
      this.http.ensureOk(res);
      return Park.html.parse(res.body);
    },

    async filterOptions(request) {
      if (request.scope !== 'feed' || request.filter !== 'category') {
        throw Park.error('CONFIG', '参数无效');
      }
      const cached = catalogCache.get('category');
      if (cached && Date.now() - cached.at < 120000) return cached.values;
      const doc = await this.document('/');
      const found = new Map();
      for (const node of doc.querySelectorAll('a.category-nav__link, nav a[href]')) {
        let u;
        try { u = new URL(node.getAttribute('href'), BASE); } catch (_) { continue; }
        if (u.origin !== BASE || u.search || u.hash) continue;
        if (!/^\/[a-z0-9_-]{2,20}\/$/i.test(u.pathname)) continue;
        if (/^\/(?:index|static|search|archives|tags|aitech)\//i.test(u.pathname)) continue;
        const label = text(node);
        if (label && label.length <= 24) found.set(u.pathname, label);
      }
      const values = [...found].map(([value, label]) => ({ value, label }));
      if (!values.length) {
        values.push(
          { value: '/hlcg/', label: '黑料吃瓜' },
          { value: '/jrrs/', label: '今日热搜' },
          { value: '/jqrm/', label: '近期热门' },
          { value: '/whhl/', label: '网红黑料' },
          { value: '/fczq/', label: '反差专区' },
          { value: '/xycg/', label: '校园吃瓜' }
        );
      }
      catalogCache.set('category', { at: Date.now(), values });
      return values;
    },

    cards(doc, page) {
      const items = [], seen = new Set();
      for (const card of doc.querySelectorAll('.video-item, a.result-item[href*="/archives/"]')) {
        const link = card.matches('a[href]') ? card : card.querySelector('a[href*="/archives/"]');
        const id = itemId(link?.getAttribute('href'));
        const title = text(card.querySelector('.title, .result-title, h3'));
        if (!id || !title || seen.has(id)) continue;
        seen.add(id);
        items.push({
          id,
          title,
          cover: image(card.querySelector('img')),
          mediaKind: 'article',
        });
      }
      if (!items.length && page === 1 && !doc.querySelector('.pagination, .video-list, .search-list')) {
        throw Park.error('PARSE', '未解析到文章列表');
      }
      const hasNext = !!doc.querySelector('link[rel="next"], .pagination a.next, a[href*="/page/' + (page + 1) + '/"]');
      return { items, page, hasNext: hasNext && items.length > 0 };
    },

    async feed(key, { page = 1, options = {} } = {}) {
      const p = pageValue(page);
      let basePath = '/';
      if (key === 'category') {
        const chosen = String(options.category || '/hlcg/').trim();
        if (!/^\/[a-z0-9_-]{1,30}\/$/i.test(chosen)) throw Park.error('CONFIG', '分类参数无效');
        basePath = chosen;
      } else if (key !== 'recommend') {
        throw Park.error('CONFIG', '未知列表');
      }
      const path = p === 1 ? basePath : (basePath === '/' ? `/page/${p}/` : `${basePath}page/${p}/`);
      return this.cards(await this.document(path), p);
    },

    async search({ keyword = '', page = 1 } = {}) {
      const p = pageValue(page);
      const q = String(keyword || '').trim().slice(0, 120);
      if (!q) return { items: [], page: 1, hasNext: false };
      const res = await this.http.post(BASE + '/index/search_article', {
        form: { word: q, page: p, oauth_type: 'web' },
        readOnly: true,
        timeout: 20000,
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Referer: BASE + '/index/search',
        },
      });
      this.http.ensureOk(res);
      let body;
      try { body = res.json(); } catch (_) { throw Park.error('PARSE', '搜索结果无效'); }
      const data = body?.data;
      if (body?.code !== 0 || !Array.isArray(data?.list)) throw Park.error('PARSE', '搜索结果无效');
      const items = [];
      for (const row of data.list) {
        if (!row || Number(row.is_ad) === 1 || !/^[1-9]\d{0,14}$/.test(String(row.id)) || !row.title) continue;
        items.push({
          id: String(row.id),
          title: String(row.title).trim(),
          cover: imageUrl(row.thumb),
          mediaKind: 'article',
        });
      }
      return { items, page: p, hasNext: p < Number(data.total_page || 0) };
    },

    async detail(value) {
      const id = idValue(value);
      const path = `/archives/${id}/`;
      const doc = await this.document(path);
      const title = text(doc.querySelector('h1.detail-title, h1'));
      const { root, blocks } = articleBody(doc);
      if (!title || !blocks.length) throw Park.error('PARSE', '文章内容为空');

      const tagLinks = [];
      for (const node of root.querySelectorAll('.tags a[href*="/tag/"]')) {
        try {
          const tagUrl = new URL(node.getAttribute('href'), BASE);
          const name = text(node);
          if (tagUrl.origin === BASE && /^\/tag\/[^/]+\/$/.test(tagUrl.pathname) && name &&
              !tagLinks.some(x => x.url.endsWith(tagUrl.pathname))) {
            tagLinks.push({ name, url: BASE + tagUrl.pathname });
          }
        } catch (_) {}
      }

      const standardCover = imageUrl(doc.querySelector('meta[itemprop="image"], meta[property="og:image"]')?.getAttribute('content'));
      const bodyCover = blocks.find(b => b.type === 'image')?.url || '';
      return {
        id,
        title,
        url: BASE + path,
        blocks,
        tags: tagLinks.map(t => t.name),
        tagLinks,
        mediaKind: 'article',
        uploaded: doc.querySelector('meta[itemprop="datePublished"]')?.getAttribute('content') || '',
        cover: standardCover || bodyCover,
        coverImages: blocks.filter(b => b.type === 'image').map(b => b.url).slice(0, 6),
      };
    },

    async searchLink(value, { page = 1 } = {}) {
      const p = pageValue(page);
      const parsed = Park.url.parse(value, BASE, [DOMAIN]);
      if (!parsed || parsed.search || !/^\/tag\/[^/]+\/$/.test(parsed.pathname)) {
        throw Park.error('CONFIG', '标签链接无效');
      }
      const path = parsed.pathname + (p === 1 ? '' : 'page/' + p + '/');
      return this.cards(await this.document(path), p);
    },

    async videos(value, episodeId) {
      const id = idValue(value);
      const episode = String(episodeId || '');
      if (!/^[1-9]\d{0,20}(?:_\d{1,8})?$/.test(episode)) throw Park.error('NOT_FOUND', '视频不存在');
      const doc = await this.document(`/archives/${id}/`);
      const video = articleBody(doc).videos.get(episode);
      if (!video || !video.lines.length) throw Park.error('UNSUPPORTED', '该视频暂无可用播放线路');
      return video.lines.map((line, idx) => ({
        quality: 0,
        label: line.label,
        url: line.url,
        format: line.format,
        preferred: idx === 0,
        headers: { Referer: `${BASE}/archives/${id}/` },
      }));
    },
  });
})();
