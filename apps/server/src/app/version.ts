import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 应用版本：读取 apps/server/package.json 的 version，作为唯一事实源，避免硬编码常量与真实发布版本脱节。
// 源码（src/app/version.ts）与构建产物（dist/app/version.js）到 package.json 的相对路径一致，均为 ../../package.json。
function readAppVersion(): string {
  try {
    const pkgPath = fileURLToPath(new URL('../../package.json', import.meta.url));
    const parsed: unknown = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'version' in parsed &&
      typeof parsed.version === 'string' &&
      parsed.version.trim().length > 0
    ) {
      return parsed.version.trim();
    }
  } catch {
    // 打包布局异常时退化为 unknown：版本号仅用于展示与导出包标识，不应阻断应用启动
  }
  return 'unknown';
}

export const APP_VERSION = readAppVersion();