import type { User } from './types';

// === Per-tab identity: sessionStorage contains only an id, never credentials ===
export function writeTabSession(storage: Pick<Storage, 'setItem' | 'removeItem'>, id: string | null) {
  if (id) storage.setItem('pm_session_id', id);
  else storage.removeItem('pm_session_id');
}

// === Resolve only this tab's account against the shared profile directory ===
export function readTabUser(storage: Pick<Storage, 'getItem'>, users: User[]): User | null {
  const id = storage.getItem('pm_session_id');
  const found = id ? users.find((user) => user.id === id) : undefined;
  if (!found) return null;
  const { password: _password, recoveryCode: _recoveryCode, ...safe } = found;
  if (!safe.executorCategories && (safe.role === 'designer' || safe.role === 'expert')) {
    safe.executorCategories = [safe.role === 'designer' ? 'designer' : 'surveyor'];
  }
  return safe;
}
