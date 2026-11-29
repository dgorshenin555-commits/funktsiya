const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');
// === Load production TypeScript without adding a test runner dependency ===
const source = fs.readFileSync('lib/tab-session.ts', 'utf8');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exportsObject });
const { readTabUser, writeTabSession } = exportsObject;
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};
const users = [
  { id: 'a', email: 'a@example.org', name: 'Customer', role: 'customer', password: 'secret', recoveryCode: 'code' },
  { id: 'b', email: 'b@example.org', name: 'Designer', role: 'designer' },
];
// === Independent tabs, reload, logout and shared profile refresh ===
test('new tab never inherits legacy user; reload preserves its own id', () => {
  const a = storage(), b = storage();
  assert.equal(readTabUser(b, users), null);
  writeTabSession(a, 'a');
  writeTabSession(b, 'b');
  assert.equal(readTabUser(a, users).id, 'a');
  assert.equal(readTabUser(b, users).id, 'b');
  assert.equal(a.getItem('pm_session_id'), 'a');
  assert.equal(readTabUser(a, users).password, undefined);
  assert.equal(readTabUser(a, users).recoveryCode, undefined);
  writeTabSession(a, null);
  assert.equal(readTabUser(a, users), null);
  assert.equal(readTabUser(b, users).id, 'b');
});
test('shared users refresh only the selected profile and cannot sign in a guest', () => {
  const a = storage(), guest = storage();
  writeTabSession(a, 'b');
  const updated = users.map(u => ({ ...u, name: 'Updated' }));
  assert.equal(readTabUser(a, updated).id, 'b');
  assert.equal(readTabUser(a, updated).name, 'Updated');
  assert.equal(readTabUser(guest, updated), null);
  assert.equal(readTabUser(a, users.slice(0, 1)), null);
});

// === Execute the real provider with isolated browser globals and minimal hook scheduling ===
function mountProvider(shared, session = storage(), nodeEnv = 'production') {
  const slots = [];
  let cursor = 0, pending = [], dirty = false, context;
  const listeners = new Map();
  const react = {
    createContext: () => ({ Provider: 'provider' }),
    createElement: (_type, props) => { context = props.value; },
    useState: initial => {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => {
        slots[index] = typeof value === 'function' ? value(slots[index]) : value;
        dirty = true;
      }];
    },
    useRef: value => {
      const index = cursor++;
      return slots[index] ?? (slots[index] = { current: value });
    },
    useCallback: fn => fn,
    useEffect: (fn, deps) => {
      const index = cursor++;
      if (!slots[index] || deps.some((dep, i) => dep !== slots[index][i])) {
        slots[index] = deps;
        pending.push(fn);
      }
    },
  };
  react.default = react;
  const mocks = { MOCK_ORDERS: [], MOCK_RESPONSES: [], MOCK_STANDARDS: [] };
  const output = {};
  const code = ts.transpileModule(fs.readFileSync('lib/store.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText;
  vm.runInNewContext(code, {
    exports: output,
    require: name => name === 'react' ? react : name === './tab-session' ? exportsObject : mocks,
    localStorage: shared, sessionStorage: session,
    process: { env: { NODE_ENV: nodeEnv } },
    window: {
      addEventListener: (name, handler) => listeners.set(name, handler),
      removeEventListener: name => listeners.delete(name),
    },
  });
  const render = () => {
    do {
      dirty = false; cursor = 0;
      output.AppProvider({ children: null });
      const effects = pending; pending = [];
      effects.forEach(fn => fn());
    } while (dirty);
    return context;
  };
  return {
    get: render,
    event: key => { listeners.get('storage')({ key, storageArea: shared }); return render(); },
    session,
  };
}

// === Temporary local recovery changes only the selected account's password ===
test('development resets without a code and preserves accounts, sessions and domain data', () => {
  const shared = storage();
  shared.setItem('pm_users', JSON.stringify(users));
  shared.setItem('pm_state', JSON.stringify({ orders: [{ id: 'kept' }], responses: [] }));
  const before = shared.getItem('pm_state');
  const app = mountProvider(shared, storage(), 'development');
  assert.equal(app.get().resetPasswordByCode(' A@EXAMPLE.ORG ', '', 'new-password'), true);
  assert.equal(app.get().user, null);
  assert.equal(shared.getItem('pm_state'), before);
  const saved = JSON.parse(shared.getItem('pm_users'));
  assert.deepEqual(saved[0], { ...users[0], password: 'new-password' });
  assert.deepEqual(saved[1], users[1]);
  assert.equal(app.get().login('a@example.org', 'secret'), false);
  assert.equal(app.get().login('a@example.org', 'new-password'), true);
  assert.equal(app.get().user.id, 'a');
});

test('production still requires recovery code; missing accounts cannot be reset', () => {
  const shared = storage();
  shared.setItem('pm_users', JSON.stringify(users));
  const production = mountProvider(shared);
  assert.equal(production.get().resetPasswordByCode('a@example.org', '', 'new-password'), false);
  assert.equal(production.get().resetPasswordByCode('a@example.org', 'wrong', 'new-password'), false);
  assert.equal(production.get().resetPasswordByCode('a@example.org', 'code', 'new-password'), true);
  const development = mountProvider(shared, storage(), 'development');
  const before = shared.getItem('pm_users');
  assert.equal(development.get().resetPasswordByCode('missing@example.org', '', 'new-password'), false);
  assert.equal(shared.getItem('pm_users'), before);
});

test('provider mount ignores legacy identity and does not write shared domain', () => {
  const shared = storage();
  shared.setItem('pm_users', JSON.stringify(users));
  const legacy = JSON.stringify({ user: users[0], orders: [], responses: [] });
  shared.setItem('pm_state', legacy);
  const a = mountProvider(shared);
  assert.equal(a.get().user, null);
  assert.equal(shared.getItem('pm_state'), legacy);
  assert.equal(a.get().login('', ''), false);
});

test('provider tabs login, reload, refresh profiles and logout independently', () => {
  const shared = storage();
  const accounts = users.map(u => ({ ...u, email: u.id + '@example.org', phone: u.id === 'b' ? '+79001234567' : '' }));
  shared.setItem('pm_users', JSON.stringify(accounts));
  const a = mountProvider(shared), b = mountProvider(shared), guest = mountProvider(shared);
  guest.get();
  assert.equal(a.get().login('a@example.org', 'secret'), true);
  assert.equal(b.get().loginByPhone('89001234567'), true);
  assert.equal(mountProvider(shared, a.session).get().user.id, 'a');
  assert.equal(mountProvider(shared, b.session).get().user.id, 'b');
  const changed = accounts.map(u => ({ ...u, name: 'Changed ' + u.id }));
  shared.setItem('pm_users', JSON.stringify(changed));
  assert.equal(a.event('pm_users').user.id, 'a');
  assert.equal(a.get().user.name, 'Changed a');
  assert.equal(b.event('pm_users').user.id, 'b');
  assert.equal(guest.event('pm_users').user, null);
  a.get().updateUser({ id: 'b', name: 'My profile' });
  assert.equal(a.get().user.id, 'a');
  assert.equal(b.event('pm_users').user.name, 'Changed b');
  a.get().logout();
  assert.equal(a.session.getItem('pm_session_id'), null);
  assert.equal(b.get().user.id, 'b');
  assert.equal(shared.getItem('pm_state'), null);
});

test('legacy actions read fresh shared domain before writing and never persist user', () => {
  const shared = storage();
  shared.setItem('pm_users', JSON.stringify(users));
  const a = mountProvider(shared), b = mountProvider(shared);
  a.get(); b.get();
  a.get().addOrder({ title: 'First', sections: [] });
  // Deliberately do not deliver storage event to B.
  b.get().addOrder({ title: 'Second', sections: [] });
  let saved = JSON.parse(shared.getItem('pm_state'));
  assert.equal(saved.orders.length, 2);
  assert.equal(Object.hasOwn(saved, 'user'), false);
  a.event('pm_state');
  assert.equal(a.get().orders.length, 2);
  assert.equal(a.get().addResponse({ orderId: saved.orders[0].id, message: 'One' }), true);
  assert.equal(b.get().addResponse({ orderId: saved.orders[0].id, message: 'Duplicate' }), false);
  saved = JSON.parse(shared.getItem('pm_state'));
  assert.equal(saved.responses.length, 1);
  assert.equal(saved.orders[0].responsesCount, 1);
  b.get().toggleFavoriteStandard('standard');
  assert.equal(JSON.parse(shared.getItem('pm_state')).orders.length, 2);
});

// === Both registration paths establish only the registering tab's session ===
test('email and phone registration keep accounts shared and sessions separate', () => {
  const shared = storage();
  const a = mountProvider(shared), b = mountProvider(shared);
  a.get(); b.get();
  assert.equal(typeof a.get().register({ email: 'real@example.org', name: 'Real', role: 'customer', password: 'pw' }), 'string');
  const aId = a.get().user.id;
  assert.equal(b.event('pm_users').user, null);
  assert.equal(typeof b.get().registerByPhone({ phone: '+7 999 123-45-67', name: 'Phone', role: 'designer' }), 'string');
  assert.notEqual(b.get().user.id, aId);
  assert.equal(a.event('pm_users').user.id, aId);
  assert.equal(JSON.parse(shared.getItem('pm_users')).length, 2);
  assert.equal(shared.getItem('pm_state'), null);
  assert.equal(mountProvider(shared, b.session).get().user.id, b.get().user.id);
});
