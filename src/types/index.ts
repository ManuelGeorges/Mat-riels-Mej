export type UserRole = 'admin' | 'materials_responsable' | 'chef';

export type OrderStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'changes_requested'
  | 'partially_available'
  | 'preparing'
  | 'ready_for_collection'
  | 'collected'
  | 'partially_returned'
  | 'returned_completed'
  | 'cancelled'
  | 'rejected';

export type MaterialCategory =
  | 'Games and sports equipment'
  | 'Craft supplies'
  | 'Stationery'
  | 'Audio and visual equipment'
  | 'Camp equipment'
  | 'Decorations'
  | 'Prayer and activity materials'
  | 'Miscellaneous';

export type WarningCategory =
  | 'lost_materials'
  | 'late_return'
  | 'damaged_materials'
  | 'non_return'
  | 'ignored_instructions'
  | 'other';

export type WarningStatus = 'active' | 'under_review' | 'revoked' | 'disputed';

export interface User {
  id: number;
  email: string;
  username: string;
  full_name: string;
  role: UserRole;
  team_id: number | null;
  team_name?: string | null;
  assigned_locations?: string | null;
  is_active: number | boolean;
  created_at: string;
}

export interface Team {
  id: number;
  name: string;
  code: string;
  description: string;
  age_group: string;
  is_active: number | boolean;
  created_at: string;
}

export interface Material {
  id: number;
  item_code: string;
  name: string;
  category: MaterialCategory;
  description: string;
  photo_url?: string;
  total_stock: number;
  available_stock: number;
  borrowed_stock: number;
  damaged_stock: number;
  storage_location: string;
  condition: string;
  notes?: string;
  is_consumable: number | boolean;
  is_active: number | boolean;
  min_stock_alert: number;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: number;
  material_id: number;
  material_name?: string;
  type: 'purchase' | 'donation' | 'check_out' | 'return' | 'damaged' | 'lost' | 'adjustment';
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  created_by_id: number;
  created_by_name?: string;
  order_id?: number | null;
  created_at: string;
}

export interface OrderingPeriod {
  id: number;
  title: string;
  description: string;
  event_type: 'thursday_reunion' | 'weekend_activity' | 'camp' | 'kermess' | 'special_event';
  open_date: string;
  close_deadline: string;
  eligible_teams: string; // JSON array of team_ids or 'all'
  is_mandatory: number | boolean;
  allow_late_requests: number | boolean;
  is_reopened: number | boolean;
  is_active: number | boolean;
  created_by_id: number;
  created_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  material_id?: number | null;
  custom_item_name?: string | null;
  material_name: string;
  material_code?: string;
  material_category?: string;
  storage_location?: string;
  is_consumable?: number | boolean;
  requested_qty: number;
  approved_qty: number;
  handed_over_qty: number;
  returned_qty: number;
  missing_damaged_qty: number;
  item_status: 'pending' | 'approved' | 'partially_approved' | 'unavailable' | 'prepared' | 'ready' | 'collected' | 'returned' | 'damaged_missing';
  returned_status?: 'returned' | 'missing' | 'damaged' | 'not_returned';
  proposed_alternative_id?: number | null;
  proposed_alternative_name?: string | null;
  notes?: string;
}

export interface OrderHistory {
  id: number;
  order_id: number;
  changed_by_id: number;
  changed_by_name: string;
  previous_status?: string;
  new_status?: string;
  change_type: string;
  details: string;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  chef_id: number;
  chef_name: string;
  chef_email: string;
  team_id: number;
  team_name: string;
  ordering_period_id: number | null;
  ordering_period_title?: string | null;
  status: OrderStatus;
  intended_activity: string;
  purpose_details: string;
  required_date: string;
  collection_date: string;
  return_date: string;
  actual_collected_at?: string | null;
  collected_by_id?: number | null;
  handed_over_by_id?: number | null;
  handed_over_by_name?: string | null;
  actual_returned_at?: string | null;
  chef_notes?: string;
  responsable_notes?: string;
  internal_notes?: string;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  history?: OrderHistory[];
}

export interface Warning {
  id: number;
  chef_id: number;
  chef_name: string;
  team_name?: string;
  reason: string;
  category: WarningCategory;
  explanation: string;
  order_id?: number | null;
  order_number?: string | null;
  issued_by_id: number;
  issued_by_name: string;
  status: WarningStatus;
  dispute_notes?: string | null;
  dispute_submitted_at?: string | null;
  revoked_by_id?: number | null;
  revoked_by_name?: string | null;
  revoked_reason?: string | null;
  revoked_at?: string | null;
  supporting_evidence?: string | null;
  created_at: string;
}

export interface BlacklistStatus {
  chef_id: number;
  chef_name: string;
  team_name?: string;
  is_blacklisted: boolean;
  active_warning_count: number;
  reason?: string;
  auto_triggered: boolean;
  overridden_by_id?: number | null;
  override_reason?: string | null;
  updated_at: string;
}

export interface Notification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: 'order' | 'inventory' | 'warning' | 'blacklist' | 'deadline' | 'system';
  link_url?: string;
  is_read: number | boolean;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_id: number;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id?: string | number | null;
  details: string;
  ip_address?: string;
  created_at: string;
}

export interface DashboardStats {
  totalChefs: number;
  totalResponsables: number;
  totalTeams: number;
  openPeriodsCount: number;
  pendingOrdersCount: number;
  readyOrdersCount: number;
  overdueReturnsCount: number;
  lowStockCount: number;
  activeWarningsCount: number;
  blacklistedChefsCount: number;
  recentOrders: Order[];
  recentActivity: AuditLog[];
}

export interface MaterialSuggestion {
  id: number;
  name: string;
  sort_order: number;
  is_active: number | boolean;
  created_at?: string;
}

export interface VisibleNote {
  id: number;
  title: string;
  content: string;
  priority: 'info' | 'warning' | 'urgent';
  is_active: number | boolean;
  created_by_id: number;
  author_name?: string;
  created_at: string;
  updated_at: string;
}

export interface SystemSettings {
  orders_frozen: boolean;
  orders_freeze_reason: string;
}


