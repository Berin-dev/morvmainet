let dbReady = false;
let dbError: string | null = null;

export function setDbReady(ready: boolean, error?: string): void {
  dbReady = ready;
  dbError = error ?? null;
}

export function isDbReady(): boolean {
  return dbReady;
}

export function getDbError(): string | null {
  return dbError;
}
