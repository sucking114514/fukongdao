# 浮空岛本地 Agent 控制接口（v1）

浮空岛内置了一个零依赖的本地 HTTP+JSON 桥接服务，用于：
- 辅助开发与 UI 调试；
- 让「陪伴型 Agent」与你同屏浏览 X岛、读取清洗后的纯文本内容、帮你切板块/开串、或把草稿预填进输入框。

## 安全边界

1. **默认关闭**：需在「外观与设置 → 高级选项」中手动开启。
2. **仅本机访问**：固定监听 `127.0.0.1`（默认端口 `17865`，可在设置中修改）。
3. **Bearer Token 鉴权**：除 `/v1/health` 外，所有接口均需携带 `Authorization: Bearer <TOKEN>`（Token 可在设置中一键复制或重置）。
4. **绝不暴露饼干凭证**：任何接口都不会返回 `userhash` 明文或密文，仅返回短饼干名与备注。
5. **只填草稿、不代发**：不提供静默自动发帖/回帖接口；`draft-reply` 与 `draft-thread` 只会把文本预填到输入框，必须由用户亲自点击发送。
6. **窗口内截图单独开关**：`/v1/ui/screenshot` 默认禁用，仅在额外勾选「允许 Agent 截取浮空岛窗口画面」后生效，且只截取浮空岛应用内部画面。

## 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/v1/health` | 连通性检查与能力声明（免 Token） |
| `GET` | `/v1/state` | 当前导航位置、主题、字号、打开的串、激活饼干短名、未读订阅列表 |
| `GET` | `/v1/view/threads` | 当前中间主栏已渲染的串列表（含 `plainText`） |
| `GET` | `/v1/view/detail` | 当前右侧分栏打开的主楼与回复（含 `plainText`） |
| `GET` | `/v1/api/forums` | 拉取时间线与全部板块分组元数据 |
| `GET` | `/v1/api/timeline?id=1&page=1` | 只读拉取指定时间线串列表（含 `plainText`） |
| `GET` | `/v1/api/forum?id=4&page=1` | 只读拉取指定板块串列表（含 `plainText`） |
| `GET` | `/v1/api/thread?id=52752005&page=1&po=0` | 只读拉取指定串详情与回复（含 `plainText`） |
| `GET` | `/v1/ui/screenshot` | 返回当前浮空岛窗口 PNG 图片（需开启截图权限） |
| `POST` | `/v1/ui/navigate` | 切换视图：`{"kind":"timeline"\|"forum"\|"feed"\|"myposts"\|"history","id":1,"tab":"threads"\|"replies"}` |
| `POST` | `/v1/ui/open-thread` | 在右侧打开指定串：`{"id":52752005,"page":1,"highlightId":52946889}` |
| `POST` | `/v1/ui/close-thread` | 关闭右侧看串分栏 |
| `POST` | `/v1/ui/jump-page` | 跳转当前串页码：`{"page":2}` |
| `POST` | `/v1/ui/only-po` | 切换只看 PO：`{"onlyPo":true}` |
| `POST` | `/v1/ui/theme` | 切换主题：`{"theme":"light"\|"dark"\|"system"\|"green"\|"sepia"}` |
| `POST` | `/v1/ui/draft-reply` | 预填回复草稿（不发送）：`{"content":"...","title":"选填","append":false,"threadId":52752005}` |
| `POST` | `/v1/ui/draft-thread` | 打开发新串弹窗并预填草稿（不发送）：`{"fid":30,"title":"...","content":"..."}` |

## PowerShell 调用示例

```powershell
$token = '在设置中复制的 Token'
$headers = @{ Authorization = "Bearer $token" }

# 查看当前状态
Invoke-RestMethod -Uri 'http://127.0.0.1:17865/v1/state' -Headers $headers

# 在右侧打开官方欢迎串
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:17865/v1/ui/open-thread' `
  -Headers $headers -ContentType 'application/json' -Body '{"id":52752005}'

# 预填回复草稿（不会自动发送）
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:17865/v1/ui/draft-reply' `
  -Headers $headers -ContentType 'application/json' -Body '{"content":"来看看这个串|∀ﾟ"}'
```
