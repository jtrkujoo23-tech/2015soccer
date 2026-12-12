import fs from 'node:fs';
import path from 'node:path';

const publicAssetsDir = path.resolve(
  process.cwd(),
  'android/app/src/main/assets/public'
);

const filesToPrune = [
  'Europa-Tactica-2015.apk',
  'Europa-Tactica-2015-Source-Code.zip',
];

if (fs.existsSync(publicAssetsDir)) {
  for (const fileName of filesToPrune) {
    const fullPath = path.join(publicAssetsDir, fileName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      console.log(`[android:sync] Pruned redundant bundle file: ${fileName}`);
    }
  }
}
