import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Carpeta del frontend ya compilado (npm run build en /frontend)
export const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../frontend/dist');
export const hayFrontend = () => fs.existsSync(path.join(distDir, 'index.html'));
