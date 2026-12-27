const KEY = 'solar-system.spacecraft-looks';

/** The looks chosen on an earlier visit, by model id. Anything unreadable counts as none. */
export function savedLooks(read = () => window.localStorage.getItem(KEY)): Record<string, string> {
  try {
    const kept: unknown = JSON.parse(read() ?? '{}');
    if (typeof kept !== 'object' || kept === null || Array.isArray(kept)) return {};
    return Object.fromEntries(Object.entries(kept).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  } catch { return {}; }
}

export function saveLooks(choices: Readonly<Record<string, string>>, store: () => Pick<Storage, 'setItem' | 'removeItem'> = () => window.localStorage): void {
  try {
    if (Object.keys(choices).length) store().setItem(KEY, JSON.stringify(choices));
    else store().removeItem(KEY);
  } catch { /* A blocked preference store still permits changing the look for this visit. */ }
}
