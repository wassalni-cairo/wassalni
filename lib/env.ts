import fs from 'node:fs';
import path from 'node:path';

/** قراءة قيمة من ملف .env.production (خطة بديلة لو متغير البيئة اتلخبط). */
export function readEnvFile(key: string): string | undefined {
  try {
    const text = fs.readFileSync(path.join(process.cwd(), '.env.production'), 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
      if (m && m[1] === key && m[2].trim()) return m[2].trim();
    }
  } catch {
    // مفيش ملف — نكمل.
  }
  return undefined;
}

export function readEnv(key: string): string | undefined {
  const direct = process.env[key];
  if (direct && direct.trim()) return direct.trim();
  return readEnvFile(key);
}
