import assert from 'node:assert/strict';

export function memoryAccounts() {
  const rows = new Map();
  return {
    async verify(authorization) {
      return /^Bearer [a-f0-9-]{36}$/.test(authorization) ? authorization.slice(7) : null;
    },
    async load(scope,owner) {
      const row = rows.get(scope);
      if (row) assert.equal(row.owner,owner);
      return row ? structuredClone(row) : { version:0, data:{} };
    },
    async save(scope,owner,version,data) {
      if ((rows.get(scope)?.version ?? 0) !== version) return false;
      rows.set(scope,{ owner, version:version+1, data:structuredClone(data) });
      return true;
    },
  };
}
