# 钱来 · 微信小程序

已与云端后端 `https://qianlai-ledger.onrender.com` 对接，Web 端与小程序共享同一份 Turso 云端家庭账本数据。

## 如何在微信开发者工具中运行

1. 打开 **微信开发者工具**，选择 **导入项目**。
2. 目录选择：`/Users/ronnie/.gemini/antigravity/scratch/family-ledger/miniprogram`
3. AppID：开发测试可先使用 **测试号** 或保留默认的 `touristappid`（已开启 `urlCheck: false` 方便调试）。
4. 导入后即可直接在模拟器或真机预览中测试：
   - 账号登录 / 注册账号 / 邀请码加入（支持万能密码 `0000`）
   - 总览看板、极速一行记账、预算进度与分类占比
   - 固定账单（房贷/车贷/车位/水电一键入账）
   - 育儿专账 & 新家装修专栏
   - 记一笔 & 截图上传自动 OCR 识别记账
   - 账单明细筛选、编辑与删除

> **正式发布提醒**：正式提交微信审核前，请在微信公众平台「开发管理 → 开发设置 → 服务器域名」中，将 `https://qianlai-ledger.onrender.com` 添加到 `request` 合法域名列表，并填入你自己的正式微信小程序 AppID。
