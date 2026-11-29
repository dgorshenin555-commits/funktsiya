// === Profile selection shared by the executor dashboard and application list ===
import { migrateDirectionSpecializations } from './directions';
import type { Order, User } from './types';

export function matchesOrderProfile(order: Pick<Order, 'stage' | 'objectType' | 'sections'> & { direction?: string }, user?: User | null): boolean {
  if (!user) return false;
  const direction = order.direction || (order.stage === 'RD' ? 'rd' : 'pd');
  const objectType = order.objectType === 'linear' ? 'linear_object' : 'capital_building';
  return migrateDirectionSpecializations(user).some(s =>
    s.direction === direction && s.objectType === objectType &&
    order.sections.some(code => s.sections.includes(code)));
}
