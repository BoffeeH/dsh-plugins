# 猫头鹰主题头像来源（sources-owl）

> **2026-12-19 主题换名（task-3）**：本文件下方「历史记录」中的 roleId 均为换名前的旧映射，仅作审计追溯；**当前** roleId ↔ 猫头鹰 ↔ 文件 ↔ sha256 映射见下面「当前映射（2026-12-19 主题换名后）」。本次只按新 roleId 重新落盘（图片内容不变，sha256 不变），旧文件备份在 `dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/`。

- 生成时间：2026-12-19T15:10:11+08:00（含居中审计修订与物种修正）
- 主题：为 dsh-agent-live 新增「猫头鹰」备选主题，17 个 roleId 各对应一种猫头鹰（仅换显示名与头像，不重写分工）。
- 输出：`owl-<roleId>.jpg`，17 张，均为 512×512 JPEG q90（progressive，4:2:2），头部/眼睛居中、上方留白、不截断头顶、无文字水印。
- 图源：360 图片搜索接口 `https://image.so.com/j?q=<中文名> 高清&sn=0&pn=60`；逐张从候选里按「物种可辨认、实拍照片、头脸完整、清晰、无文字水印」目视挑选；主要来源站点为鸟网 birdnet.cn，另有新华网、新浪、搜狐、百度图库等。未使用 AI 生成图。
- 处理：按上表裁切框取正方形（不拉伸），Lanczos 缩放到 512×512；放大倍数 >1 的图做轻微 UnsharpMask（radius=1.2, percent=50, threshold=2）。
- 预览：`D:\DSH workplace\HOME_1\owl-review.jpg`（17 张圆形头像 + roleId + 中文名）。
- 结果：17/17 成功，0 失败；无替换同科近似物种。
- 版权说明：照片版权归各原作者/摄影师所有；此处仅按用户要求用于本地个人插件头像展示，未用于商业用途。

## 当前映射（2026-12-19 主题换名后）

- 依据：`agent-live-rework-20261219/research/theme-names.md` §1/§5.2（lead 已批准）；`dsh-agent-live/index.js` 的 `THEMES.owl.names` 已同步更新。
- 仅换 roleId ↔ 图片的归属：把旧 roleId 文件的内容写到新 roleId 文件名下，图片本身不重编码、不重裁；17 个新文件的 sha256 与换名前旧文件一一相同（见下表），且 17 个 sha 互不重复。
- 共移动 14 张；`naruto`（雕鸮）、`shikamaru`（雪鸮）、`jiraiya`（猛鸮）保持原文件。火影与兔子头像未改动。
- 备份 / staging（均相对工作区根目录）：`dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/owl-<旧 roleId>.jpg`（换名前 17 张原文件，sha 与 `agent-live-rework-20261219/baseline-theme-avatars.json` 一致）、`dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/staged/owl-<新 roleId>.jpg`（本轮新映射副本）。落盘采用「从 archive 读 → staging → 临时文件 + rename 覆盖」，未在原目录边读边写。
- 校验：`agent-live-rework-20261219/impl/mapping.test.mjs` 逐张校验新文件 sha256 = `baseline-theme-avatars.json` 中对应旧文件 sha256，并核对 state / 头像路由；`agent-live-rework-20261219/impl/avatar-swap-report.json` 记录完整映射与火影头像未变证据。

### owl 当前映射（按 roleId 行序）

| roleId | 推荐名 | 新文件 | 旧 roleId | 旧文件 | 动作 | sha256（新文件 = 旧文件内容） |
| --- | --- | --- | --- | --- | --- | --- |
| naruto | 雕鸮 | `owl-naruto.jpg` | naruto | `owl-naruto.jpg` | 保持 | `3b117f70c7ebfb91d7026d9abaf03142a01b7f51eb8f7ed9b6710be171c35965` |
| shikamaru | 雪鸮 | `owl-shikamaru.jpg` | shikamaru | `owl-shikamaru.jpg` | 保持 | `c0ea3d959ca97b6d6ca54c6b8ad02dd2e142fa776c97153a099cade1b895c3fd` |
| minato | 乌林鸮 | `owl-minato.jpg` | guy | `owl-guy.jpg` | 移动 | `8f6c432b954d815c5c3328888ddb831b8ae07111153d3e03439bedb72b843b3d` |
| sasuke | 褐渔鸮 | `owl-sasuke.jpg` | orochimaru | `owl-orochimaru.jpg` | 移动 | `7a9b47c3d1e8d3003b39262a064a59aac3290f436c04de72dbc1900a80357f84` |
| kakashi | 横斑林鸮 | `owl-kakashi.jpg` | obito | `owl-obito.jpg` | 移动 | `e7e7c1b69ef75b17ddf1d40e64d129ef8ced7509ddcdc81d6d0eda68a4852d85` |
| madara | 眼镜鸮 | `owl-madara.jpg` | pain | `owl-pain.jpg` | 移动 | `4c3b1efc22b064d9ec0e838a7e03d8aba341d4aa2fabd372d64ab79947f76839` |
| hashirama | 灰林鸮 | `owl-hashirama.jpg` | kakashi | `owl-kakashi.jpg` | 移动 | `8bf2c026065317c4a3b254c8ca8fdab3bd4c7a4a31b87fc74923307430dd7424` |
| tobirama | 仓鸮 | `owl-tobirama.jpg` | minato | `owl-minato.jpg` | 移动 | `9c741cd95fadc77f761f97af56dcaad9a16e047e5d9b25c6b33f011b2814f479` |
| obito | 短耳鸮 | `owl-obito.jpg` | hashirama | `owl-hashirama.jpg` | 移动 | `f22aa47a2a5d9ef90ec34af2b0dcde55562daceb704476b9b40b99928315823a` |
| orochimaru | 长耳鸮 | `owl-orochimaru.jpg` | sasuke | `owl-sasuke.jpg` | 移动 | `01d203b8b762e7c1e95bd0e7f9393543cdf2453165a23ce7333ace67c721706d` |
| jiraiya | 猛鸮 | `owl-jiraiya.jpg` | jiraiya | `owl-jiraiya.jpg` | 保持 | `428181703b212360bc0e384b7d038b1bce4302808e02746a37dcf9dab8b379d7` |
| itachi | 穴鸮 | `owl-itachi.jpg` | hinata | `owl-hinata.jpg` | 移动 | `1f56cf6f1a2ade5077623eb7f0238254cfa16267a2bf1f57d9601fa0be5b4359` |
| sakura | 斑头鸺鹠 | `owl-sakura.jpg` | tsunade | `owl-tsunade.jpg` | 移动 | `2a2162297917d35c17ba657d6edf1d0c8d9caf6d9f628c216712ad00ca8df40d` |
| tsunade | 纵纹腹小鸮 | `owl-tsunade.jpg` | tobirama | `owl-tobirama.jpg` | 移动 | `7d10bf0ce3c2d4a7c4948dc5db8989491f6a3cc89fb05a838f2690a60f3e3ca7` |
| guy | 鬼鸮 | `owl-guy.jpg` | itachi | `owl-itachi.jpg` | 移动 | `0a1e68c124f8fbfaba2009a64b9b05dde4f81d5d4f6eb629397efd9390a48b3a` |
| pain | 领角鸮 | `owl-pain.jpg` | madara | `owl-madara.jpg` | 移动 | `ab36338bbd1e40ac96f0161b46f82337ebee9700a0e86948b1485aa03d44cca5` |
| hinata | 花头鸺鹠 | `owl-hinata.jpg` | sakura | `owl-sakura.jpg` | 移动 | `ac6a160e163912babcfb29482389d9607de6dbf03a056c4147ec4847df2da4ee` |

### 交换记录与回滚（owl）

- 移动 14：`minato←guy`、`sasuke←orochimaru`、`kakashi←obito`、`madara←pain`、`hashirama←kakashi`、`tobirama←minato`、`obito←hashirama`、`orochimaru←sasuke`、`itachi←hinata`、`sakura←tsunade`、`tsunade←tobirama`、`guy←itachi`、`pain←madara`、`hinata←sakura`；保持 3：`naruto`、`shikamaru`、`jiraiya`。
- 回滚：① 将 `dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/owl-<roleId>.jpg`（17 张旧文件）复制回 `dsh-agent-live/assets/avatars/owl-<roleId>.jpg`；② 将 `dsh-agent-live/index.js` 的 `THEMES.owl.names` 恢复为下方历史记录中的旧映射（旧 roleId ↔ 旧中文名）；③ 可删除 `dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/staged/`。历史角色位表与审计记录未改动，仍可按旧 roleId 对照。

### 历史记录说明

下方 `## 历史记录（换名前）：17 个角色位与来源` 及后续居中审计、物种核对、task-33/34 重裁记录均以**换名前旧 roleId** 记录（例：旧 `owl-guy.jpg` 是乌林鸮，换名后成为 `owl-minato.jpg`；旧 `owl-orochimaru.jpg` 是褐渔鸮，换名后成为 `owl-sasuke.jpg`）。这些记录保留用于追溯来源、裁切与历史 sha256，不代表当前 roleId 映射。

## 历史记录（换名前）：17 个角色位与来源

| roleId | 中文名 | 文件 | 来源标题 | 站点 | 来源页 | 原图 URL | 原图尺寸 | 裁切框 [l,t,r,b] | sha256 (成品) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| naruto | 雕鸮 | `owl-naruto.jpg` | 雕鸮 | www.birdnet.cn | http://www.birdnet.cn/thread-3074644-1-341.html | http://pic.birdnet.cn/forum/201804/08/105458tk9kqubwbw1hhnq1.jpg | 1200x829 | [335, 153, 775, 593] | `a6713f50622f851a4213fc8dd070b7e70a07907c56f2a035354e23855d2707e6` |
| shikamaru | 雪鸮 | `owl-shikamaru.jpg` | 雪鸮关闭高清图片下载-正版图片503066912 | 699pic.com | https://699pic.com/tupian-503066912.html | https://imgs.699pic.com/images/503/066/912.jpg!detail.v1 | 682x1023 | [80, 40, 571, 531] | `ec20da0d688f7017183cb964ee610d547aa4b0c1ef1252b6b121be03f8dd5288` |
| minato | 仓鸮 | `owl-minato.jpg` | 澳洲拍的仓鸮 - 福建版 Fujian 鸟网 | birdnet.cn | http://birdnet.cn/thread-2739519-1-1.html | http://birdnet.cn/data/attachment/forum/201710/25/054001jqk8vzovrjgujvso.jpg | 1200x1726 | [394, 235, 874, 715] | `9c741cd95fadc77f761f97af56dcaad9a16e047e5d9b25c6b33f011b2814f479` |
| sasuke | 长耳鸮 | `owl-sasuke.jpg` | 长耳鸮 | www.birdnet.cn | https://www.birdnet.cn/forum.php?extra=page%3D1%26filter%3Dtypeid%26typeid%3D324&mod=viewthread&tid=5372226 | https://pic.birdnet.cn/forum/202111/01/154445prfohmqqc2kxx7zj.jpg | 1158x1602 | [99, 0, 1059, 960] | `01d203b8b762e7c1e95bd0e7f9393543cdf2453165a23ce7333ace67c721706d` |
| kakashi | 灰林鸮 | `owl-kakashi.jpg` | 国际爱鸟日特刊从一只灰林鸮的救助说起 | zhuanlan.zhihu.com | http://zhuanlan.zhihu.com/p/490986495 | https://pic2.zhimg.com/v2-80f47b06076e98cd45a028a2268a4d89_r.jpg | 1276x1702 | [217, 136, 1017, 936] | `8bf2c026065317c4a3b254c8ca8fdab3bd4c7a4a31b87fc74923307430dd7424` |
| madara | 领角鸮 | `owl-madara.jpg` | 领角鸮 | www.birdnet.cn | https://www.birdnet.cn/thread-5335717-1-1.html | https://pic.birdnet.cn/forum/202109/30/154607xncvnanv6bboabtl.jpg | 2000x2000 | [180, 100, 1820, 1740] | `b660c8276fe4e3806ece9d3eee3c7cc1a8fc040155f776294a52cf44350af699` |
| hashirama | 短耳鸮 | `owl-hashirama.jpg` | 超高清的渭河短耳鸮 | www.birdnet.cn | http://www.birdnet.cn/thread-1308646-1-2.html | https://pic.birdnet.cn/forum/201603/21/010351vw64yazr5wz1r156.jpg | 2000x2000 | [200, 80, 1800, 1680] | `22bb401d34abc2488802931d2f709d9ff9a51383124a0aafff21960402024b2d` |
| tobirama | 纵纹腹小鸮 | `owl-tobirama.jpg` | (纵纹腹小鸮)-虎视眈眈 - 摄影师版 鸟网 | www.birdnet.cn | http://www.birdnet.cn/thread-3538375-1-1.html | https://pic.birdnet.cn/forum/201811/23/211436zqg5l6ollq5kzk6q.jpg | 1450x950 | [345, 40, 1105, 800] | `7d10bf0ce3c2d4a7c4948dc5db8989491f6a3cc89fb05a838f2690a60f3e3ca7` |
| obito | 横斑林鸮 | `owl-obito.jpg` | 巧遇横斑林鸮 ,鸟网 | www.birdnet.cn | http://www.birdnet.cn/thread-2345440-1-291.html | http://www.birdnet.cn/data/attachment/forum/201706/27/5951347c7c14d.png | 1000x1000 | [50, 40, 750, 740] | `63264b751299b3045a0d5c237395e299d73914009f240ae099c046988a264019` |
| orochimaru | 褐渔鸮 | `owl-orochimaru.jpg` | 《斯里兰卡褐渔鸮》 | www.birdnet.cn | https://www.birdnet.cn/forum.php?mod=viewthread&tid=3963217 | https://pic.birdnet.cn/forum/201907/02/074814zugfuowzrkjpupbu.jpg | 900x600 | [252, 18, 684, 450] | `2a90806085ec66024aa23a7785a8bad82c1716ef24ef627fa631c13fa910f649` |
| jiraiya | 猛鸮 | `owl-jiraiya.jpg` | 猛鸮2 ,鸟网 | www.birdnet.cn | http://www.birdnet.cn/thread-2869181-1-1.html | http://www.birdnet.cn/data/attachment/forum/201712/15/214230m9jdwiannz6s3s6f.jpg | 1571x1178 | [487, 40, 1207, 760] | `28d1e4650502a89d7d01524ef77f1b691cc499a30a5982fc6da80c13d0627a14` |
| itachi | 鬼鸮 | `owl-itachi.jpg` | 乌鲁木齐发现的"鬼鸮",头大面盘显著,叫声阴森恐怖系首次现身_人们_夜 | news.sohu.com | http://news.sohu.com/a/789339773_100146715 | https://q3.itc.cn/images01/20240629/47045bc2a8834c99aa4cf707a1e37a3b.jpeg | 1000x1230 | [100, 0, 900, 800] | `0a1e68c124f8fbfaba2009a64b9b05dde4f81d5d4f6eb629397efd9390a48b3a` |
| sakura | 花头鸺鹠 | `owl-sakura.jpg` | 花头鸺鹠 | www.birdnet.cn | http://www.birdnet.cn/thread-3290459-1-2.html | https://pic.birdnet.cn/forum/201806/30/070620i9zd7spahsbuk9ne.jpg | 1701x1532 | [170, 92, 1395, 1317] | `99ec586ef5a47f23fef90a2561d69af1a2e1768261506b5b348e032968d1f0fc` |
| tsunade | 斑头鸺鹠 | `owl-tsunade.jpg` | 斑头鸺鹠 | www.birdnet.cn | http://www.birdnet.cn/thread-319884-1-183.html | https://pic.birdnet.cn/forum/2012/02/13/11/20092323419948.jpg | 1423x1067 | [238, 50, 958, 770] | `4028ab7827aed3094261fba0652cd5790de07b7c21ea03ddfdbcd061d87b9cf9` |
| guy | 乌林鸮 | `owl-guy.jpg` | 乌林鸮 - 黑龙江版 Heilongjiang 鸟网 | www.birdnet.cn | http://www.birdnet.cn/thread-916038-1-786.html | http://www.birdnet.cn/data/attachment/forum/201501/12/125531cnhm8377h5tjntd3.jpg | 1200x1152 | [248, 69, 1077, 898] | `bfb1a1f67eb9b0e8fb72743905f54fdbed94a02a4705dbf6564b59588bb64239` |
| pain | 眼镜鸮 | `owl-pain.jpg` | 哥斯达黎加深度环游拍鸟之二十四-----眼镜鸮 - 上海版 Shanghai 鸟网 | www.birdnet.cn | http://www.birdnet.cn/thread-1349294-1-2.html | http://www.birdnet.cn/data/attachment/forum/201604/20/102708mg970n7gj87ijh89.jpg | 800x1200 | [192, 24, 736, 568] | `4c3b1efc22b064d9ec0e838a7e03d8aba341d4aa2fabd372d64ab79947f76839` |
| hinata | 穴鸮 | `owl-hinata.jpg` | 摄影师拍到小鸮争夺栖息处精彩瞬间(图)_科学探索_科技时代_新浪网 | tech.sina.com.cn | http://tech.sina.com.cn/d/2012-06-30/10017331012.shtml | http://i3.sinaimg.cn/IT/2012/0630/U5385P2DT20120630100026.jpg | 550x377 | [226, 0, 456, 230] | `f323dd26072c6d3d695a283e26f758de955088948e93295694ee161266496933` |

## 居中审计修订记录（第二轮）

- **naruto · 雕鸮**（`owl-naruto.jpg`）：重选为鸟网实拍「雕鸮」（Eurasian eagle-owl，橙色大眼+耳羽簇，岩上正面栖息，1200×829）；先前的 cand/naruto/04 与 cand_naruto2/01 经标题核对分别为大雕鸮/美洲雕鸮（Great Horned Owl），物种不符，均已弃用。 现裁切框 `[335, 153, 775, 593]`，原图 1200×829，sha256 `a6713f50622f851a4213fc8dd070b7e70a07907c56f2a035354e23855d2707e6`。
- **minato · 仓鸮**（`owl-minato.jpg`）：重裁：保留完整心形面盘，眼/脸居中，上方留白；原二版裁切只剩树枝与头顶。 现裁切框 `[394, 235, 874, 715]`，原图 1200×1726，sha256 `9c741cd95fadc77f761f97af56dcaad9a16e047e5d9b25c6b33f011b2814f479`。
- **jiraiya · 猛鸮**（`owl-jiraiya.jpg`）：重裁：上移并放大取景，脸部居中、保留完整头部；原二版裁切脸部偏下。 现裁切框 `[487, 40, 1207, 760]`，原图 1571×1178，sha256 `28d1e4650502a89d7d01524ef77f1b691cc499a30a5982fc6da80c13d0627a14`。
- **sasuke · 长耳鸮**（`owl-sasuke.jpg`）：居中审计补修：第二版裁切过紧只剩耳羽与额头，已恢复完整头部/面盘（耳羽簇 + 双眼 + 面盘），眼/脸居中、上方留白。 现裁切框 `[99, 0, 1059, 960]`，原图 1158×1602，sha256 `01d203b8b762e7c1e95bd0e7f9393543cdf2453165a23ce7333ace67c721706d`。
- **guy · 乌林鸮**（`owl-guy.jpg`）：微调：裁切整体左移约 22px，使乌林鸮脸部由略偏左回到约 50% 水平中心。 现裁切框 `[248, 69, 1077, 898]`，原图 1200×1152，sha256 `bfb1a1f67eb9b0e8fb72743905f54fdbed94a02a4705dbf6564b59588bb64239`。
- **hinata · 穴鸮**（`owl-hinata.jpg`）：微调：裁切右移并略收紧，使穴鸮脸部居中、眼睛略上移。 现裁切框 `[226, 0, 456, 230]`，原图 550×377，sha256 `f323dd26072c6d3d695a283e26f758de955088948e93295694ee161266496933`。
- 其余 11 张（shikamaru / kakashi / madara / hashirama / tobirama / obito / orochimaru / itachi / sakura / tsunade / pain）本轮未改动。

## 物种核对要点（逐张目视）

- **naruto · 雕鸮**（`owl-naruto.jpg`）：雕鸮（Eurasian eagle-owl）：体型大、耳羽簇明显、橙色大眼、褐色纵纹。
- **shikamaru · 雪鸮**（`owl-shikamaru.jpg`）：雪鸮（Snowy owl）：白色羽毛、黄色眼睛、面盘圆。
- **minato · 仓鸮**（`owl-minato.jpg`）：仓鸮（Barn owl）：心形白色面盘、深色小眼、白色胸腹。
- **sasuke · 长耳鸮**（`owl-sasuke.jpg`）：长耳鸮（Long-eared owl）：高耸耳羽簇、橙黄色眼、面盘橙褐。
- **kakashi · 灰林鸮**（`owl-kakashi.jpg`）：灰林鸮（Tawny owl）：圆头无耳簇、深色大眼、灰褐色。
- **madara · 领角鸮**（`owl-madara.jpg`）：领角鸮（Collared scops owl）：耳羽簇、领环、橙黄眼。
- **hashirama · 短耳鸮**（`owl-hashirama.jpg`）：短耳鸮（Short-eared owl）：黄色眼、深色眼周、浅色面盘。
- **tobirama · 纵纹腹小鸮**（`owl-tobirama.jpg`）：纵纹腹小鸮（Little owl）：体型小、白眉纹、黄色眼、纵纹腹。
- **obito · 横斑林鸮**（`owl-obito.jpg`）：横斑林鸮（Barred owl）：深色眼、横斑胸腹、圆形头。
- **orochimaru · 褐渔鸮**（`owl-orochimaru.jpg`）：褐渔鸮（Brown fish owl）：耳羽簇、橙黄眼、黄褐色纵纹。
- **jiraiya · 猛鸮**（`owl-jiraiya.jpg`）：猛鸮（Northern hawk-owl）：鹰状脸、黄色眼、横斑腹。
- **itachi · 鬼鸮**（`owl-itachi.jpg`）：鬼鸮（Boreal owl）：大而圆的面盘、黄色眼、褐色纵纹。
- **sakura · 花头鸺鹠**（`owl-sakura.jpg`）：花头鸺鹠（Collared owlet）：体型很小、白色斑点颈环、黄眼。
- **tsunade · 斑头鸺鹠**（`owl-tsunade.jpg`）：斑头鸺鹠（Asian barred owlet）：横斑、黄色眼、无耳簇。
- **guy · 乌林鸮**（`owl-guy.jpg`）：乌林鸮（Great grey owl）：大圆面盘、灰色羽、黄色小眼。
- **pain · 眼镜鸮**（`owl-pain.jpg`）：眼镜鸮（Spectacled owl）：黑色面盘、白色“眼镜”纹、黄色眼、浅黄胸。
- **hinata · 穴鸮**（`owl-hinata.jpg`）：穴鸮（Burrowing owl）：长腿、地栖、褐色斑点、白色眉纹、黄色眼。

## 备注与取舍

- **雕鸮（naruto）**：物种核对中先后发现两张「大雕鸮/美洲雕鸮」（Great Horned Owl）候选混入（`cand/naruto/04.jpg` 标题「中国没有的猫头鹰---大雕鸮揭秘」、`cand_naruto2/01.jpg` 标题「(美洲雕鸮)大角猫头鹰 great horned owl」），均已弃用；最终采用鸟网实拍标题为「雕鸮」的岩上正面栖息图（1200×829，橙色大眼、耳羽簇、胸前纵纹），裁切 440×440 使头/眼居中并避开右下鸟网水印。
- **仓鸮（minato）**：原 360 首屏多为「仓鸮与茶隼争食」组图（多只鸟），选用鸟网「澳洲拍的仓鸮」单只正面近景（1200×1726）；重裁后保留完整心形面盘，眼睛约在画面 43% 高度、脸部中心约 50%。
- **猛鸮（jiraiya）**：原图鸟体小、周围留白多；重裁后头部/脸部居中（脸部中心约 45% 高度），保留完整头顶与上胸。
- **长耳鸮（sasuke）**：第二版裁切过紧仅剩耳羽与额头；已恢复为包含完整面盘/双眼的裁切（1158×1602 → 960×960），耳羽簇与双眼居中。
- **乌林鸮（guy）**：仅做水平微调（裁切整体左移约 22px），使脸部回到约 50% 水平中心；其余不变。
- **穴鸮（hinata）**：可用实拍源较少，采用新浪科技 2012 年报道图（550×377，穴鸮立于木桩，长腿/斑点/黄眼可辨）；裁切收紧至 230×230 并居中，放大到 512 后清晰度略低于其他 16 张，但物种可辨认、无文字、居中。若需更高清可后续替换。
- **雪鸮（shikamaru）**：采用 699pic 图库的雪鸮近景（682×1023），裁切避开底部；如对图库授权有要求，可换 360 图搜中的鸟网雪鸮候选。
- 所有原图均先下载到临时目录目视筛选，再裁切落盘；仓库内仅新增 `owl-*.jpg`、`sources-owl.md` 与根目录 `owl-review.jpg`，未改现有头像、代码、README、sources.json。



## task-33 红队复验后的居中重裁（2026-12-19T15:18+08:00）

- 独立验收（佩恩 task-33）指出 8 张猫头鹰脸/眼偏上/偏侧：雕鸮、雪鸮、短耳鸮、横斑林鸮、褐渔鸮、猛鸮、花头鸺鹠、乌林鸮。已按 50% 中线重裁，重出 `owl-center-audit.jpg` / `owl-review.jpg`。
- 下表 sha256 覆盖上文对应 8 张旧记录（其余 9 张保持上文记录）；`archive/owl-<roleId>-pre-task33.jpg` 为本次重裁前的备份。

| roleId | 中文名 | 文件 | 本次处理 | 成图 sha256 |
|---|---|---|---|---|
| naruto | 雕鸮 | owl-naruto.jpg | (41,40,441,440) from prior 512；原图来自鸟网「雕鸮」（见上表）；从上一版 512 成图重裁头/眼居中，保留耳羽 | 3b117f70c7ebfb91d7026d9abaf03142a01b7f51eb8f7ed9b6710be171c35965 |
| shikamaru | 雪鸮 | owl-shikamaru.jpg | (70,0,390,320) from prior 512；重裁使脸/眼居中，保留头部与雪羽 | f8f7121121b02dc30a7868360ef2433fa3de6d07a2d50b2f8471c2cee3bf00b7 |
| hashirama | 短耳鸮 | owl-hashirama.jpg | (50,25,410,385) from prior 512；重裁使脸/眼居中 | 3cf9c29a3664341f37c1f1e36cdb19bcacaf8986449b5a718104875dac14d809 |
| obito | 横斑林鸮 | owl-obito.jpg | (66,0,426,360) from prior 512；重裁使脸/眼居中 | e7e7c1b69ef75b17ddf1d40e64d129ef8ced7509ddcdc81d6d0eda68a4852d85 |
| orochimaru | 褐渔鸮 | owl-orochimaru.jpg | (70,0,410,340) from prior 512；重裁使脸/眼居中 | 23ecc42ccf3d5d23fea5f2b38db327b21bcc20bcd508366ad8fac2fe8e46bb30 |
| jiraiya | 猛鸮 | owl-jiraiya.jpg | (70,55,430,415) from archive/owl-jiraiya-pre-task33.jpg；从 task-33 前原 512 成图裁 (70,55,430,415)，脸/眼居中，保留头部与上胸 | 428181703b212360bc0e384b7d038b1bce4302808e02746a37dcf9dab8b379d7 |
| sakura | 花头鸺鹠 | owl-sakura.jpg | (66,0,406,340) from prior 512；重裁使脸/眼居中 | ac6a160e163912babcfb29482389d9607de6dbf03a056c4147ec4847df2da4ee |
| guy | 乌林鸮 | owl-guy.jpg | restored archive/owl-guy-pre-task33.jpg；task-33 前 512 成图本身脸已居中；恢复该版本 | 8f6c432b954d815c5c3328888ddb831b8ae07111153d3e03439bedb72b843b3d |

- 复验后 17 张均按白十字 50% 中线检查：脸/眼落在中心附近、不截头/耳、无水印（`owl-center-audit.jpg`）。


## task-34 终验后的再次重裁（2026-12-19T15:28+08:00）

- 卡卡西终验（task-34）指出剩余 6 张猫头鹰脸/眼仍偏：雪鸮、领角鸮、短耳鸮、褐渔鸮、穴鸮、斑头鸺鹠；已重裁为头部近景并重出 `owl-center-audit.jpg`/`owl-review.jpg`。
- 雪鸮（owl-shikamaru）更换为鸟网实拍雪鸮（原 699pic 版有水印且脸贴左）；来源 `https://pic.birdnet.cn/forum/202208/06/104417zxfprlxps4z4l9lp.jpg`；旧版归档 `archive/owl-shikamaru-pre-task34.jpg`，其它 5 张重裁前归档 `archive/owl-<roleId>-pre-task34.jpg`。

| roleId | 中文名 | 文件 | 处理/来源 | 成图 sha256 |
|---|---|---|---|---|
| shikamaru | 雪鸮 | owl-shikamaru.jpg | 换鸟网实拍雪鸮，裁 (710,0,1410,700) 头部近景；birdnet 鸟网 雪鸮（原 699pic 版归档） | c0ea3d959ca97b6d6ca54c6b8ad02dd2e142fa776c97153a099cade1b895c3fd |
| madara | 领角鸮 | owl-madara.jpg | 从上一版重裁 (117,0,477,360)；同上表鸟网领角鸮 | ab36338bbd1e40ac96f0161b46f82337ebee9700a0e86948b1485aa03d44cca5 |
| hashirama | 短耳鸮 | owl-hashirama.jpg | 从上一版重裁 (107,10,467,370)；同上表鸟网短耳鸮 | f22aa47a2a5d9ef90ec34af2b0dcde55562daceb704476b9b40b99928315823a |
| orochimaru | 褐渔鸮 | owl-orochimaru.jpg | 从上一版重裁 (173,106,493,426)；同上表鸟网褐渔鸮 | 7a9b47c3d1e8d3003b39262a064a59aac3290f436c04de72dbc1900a80357f84 |
| hinata | 穴鸮 | owl-hinata.jpg | 从上一版重裁 (4,39,304,339)；同上表新浪科技穴鸮 | 1f56cf6f1a2ade5077623eb7f0238254cfa16267a2bf1f57d9601fa0be5b4359 |
| tsunade | 斑头鸺鹠 | owl-tsunade.jpg | 从上一版重裁 (96,24,416,344)；同上表鸟网斑头鸺鹠 | 388fcb9286687b476f22043b8b6a51a1a5db64de011b83d58646c47c63b9e7c9 |

- 复验后 17 张白十字均穿过脸/眼附近（`owl-center-audit.jpg`，task-34 最终版）；重裁前备份齐全。


## 终验补丁：斑头鸺鹠保留双眼重裁（2026-12-19T15:29+08:00）

- 卡卡西终验指出 `owl-tsunade.jpg` 上一轮裁 (96,24,416,344) 把右眼/右半脸裁掉；已从 `archive/owl-tsunade-pre-task34.jpg` 重裁 `(230,30,512,312)`，保留双眼与整脸、脸中心约 (55%,57%)；重出 `owl-center-audit.jpg`/`owl-review.jpg`。

| roleId | 中文名 | 文件 | 处理 | 成图 sha256 |
|---|---|---|---|---|
| tsunade | 斑头鸺鹠 | owl-tsunade.jpg | 从 pre-task34 重裁 (230,30,512,312)，保留双眼/整脸 | 2a2162297917d35c17ba657d6edf1d0c8d9caf6d9f628c216712ad00ca8df40d |
