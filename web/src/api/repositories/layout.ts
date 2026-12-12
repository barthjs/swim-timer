import { apiFetch } from '@/api/client/client';
import type { LayoutDetailResponse, LayoutResponse, LayoutSaveRequest } from '@/api/types/layout';

export const layoutRepository = {
  /** Returns every layout with its reference resolution, sorted by name. */
  async list(): Promise<LayoutResponse[]> {
    return apiFetch('/layouts', {
      method: 'GET',
    });
  },

  /** Returns the layout with the given name with its lanes and elements. */
  async get(name: string): Promise<LayoutDetailResponse> {
    return apiFetch(`/layouts/${encodeURIComponent(name)}`, {
      method: 'GET',
    });
  },

  /** Creates or replaces the layout with the given name. */
  async save(name: string, payload: LayoutSaveRequest): Promise<LayoutDetailResponse> {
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
