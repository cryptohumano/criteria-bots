import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type AllianceSource = {
  id: string;
  name: string;
  url: string;
  sector: string;
  use_browser?: boolean;
  notes?: string;
};

export type AllianceSourceCatalog = {
  region: string;
  description?: string;
  sources: AllianceSource[];
};

function catalogPath(region: string): string {
  return region === 'mx'
    ? join(process.cwd(), 'config/alliance-sources-mx.json')
    : join(process.cwd(), `config/alliance-sources-${region}.json`);
}

export async function loadAllianceCatalog(region = 'mx'): Promise<AllianceSourceCatalog> {
  const raw = await readFile(catalogPath(region), 'utf8');
  return JSON.parse(raw) as AllianceSourceCatalog;
}

export async function saveAllianceCatalog(
  catalog: AllianceSourceCatalog,
  region = 'mx',
): Promise<void> {
  await writeFile(catalogPath(region), `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
}

export function slugFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host.split('.').slice(0, 2).join('_').replace(/[^a-z0-9_]/gi, '_').slice(0, 48);
  } catch {
    return `src_${Date.now()}`;
  }
}
