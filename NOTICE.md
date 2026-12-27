# 数据来源与第三方组件

峡谷手记（RiftJournal）由玩家独立开发，与 Riot Games 和 League Akari 没有隶属关系。文中的第三方许可只适用于相应组件。

RiftJournal isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

## 游戏数据

- [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) 16.24.1 的简体中文英雄、物品、召唤师技能、符文、StatMods 与图标。相关权利归 Riot Games 所有。构建时生成本机图标表。
- [League Client API](https://developer.riotgames.com/docs/lol#league-client-api) 仅用于用户主动发起的本人赛后读取。安装包内的 riotgames.pem 是用于校验本地连接的公开证书。
- 评分公式、字段约定参考 [League Akari](https://github.com/LeagueAkari/LeagueAkari/tree/dd436f0a2063dfaf44af25e6fc4853119e158d7e/src/shared/data-adapter/analysis/player) 的 1.5 系列实现。使用本地 Python 实现，复算值与文件报告值分开标记。原项目版权与 MIT 许可见 LeagueAkari-LICENSE.txt。
- 符文行位参考 [League of Legends Wiki](https://wiki.leagueoflegends.com/en-us/Runes_Reforged)。特殊模式和过往版本可能不同。

## 桌面与识别组件

| 组件 | 用途 | 许可位置 |
| --- | --- | --- |
| [Python 3.12.10](https://www.python.org/downloads/release/python-31210/) | 嵌入式运行环境 | runtime/LICENSE.txt |
| [Microsoft WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50) | 本地桌面界面 | licenses/WebView2.txt |
| [Lucide](https://lucide.dev/) | 界面图标子集 | lucide.txt |
| [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) 与 [RapidOCR](https://github.com/RapidAI/RapidOCR) | 从 rapidocr-onnxruntime 1.4.4 提取的 PP-OCRv4 检测和识别模型 | PaddleOCR-LICENSE.txt、RapidOCR-LICENSE.txt |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | CPU 推理 | runtime/packages/onnxruntime/LICENSE 和 ThirdPartyNotices.txt |
| [OpenCV](https://github.com/opencv/opencv-python)、[NumPy](https://numpy.org/)、[packaging](https://packaging.pypa.io/) | 本地识别和运行时依赖 | runtime/packages 下各自的许可文件 |

源代码中的 vendor 目录包含署名和图标子集。安装包把这些署名放在 licenses 目录，Python 组件的许可随组件保留。Pillow 仅用于构建图标表。运行依赖按需裁剪，项目没有打包 League Akari、游戏客户端、玩家数据库或 Riot API 密钥。
