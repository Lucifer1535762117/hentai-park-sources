/* 女菩萨 (nv-pu-sa.pages.dev)：X 博主精选画廊，支持热门、粉丝排行、最新同步与全站搜索。 */
(function () {
  'use strict';
  const SITE = 'https://nv-pu-sa.pages.dev';
  const DEFAULT_R2 = 'https://img.boomboom.nyc.mn';
  const PAGE_SIZE = 24;
  let cache = { at: 0, cdn: DEFAULT_R2, users: null };

  function cleanUrl(value, cdn) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (raw.startsWith('/api/media')) {
      try {
        const u = new URL(raw, SITE);
        const key = u.searchParams.get('key');
        if (key) {
          const decoded = key.replace(/^\/+/, '');
          const full = cdn.replace(/\/+$/, '') + '/' + decoded;
          const parsed = new URL(full);
          return Park.url.parse(parsed.href, parsed.origin, [parsed.hostname])?.href || '';
        }
      } catch (_) {}
    }
    try {
      const parsed = new URL(raw, SITE);
      return Park.url.parse(parsed.href, parsed.origin, [parsed.hostname])?.href || '';
    } catch (_) {
      return '';
    }
  }

  function formatFollowers(n) {
    const num = Number(n) || 0;
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M 粉丝';
    if (num >= 10000) return (num / 10000).toFixed(1) + 'w 粉丝';
    if (num > 0) return num + ' 粉丝';
    return '';
  }

  function validId(value) {
    const id = String(value || '').trim();
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw Park.error('NOT_FOUND', '博主不存在');
    return id;
  }

  function buildItem(u, cdn) {
    const id = String(u.id || u.screen_name || '').trim();
    const screen = String(u.screen_name || '').trim();
    const name = String(u.name || screen || '').trim();
    if (!id || !name) return null;
    const banner = cleanUrl(u.cover_url, cdn);
    const avatar = cleanUrl(u.avatar_url, cdn);
    const cover = banner || avatar;
    const pics = [...new Set([banner, avatar].filter(Boolean))];
    const subtitle = [
      screen ? '@' + screen : '',
      formatFollowers(u.followers_count),
      u.total_clicks ? ('热度 ' + u.total_clicks) : '',
    ].filter(Boolean).join(' · ');
    const tags = [];
    if (u.verified) tags.push('已认证');
    if (Number(u.followers_count) >= 500000) tags.push('顶流博主');
    else if (Number(u.followers_count) >= 100000) tags.push('热门博主');
    return {
      id,
      title: screen ? (name + ' (@' + screen + ')') : name,
      subtitle,
      cover,
      coverAspect: banner ? 16 / 9 : 1,
      pages: Math.max(1, pics.length),
      uploaded: String(u.last_synced_at || u.backed_up_at || ''),
      url: SITE + '/#' + encodeURIComponent(screen || id),
      tags,
    };
  }

  Park.register({
    key: 'nvpusa',
    name: '女菩萨',
    version: '0.1.0',
    minAppVersion: '0.13.6',
    type: 'comic',
    category: 'gallery',
    color: '#E84C88',
    language: 'zh',
    description: 'X 博主精选画廊，支持热门排行、粉丝榜与全站搜索',
    homepage: SITE + '/',
    domains: ['nv-pu-sa.pages.dev', 'boomboom.nyc.mn'],
    network: { mode: 'native', vpnHint: true },
    idPattern: '^\\d{5,30}$',
    defaultFeed: 'hot',
    searchHint: '搜索博主昵称、@handle 或简介',
    feeds: [
      { key: 'hot', label: '热门排行' },
      { key: 'followers', label: '粉丝最多' },
      { key: 'latest', label: '最新同步' },
    ],

    async loadArchive() {
      if (cache.users && Date.now() - cache.at < 300000) return cache;
      let cdn = DEFAULT_R2;
      try {
        const cfgRes = await this.http.get(SITE + '/runtime-config.json', { timeout: 10000 });
        if (cfgRes.ok) {
          const cfg = cfgRes.json();
          if (cfg && typeof cfg.r2_public_domain === 'string' && cfg.r2_public_domain.startsWith('https://')) {
            cdn = cfg.r2_public_domain.replace(/\/+$/, '');
          }
        }
      } catch (_) {}

      let data = null;
      for (const url of [cdn + '/data/archive.json', SITE + '/data/archive.json']) {
        try {
          const r = await this.http.get(url, { timeout: 25000 });
          if (r.ok) {
            const parsed = r.json();
            if (Array.isArray(parsed) && parsed.length) {
              data = parsed;
              break;
            }
          }
        } catch (_) {}
      }
      if (!data) throw Park.error('HTTP', '加载画廊归档失败');
      const active = data.filter(u => u && !u.is_blocked && !u.is_suspended && (u.id || u.screen_name));
      cache = { at: Date.now(), cdn, users: active };
      return cache;
    },

    paginate(list, page) {
      const p = Math.max(1, Math.floor(Number(page) || 1));
      const start = (p - 1) * PAGE_SIZE;
      const slice = list.slice(start, start + PAGE_SIZE);
      return {
        items: slice.map(u => buildItem(u, cache.cdn)).filter(Boolean),
        page: p,
        hasNext: start + PAGE_SIZE < list.length,
        total: list.length,
      };
    },

    async feed(key, { page = 1 } = {}) {
      const { users } = await this.loadArchive();
      const sorted = [...users];
      if (key === 'hot') {
        sorted.sort((a, b) => (Number(b.total_clicks) || 0) - (Number(a.total_clicks) || 0));
      } else if (key === 'followers') {
        sorted.sort((a, b) => (Number(b.followers_count) || 0) - (Number(a.followers_count) || 0));
      } else if (key === 'latest') {
        sorted.sort((a, b) => String(b.last_synced_at || b.backed_up_at || '').localeCompare(String(a.last_synced_at || a.backed_up_at || '')));
      } else {
        throw Park.error('CONFIG', '未知分类');
      }
      return this.paginate(sorted, page);
    },

    async search({ keyword = '', page = 1 } = {}) {
      const q = String(keyword || '').trim().toLowerCase();
      if (!q) return { items: [], page: 1, hasNext: false };
      const { users } = await this.loadArchive();
      const matched = users.filter(u => {
        const hay = [u.name, u.screen_name, u.description].join(' ').toLowerCase();
        return hay.includes(q);
      });
      matched.sort((a, b) => (Number(b.total_clicks) || 0) - (Number(a.total_clicks) || 0));
      return this.paginate(matched, page);
    },

    async detail(value) {
      const id = validId(value);
      const { users, cdn } = await this.loadArchive();
      const u = users.find(x => String(x.id) === id || String(x.screen_name).toLowerCase() === id.toLowerCase());
      if (!u) throw Park.error('NOT_FOUND', '博主不存在');
      const base = buildItem(u, cdn);
      const descParts = [];
      if (u.screen_name) descParts.push('X 主页: https://x.com/' + u.screen_name);
      if (u.description) descParts.push(String(u.description).trim());
      if (u.followers_count) descParts.push('粉丝数: ' + Number(u.followers_count).toLocaleString('en-US'));
      if (u.total_clicks) descParts.push('站内热度: ' + u.total_clicks);
      try {
        const hr = await this.http.get(SITE + '/api/history', {
          params: { id: String(u.id || ''), screen_name: String(u.screen_name || '') },
          timeout: 8000,
        });
        if (hr.ok) {
          const hjson = hr.json();
          if (hjson?.success && Array.isArray(hjson.data) && hjson.data.length) {
            const lines = hjson.data.slice(0, 5).map(row =>
              `[${row.changed_at || ''}] ${row.field || ''}: ${row.new_value || row.old_value || ''}`
            );
            descParts.push('\n近期变更记录:\n' + lines.join('\n'));
          }
        }
      } catch (_) {}
      return {
        ...base,
        description: descParts.join('\n\n'),
        chapters: [{ id: 'gallery', title: '封面与头像画廊', pages: base.pages }],
      };
    },

    async chapter(value) {
      const id = validId(value);
      const { users, cdn } = await this.loadArchive();
      const u = users.find(x => String(x.id) === id || String(x.screen_name).toLowerCase() === id.toLowerCase());
      if (!u) throw Park.error('NOT_FOUND', '博主不存在');
      const urls = [...new Set([cleanUrl(u.cover_url, cdn), cleanUrl(u.avatar_url, cdn)].filter(Boolean))];
      if (!urls.length) throw Park.error('NOT_FOUND', '暂无图片');
      return urls.map(url => ({ url }));
    },
  });
})();
