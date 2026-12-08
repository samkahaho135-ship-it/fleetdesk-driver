const workspaceKey = 'workspace-v1';
const chunkSize = 256 * 1024;
export class FleetStore {
  constructor(storage) {
    this.storage = storage;
    this.sql = storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS files (key TEXT PRIMARY KEY, mime TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (key TEXT, part INTEGER, data BLOB NOT NULL, PRIMARY KEY(key,part))');
  }
  seed(initial) {
    if (!initial || this.sql.exec('SELECT id FROM workspace WHERE id=1').toArray().length) return;
    const {revision, payload} = JSON.parse(initial);
    if (!Number.isSafeInteger(revision) || !Array.isArray(payload?.members)) throw Error('Invalid workspace import');
    this.sql.exec('INSERT INTO workspace VALUES (1,?,?)', revision, JSON.stringify(payload));
  }
  async get(key) {
    if (key === workspaceKey) {
      const [row] = this.sql.exec('SELECT revision,payload FROM workspace WHERE id=1').toArray();
      return row && {etag: row.revision, json: async () => JSON.parse(row.payload)};
    }
    const [file] = this.sql.exec('SELECT mime FROM files WHERE key=?', key).toArray();
    if (!file) return null;
    const parts = this.sql.exec('SELECT data FROM chunks WHERE key=? ORDER BY part', key).toArray();
    return {body: new Blob(parts.map(p => p.data)), httpMetadata: {contentType: file.mime}};
  }
  async put(key, value, options) {
    if (key === workspaceKey) {
      return this.sql.exec('UPDATE workspace SET payload=?, revision=revision+1 WHERE id=1 AND revision=?', value, options.onlyIf.etagMatches).rowsWritten === 1;
    }
    const bytes = new Uint8Array(value);
    this.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO files VALUES (?,?)', key, options?.httpMetadata?.contentType || 'application/octet-stream');
      for (let pos = 0; pos < bytes.length; pos += chunkSize)
        this.sql.exec('INSERT INTO chunks VALUES (?,?,?)', key, pos / chunkSize, bytes.slice(pos, pos + chunkSize).buffer);
    });
    return true;
  }
  async delete(keys) {
    this.storage.transactionSync(() => {
      for (const key of keys) {
        this.sql.exec('DELETE FROM chunks WHERE key=?', key);
        this.sql.exec('DELETE FROM files WHERE key=?', key);
      }
    });
  }
}
