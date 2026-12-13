/* Cosers爱 (coserslove.com)：二次元 Cosplay 高清写真图集，支持最新、分类、搜索与整套阅读。 */
(function () {
  'use strict';
  const BASE = 'https://coserslove.com';
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function validId(value) {
    const id = String(value || '').trim();
    if (!UUID_RE.test(id)) throw Park.error('NOT_FOUND', '图集编号无效');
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

  function parseJsonLdList(doc) {
    const items = [];
    const seen = new Set();

    // Primary: DOM album cards (24 per page)
    for (const a of doc.querySelectorAll('a[href*="/album/"]')) {
      const m = String(a.getAttribute('href') || '').match(/\/album\/([0-9a-f-]{36})/i);
      const id = m?.[1];
      if (!id || seen.has(id)) continue;
      const img = a.querySelector('img');
      const title = String(
        a.getAttribute('aria-label') ||
        a.getAttribute('title') ||
        img?.getAttribute('alt') ||
        Park.html.text(a.querySelector('h2, h3, .title')) ||
        Park.html.text(a)
      ).trim();
      const cover = safeHttps(img?.getAttribute('data-src') || img?.getAttribute('src'));
      if (!title || !cover) continue;
      seen.add(id);
      items.push({
        id,
        title,
        cover,
        coverAspect: 3 / 4,
        url: BASE + '/album/' + id,
      });
    }

    // Supplement / Fallback: JSON-LD ItemList
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try { data = JSON.parse(s.textContent || ''); } catch (_) { continue; }
      const list = data?.mainEntity?.itemListElement || data?.itemListElement;
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        const it = entry?.item || entry;
        const m = String(it?.url || '').match(/\/album\/([0-9a-f-]{36})/i);
        const id = m?.[1];
        const title = String(it?.name || '').trim();
        if (!id || !title || seen.has(id)) continue;
        seen.add(id);
        items.push({
          id,
          title,
          cover: safeHttps(it?.image),
          coverAspect: 3 / 4,
          url: BASE + '/album/' + id,
        });
      }
    }
    return items;
  }

  function extractAlbumImages(html, id) {
    // Collect all pic URLs for this album, deduplicating by image UUID and preferring xl > lg > md
    const byPicId = new Map();
    const re = new RegExp('https://img\\.coserslove\\.com/pic/' + id + '/([0-9a-f-]{36})/([a-z0-9_.-]+\\.(?:avif|webp|jpe?g|png))', 'gi');
    const rank = file => {
      const f = file.toLowerCase();
      if (f.startsWith('xl.')) return 4;
      if (f.startsWith('lg.')) return 3;
      if (f.startsWith('md.')) return 2;
      if (f.startsWith('sm.')) return 1;
      return 3;
    };
    let m;
    while ((m = re.exec(html)) !== null) {
      const picId = m[1].toLowerCase();
      const file = m[2];
      const url = safeHttps(m[0]);
      if (!url) continue;
      const r = rank(file);
      const prev = byPicId.get(picId);
      if (!prev || r > prev.rank) {
        byPicId.set(picId, { url, rank: r });
      }
    }
    return [...byPicId.values()].map(x => ({ url: x.url }));
  }

  Park.register({
    key: 'coserslove',
    name: 'Cosers爱',
    version: '0.1.0',
    minAppVersion: '0.13.6',
    type: 'comic',
    category: 'gallery',
    color: '#F45B9A',
    language: 'zh',
    description: '二次元 Cosplay 高清图集，支持分类、搜索与整套阅读（详情页如遇盾请点确认）',
    homepage: BASE + '/',
    domains: ['coserslove.com'],
    network: { mode: 'auto', origin: BASE, vpnHint: true },
    imageHeaders: { Referer: BASE + '/' },
    linkPatterns: ['coserslove\\.com/album/([0-9a-f-]{36})'],
    idPattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
    defaultFeed: 'latest',
    searchHint: '搜索 Coser、角色或作品名',
    feeds: [
      { key: 'latest', label: '最新' },
      {
        key: 'category',
        label: '分类',
        options: [{
          key: 'category',
          label: '分类',
          type: 'select',
          default: 'cosplay',
          values: [
            { value: 'cosplay', label: 'Cosplay' },
            { value: 'yuanshen', label: '原神' },
            { value: 'bilanhangxian', label: '碧蓝航线' },
            { value: 'fategrandorder', label: 'FGO' },
            { value: 'xiezhen', label: '写真' },
            { value: 'yuanchuang', label: '原创' },
            { value: 'dongman', label: '动漫' },
            { value: 'qita', label: '其他' },
          ],
        }],
      },
    ],

    async fetchHtml(path, useBrowser = false) {
      const r = await this.http.get(BASE + path, {
        ...(useBrowser ? { mode: 'browser', origin: BASE } : {}),
        timeout: 25000,
        headers: { Referer: BASE + '/' },
      });
      if (r.status === 404) throw Park.error('NOT_FOUND', '图集不存在');
      if (r.status === 403 && /Just a moment|cf-mitigated|challenge/i.test(r.body || '')) {
        throw Park.error('CLOUDFLARE', '需要通过站点验证，请点击确认', { url: BASE + path });
      }
      if (!r.ok) throw Park.error('HTTP', 'Cosers爱 请求失败', { status: r.status });
      return r.body;
    },

    async feed(key, { page = 1, options = {} } = {}) {
      const p = Math.max(1, Math.floor(Number(page) || 1));
      let path;
      if (key === 'latest') {
        path = p === 1 ? '/' : '/page/' + p;
      } else if (key === 'category') {
        const slug = String(options.category || 'cosplay').trim();
        if (!/^[a-z0-9_-]{1,40}$/i.test(slug)) throw Park.error('CONFIG', '分类参数无效');
        path = p === 1 ? '/category/' + slug : '/category/' + slug + '/page/' + p;
      } else {
        throw Park.error('CONFIG', '未知列表');
      }
      const html = await this.fetchHtml(path);
      const doc = Park.html.parse(html);
      const items = parseJsonLdList(doc);
      if (!items.length && p === 1) throw Park.error('PARSE', '未解析到图集列表');
      const hasNext = !!doc.querySelector('link[rel="next"]') || html.includes('/page/' + (p + 1));
      return { items, page: p, hasNext: hasNext && items.length > 0 };
    },

    async search({ keyword = '', page = 1 } = {}) {
      const q = String(keyword || '').trim().slice(0, 100);
      if (!q) return { items: [], page: 1, hasNext: false };
      const p = Math.max(1, Math.floor(Number(page) || 1));
      const r = await this.http.get(BASE + '/api/search.json', {
        params: { q, page: p, perPage: 24, lang: 'zh-CN' },
        timeout: 20000,
        headers: { Referer: BASE + '/search' },
      });
      if (!r.ok) throw Park.error('HTTP', 'Cosers爱 搜索失败', { status: r.status });
      let json;
      try { json = r.json(); } catch (_) { throw Park.error('PARSE', '搜索结果无效'); }
      const rows = Array.isArray(json?.data) ? json.data : [];
      const items = rows.map(row => {
        const id = String(row?.id || '').trim();
        const title = String(row?.title || '').trim();
        if (!UUID_RE.test(id) || !title) return null;
        return {
          id,
          title,
          subtitle: row?.coser?.name || '',
          cover: safeHttps(row?.cover_cf_image_id),
          pages: Number(row?.image_count) || undefined,
          uploaded: String(row?.published_at || ''),
          category: row?.category?.name || '',
          url: BASE + '/album/' + id,
        };
      }).filter(Boolean);
      const hasNext = Boolean(json?.pagination?.has_next);
      return { items, page: p, hasNext };
    },

    async detail(value) {
      const id = validId(value);
      // Album pages are often behind CF challenge; auto mode retries in browser when 403 occurs.
      const html = await this.fetchHtml('/album/' + id);
      const doc = Park.html.parse(html);
      let article = null;
      for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
        try {
          const j = JSON.parse(s.textContent || '');
          if (j?.['@type'] === 'Article' || j?.['@type'] === 'ImageGallery') {
            article = j;
            break;
          }
        } catch (_) {}
      }
      const images = extractAlbumImages(html, id);
      const title = String(article?.headline || Park.html.text(doc.querySelector('h1')) || '').trim();
      if (!title && !images.length) throw Park.error('PARSE', '图集详情解析失败');
      const tags = String(article?.keywords || '')
        .split(/[,，]/)
        .map(s => s.trim())
        .filter(Boolean);
      const cover = images[0]?.url || safeHttps(doc.querySelector('meta[property="og:image"]')?.getAttribute('content'));
      return {
        id,
        title: title || id,
        subtitle: article?.author?.name || '',
        description: String(article?.description || '').trim(),
        cover,
        pages: images.length || undefined,
        uploaded: String(article?.datePublished || ''),
        url: BASE + '/album/' + id,
        tags,
        chapters: [{ id: 'all', title: '整套图集', pages: images.length || undefined }],
      };
    },

    async chapter(value) {
      const id = validId(value);
      const html = await this.fetchHtml('/album/' + id);
      const images = extractAlbumImages(html, id);
      if (!images.length) throw Park.error('NOT_FOUND', '图集暂无可加载图片');
      return images;
    },
  });
})();
