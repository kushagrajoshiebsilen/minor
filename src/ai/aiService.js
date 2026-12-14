import { request } from '../utils/api';

export function askShopAssistant(query, language, signal) {
  return request('/api/ai/chat', { method: 'POST', body: { query, language }, signal });
}

export function prepareListingDraft(body, signal) {
  return request('/api/ai/draft', { method: 'POST', body, signal });
}
