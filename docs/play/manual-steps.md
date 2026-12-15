# 必须手动完成的步骤（Play Console / AdMob / EAS）

> 这些步骤需要主人的账号、付款或签名密钥，鱼鱼不能代替操作。下面按顺序列出，做完一项勾一项。

## 0. 需要先准备的信息（缺了会卡住）

- [ ] 测试者 Google 账号邮箱：至少 12 个，建议 **15–16 个**。
- [ ] Play Console 账号当前状态：是否已注册并付 $25、身份验证是否通过、是否已创建应用。
- [ ] AdMob 账号：是否已有；付款资料和税务信息是否完成；是否已创建应用和横幅广告单元。
- [ ] EAS / Expo 账号：本机目前没有登录记录，需要主人自己执行 `eas login`。
- [ ] Android 签名：是否已有 keystore；没有的话是否同意由 EAS 生成并托管。
- [ ] 商店截图：2–8 张真机截图（当前仓库只有图标和宣传图，缺截图）。
- [ ] 反馈接收邮箱（隐私政策里是 `gugee.chen@gmail.com`，Play Console 联系邮箱可沿用或另给）。

## 1. 开发者账号基础（Play Console）

1. 打开 <https://play.google.com/console>，用开发者账号登录并完成两步验证。
2. 确认已支付 $25 注册费、身份验证通过；个人账号无需 DUNS，但身份信息要真实。
3. 「所有应用 → 创建应用」：
   - 应用名称：`纯净数独` 或 `Pure Sudoku`（商店标题 ≤ 30 字符，建议中英一致性先定好）
   - 默认语言：中文（简体）或 English
   - 应用或游戏：应用
   - 免费
   - 接受开发者计划声明。

## 2. AdMob（先做，拿到两个真实 ID）

1. 打开 <https://admob.google.com>，用同一个 Google 账号登录。
2. 完成付款资料、税务信息（美国税务问卷）和地址验证；达到付款门槛（通常 $100）前不会打款，PIN 验证可能要等。
3. 「应用 → 添加应用」：选 Android，在 Play 商店中搜索/关联本应用，包名必须是 `com.cirnono.sudoku`；应用名称与商店一致。
4. 在应用里创建广告单元：格式选 **横幅**，名称如 `Android Bottom Banner`，拿到 Unit ID（`ca-app-pub-.../...`）。
5. 在 AdMob「应用设置」里拿到 App ID（`ca-app-pub-...~...`）。
6. 配置「隐私权和消息（Privacy & messaging）」：
   - 创建 GDPR 消息（欧洲经济区/英国/瑞士），选择同意或拒绝同意的选项；
   - 创建美国州隐私消息（如适用）；
   - 把 `com.cirnono.sudoku` 加入消息发布范围，并发布消息。
   - 没有发布消息时，应用里的 UMP 表单不会出现，可能影响 EEA 用户广告请求。
7. 可选但推荐：在自己的网站根目录放 `app-ads.txt`（内容用 AdMob 提供的那行）；不是上架硬性前提。

## 3. 把真实 AdMob ID 配置进构建环境

代码已支持读取环境变量，但**未设置时会静默回退到 Google 测试 ID**，正式包必须设置真实值。

本地 `.env`（不要提交到 git）：

```dotenv
ADMOB_ANDROID_APP_ID=ca-app-pub-你的AppID~...
ADMOB_IOS_APP_ID=ca-app-pub-你的iOSAppID~...
EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID=ca-app-pub-你的横幅ID/...
EXPO_PUBLIC_ADMOB_IOS_BANNER_ID=ca-app-pub-你的iOS横幅ID/...
```

EAS 云构建环境变量（正式包必须，二选一）：

```bash
cd /home/cirnono/dsh-workspaces/home-server/projects/sudoku
pnpm dlx eas-cli@latest login          # 主人自己输入账号密码/浏览器授权
pnpm dlx eas-cli@latest env:create --environment production --name ADMOB_ANDROID_APP_ID --value 'ca-app-pub-...~...'
pnpm dlx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID --value 'ca-app-pub-.../...'
```

或到 Expo 网站 → 项目 → Environment variables → production 里添加同名变量。

本地先跑一次检查：

```bash
node tools/check-play-release.mjs --build-only --online
```

## 4. 生成正式 AAB（涉及签名，先经主人确认）

```bash
cd /home/cirnono/dsh-workspaces/home-server/projects/sudoku
pnpm dlx eas-cli@latest build --platform android --profile production
```

- 第一次构建 EAS 会询问是否生成 Android keystore：同意后由 EAS 生成并托管；**不要丢失 Expo 账号访问权**，keystore 丢失会影响后续更新。
- production profile 默认输出 AAB（用于上传 Google Play），`autoIncrement` 会自动递增 versionCode。
- 构建完成后在 EAS 网页或终端下载 `.aab` 文件。
- 检查合并后的 Manifest 是否包含 `com.google.android.gms.permission.AD_ID`（由 `play-services-ads` 自动带入；可用 `bundletool dump manifest` 或 Android Studio 查看）。如果缺失，要在 App Content 的广告 ID 相关声明里如实处理。

## 5. Play Console 应用内容表单

左侧「政策 → 应用内容」，逐项填写：

- **隐私政策**：`https://cirnono.github.io/Sudoku/privacy.html`（已验证 HTTP 200，包含 AdMob/UMP 与联系邮箱）。
- **应用访问权限**：所有功能无需特殊访问权限/无需登录（没有账号系统）。
- **广告**：是，应用包含广告。
- **内容分级**：填写 IARC 问卷（无暴力、无性内容、无毒品等；有广告）；通常结果为 Everyone / PEGI 3，以问卷结果为准。
- **目标受众**：建议选择 13 岁及以上（不要把未成年人/儿童作为目标，避免进入 Families 政策）。
- **数据安全**（务必与隐私政策一致，以 AdMob 官方数据安全指引逐项对照）：
  - 不要选“不收集数据”。AdMob SDK 会处理广告标识符、设备信息、IP、诊断和广告互动数据。
  - 建议如实勾选：设备或其他 ID（广告 ID / app set ID）、应用活动（应用交互/广告互动）、诊断信息；IP 可能推断的**大致位置**是否勾选按 AdMob 最新指引处理。
  - 收集用途：广告或营销、分析、欺诈防护与安全；共享给第三方（Google）；传输加密：是；用户不可选择退出时如实填写。
  - 应用本身不设账号、无开发者服务器；本地游戏数据可通过卸载/清除应用数据删除。
- **政府应用**：否；**金融功能**：否；**健康**：否；**新闻**：否。

## 6. 商店资料

「增长 → 商店发布 → 主要商店信息」：

- 应用名称：`纯净数独` / `Pure Sudoku`
- 简短说明（≤80 字符）和完整说明（≤4000 字符）：参考 `README.md` 的功能列表
- 应用图标：`assets/store/play-icon.png`（512×512，已检查通过）
- 宣传图：`assets/store/feature-graphic.jpg`（1024×500，已检查通过）
- **手机截图**：至少 2 张，建议 4–6 张（当前缺失，需补）
- 应用类别：游戏 → 益智（或桌面/棋盘，以实际分类为准）
- 联系邮箱：`gugee.chen@gmail.com`
- 可选：网站链接、隐私政策链接同第 5 步

## 7. 封闭测试轨道（14 天计时起点）

1. 「测试 → 封闭测试」创建轨道（如 `Closed testing - Alpha`）。
2. 在「测试者」里添加邮箱列表（`docs/play/testers.local.csv` 的 Google 账号邮箱），保存。
3. 上传第 4 步的 AAB，填写发布说明，保存并**发布轨道**。
4. 复制 opt-in 链接，用 `docs/play/tester-invite.md` 的文案发给测试者；强调必须用名单里的 Google 账号。
5. 按 `docs/play/14-day-checklist.md` 连续 14 天跟进，以 Play Console 显示的已加入/已安装人数为准。

## 8. 满 14 天后申请生产权限

1. 确认至少 12 名测试者已连续 opt-in 满 14 天并保持安装。
2. Play Console 会显示申请入口（也可能在「测试 → 生产 → 申请生产访问权限」）；填写问卷：
   - 测试总结（测试人数、天数、轨道）
   - 收到的真实反馈
   - 根据反馈做的改进
   - 参与度情况
3. 提交后等待 Google 审核；若被要求「more testing required」，按提示继续测试并补充参与度，不要重复造假。
4. 通过后创建正式版发布，上传（或从封闭测试轨道提升）AAB，填写发布说明并分阶段发布。

## 9. 发布后检查

- 从 Play 商店安装正式版，确认 AdMob 展示真实广告（不是 `ca-app-pub-3940256099942544` 测试广告）。
- AdMob 后台确认应用关联、广告单元有请求/展示数据。
- 关注崩溃和 Play Console 政策提醒；广告收入看 AdMob 付款门槛与 PIN 验证。

## 需要主人明确确认的事项

1. 是否同意由 EAS 生成并托管 Android 签名 keystore（或者已有 keystore 要自己上传）。
2. 是否同意支付/使用 Play Console 和 AdMob 账号完成上述操作。
3. 是否接受当前代码固定请求**非个性化广告**（`requestNonPersonalizedAdsOnly: true`）。它更保守、合规简单，但广告收入通常低于“有同意则个性化”。如需调整，请告诉鱼鱼。
4. 商店显示名称用中文、英文还是双语。
