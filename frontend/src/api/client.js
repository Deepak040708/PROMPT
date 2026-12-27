const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

let inMemoryDeviceId = null;

export function getDeviceId() {
  if (typeof window === 'undefined') return 'server';
  if (inMemoryDeviceId) return inMemoryDeviceId;
  try {
    let deviceId = localStorage.getItem('promptcraft_device_id');
    if (!deviceId || typeof deviceId !== 'string' || deviceId.trim().length === 0) {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        deviceId = crypto.randomUUID();
      } else {
        deviceId = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 11);
      }
      try {
        localStorage.setItem('promptcraft_device_id', deviceId);
      } catch {
        // Quota exceeded or private browsing restricted
      }
    }
    inMemoryDeviceId = deviceId;
    return deviceId;
  } catch {
    if (!inMemoryDeviceId) {
      inMemoryDeviceId = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 11);
    }
    return inMemoryDeviceId;
  }
}

export function getPreferredWritingStyle() {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem('promptcraft_writing_style') || '';
  } catch {
    return '';
  }
}

export function setPreferredWritingStyle(modelId) {
  if (typeof window === 'undefined') return;
  try {
    if (modelId) {
      localStorage.setItem('promptcraft_writing_style', modelId);
    } else {
      localStorage.removeItem('promptcraft_writing_style');
    }
  } catch {
    // Ignore storage restrictions
  }
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const deviceId = getDeviceId();
  const preferredModel = getPreferredWritingStyle();
  const headers = {
    'Content-Type': 'application/json',
    'X-Device-ID': deviceId,
    ...(preferredModel ? { 'X-AI-Model': preferredModel } : {}),
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (netErr) {
    if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io') && (!import.meta.env.VITE_API_BASE_URL || API_BASE === '/api')) {
      throw new Error(
        'GitHub Pages hosts the static UI only. To enable live AI generation, connect a hosted backend URL via VITE_API_BASE_URL.'
      );
    }
    throw netErr;
  }

  const contentType = response.headers.get('content-type') || '';
  let data;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = { detail: await response.text() };
  }

  if (!response.ok) {
    if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io') && (!import.meta.env.VITE_API_BASE_URL || API_BASE === '/api')) {
      throw new Error(
        'GitHub Pages hosts the static UI only. To enable live AI generation, connect a hosted backend URL via VITE_API_BASE_URL.'
      );
    }
    const errorMsg = data?.detail || data?.message || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    throw err;
  }

  return data;
}

const MAX_CACHED_PROMPTS = 200;

function getCacheKey() {
  return `promptcraft_prompts_cache_${getDeviceId()}`;
}

function getClearedAtKey() {
  return `promptcraft_cleared_at_${getDeviceId()}`;
}

function readClearedAt() {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(getClearedAtKey());
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) ? num : 0;
  } catch {
    return 0;
  }
}

function isBeforeClearedCutoff(item, clearedAtMs) {
  if (!clearedAtMs || !item) return false;
  const ts = new Date(item.updated_at || item.created_at || 0).getTime();
  return Number.isFinite(ts) && ts > 0 && ts <= clearedAtMs;
}

function readPromptCache() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getCacheKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePromptCache(items) {
  if (typeof window === 'undefined') return;
  try {
    const sorted = [...items]
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .slice(0, MAX_CACHED_PROMPTS);
    localStorage.setItem(getCacheKey(), JSON.stringify(sorted));
  } catch {
    // Ignore storage quota restrictions
  }
}

function upsertCachedPrompt(item) {
  if (!item || !item.id) return;
  const current = readPromptCache();
  const next = [item, ...current.filter((p) => p.id !== item.id)];
  writePromptCache(next);
}

function upsertCachedPrompts(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  const byId = new Map(readPromptCache().map((p) => [p.id, p]));
  for (const item of items) {
    if (item && item.id) {
      byId.set(item.id, item);
    }
  }
  writePromptCache(Array.from(byId.values()));
}

function removeCachedPrompt(id) {
  if (!id) return;
  const next = readPromptCache().filter((p) => p.id !== id);
  writePromptCache(next);
}

function matchesSearchAndSaved(prompt, search, savedOnly) {
  if (savedOnly && !prompt.is_saved) return false;
  if (!search || !search.trim()) return true;
  const needle = search.trim().toLowerCase();
  const haystack = [
    prompt.original_idea,
    prompt.generated_prompt,
    prompt.purpose,
    prompt.context
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}

function mergePromptsWithCache(backendPrompts, { search = '', savedOnly = false, limit = 50, offset = 0 } = {}) {
  const clearedAtMs = readClearedAt();
  const byId = new Map();
  for (const item of readPromptCache()) {
    if (item && item.id && !isBeforeClearedCutoff(item, clearedAtMs)) {
      byId.set(item.id, item);
    }
  }
  for (const item of backendPrompts) {
    if (!item || !item.id || isBeforeClearedCutoff(item, clearedAtMs)) continue;
    const cached = byId.get(item.id);
    if (!cached || new Date(item.updated_at || 0).getTime() >= new Date(cached.updated_at || 0).getTime()) {
      byId.set(item.id, item);
    }
  }

  const allItems = Array.from(byId.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  );
  if (allItems.length > 0) {
    writePromptCache(allItems);
  }

  const filtered = allItems.filter((p) => matchesSearchAndSaved(p, search, savedOnly));
  return {
    prompts: filtered.slice(offset, offset + limit),
    total: filtered.length
  };
}

export const api = {
  getDeviceId,

  // Prompts with optional generation controls and device scoping
  generatePrompt: async (idea, options = {}) => {
    const result = await request('/prompts/generate', {
      method: 'POST',
      body: JSON.stringify({
        idea,
        purpose: options.purpose || null,
        context: options.context || null,
        output_format: options.output_format || null,
        constraints: options.constraints || null,
        device_id: getDeviceId(),
      })
    });
    upsertCachedPrompt(result);
    return result;
  },

  regeneratePrompt: async (id, originalIdea = null, instruction = null, options = {}, currentPrompt = null) => {
    const result = await request('/prompts/regenerate', {
      method: 'POST',
      body: JSON.stringify({
        id,
        original_idea: originalIdea,
        instruction,
        current_prompt: currentPrompt,
        purpose: options.purpose || null,
        context: options.context || null,
        output_format: options.output_format || null,
        constraints: options.constraints || null,
        device_id: getDeviceId(),
      })
    });
    if (id && result.id !== id) {
      // Ephemeral container recycled old id; replace stale id seamlessly in cache
      removeCachedPrompt(id);
    }
    upsertCachedPrompt(result);
    return result;
  },

  getHistory: async (search = '', limit = 50, offset = 0) => {
    const params = new URLSearchParams({ limit, offset, device_id: getDeviceId() });
    if (search && search.trim()) {
      params.append('search', search.trim());
    }
    try {
      const data = await request(`/prompts/history?${params.toString()}`);
      upsertCachedPrompts(data.prompts || []);
      if (offset === 0 || (data.prompts && data.prompts.length < limit)) {
        return mergePromptsWithCache(data.prompts || [], { search, savedOnly: false, limit, offset });
      }
      return data;
    } catch (err) {
      const cached = mergePromptsWithCache([], { search, savedOnly: false, limit, offset });
      if (cached.total > 0) return cached;
      throw err;
    }
  },

  getSaved: async (search = '', limit = 50, offset = 0) => {
    const params = new URLSearchParams({ limit, offset, device_id: getDeviceId() });
    if (search && search.trim()) {
      params.append('search', search.trim());
    }
    try {
      const data = await request(`/prompts/saved?${params.toString()}`);
      upsertCachedPrompts(data.prompts || []);
      if (offset === 0 || (data.prompts && data.prompts.length < limit)) {
        return mergePromptsWithCache(data.prompts || [], { search, savedOnly: true, limit, offset });
      }
      return data;
    } catch (err) {
      const cached = mergePromptsWithCache([], { search, savedOnly: true, limit, offset });
      if (cached.total > 0) return cached;
      throw err;
    }
  },

  getPrompt: async (id) => {
    const params = new URLSearchParams({ device_id: getDeviceId() });
    try {
      const result = await request(`/prompts/${id}?${params.toString()}`);
      upsertCachedPrompt(result);
      return result;
    } catch (err) {
      if (err.status === 404) {
        const cached = readPromptCache().find((p) => p.id === id);
        if (cached) return cached;
      }
      throw err;
    }
  },

  updatePrompt: async (id, generatedPrompt) => {
    const params = new URLSearchParams({ device_id: getDeviceId() });
    try {
      const result = await request(`/prompts/${id}?${params.toString()}`, {
        method: 'PUT',
        body: JSON.stringify({ generated_prompt: generatedPrompt })
      });
      upsertCachedPrompt(result);
      return result;
    } catch (err) {
      if (err.status === 404) {
        const cached = readPromptCache().find((p) => p.id === id);
        if (cached) {
          const updated = {
            ...cached,
            generated_prompt: generatedPrompt,
            updated_at: new Date().toISOString()
          };
          upsertCachedPrompt(updated);
          return updated;
        }
      }
      throw err;
    }
  },

  toggleSavePrompt: async (id, isSaved = null) => {
    const params = new URLSearchParams({ device_id: getDeviceId() });
    try {
      const result = await request(`/prompts/${id}/save?${params.toString()}`, {
        method: 'PATCH',
        body: JSON.stringify(isSaved !== null ? { is_saved: isSaved } : {})
      });
      upsertCachedPrompt(result);
      return result;
    } catch (err) {
      if (err.status === 404) {
        const cached = readPromptCache().find((p) => p.id === id);
        if (cached) {
          const nextSaved = isSaved !== null ? Boolean(isSaved) : !cached.is_saved;
          const updated = {
            ...cached,
            is_saved: nextSaved,
            updated_at: new Date().toISOString()
          };
          upsertCachedPrompt(updated);
          return updated;
        }
      }
      throw err;
    }
  },

  deletePrompt: async (id) => {
    const params = new URLSearchParams({ device_id: getDeviceId() });
    try {
      const res = await request(`/prompts/${id}?${params.toString()}`, {
        method: 'DELETE'
      });
      removeCachedPrompt(id);
      return res;
    } catch (err) {
      if (err.status === 404) {
        const existed = readPromptCache().some((p) => p.id === id);
        if (existed) {
          removeCachedPrompt(id);
          return { message: 'Deleted from local history.' };
        }
      }
      throw err;
    }
  },

  clearAllPrompts: async () => {
    const cachedIds = readPromptCache().map((p) => p.id).filter(Boolean);
    let backendIds = [];
    try {
      const data = await request(`/prompts/history?limit=200&offset=0&device_id=${encodeURIComponent(getDeviceId())}`);
      backendIds = (data.prompts || []).map((p) => p.id).filter(Boolean);
    } catch {
      // Ignore network errors when wiping local cache
    }
    const allIds = Array.from(new Set([...cachedIds, ...backendIds]));
    if (allIds.length > 0) {
      const params = new URLSearchParams({ device_id: getDeviceId() });
      await Promise.allSettled(
        allIds.map((id) =>
          request(`/prompts/${id}?${params.toString()}`, { method: 'DELETE' })
        )
      );
    }
    try {
      localStorage.setItem(getClearedAtKey(), String(Date.now()));
      localStorage.removeItem(getCacheKey());
      localStorage.removeItem('promptcraft_draft_idea');
    } catch {
      // Ignore storage restrictions
    }
    return { cleared: allIds.length };
  },

  // Settings & Health
  getSettings: () => request('/settings'),

  updateSettings: (payload) =>
    request('/settings', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  testConnection: () =>
    request('/settings/test', {
      method: 'POST'
    }),

  getHealth: () => request('/health')
};
