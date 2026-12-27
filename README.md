# 峡谷手记 · RiftJournal

用自己的《英雄联盟》对局，比较符文、碎片和出装顺序。Windows 本地桌面工具，界面为简体中文。

**我先买鞋和先出大装，哪种打法在自己的对局里表现更好？** 选定英雄、位置和模式，在「出装顺序」选两件装备，就能看到两组的胜率、场次、K/D、KDA 和有评分的场次。点击任一组查看具体对局。

![两件装备先后对比，示例模式中的虚构数据](docs/sequence.png)

图中是程序内置的虚构对局。两种顺序只比较同时买过两件装备的场次。局势、对线和游戏时长都会影响出装，历史胜率不能说明某件装备一定应该先买。

## 从一局开始

1. **导入**　粘贴 Akari 战绩卡，或选取对局 JSON。也可以完全手填。多人表只选自己，缺失的字段可再补。
2. **选样本**　在对局库勾选需要统计的场次。重开局自动排除，个人数据和示例分开。
3. **选英雄和模式**　「英雄池」支持中文名、称号、常用别名、英文名和编号。可固定四个头像，分别设置默认位置，切换单双排、灵活排位、匹配、大乱斗等模式。
4. **看差异**　比较基石、整页符文、独立碎片、首件、前两件、最终装备或任意两件成装的购买先后。另有三速鞋与首件大装、神奇之鞋和对线感受的细分。

![英雄池和分路偏好，示例模式](docs/champions.png)

## 数据怎么来

| 输入 | 可用信息与限制 |
| --- | --- |
| Akari 截图 | 识别本人战绩卡。可单独补构建页与阵容图。完整度、主题和缩放会影响识别，保存前请核对。 |
| 本机读取 | 在用户操作后查询 Akari 索引和已登录的本机 League Client。索引只有部分编号。缺少购买事件时保留未知状态。 |
| JSON | 支持常见 LCU、SGP 和 Match-V5 对局结构。Match-V5 时间线须匹配同一场对局。 |
| 手动记录 | 内置符文树、碎片和成装编辑器，不需要客户端在线。 |

- 默认从上到下按上、中、野、下、辅推断阵容行，可在数据管理切换中野顺序。默认位置只用于统计缺失项，会标 `*`，不改写原记录。
- 终局栏位不代表购买顺序。截图候选确认后才参与比较。两件装备比较取各自第一次出现，排除缺项及相同时间。大装表以召唤师峡谷为主。
- 评分采用明确标注的单局分，或由完整队伍字段按 Akari 1.5 公式复算。缺分不按零分处理。
- 游戏资源固定为 Data Dragon 16.24.1，共 173 位英雄。客户端直连仅用模拟响应和离线样本核验，尚未在真实登录环境验证。

## 构建和测试

Windows 10 / 11 x64，需有 [WebView2 Evergreen 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)、系统自带的 .NET Framework 4.x 64 位编译器、Python 3.12 x64 和 Node.js 22 或更新版本。推荐在 PowerShell 中从仓库根目录运行。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install Pillow==13.0.0
.\build.ps1 -Python .\.venv\Scripts\python.exe -Package
```

首次构建需要联网，从官方源获取清单中的资源并核对 SHA-256。缓存齐全后可加 `-Offline`。构建会执行临时库读写、备份、模型加载和前端统计测试。运行 `.\build\Journal.exe`，或完整解压 `dist` 中的 Windows 压缩包。使用打包版无需单独安装 Python 与 Node。

| 路径 | 内容 |
| --- | --- |
| `src/Host.cs` | WinForms / WebView2 窗口、存盘对话框和进程间通信 |
| `src/engine` | SQLite、截图识别、对局文件、本机读取和时间线 |
| `src/web` | 英雄池、录入界面、符文和统计 |
| `tests` | 独立的合成样本测试，不需要游戏账号或真实对局 |
| `assets.lock.json` | 构建输入地址和固定哈希 |

## 本地数据与反馈

个人库位于 `%LOCALAPPDATA%\RiftJournal\data\matches.sqlite3`。升级前建议在「数据管理」导出 JSON。软件不提供云同步或遥测。**请不要向 GitHub 上传自己的战绩库、原始截图、完整 JSON、登录文件或令牌。** 反馈问题时请使用内置示例、虚构数据或脱敏后的文字。

详见 [使用说明](docs/usage.txt)、[技术与验证说明](docs/validation.md)、[组件和署名](NOTICE.md)。本仓库提供源码，Windows 安装包尚未公开发行。开发者应遵守 [Riot 开发者政策](https://developer.riotgames.com/policies/general)。

RiftJournal isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
