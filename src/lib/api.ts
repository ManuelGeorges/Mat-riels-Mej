import {
  User,
  Order,
  Material,
  OrderingPeriod,
  Warning,
  BlacklistStatus,
  Notification,
  AuditLog,
  DashboardStats,
  Team,
  StockMovement,
  MaterialSuggestion,
  VisibleNote,
  SystemSettings,
} from '../types';
import {
  getGoogleAccessToken,
  getStoredSpreadsheetId,
  isSheetsAutoSyncEnabled,
} from './googleAuth';

const TOKEN_KEY = 'mej_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const googleToken = getGoogleAccessToken();
  const spreadsheetId = getStoredSpreadsheetId();
  if (googleToken && spreadsheetId && isSheetsAutoSyncEnabled()) {
    headers.set('X-Google-Access-Token', googleToken);
    headers.set('X-Google-Spreadsheet-Id', spreadsheetId);
    headers.set('X-Google-Auto-Sync', '1');
  }

  try {
    const res = await fetch(`/api${endpoint}`, {
      ...options,
      headers,
    });

    if (res.status === 401 && endpoint !== '/auth/login') {
      clearStoredToken();
    }

    if (!res.ok) {
      const errorBody = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errorBody.error || `Request failed with status ${res.status}`);
    }

    return await res.json();
  } catch (err: any) {
    if (err.name === 'TypeError' && err.message?.includes('fetch')) {
      throw new Error('Connection to MEJ server interrupted. Please check network connection.');
    }
    throw err;
  }
}

export const api = {
  // Auth
  async login(identifier: string, password: string): Promise<{ token: string; user: User }> {
    const data = await request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setStoredToken(data.token);
    return data;
  },

  async googleLogin(
    accessToken: string,
    spreadsheetId?: string
  ): Promise<{ token: string; user: User; googleEmail: string }> {
    const data = await request<{ token: string; user: User; googleEmail: string }>('/auth/google-login', {
      method: 'POST',
      body: JSON.stringify({ accessToken, spreadsheetId }),
    });
    setStoredToken(data.token);
    return data;
  },

  async getMe(): Promise<{ user: User }> {
    return request<{ user: User }>('/auth/me');
  },

  async logout(): Promise<void> {
    try {
      await request('/auth/logout', { method: 'POST' });
    } finally {
      clearStoredToken();
    }
  },


  // Users & Teams
  async getUsers(): Promise<{ users: User[] }> {
    return request<{ users: User[] }>('/users');
  },

  async createUser(data: any): Promise<{ success: boolean; userId: number }> {
    return request<{ success: boolean; userId: number }>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateUser(id: number, data: any): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async resetPassword(id: number, newPassword: string): Promise<{ success: boolean; message: string }> {
    return request<{ success: boolean; message: string }>(`/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },

  async deleteUser(id: number): Promise<{ success: boolean; message: string }> {
    return request<{ success: boolean; message: string }>(`/users/${id}`, {
      method: 'DELETE',
    });
  },

  async getTeams(): Promise<{ teams: Team[] }> {
    return request<{ teams: Team[] }>('/teams');
  },

  async createTeam(data: any): Promise<{ team: Team }> {
    return request<{ team: Team }>('/teams', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Materials & Stock
  async getMaterials(params?: { category?: string; search?: string; lowStock?: boolean; includeArchived?: boolean }): Promise<{ materials: Material[] }> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.search) query.set('search', params.search);
    if (params?.lowStock) query.set('lowStock', 'true');
    if (params?.includeArchived) query.set('includeArchived', 'true');
    return request<{ materials: Material[] }>(`/materials?${query.toString()}`);
  },

  async getMaterial(id: number): Promise<{ material: Material }> {
    return request<{ material: Material }>(`/materials/${id}`);
  },

  async createMaterial(data: any): Promise<{ material: Material }> {
    return request<{ material: Material }>('/materials', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateMaterial(id: number, data: any): Promise<{ material: Material }> {
    return request<{ material: Material }>(`/materials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async adjustStock(id: number, data: { type: string; quantity: number; reason: string; orderId?: number }): Promise<{ material: Material }> {
    return request<{ material: Material }>(`/materials/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getStockMovements(materialId?: number): Promise<{ movements: StockMovement[] }> {
    if (materialId) {
      return request<{ movements: StockMovement[] }>(`/materials/${materialId}/movements`);
    }
    return request<{ movements: StockMovement[] }>('/stock-movements');
  },

  // Material Suggestions (Admin & Responsable managed)
  async getMaterialSuggestions(): Promise<{ suggestions: MaterialSuggestion[] }> {
    return request<{ suggestions: MaterialSuggestion[] }>('/material-suggestions');
  },

  async addMaterialSuggestion(name: string): Promise<{ suggestion: MaterialSuggestion }> {
    return request<{ suggestion: MaterialSuggestion }>('/material-suggestions', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },

  async updateMaterialSuggestion(
    id: number,
    data: { name?: string; sort_order?: number; is_active?: number }
  ): Promise<{ suggestion: MaterialSuggestion }> {
    return request<{ suggestion: MaterialSuggestion }>(`/material-suggestions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteMaterialSuggestion(id: number): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/material-suggestions/${id}`, {
      method: 'DELETE',
    });
  },

  async resetMaterialSuggestions(): Promise<{ suggestions: MaterialSuggestion[] }> {
    return request<{ suggestions: MaterialSuggestion[] }>('/material-suggestions/reset', {
      method: 'POST',
    });
  },

  // Visible Notes (Notice Board to All)
  async getVisibleNotes(): Promise<{ notes: VisibleNote[] }> {
    return request<{ notes: VisibleNote[] }>('/visible-notes');
  },

  async getActiveVisibleNotes(): Promise<{ notes: VisibleNote[] }> {
    return request<{ notes: VisibleNote[] }>('/visible-notes/active');
  },

  async createVisibleNote(data: {
    title: string;
    content: string;
    priority?: 'info' | 'warning' | 'urgent';
  }): Promise<{ note: VisibleNote }> {
    return request<{ note: VisibleNote }>('/visible-notes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateVisibleNote(
    id: number,
    data: {
      title?: string;
      content?: string;
      priority?: 'info' | 'warning' | 'urgent';
      is_active?: number | boolean;
    }
  ): Promise<{ note: VisibleNote }> {
    return request<{ note: VisibleNote }>(`/visible-notes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteVisibleNote(id: number): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/visible-notes/${id}`, {
      method: 'DELETE',
    });
  },

  // Ordering Periods
  async getPeriods(params?: { activeOnly?: boolean }): Promise<{ periods: OrderingPeriod[] }> {
    const query = new URLSearchParams();
    if (params?.activeOnly) query.set('activeOnly', 'true');
    return request<{ periods: OrderingPeriod[] }>(`/periods?${query.toString()}`);
  },

  async createPeriod(data: any): Promise<{ period: OrderingPeriod }> {
    return request<{ period: OrderingPeriod }>('/periods', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updatePeriod(id: number, data: any): Promise<{ period: OrderingPeriod }> {
    return request<{ period: OrderingPeriod }>(`/periods/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async reopenPeriod(id: number, newDeadline: string): Promise<{ period: OrderingPeriod }> {
    return request<{ period: OrderingPeriod }>(`/periods/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ newDeadline }),
    });
  },

  // Orders
  async getOrders(params?: { chefId?: number; teamId?: number; status?: string; periodId?: number; search?: string; collectionDate?: string }): Promise<{ orders: Order[] }> {
    const query = new URLSearchParams();
    if (params?.chefId) query.set('chefId', String(params.chefId));
    if (params?.teamId) query.set('teamId', String(params.teamId));
    if (params?.status) query.set('status', params.status);
    if (params?.periodId) query.set('periodId', String(params.periodId));
    if (params?.search) query.set('search', params.search);
    if (params?.collectionDate) query.set('collectionDate', params.collectionDate);
    return request<{ orders: Order[] }>(`/orders?${query.toString()}`);
  },

  async getOrder(id: number): Promise<{ order: Order }> {
    return request<{ order: Order }>(`/orders/${id}`);
  },

  async createOrder(data: any): Promise<{ order: Order }> {
    return request<{ order: Order }>('/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateOrder(id: number, data: any): Promise<{ order: Order }> {
    return request<{ order: Order }>(`/orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async checkoutOrder(id: number, data?: { items?: { itemId: number; handedOverQty: number }[]; notes?: string }): Promise<{ order: Order }> {
    return request<{ order: Order }>(`/orders/${id}/checkout`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
  },

  async quickPickupOrder(id: number, notes?: string): Promise<{ order: Order; success: boolean }> {
    return request<{ order: Order; success: boolean }>(`/orders/${id}/quick-pickup`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  async acknowledgeReceipt(id: number): Promise<{ order: Order }> {
    return request<{ order: Order }>(`/orders/${id}/acknowledge-receipt`, {
      method: 'POST',
    });
  },

  async returnOrderItems(id: number, data: { items: any[]; notes?: string }): Promise<{ order: Order }> {
    return request<{ order: Order }>(`/orders/${id}/return`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async quickReturn(
    id: number,
    outcome: 'all_good' | 'missing_items' | 'not_returned',
    notes?: string,
    itemIssues?: { itemId: number; missingQty?: number; damagedQty?: number; conditionNotes?: string }[]
  ): Promise<{ order: Order }> {
    return request<{ order: Order }>(`/orders/${id}/quick-return`, {
      method: 'POST',
      body: JSON.stringify({ outcome, notes, itemIssues }),
    });
  },

  async getOutstandingReturns(): Promise<{ returns: any[] }> {
    return request<{ returns: any[] }>('/outstanding-returns');
  },

  // Warnings & Blacklists
  async getWarnings(chefId?: number): Promise<{ warnings: Warning[] }> {
    const query = chefId ? `?chefId=${chefId}` : '';
    return request<{ warnings: Warning[] }>(`/warnings${query}`);
  },

  async issueWarning(data: any): Promise<{ warning: Warning }> {
    return request<{ warning: Warning }>('/warnings', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async revokeWarning(id: number, reason?: string): Promise<{ warning: Warning }> {
    return request<{ warning: Warning }>(`/warnings/${id}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason || 'Revoked' }),
    });
  },

  async disputeWarning(id: number, disputeNotes: string): Promise<{ warning: Warning }> {
    return request<{ warning: Warning }>(`/warnings/${id}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ disputeNotes }),
    });
  },

  async getBlacklists(): Promise<{ blacklists: BlacklistStatus[] }> {
    return request<{ blacklists: BlacklistStatus[] }>('/blacklists');
  },

  async toggleBlacklist(chefId: number, isBlacklisted: boolean, reason?: string): Promise<{ blacklist: BlacklistStatus }> {
    return request<{ blacklist: BlacklistStatus }>(`/blacklists/${chefId}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ is_blacklisted: isBlacklisted, reason }),
    });
  },

  async overrideBlacklist(chefId: number, reason?: string): Promise<{ blacklist: BlacklistStatus }> {
    return request<{ blacklist: BlacklistStatus }>(`/blacklists/${chefId}/override`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // Notifications
  async getNotifications(): Promise<{ notifications: Notification[] }> {
    return request<{ notifications: Notification[] }>('/notifications');
  },

  async markNotificationRead(id: number): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/notifications/${id}/read`, {
      method: 'POST',
    });
  },

  async markAllNotificationsRead(): Promise<{ success: boolean }> {
    return request<{ success: boolean }>('/notifications/read-all', {
      method: 'POST',
    });
  },

  // Reports & Stats
  async getDashboardStats(): Promise<{ stats: DashboardStats }> {
    return request<{ stats: DashboardStats }>('/reports/dashboard-stats');
  },

  async getPopularMaterials(): Promise<{ popular: any[] }> {
    return request<{ popular: any[] }>('/reports/popular-materials');
  },

  async getLossDamage(): Promise<{ lossDamage: any[] }> {
    return request<{ lossDamage: any[] }>('/reports/loss-damage');
  },

  // Audit
  async getAuditLogs(): Promise<{ logs: AuditLog[] }> {
    return request<{ logs: AuditLog[] }>('/audit');
  },

  async clearAuditLogs(): Promise<{ success: boolean; message: string }> {
    return request<{ success: boolean; message: string }>('/audit', {
      method: 'DELETE',
    });
  },

  async clearAllOrders(): Promise<{ success: boolean; message: string }> {
    return request<{ success: boolean; message: string }>('/reports/clear-orders', {
      method: 'POST',
    });
  },

  // System Settings & Order Freeze Control
  async getSystemSettings(): Promise<SystemSettings> {
    return request<SystemSettings>('/system/settings');
  },

  async setSystemFreeze(
    frozen: boolean,
    reason?: string
  ): Promise<{ success: boolean; orders_frozen: boolean; orders_freeze_reason: string }> {
    return request<{ success: boolean; orders_frozen: boolean; orders_freeze_reason: string }>(
      '/system/settings/freeze',
      {
        method: 'POST',
        body: JSON.stringify({ frozen, reason }),
      }
    );
  },

  // Acceptance Tests
  async runAcceptanceTests(): Promise<{ report: any }> {
    return request<{ report: any }>('/tests/run', {
      method: 'POST',
    });
  },

  // Google Sheets & Excel (.xlsx) Database
  async getSheetsStatus(): Promise<{
    spreadsheetId: string;
    lastSyncAt: string;
    tableCounts: Record<string, number>;
  }> {
    return request('/sheets/status');
  },

  async inspectGoogleSheet(
    accessToken: string,
    spreadsheetId: string
  ): Promise<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
    sheets: { title: string; rowCount: number }[];
    recognizedTables: Record<string, number>;
  }> {
    return request('/sheets/inspect', {
      method: 'POST',
      body: JSON.stringify({ accessToken, spreadsheetId }),
    });
  },

  async createGoogleSheet(
    accessToken: string,
    title: string
  ): Promise<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
    syncedAt: string;
    counts: Record<string, number>;
  }> {
    return request('/sheets/create', {
      method: 'POST',
      body: JSON.stringify({ accessToken, title }),
    });
  },

  async pushToGoogleSheet(
    accessToken: string,
    spreadsheetId: string
  ): Promise<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
    syncedAt: string;
    counts: Record<string, number>;
  }> {
    return request('/sheets/push', {
      method: 'POST',
      body: JSON.stringify({ accessToken, spreadsheetId }),
    });
  },

  async pullFromGoogleSheet(
    accessToken: string,
    spreadsheetId: string
  ): Promise<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
    syncedAt: string;
    counts: Record<string, number>;
  }> {
    return request('/sheets/pull', {
      method: 'POST',
      body: JSON.stringify({ accessToken, spreadsheetId }),
    });
  },

  async disconnectGoogleSheet(): Promise<{ success: boolean }> {
    return request('/sheets/disconnect', { method: 'POST' });
  },

  async previewExcelImport(base64Data: string): Promise<{
    sheets: { name: string; rowCount: number; recognized: boolean }[];
  }> {
    return request('/excel/preview', {
      method: 'POST',
      body: JSON.stringify({ base64Data }),
    });
  },

  async importExcelDatabase(base64Data: string): Promise<{
    counts: Record<string, number>;
  }> {
    return request('/excel/import', {
      method: 'POST',
      body: JSON.stringify({ base64Data }),
    });
  },

  async downloadDatabaseExcel(): Promise<void> {
    const dateStr = new Date().toISOString().slice(0, 10);
    await downloadAuthorizedFile('/api/excel/export', `MEJ_Materials_Database_${dateStr}.xlsx`);
  },

  async downloadOrdersCsv(): Promise<void> {
    await downloadAuthorizedFile('/api/reports/export-orders.csv', 'mej_orders.csv');
  },
  async downloadInventoryCsv(): Promise<void> {
    await downloadAuthorizedFile('/api/reports/export-inventory.csv', 'mej_inventory.csv');
  },
  async downloadWarningsCsv(): Promise<void> {
    await downloadAuthorizedFile('/api/reports/export-warnings.csv', 'mej_warnings_blacklist.csv');
  },
};

async function downloadAuthorizedFile(url: string, filename: string): Promise<void> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(errBody.error || `Failed to download ${filename}`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}
