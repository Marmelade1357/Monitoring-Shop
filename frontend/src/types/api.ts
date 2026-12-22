export type Role = "admin" | "employee";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
}

export interface TodayChangedEntry {
  productId: number;
  quantity: number;
  ownQuantity?: number;
  teamQuantity: number;
}

export interface WeekSummaryItem {
  productId: number;
  key: string;
  name: string;
  groupName: string;
  isComputed: boolean;
  targetQty: number;
  customerRateGoal: number;
  dayQuantities: number[];
  sumQty: number;
  remainingToTarget: number;
  pctTarget: number | null;
  /** `null`, solange keine Kundenanzahl für die Woche gepflegt ist. */
  customerRate: number | null;
  /** customerRateGoal (1 : N) umgerechnet in dieselbe Einheit wie customerRate - `null`, wenn kein Soll gesetzt ist. */
  customerRateGoalPercent: number | null;
  pctCustomerRate: number | null;
}

export interface WeekSummary {
  isoYear: number;
  isoWeek: number;
  dates: string[];
  customersInWeek: number;
  items: WeekSummaryItem[];
}

export interface HistoryItem {
  productId: number;
  name: string;
  groupName: string;
  isComputed: boolean;
  dayQuantities: number[];
  ownDayQuantities?: number[];
  ownTotal?: number;
  total: number;
}

export interface HistoryResponse {
  isoYear: number;
  isoWeek: number;
  dates: string[];
  items: HistoryItem[];
}

export interface AdminUserRow {
  id: number;
  username: string;
  display_name: string;
  role: Role;
  active: 0 | 1;
  pending_approval: 0 | 1;
  created_at: string;
}

export interface AdminCategoryRow {
  id: number;
  name: string;
  sortOrder: number;
}

export interface AdminProductRow {
  id: number;
  key: string;
  name: string;
  group_name: string;
  sort_order: number;
  weekly_target_default: number;
  customer_rate_goal_default: number;
  /** JSON-Array der Produkt-Keys, die automatisch mitgezählt werden (z. B. Postpaid). */
  computed_from_keys: string | null;
  active: 0 | 1;
}

export interface AdminTargetRow {
  productId: number;
  name: string;
  groupName: string;
  isComputed: boolean;
  targetQty: number;
  customerRateGoal: number;
}

export interface BreakdownUser {
  userId: number;
  displayName: string;
  dayQuantities: number[];
  ownDayQuantities?: number[];
  ownTotal?: number;
  total: number;
}

export interface BreakdownItem {
  productId: number;
  name: string;
  groupName: string;
  isComputed: boolean;
  byUser: BreakdownUser[];
}

export interface WeekBreakdown {
  isoYear: number;
  isoWeek: number;
  dates: string[];
  users: { id: number; username: string; display_name: string }[];
  items: BreakdownItem[];
}

export interface ChatContact {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  online: boolean;
  unreadCount: number;
}

export interface ChatMessage {
  id: number;
  senderId: number;
  senderName: string;
  recipientId: number | null;
  body: string;
  createdAt: string;
}
