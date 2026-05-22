export class EagleClient {
  constructor({ baseUrl = process.env.EAGLE_API_URL || 'http://localhost:41595', timeoutMs = 10_000 } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.timeoutMs = timeoutMs;
  }

  async request(path, { method = 'GET', body, apiVersion = 'v2' } = {}) {
    const prefix = apiVersion === 'v2' ? '/api/v2' : '/api';
    const url = `${this.baseUrl}${prefix}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      if (json.status !== 'success') {
        throw new Error(json.message || JSON.stringify(json));
      }
      return json.data;
    } finally {
      clearTimeout(timer);
    }
  }

  async isAvailable() {
    try {
      await this.request('/app/info');
      return true;
    } catch {
      try {
        await this.request('/application/info', { apiVersion: 'v1' });
        return true;
      } catch {
        return false;
      }
    }
  }

  appInfo() {
    return this.request('/app/info');
  }

  libraryInfo() {
    return this.request('/library/info');
  }

  async queryItems({ query, limit = 50, offset = 0 }) {
    const data = await this.request('/item/query', {
      method: 'POST',
      body: { query, limit, offset },
    });
    return normalizePage(data);
  }

  async getItems({ selected = false, tags, keywords, limit = 50, offset = 0, fields } = {}) {
    const body = { limit, offset };
    if (selected) body.isSelected = true;
    if (tags?.length) body.tags = tags;
    if (keywords?.length) body.keywords = keywords;
    if (fields?.length) body.fields = fields;

    const data = await this.request('/item/get', { method: 'POST', body });
    return normalizePage(data);
  }

  async listItems({ limit = 50, offset = 0, orderBy = '-CREATEDATE' } = {}) {
    try {
      return await this.getItems({ limit, offset });
    } catch {
      const url = new URL(`${this.baseUrl}/api/item/list`);
      url.searchParams.set('limit', String(limit));
      url.searchParams.set('offset', String(offset));
      url.searchParams.set('orderBy', orderBy);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Eagle item list failed: ${response.status} ${response.statusText}`);
      }
      const json = await response.json();
      if (json.status !== 'success') {
        throw new Error(json.message || JSON.stringify(json));
      }
      return normalizePage(json.data);
    }
  }

  async getItem(id) {
    const data = await this.request(`/item/get?id=${encodeURIComponent(id)}`);
    const page = normalizePage(data);
    return page.items[0] || data;
  }

  async getThumbnailPath(id) {
    const url = new URL(`${this.baseUrl}/api/item/thumbnail`);
    url.searchParams.set('id', id);
    const response = await fetch(url);
    if (!response.ok) return null;
    const json = await response.json();
    if (json.status !== 'success') return null;
    if (typeof json.data === 'string') return json.data;
    return json.data?.path || json.data?.thumbnailPath || null;
  }

  async updateItem({ id, tags, annotation }) {
    return this.request('/item/update', {
      method: 'POST',
      body: { id, tags, annotation },
    });
  }
}

function normalizePage(data) {
  if (Array.isArray(data)) {
    return { items: data, total: data.length, offset: 0, limit: data.length };
  }
  if (Array.isArray(data?.data)) {
    return {
      items: data.data,
      total: data.total ?? data.data.length,
      offset: data.offset ?? 0,
      limit: data.limit ?? data.data.length,
    };
  }
  if (data?.id) {
    return { items: [data], total: 1, offset: 0, limit: 1 };
  }
  return { items: [], total: 0, offset: 0, limit: 0 };
}
