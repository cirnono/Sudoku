#!/usr/bin/env node
/**
 * 《纯净数独》Google Play 发布前检查。
 *
 * 用法：
 *   node tools/check-play-release.mjs             # 完整检查（构建 + 商店资料）
 *   node tools/check-play-release.mjs --build-only # 只检查能否打出正式 AAB
 *   node tools/check-play-release.mjs --online     # 额外检查隐私政策 URL 是否可公网访问
 *
 * 说明：本脚本只读本地文件并打印结果，不会修改任何配置，也不会构建/上传。
 * 真实 AdMob ID 需要写进环境变量（本地 .env 或 EAS 的 production 环境变量）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const buildOnly = args.has('--build-only');
const online = args.has('--online');

const GOOGLE_TEST_PUBLISHER = '3940256099942544';
const results = [];

const rel = (p) => path.relative(root, p) || '.';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

function report(level, title, detail) {
  results.push({ level, title, detail });
  const mark = { PASS: '✅', FAIL: '❌', WARN: '⚠️', INFO: 'ℹ️' }[level];
  console.log(`${mark} ${title}${detail ? `\n   ${detail.replace(/\n/g, '\n   ')}` : ''}`);
}

function pass(title, detail) { report('PASS', title, detail); }
function fail(title, detail) { report('FAIL', title, detail); }
function warn(title, detail) { report('WARN', title, detail); }
function info(title, detail) { report('INFO', title, detail); }

/** 解析 .env 文件；不覆盖已存在的 process.env */
function loadDotEnv(file, target) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) return;
  for (const rawLine of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(match[1] in target)) target[match[1]] = value;
  }
}

function readPngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function readJpegSize(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) { offset += 1; continue; }
    const marker = buf[offset + 1];
    if (marker === 0xff) { offset += 1; continue; }
    const length = buf.readUInt16BE(offset + 2);
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) {
      return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

// ---------- 1. 应用配置 ----------
let appJson = null;
try {
  appJson = JSON.parse(read('app.json')).expo;
  if (appJson?.android?.package === 'com.cirnono.sudoku') {
    pass('包名正确', 'com.cirnono.sudoku');
  } else {
    fail('包名不是 com.cirnono.sudoku', `当前：${appJson?.android?.package ?? '未设置'}`);
  }
  info('应用版本', `version=${appJson?.version}；Android versionCode 由 EAS production 的 autoIncrement 管理`);
} catch (error) {
  fail('无法读取 app.json', String(error));
}

const appConfig = exists('app.config.js') ? read('app.config.js') : '';
if (appConfig.includes('react-native-google-mobile-ads')) {
  pass('已配置 react-native-google-mobile-ads 插件');
} else {
  fail('app.config.js 缺少 react-native-google-mobile-ads 插件');
}
if (appConfig.includes('projectId')) {
  pass('已关联 EAS 项目（extra.eas.projectId）');
} else {
  warn('未发现 EAS projectId', 'EAS 构建前需要 eas init 关联 Expo 项目');
}
if (/targetSdkVersion\s*:/.test(appConfig) || /targetSdkVersion\s*:/.test(JSON.stringify(appJson ?? {}))) {
  info('targetSdk', '已显式配置，请确认 ≥ 36');
} else {
  info('targetSdk', '未显式覆盖：Expo SDK 54 默认 targetSdkVersion 36（满足 Play 2026-08-31 起的 API 36 要求）');
}

// ---------- 2. 依赖与源码 ----------
try {
  const pkg = JSON.parse(read('package.json'));
  const expo = pkg.dependencies?.expo ?? '';
  if (/~?54\./.test(expo)) {
    pass('Expo SDK 54', expo);
  } else {
    warn('Expo SDK 版本不是 54', expo);
  }
  if (pkg.dependencies?.['react-native-google-mobile-ads']) {
    pass('已安装 react-native-google-mobile-ads', pkg.dependencies['react-native-google-mobile-ads']);
  } else {
    fail('package.json 缺少 react-native-google-mobile-ads');
  }
} catch (error) {
  fail('无法读取 package.json', String(error));
}

const bannerSource = exists('src/components/BottomBannerAd.tsx') ? read('src/components/BottomBannerAd.tsx') : '';
if (/AdsConsent\.gatherConsent\s*\(/.test(bannerSource) && /canRequestAds/.test(bannerSource)) {
  pass('代码已接入 UMP 同意流程', 'gatherConsent + canRequestAds 检查');
} else {
  warn('未在 BottomBannerAd 中检测到完整的 UMP 同意流程', '请确认 AdsConsent.gatherConsent() 与 canRequestAds');
}
if (/requestNonPersonalizedAdsOnly\s*:\s*true/.test(bannerSource)) {
  info('广告请求模式', '当前固定请求非个性化广告（requestNonPersonalizedAdsOnly: true），收入通常低于个性化广告');
}
if (/TestIds\.BANNER/.test(bannerSource) && /__DEV__/.test(bannerSource)) {
  pass('开发构建自动使用 Google 测试广告');
}

// ---------- 3. AdMob 真实 ID ----------
const env = { ...process.env };
for (const file of ['.env.production.local', '.env.production', '.env.local', '.env']) {
  loadDotEnv(file, env);
}
const androidAppId = env.ADMOB_ANDROID_APP_ID ?? '';
const bannerId = env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID ?? '';
const appIdPattern = /^ca-app-pub-\d+~\d+$/;
const bannerIdPattern = /^ca-app-pub-\d+\/\d+$/;

if (!appIdPattern.test(androidAppId)) {
  fail('缺少真实 AdMob Android App ID', '请在 .env 或 EAS production 环境变量设置 ADMOB_ANDROID_APP_ID=ca-app-pub-...~...\n否则原生包会静默回退到 Google 测试 App ID');
} else if (androidAppId.includes(GOOGLE_TEST_PUBLISHER)) {
  fail('ADMOB_ANDROID_APP_ID 仍是 Google 测试 ID', androidAppId);
} else {
  pass('真实 AdMob Android App ID 已配置', androidAppId);
}

if (!bannerIdPattern.test(bannerId)) {
  fail('缺少真实 AdMob Android 横幅 Unit ID', '请设置 EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID=ca-app-pub-.../...\n否则正式包会显示 Google 测试横幅');
} else if (bannerId.includes(GOOGLE_TEST_PUBLISHER)) {
  fail('EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID 仍是 Google 测试 ID', bannerId);
} else {
  pass('真实 AdMob Android 横幅 Unit ID 已配置', bannerId);
}
info('构建提示', 'EAS 云构建不会自动上传被 .gitignore 忽略的 .env；请同时用 eas env:create 在 EAS 的 production 环境设置这两个变量');

// ---------- 4. 隐私政策 ----------
const privacyLocal = 'docs/privacy.html';
if (exists(privacyLocal)) {
  const privacy = read(privacyLocal);
  const mentionsAds = /AdMob/i.test(privacy) && /UMP|User Messaging Platform/i.test(privacy);
  const mentionsEmail = /mailto:/.test(privacy);
  if (mentionsAds && mentionsEmail) {
    pass('本地隐私政策包含广告/UMP 说明与联系方式', rel(path.join(root, privacyLocal)));
  } else {
    warn('隐私政策内容可能不完整', '建议包含 AdMob/UMP 数据说明与联系邮箱');
  }
} else {
  fail('缺少 docs/privacy.html');
}

const headerSource = exists('src/components/GameHeader.tsx') ? read('src/components/GameHeader.tsx') : '';
const privacyUrlMatch = headerSource.match(/https:\/\/[^'")\s]+\/privacy\.html/);
const privacyUrl = privacyUrlMatch?.[0] ?? '';
if (privacyUrl) {
  pass('应用内隐私政策链接', privacyUrl);
  if (online) {
    try {
      const response = await fetch(privacyUrl, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
      if (response.ok) {
        pass('隐私政策公网可访问', `${privacyUrl} → HTTP ${response.status}`);
      } else {
        fail('隐私政策公网访问异常', `${privacyUrl} → HTTP ${response.status}`);
      }
    } catch (error) {
      fail('隐私政策公网访问失败', `${privacyUrl} → ${String(error)}`);
    }
  } else {
    info('公网可达性未检查', '加 --online 可验证 Play Console 要填的 URL');
  }
} else {
  warn('未在 GameHeader.tsx 中找到隐私政策 URL', 'Play Console 需要填写公网隐私政策 URL');
}

// ---------- 5. 商店素材 ----------
const iconPath = path.join(root, 'assets/store/play-icon.png');
if (fs.existsSync(iconPath)) {
  const size = readPngSize(iconPath);
  if (size?.width === 512 && size?.height === 512) {
    pass('商店图标 512×512', rel(iconPath));
  } else {
    fail('商店图标尺寸不正确', `需要 512×512，当前 ${size ? `${size.width}×${size.height}` : '无法识别'}`);
  }
} else {
  fail('缺少商店图标 assets/store/play-icon.png');
}

const featurePath = path.join(root, 'assets/store/feature-graphic.jpg');
if (fs.existsSync(featurePath)) {
  const size = readJpegSize(featurePath);
  if (size?.width === 1024 && size?.height === 500) {
    pass('宣传图 1024×500', rel(featurePath));
  } else {
    fail('宣传图尺寸不正确', `需要 1024×500，当前 ${size ? `${size.width}×${size.height}` : '无法识别'}`);
  }
} else {
  fail('缺少宣传图 assets/store/feature-graphic.jpg');
}

if (!buildOnly) {
  const screenshotDir = 'assets/store/screenshots';
  const screenshots = exists(screenshotDir)
    ? fs.readdirSync(path.join(root, screenshotDir)).filter((f) => /\.(png|jpe?g)$/i.test(f))
    : [];
  if (screenshots.length >= 2) {
    pass('手机截图数量满足最低要求', `${screenshots.length} 张（至少 2 张）`);
  } else {
    fail('缺少 Play 商店手机截图（至少 2 张）', `请把真机/模拟器截图放到 ${screenshotDir}/ 后再检查；也可以先只检查构建（--build-only）`);
  }

  const testersFile = path.join(root, 'docs/play/testers.local.csv');
  if (fs.existsSync(testersFile)) {
    const lines = fs.readFileSync(testersFile, 'utf8').split(/\r?\n/).filter((l) => l.trim());
    const count = Math.max(0, lines.length - 1);
    if (count >= 12) {
      pass('本地测试者名单 ≥ 12 人', `${count} 行（请人工确认邮箱均为真实 Google 账号且不重复）`);
    } else {
      fail('测试者名单不足 12 人', `当前 ${count} 人，建议准备 15–16 人以防中途退出`);
    }
  } else {
    warn('尚无 docs/play/testers.local.csv', '从 docs/play/testers.template.csv 复制并填入真实邮箱（不要提交到公开仓库）');
  }
}

// ---------- 汇总 ----------
const failures = results.filter((r) => r.level === 'FAIL');
const warnings = results.filter((r) => r.level === 'WARN');
console.log('\n' + '='.repeat(56));
console.log(`结果：${results.filter((r) => r.level === 'PASS').length} 通过，${failures.length} 失败，${warnings.length} 警告`);
if (failures.length) {
  console.log('未通过项：');
  for (const item of failures) console.log(` - ${item.title}`);
  process.exit(1);
}
console.log('检查通过 ✅');
