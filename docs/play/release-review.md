# 《纯净数独》Google Play 发布审阅结论

审阅时间：2026-12-16（Australia/Sydney）
审阅对象：`/home/cirnono/dsh-workspaces/home-server/projects/sudoku` 的 `main`（已包含 PR #2）

## 结论

**代码层面基本具备出正式 AAB 的条件，但现在还不能直接拿去上传 Play：**

- 已通过：TypeScript 类型检查（`tsc --noEmit`）；Android JS Bundle 导出（`expo export --platform android`）成功。
- **阻塞项 1**：没有真实 AdMob App ID / 横幅 Unit ID，不设置会静默使用 Google 测试 ID（能构建，但正式包不能收钱且不符合上架预期）。
- **阻塞项 2**：本机没有 EAS 登录记录，也没有 Android 签名 keystore；正式 AAB 需要在 EAS 登录后构建（涉及签名，需主人确认）。
- **阻塞项 3**：Play Console / AdMob 后台事项尚未完成：应用创建、内容表单（数据安全、内容分级）、AdMob 关联与 UMP 消息发布、封闭测试轨道与测试者名单。
- **阻塞项 4**：缺少 Play 商店手机截图（至少 2 张），仓库目前只有 512×512 图标与 1024×500 宣传图。
- 其他：本机没有 Java / Android SDK，无法本地打 AAB；走 EAS 云构建即可。

## PR #2 审阅

- PR #2 标题为 `update features`，已合并进 `main`；分支 `agent/prepare-google-play-release` 的改动实际是应用功能（音效、游戏头部、盘面、状态管理等），不是 Play 发布配置。当前仓库历史是单提交（PR #2 合并提交），没有其他未合并的 Play 准备分支。
- 当前 `main` 已包含：
  - `react-native-google-mobile-ads` 配置（`app.config.js`），App ID 读取 `ADMOB_ANDROID_APP_ID`，未设置时回退 Google 测试 ID；横幅 ID 读取 `EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID`，`__DEV__` 或未设置时用 `TestIds.BANNER`。
  - `BottomBannerAd` 已接入 UMP：`AdsConsent.gatherConsent()` + `canRequestAds`，未获得同意不发广告；固定 `requestNonPersonalizedAdsOnly: true`。
  - 应用内隐私政策入口（`GameHeader.tsx` → `https://cirnono.github.io/Sudoku/privacy.html`）。
  - `docs/privacy.html` 中英双语，含 AdMob / UMP 数据说明、联系邮箱 `gugee.chen@gmail.com`，生效日期 2026-07-12。
  - EAS 配置：`eas.json` 有 production profile（`autoIncrement: true`，走 `production` 环境变量），`app.config.js` 有 EAS projectId。
  - 商店图标 512×512、宣传图 1024×500（尺寸已校验）。

## 逐项核对表

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| targetSdk | ✅ | Expo SDK 54 默认 targetSdk 36；Google Play 自 2026-08-31 起新应用/更新要求 API 36，满足。 |
| AAB 构建 | ⚠️ 待做 | EAS production 构建会出 AAB；本机无 Java/Android SDK，且 EAS 未登录。 |
| 签名 | ❌ 未完成 | 无 keystore；需主人在 EAS 首次构建时确认生成/上传。 |
| 真实 AdMob ID | ❌ 未配置 | `.env` 不存在；EAS production 环境变量也未设置。 |
| 隐私政策托管 | ✅ | `https://cirnono.github.io/Sudoku/privacy.html` 实测 HTTP 200。 |
| 隐私政策内容 | ✅ | 覆盖本地数据、AdMob、UMP、儿童隐私、联系方式。 |
| UMP 同意管理（代码） | ✅ | 已接 `gatherConsent`；**AdMob 后台 GDPR/美国州消息尚未配置发布**（需手动）。 |
| AD_ID 权限 | ⚠️ 待构建后验证 | 依赖 `play-services-ads` 通常自动带入 `com.google.android.gms.permission.AD_ID`；生成 AAB 后需确认合并 Manifest，并在数据安全表单如实声明。 |
| 数据安全表单 | ❌ 未填 | 需在 Play Console 手动填写，且与隐私政策、SDK 行为一致。 |
| 内容分级 | ❌ 未填 | IARC 问卷，通常 Everyone / PEGI 3，以问卷为准。 |
| 广告声明 | ❌ 未填 | Play Console 应用内容里需声明“包含广告”。 |
| 商店截图 | ❌ 缺失 | 至少 2 张手机截图，建议 4–6 张。 |
| 应用图标 / 宣传图 | ✅ | 512×512 与 1024×500 均符合要求。 |
| 封闭测试名单 | ❌ 待提供 | 需要主人给 12+（建议 15–16）个真实 Google 账号邮箱，加入 Play Console 轨道。 |
| 14 天测试与生产权限 | ❌ 未开始 | 需在封闭测试轨道发布后开始计时，满 14 天后申请并填问卷。 |
| 付款 / 账号注册 | ❓ 需确认 | Play Console $25、身份验证、AdMob 付款资料与税务信息状态需主人确认。 |
| AdMob 打款 | ℹ️ | 通常 $100 门槛，达到后还有 PIN/地址验证；不是上架阻塞项。 |

## 代码层面备注

- 当前代码固定请求非个性化广告（`requestNonPersonalizedAdsOnly: true`）。合规简单，但收入通常低于“用户同意后请求个性化广告”；是否调整由主人决定。
- `app.config.js` 的 `validAppId` 对环境变量做正则校验，格式不对或缺失时会静默回退测试 ID——正式构建前务必用 `tools/check-play-release.mjs` 检查，并确认 EAS 云端变量已设置。
- `app.json` 的 `name` 为 `Sudoku`（桌面显示名），商店标题可以另取 `纯净数独` / `Pure Sudoku`；如需统一，主人定名称后再改。
- `android/`、`ios/` 目录被 gitignore，项目是 Expo managed workflow，由 EAS 生成原生工程。
- 没有账号系统、没有开发者服务器；本地数据存 AsyncStorage。

## 新增的自动化产物

- `tools/check-play-release.mjs`：只读发布前检查（包名、Expo/广告插件、UMP 代码、AdMob ID、隐私政策可达性、图标/宣传图尺寸、截图与测试者名单）。
- `docs/play/manual-steps.md`：Play Console / AdMob / EAS 手动步骤。
- `docs/play/testers.template.csv`：测试者名单模板（真实名单放 `docs/play/testers.local.csv`，已忽略）。
- `docs/play/tester-invite.md`：中英文邀约文案。
- `docs/play/14-day-checklist.md`：14 天检查清单与生产权限问卷准备。

## 常用检查命令

```bash
cd /home/cirnono/dsh-workspaces/home-server/projects/sudoku
pnpm exec tsc --noEmit
node tools/check-play-release.mjs --build-only --online   # 检查能否出正式包
node tools/check-play-release.mjs --online                # 完整检查（含截图/名单，当前会 FAIL）
```
