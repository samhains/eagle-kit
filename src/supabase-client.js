export class SupabaseRestClient {
  constructor({
    url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY,
    timeoutMs = 20_000,
  } = {}) {
    this.url = url?.replace(/\/$/, '');
    this.key = key;
    this.timeoutMs = timeoutMs;
  }

  assertReady() {
    if (!this.url || !this.key) {
      throw new Error('Missing SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Add them to /Users/owl/Code/eagle-kit/.env.');
    }
  }

  async request(path, { method = 'GET', body, headers = {} } = {}) {
    this.assertReady();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.url}/rest/v1/${path}`, {
        method,
        headers: {
          apikey: this.key,
          Authorization: `Bearer ${this.key}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Supabase request failed: ${response.status} ${text}`);
      }

      if (response.status === 204) return null;
      const text = await response.text();
      return text ? JSON.parse(text) : null;
    } finally {
      clearTimeout(timer);
    }
  }

  upsert(table, rows, { onConflict, returning = 'minimal' } = {}) {
    const params = new URLSearchParams();
    if (onConflict) params.set('on_conflict', onConflict);
    const suffix = params.toString() ? `?${params}` : '';
    return this.request(`${table}${suffix}`, {
      method: 'POST',
      body: rows,
      headers: {
        Prefer: `resolution=merge-duplicates,return=${returning}`,
      },
    });
  }

  insert(table, rows, { returning = 'representation' } = {}) {
    return this.request(table, {
      method: 'POST',
      body: rows,
      headers: {
        Prefer: `return=${returning}`,
      },
    });
  }

  update(table, filters, patch, { returning = 'minimal' } = {}) {
    return this.request(`${table}?${filters}`, {
      method: 'PATCH',
      body: patch,
      headers: {
        Prefer: `return=${returning}`,
      },
    });
  }

  select(table, {
    columns = '*',
    limit = 100,
    offset = 0,
    order = null,
    filters = {},
  } = {}) {
    const params = new URLSearchParams();
    params.set('select', columns);
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    if (order) params.set('order', order);
    for (const [key, value] of Object.entries(filters)) {
      if (value === null || value === undefined || value === '') continue;
      params.set(key, value);
    }
    return this.request(`${table}?${params.toString()}`);
  }
}
