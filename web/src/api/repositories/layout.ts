import { apiFetch } from '@/api/client/client';
import type { LayoutResponse, LayoutSaveRequest } from '@/api/types/layout';

export const layoutRepository = {
  /** Returns the names of every layout. */
  async list(): Promise<string[]> {
    return apiFetch('/layouts', {
      method: 'GET',
    });
  },

  /** Returns the layout with the given name. */
  async get(name: string): Promise<LayoutResponse> {
    return apiFetch(`/layouts/${encodeURIComponent(name)}`, {
      method: 'GET',
    });
  },

  /** Creates or replaces the layout with the given name. */
  async save(name: string, payload: LayoutSaveRequest): Promise<LayoutResponse> {
    return apiFetch(`/layouts/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: payload,
    });
  },

  /** Removes the layout with the given name. */
  async delete(name: string): Promise<void> {
    return apiFetch(`/layouts/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
  },
};
