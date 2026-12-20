# 火影角色头像来源 (sources)

- 生成时间：2026-12-19T10:17:09+08:00
- 素材来源：MyAnimeList 角色页（myanimelist.net）及其图片 CDN（cdn.myanimelist.net）
- 处理方式：取 MAL 角色立绘（225x350，纲手 450x700），顶部偏置方形裁切（保留头脸与肩部），Lanczos 放大到 512x512，轻微锐化，输出 JPEG q90。无拉伸，未使用 AI 生成或重绘。
- 版权说明：图片版权归原作/制作方及各权利人所有；仅按用户要求用于本地个人插件的静态头像。
- 结果：13/13 成功，0 失败。

| id | 角色 | 输出文件 | 来源角色页 | 原图 URL |
| --- | --- | --- | --- | --- |
| shikamaru | 鹿丸 (Shikamaru Nara) | shikamaru.jpg | https://myanimelist.net/character/2007/Shikamaru_Nara | https://cdn.myanimelist.net/images/characters/3/131315.jpg |
| naruto | 鸣人 (Naruto Uzumaki) | naruto.jpg | https://myanimelist.net/character/17/Naruto_Uzumaki | https://cdn.myanimelist.net/images/characters/2/284121.jpg |
| sasuke | 佐助 (Sasuke Uchiha) | sasuke.jpg | https://myanimelist.net/character/13/Sasuke_Uchiha | https://cdn.myanimelist.net/images/characters/9/131317.jpg |
| sakura | 小樱 (Sakura Haruno) | sakura.jpg | https://myanimelist.net/character/145/Sakura_Haruno | https://cdn.myanimelist.net/images/characters/9/69275.jpg |
| kakashi | 卡卡西 (Kakashi Hatake) | kakashi.jpg | https://myanimelist.net/character/85/Kakashi_Hatake | https://cdn.myanimelist.net/images/characters/7/284129.jpg |
| obito | 带土 (Obito Uchiha) | obito.jpg | https://myanimelist.net/character/2910/Obito_Uchiha | https://cdn.myanimelist.net/images/characters/8/70596.jpg |
| madara | 斑 (Madara Uchiha) | madara.jpg | https://myanimelist.net/character/53901/Madara_Uchiha | https://cdn.myanimelist.net/images/characters/12/450359.jpg |
| hashirama | 柱间 (Hashirama Senju) | hashirama.jpg | https://myanimelist.net/character/12464/Hashirama_Senju | https://cdn.myanimelist.net/images/characters/10/34809.jpg |
| tsunade | 纲手 (Tsunade) | tsunade.jpg | https://myanimelist.net/character/2767/Tsunade | https://cdn.myanimelist.net/images/characters/12/523646.jpg |
| jiraiya | 自来也 (Jiraiya) | jiraiya.jpg | https://myanimelist.net/character/2423/Jiraiya | https://cdn.myanimelist.net/images/characters/15/68618.jpg |
| itachi | 鼬 (Itachi Uchiha) | itachi.jpg | https://myanimelist.net/character/14/Itachi_Uchiha | https://cdn.myanimelist.net/images/characters/9/284122.jpg |
| hinata | 雏田 (Hinata Hyuuga) | hinata.jpg | https://myanimelist.net/character/1555/Hinata_Hyuuga | https://cdn.myanimelist.net/images/characters/6/278736.jpg |
| hiruzen | 三代火影（备用） (Hiruzen Sarutobi) | hiruzen.jpg | https://myanimelist.net/character/7571/Hiruzen_Sarutobi | https://cdn.myanimelist.net/images/characters/2/68520.jpg |

## 校验记录

- 每个角色页的 og:title 均已读取并与目标角色逐一核对（例如 Naruto Uzumaki、Sasuke Uchiha、Sakura Haruno、Obito Uchiha、Madara Uchiha、Hashirama Senju、Hiruzen Sarutobi）。
- 下载后人工检查了 13 张头像的联系表（contact sheet）：脸部清晰、角色特征对应正确（如卡卡西面罩/写轮眼、鼬的晓袍与写轮眼、雏田的白眼、三代火影的“火”字斗笠等）。
- sources.json 保存了每张图的原始尺寸、裁切框、来源页与原图 URL，便于后续替换/复核。

## 失败清单

无。13 个角色全部成功。hiruzen（三代火影）为备用角色，也已提供。

## 备注

- Jikan API（api.jikan.moe）与 Naruto Fandom 在本机网络下连接超时，因此改用可直接访问的 MyAnimeList 角色页抓取 og:image；图片源同为 MAL 官方 CDN，可靠且与角色一一对应。
- MAL 角色图原始尺寸为 225x350（纲手 450x700），因此 512x512 输出为等比放大，未拉伸；如后续需要更锐利的小图，可由 512 版本再缩小。

---

# 2026-12-19 更新：博人传时期角色（替换 2 张 / 新增 2 张）

- 更新时间：2026-12-19T10:43:16+08:00
- 更新原因：用户要求把主代理从少年鸣人改为《博人传》时期七代目火影鸣人，佐助改为《博人传》时期成年佐助；原“写代码”角色可改由博人（Boruto Uzumaki）接替，并准备木叶丸（Konohamaru Sarutobi）作为备选。
- 来源：仍为 MyAnimeList 角色页及其图片库（`/pictures`）与官方图片 CDN（cdn.myanimelist.net）。MAL 的同一角色图片库包含多个时期立绘，本次按“成年 / 博人传时期”人工挑选，并逐张核对角色与时期，避免误用少年版或同族角色。
- 处理方式：从原图取正方形裁切（保留头脸 + 肩部/披风/围巾等时期特征），Lanczos 等比放大到 512x512（无拉伸），轻微 UnsharpMask（radius=1.1, percent=65, threshold=3），输出 JPEG q90（optimize，4:2:2 色度采样）。未使用 AI 生成或重绘。
- 备份：原 `naruto.jpg` 逐字节另存为 `naruto-young.jpg`；原 `sasuke.jpg` 逐字节另存为 `sasuke-young.jpg`（哈希与原文件一致，见下表）。
- 结果：4/4 成功（替换 2、新增 2），0 失败。当前 `avatars/` 共 15 张角色头像 + 2 张少年版备份；原 13 张中除 naruto/sasuke 外的 11 张未改动。

| id | 角色 | 输出文件 | 来源角色页 | 图片库页 | 原图 URL | 原图尺寸 | 裁切框 [l,t,r,b] | 说明 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| naruto | 七代目火影 鸣人（成年 / 博人传时期） | naruto.jpg | https://myanimelist.net/character/17/Naruto_Uzumaki | https://myanimelist.net/character/17/Naruto_Uzumaki/pictures | https://cdn.myanimelist.net/images/characters/2/573443.jpg | 225x350 | [0, 0, 225, 225] | 成年鸣人：成熟脸型、无护额、蓝色眼睛与胡须纹，穿白色火影披风（橙色内衬）与橙色上衣，手持黑色游戏手柄；画面下缘保留火影披风领口/肩部。**替换**原少年鸣人（旧图见 naruto-young.jpg） |
| sasuke | 成年佐助（博人传时期） | sasuke.jpg | https://myanimelist.net/character/13/Sasuke_Uchiha | https://myanimelist.net/character/13/Sasuke_Uchiha/pictures | https://cdn.myanimelist.net/images/characters/8/572816.jpg | 450x700 | [0, 0, 450, 450] | 成年佐助：成熟脸型、长刘海遮住左眼、黑色高领披风，画风/造型对应《博人传》时期。**替换**原少年佐助（旧图见 sasuke-young.jpg） |
| boruto | 博人 (Boruto Uzumaki) | boruto.jpg | https://myanimelist.net/character/117517/Boruto_Uzumaki | https://myanimelist.net/character/117517/Boruto_Uzumaki/pictures | https://cdn.myanimelist.net/images/characters/2/501780.jpg | 450x700 | [0, 20, 450, 470] | 《博人传》时期博人：木叶护额、金色刺猬头、蓝眼与胡须纹、黑/粉红领外套；**新增**，供接替原写代码角色 |
| konohamaru | 成年木叶丸（备选） (Konohamaru Sarutobi) | konohamaru.jpg | https://myanimelist.net/character/3889/Konohamaru_Sarutobi | https://myanimelist.net/character/3889/Konohamaru_Sarutobi/pictures | https://cdn.myanimelist.net/images/characters/11/334391.jpg | 225x350 | [0, 10, 225, 235] | 《博人传》时期成年木叶丸：棕色短发、木叶护额、蓝色围巾、绿色上忍马甲；**新增备选**（非必须） |

## 备份文件（旧少年版）

| 备份文件 | 原文件 | 角色 | 来源角色页 | 原图 URL | 首版裁切框 | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| naruto-young.jpg | 原 naruto.jpg | 少年鸣人 (Naruto Uzumaki) | https://myanimelist.net/character/17/Naruto_Uzumaki | https://cdn.myanimelist.net/images/characters/2/284121.jpg | [0, 19, 225, 244] | 原文件逐字节复制，sha256 5d67a5b1...710903b（与首版 naruto.jpg 相同） |
| sasuke-young.jpg | 原 sasuke.jpg | 少年佐助 (Sasuke Uchiha) | https://myanimelist.net/character/13/Sasuke_Uchiha | https://cdn.myanimelist.net/images/characters/9/131317.jpg | [0, 19, 225, 244] | 原文件逐字节复制，sha256 fe1db1eb...399f0d3（与首版 sasuke.jpg 相同） |

## 本次校验记录

- 来源页身份核对：逐一读取 4 个 MAL 角色页的 `og:title`，分别为 `Naruto Uzumaki`、`Sasuke Uchiha`、`Boruto Uzumaki`、`Konohamaru Sarutobi`，与目标角色一致。
- 时期核对：4 张图均从对应角色的 MAL 图片库（`/pictures`，而非随机搜索结果）中挑选并逐张目视确认：
  - 成年鸣人：无护额、成熟脸型、白色火影披风 + 橙色内衬、手持现代游戏手柄；非少年/疾风传鸣人（少年版为护额 + 橙黑运动服）。
  - 成年佐助：黑色高领披风、长刘海遮左眼、成熟面部；非少年/疾风传佐助。
  - 博人：木叶护额、黑/粉红领外套、蓝眼与胡须纹，为《博人传》时期。
  - 木叶丸：护额 + 蓝色围巾 + 绿色上忍马甲，为成年（《博人传》时期）造型，非少年木叶丸。
- 输出核对：4 张均为 512x512 JPEG q90；裁切框为正方形，等比缩放到 512（无拉伸）；已检查成图：脸部清晰、无截断五官、无文字水印（konohamaru 选用了无文字版本）。
- 原始尺寸：naruto 225x350、sasuke 450x700、boruto 450x700、konohamaru 225x350；原始文件与输出文件的 sha256 均记录在 `sources.json`。

## 其他来源评估（TV Tokyo 官方角色页，交叉核对用）

- 评估了 TV Tokyo《BORUTO》官方角色页的成年角色立绘（白底全身，625x610）：https://www.tv-tokyo.co.jp/anime/boruto/chara/
  - 成年鸣人：https://www.tv-tokyo.co.jp/anime/boruto/images/sp/chara/img_chara07.png （橙黑装、无披风）
  - 成年佐助：https://www.tv-tokyo.co.jp/anime/boruto/images/sp/chara/img_chara17.png （黑披风、高领）
  - 博人：https://www.tv-tokyo.co.jp/anime/boruto/images/sp/chara/img_chara01.png （护额 + 黑/粉领外套）
- 结论：官方图角色与时期 100% 准确，可用于交叉核对；但为全身立绘，脸宽仅约 55-75px，裁成 512x512 头像需放大约 5-7 倍，清晰度明显不如 MAL 角色图片库里的近景图；且官方 07 号成年鸣人没有火影披风。因此头像成品仍采用 MAL 近景图，官方页仅作身份/造型核对；官方页所示“成年鸣人橙黑装、成年佐助黑披风、博人黑/粉领外套 + 护额”与本表所选图片一致。
- 若后续做 16:9 卡片或立绘位，可另行采用上述官方全身图；本次头像未使用。

## 本次失败清单

无。4 张全部成功，未用错角色、未使用 AI 生成图。

## 本次备注

- 仍在 MyAnimeList 角色图片库中选取，与首版 13 张来源一致；MAL 图片库对同一角色常同时包含少年/成年多张立绘，挑选时以“成年脸型 + 时期服装/披风”为准，并保留少年版备份供随时回退。
- 成年佐助的《博人传》称号为“支撑之影”（日文“支う影”，读 Sasaukage；英文 Viz 译 “The Supporting Shadow”），名册/图注可写作 adult / Boruto-era / 支撑之影；本文件仅记录头像素材来源，不改名册。
- 若插件配置仍写死 `naruto` 为写代码角色，可按用户新方案改用 `boruto.jpg`；若需要备选可用 `konohamaru.jpg`；如需回退少年版，把 `naruto-young.jpg` / `sasuke-young.jpg` 复制回原名即可。
- 图片版权归原作/制作方及各权利人所有；仅按用户要求用于本地个人插件头像。

---

# 2026-12-19 第二轮更新（task-10）：成年鹿丸/小樱/雏田 + 水门/大蛇丸/天道佩恩；归档博人/木叶丸

- 更新时间：2026-12-19T11:23:00+08:00
- 更新原因：用户要求鹿丸、小樱、雏田改为七代目时期/博人传成年版；新增四代目火影波风水门、大蛇丸、天道佩恩；删除博人、木叶丸（从活跃文件名移除并归档）。
- 结果：**6/6 成功，0 失败**（替换 3、新增 3、归档 2）。当前活跃头像 **16 张** + 少年版备份 5 张 + 归档 2 张（`archive/`）；上轮 11 张未改动。
- 处理方式：正方形裁切（保留头脸与肩部/披风/马甲/晓袍等特征），Lanczos 等比缩放到 512x512（无拉伸），轻微 UnsharpMask，输出 JPEG q90（optimize，4:2:2 色度采样）；未使用 AI 生成或重绘。

| id | 角色 | 输出文件 | 来源页 | 原图 URL | 原尺寸 | 裁切框 [l,t,r,b] | 说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| shikamaru | 鹿丸（成年 / 博人传时期） | shikamaru.jpg | https://myanimelist.net/character/2007/Shikamaru_Nara （图库 `/pictures`） | https://cdn.myanimelist.net/images/characters/15/547638.jpg | 285x444 | [0, 20, 285, 305] | **替换**：成年鹿丸（七代目时期火影顾问）：短须 goatee、成熟脸、绿色高领装 + 白色披风/外袍、绳结；非少年鹿丸 |
| sakura | 小樱（成年 / 博人传时期） | sakura.jpg | https://myanimelist.net/character/145/Sakura_Haruno （图库 `/pictures`） | https://cdn.myanimelist.net/images/characters/13/594361.jpg | 279x434 | [0, 0, 279, 279] | **替换**：成年小樱（博人传时期，医疗/上忍造型）：成熟脸型、粉色长发、绿色上忍马甲、红色发带；MAL 近期上传图，非少年/疾风传小樱 |
| hinata | 雏田（成年 / 博人传时期） | hinata.jpg | https://latam.ign.com/boruto/63521/naruto-hinata-tendra-una-nueva-apariencia-en-boruto | https://sm.ign.com/t/ign_latam/screenshot/default/hinata-2_wstf.1200.jpg | 1200x675 | [350, 0, 950, 600] | **替换**：成年雏田（七代目鸣人妻子/博人传时期）：紫色连帽卫衣（奶油色内衬）、成熟脸、白眼、深蓝短刘海；取自 Boruto 第126话相关官方动画截图（IGN 报道）；非青春期雏田。截图在头顶处裁切，头像保留完整脸部与卫衣 |
| minato | 波风水门（四代目火影） | minato.jpg | https://myanimelist.net/character/2535/Minato_Namikaze （图库 `/pictures`） | https://cdn.myanimelist.net/images/characters/4/103625.jpg | 225x350 | [0, 0, 225, 225] | **新增**：四代目火影：金色刺猬头、木叶护额、蓝眼、白色火影披风（深色内衬）+ 绿色上忍马甲；经典四代目造型，清晰近景 |
| orochimaru | 大蛇丸 | orochimaru.jpg | https://myanimelist.net/character/2455/Orochimaru （图库 `/pictures`） | https://cdn.myanimelist.net/images/characters/15/40680.jpg | 225x350（原始返回 PNG） | [0, 0, 225, 225] | **新增**：经典成年大蛇丸：苍白皮肤、紫色眼影、金色蛇瞳、黑色长发、米色/黑色服装，嘴角冷笑；清晰近景。原图 URL 以 `.jpg` 结尾但实际为 PNG，处理时正常解码 |
| pain | 天道佩恩（佩恩） | pain.jpg | https://myanimelist.net/character/3180/Pain （图库 `/pictures`） | https://cdn.myanimelist.net/images/characters/8/73473.jpg | 225x350 | [0, 0, 225, 225] | **新增**：天道佩恩 / Deva Path（Yahiko 身体）：橙色刺猬头、轮回眼、黑棒鼻钉/耳钉、划痕木叶护额、黑色晓袍高领；清晰近景 |

## 归档与备份（本轮）

| 类型 | 文件 | 角色 | 说明 |
| --- | --- | --- | --- |
| 归档 | `archive/boruto.jpg` | 博人 (Boruto Uzumaki) | 用户已删除博人；从活跃文件名移除并移至 `archive/`，sources.json 标 `status: retired`，不再作为活跃头像 |
| 归档 | `archive/konohamaru.jpg` | 成年木叶丸 (Konohamaru Sarutobi) | 用户已删除木叶丸；同上归档，不再作为活跃头像 |
| 备份 | `shikamaru-young.jpg` | 少年鹿丸 | 原 `shikamaru.jpg` 逐字节备份，来源与原图 3/131315，sha256 `08d48de9…e26537`，不活跃 |
| 备份 | `sakura-young.jpg` | 少年小樱 | 原 `sakura.jpg` 逐字节备份，来源与原图 9/69275，sha256 `73515311…eddedf6`，不活跃 |
| 备份 | `hinata-young.jpg` | 少年雏田 | 原 `hinata.jpg` 逐字节备份，来源与原图 6/278736，sha256 `2c2afc54…80ad14`，不活跃 |
| 备份（沿用） | `naruto-young.jpg` / `sasuke-young.jpg` | 少年鸣人 / 少年佐助 | 上轮备份保留，不活跃 |

当前活跃头像（16）：`shikamaru.jpg`（成年）、`naruto.jpg`（成年七代目）、`sasuke.jpg`（成年）、`sakura.jpg`（成年）、`kakashi.jpg`、`obito.jpg`、`madara.jpg`、`hashirama.jpg`、`tsunade.jpg`、`jiraiya.jpg`、`itachi.jpg`、`hinata.jpg`（成年）、`hiruzen.jpg`（留档）、`minato.jpg`、`orochimaru.jpg`、`pain.jpg`。

## 本轮校验记录

- 角色页 `og:title` 核对：`Shikamaru Nara`、`Sakura Haruno`、`Hinata Hyuuga`、`Minato Namikaze`、`Orochimaru`、`Pain`；IGN 页面标题 `Naruto: Hinata tendrá una nueva apariencia en Boruto`。
- 成年版核对：
  - 鹿丸：短须（goatee）+ 白色外袍/披风，明显成年（七代目时期火影顾问）；非少年鹿丸。
  - 小樱：成熟脸型、长发、绿色上忍马甲、红色发带；MAL 角色图库近期上传（594361），非少年/疾风传造型。
  - 雏田：Boruto 第126话“新造型”相关动画截图：成熟脸、紫色连帽卫衣（奶油色内衬）、白眼、深蓝短刘海，已与鸣人结婚的成年版；非青春期雏田。
  - 水门：白色火影披风 + 护额 + 上忍马甲，经典四代目火影造型。
  - 大蛇丸：经典成年造型（苍白、紫眼影、金蛇瞳、黑长发、米色/黑衣）；清晰近景。
  - 佩恩：橙色头发、轮回眼、黑棒鼻钉/耳钉、划痕护额、黑色晓袍；取自 MAL `Pain`（3180）图库，未用 `Yahiko`（23050）独立条目，避免误用生前少年 Yahiko。
- 输出核对：6 张均为 512x512 JPEG q90；裁切框为正方形、等比缩放无拉伸；逐张目视检查脸部清晰、无截断五官、无明显水印（Hinata 截图顶部在源画面即被裁切，头像保留完整脸部）。
- 原图与成图 sha256 均记录在 `sources.json`。

## 本轮失败清单

无。6 张全部成功。

## 本轮备注

- 雏田未采用 MAL 的角色图库成年全身图（421102/421105 为 225x350 全身，裁脸后过小、清晰度不足），改用 Boruto 第126话相关官方动画截图（IGN 报道页）；来源页/原图 URL 已记录。若必须统一为 MAL 图库来源，可改用 421105 但脸部清晰度会下降。
- 小樱采用 MAL 图库近期上传的成年近景（594361，绿色上忍马甲）；如需 Boruto 日常红装造型可再补，但当前版本成年特征与脸部清晰度更好。
- 归档文件位于 `assets/avatars/archive/`，不参与插件活跃头像；`sources.json` 的 `archived_characters` 保留其原来源与哈希，`characters` 中不再包含 boruto/konohamaru。
- 图片版权归原作/制作方及各权利人所有；仅按用户要求用于本地个人插件头像。

---

# 2026-12-19 第三轮更新（task-17）：头像居中 + 带土成年白面具 + 新增死门凯/千手扉间

- 更新时间：2026-12-19T13:10:00+08:00
- 更新原因：用户反馈 **佩恩/雏田/纲手** 头像脑袋太靠上/顶得太多；**带土** 少年形象太离谱，要求时间点往后（按“成年忍界大战白面具、面具未破”处理，破面露脸作备选不接入）；并确认 4 核心角色树后新增 **死门凯（guy）**、**千手扉间（tobirama）**。
- 范围：只改/新增 `assets/avatars` 下 6 张活跃头像 + 备份 + 来源；不动其他头像与代码。
- 结果：**6/6 成功**（替换 4：obito/pain/hinata/tsunade；新增 2：guy/tobirama）。当前活跃角色 17 个，活跃头像 17 张（另有 `hiruzen.jpg` 留档）。
- 处理方式：512x512 JPEG q90（optimize、4:2:2）；无拉伸；轻微锐化；居中/头顶留白；详见下表。未使用 AI 生成/重绘。

| id | 角色 | 输出文件 | 来源 | 原图 URL / 说明 | 处理 |
|---|---|---|---|---|---|
| obito | 带土（成年/忍界大战白面具） | obito.jpg | 百度图库缓存（360 图搜「带土 白面具 头像」item 6）；造型核对 TV Tokyo 官方「仮面の男」 | https://b0.bdstatic.com/3e866329012afaab4b0e8d129994f50f.jpg | 1080² 裁 (40,0,1040,1000)→512；白面具未破、紫袍高领；**非少年、非破面露脸**；少年图归档 `archive/obito-young.jpg`；破面露脸备选 `archive/obito-unmasked-alt.jpg`（不接入） |
| pain | 天道佩恩 | pain.jpg | 新浪看点 k.sina.cn（360 图搜 item 61） | https://k.sinaimg.cn/n/sinakd10116/345/w1024h921/20200417/28e5-iskepxt0513536.jpg/w700d1q75cms.jpg | 700x630 裁 (50,0,650,600)，512 画布加 3.5% 模糊头顶余量；整头、橙发/轮回眼/划痕护额/晓袍；旧紧裁图归档 `archive/pain-pre-task17.jpg` |
| hinata | 雏田（成年/博人传，整头留白版） | hinata.jpg | 保留此前已认可的 IGN/Boruto 成年截图（旧 512 成图） | https://sm.ign.com/t/ign_latam/screenshot/default/hinata-2_wstf.1200.jpg | 原截图头顶处已裁；在旧成图上加 5% 模糊头顶余量（不拉伸），保留博人传成年造型；旧图归档 `archive/hinata-boruto.jpg`；MAL 275187 成年整头版/百度成年长直发版仅作备选未采用 |
| tsunade | 纲手 | tsunade.jpg | MyAnimeList 2767 图库 523647 | https://cdn.myanimelist.net/images/characters/5/523647.jpg | 450x700 裁 (0,0,450,450)→512；整头、头顶留白更好、正面红眼/绿羽织；旧 523646 版归档 `archive/tsunade-pre-task17.jpg` |
| guy | 死门凯（迈特凯） | guy.jpg | 百度图库缓存（360 图搜「板绘迈特凯死门」；百度图源 mbd.baidu.com） | https://img2.baidu.com/it/u=1447362447,1509708823&fm=253&fmt=auto&app=138&f=JPEG?w=500&h=500 | 500² 板绘八门/死门形态（红发红肤/白眼/红气焰），无文字水印；512 画布加 5% 模糊气焰余量；备选：TV Tokyo 官方 `chara_15_1` 成年凯（非八门） |
| tobirama | 千手扉间（二代火影） | tobirama.jpg | MyAnimeList 12465 图库 103799 | https://cdn.myanimelist.net/images/characters/9/103799.jpg | 225x350 裁 (0,0,225,225)→512；整头、白发/红眼/护额/白毛领/蓝甲；备选 TV Tokyo `chara_24_1` / MAL 293367 |

## 备份与备选

| 文件 | 说明 |
|---|---|
| archive/obito-young.jpg | 旧少年带土（护目镜少年），原 MAL 2910 / 70596；不活跃 |
| archive/pain-pre-task17.jpg | 旧佩恩紧裁；不活跃 |
| archive/hinata-boruto.jpg | 旧雏田（博人传成年，头顶裁切）；不活跃 |
| archive/tsunade-pre-task17.jpg | 旧纲手（523646）；不活跃 |
| archive/obito-unmasked-alt.jpg | 破面露脸备选（MAL 337810）；不活跃，不接入 |

## 预览与校验

- 全部 17 张活跃角色头像预览：`D:\DSH workplace\HOME_1\avatar-review.jpg`（圆形预览，含标签）。
- 修整前后对照：`D:\DSH workplace\HOME_1\avatar-before-after.jpg`。
- 6 张改动/新增均为 512x512 JPEG q90；`sources.json` 记录尺寸、裁切框、来源页、原图 URL、raw/final sha256。
- 所有活跃头像已逐张查看：头脸居中、不截断头顶（Hinata 原截图为头顶裁切，以模糊余量补足；若要求完整发顶原图需更换源）；带土为成年白面具；凯为死门形态；扉间为整头。
- 说明：MAL 1189 不是迈特凯（为 Miyu Glear），本表未使用该条目；死门凯采用板绘图源，若要求官方图可换 TV Tokyo 成年凯。
- 版权说明：图片版权归原作/制作方及各权利人所有；仅按用户要求用于本地个人插件头像。

## task-19 复验补充（2026-12-19T13:15+08:00）

- 独立验收指出：纲手、千手扉间头顶余量仍不足（原约 1.2% / 0.4%）。已复修：纲手加 4% 模糊头顶余量、千手扉间加 5% 模糊头顶余量（均在 512 画布上，未拉伸），重新生成 `avatar-review.jpg` / `avatar-before-after.jpg` 并更新 `sources.json` 的 sha256。未加余量的中间版归档 `archive/tsunade-pre-headroom.jpg`、`archive/tobirama-pre-headroom.jpg`。
- 复验后中轴首处头发位置：佩恩约 3.5–4%、雏田约 5.5%、带土约 5%、凯 ≥5%、纲手 ≥4%、扉间 ≥5%，40px 圆头像中均不贴顶。

## 第四轮补丁（2026-12-19T15:05+08:00）：居中审计 + 带土破面露脸 + 大蛇丸/佐助/雏田重裁

- 用户反馈：雏田、大蛇丸等头像脸仍不在中间；带土要“面具被鸣人击碎后露脸”的版本（不要白面具/少年）。
- 复验方式：17 张头像按 512 画布叠加 50% 十字中线逐张审计，详见 `avatar-center-audit.jpg`；修正后头脸/眼睛落在中心附近。
- 修改：
  - **雏田**：原图脸偏左上；从旧 512 博人传成年图裁出脸部区域 (60,0,440,380) 居中，并加 4% 模糊头顶余量；仍保留博人传成年造型。旧版 `archive/hinata-boruto-padded.jpg`、更早 `archive/hinata-boruto.jpg`。
  - **大蛇丸**：原图脸偏右；从旧 512 图裁出 (172,30,512,370) 居中，加 4% 头顶余量；旧版 `archive/orochimaru-pre-task20.jpg`。
  - **佐助**：审计发现脸偏右约 10%；从旧 512 图裁出 (100,55,510,465) 居中；旧版 `archive/sasuke-pre-task20.jpg`。
  - **带土**：活跃头像改为忍界大战**破面露脸版**（MAL 2910/337810：短刺发、右脸疤痕、轮回眼/写轮眼、黑色高领），加 3% 头顶余量；旧白面具版 `archive/obito-white-mask.jpg`、更早少年版 `archive/obito-young.jpg`。
  - 其余 13 张未改。
- 预览：`avatar-review.jpg`（17 张圆形）、`avatar-center-audit.jpg`（十字中线审计）、`avatar-before-after.jpg`（含 8 组前后对照）。
- 说明：用户此前对带土“破面”的措辞有歧义；现按“破面后露脸”执行，白面具保留在 archive 可随时换回。


## task-36：用户指出旧审计不可信 → 换新审计员并全部重新居中（2026-12-19T16:25+08:00）

- 用户反馈：旧审计图里柱间偏右且脸偏大、小樱偏上；雏田、大蛇丸是否真在中间被质疑；凯全身照可不动；其他也要逐张给结论；要求换一个没审过的专门 Agent。
- 处理：此前 Pain/Kakashi 的审计作废；新审计员 **鼬（itachi，全新独立）** 重新审计。火影 17 张中除凯（全身构图，保持不动）外，**16 张全部重新裁切**，使脸部中心（眼-鼻-口-下巴）落到画布 50%±5%；柱间缩到约 86% 并左移居中，小樱/雏田等偏上的下移居中，大蛇丸微调。
- 方法：以上一版 512 为源，裁出包含完整脸部的方形区域后放大到 512（无模糊边/无拉伸）；雏田改用 IGN 原始 1200×675 重新裁切。重裁前 16 张备份在 `archive/fire-pre-task36/`。
- 逐张裁切框与 sha 见 `sources.json` 的 `crop_box`/`sha256`/`previous_sha256`；新审计员的 before/final 标注图与结论见 `fire-audit-itachi/`。


## task-36b：按新审计员鼬的坐标二次修正（2026-12-19T16:48+08:00）

- 新独立审计员鼬（itachi）终验判定 4 张 P0（柱间仍右偏+放大、雏田偏右+放大、大蛇丸偏左+偏下、纲手偏低）+ 3 张 P1（水门/鸣人/佩恩偏低）；旧审计（pain/kakashi）已作废。
- 处理：
  - **柱间**：从 `archive/fire-pre-task36/hashirama.jpg` 缩放 86%、左移使脸部中轴 x≈64.3%→50%（脸比 before 小约 14%）；
  - **雏田**：从 before 下移约 10%、右移约 6%（脸大小同 before，修正偏上+偏左）；
  - **大蛇丸**：从 before 缩放 90%、右移约 11%、上移约 5%；
  - **水门/鸣人/佩恩/纲手**：回退 `archive/fire-pre-task36/`（鼬判定 before 原本居中/可接受，本轮误改低）；
  - 小樱、鹿丸、佐助、卡卡西、带土、斑、扉间、自来也、鼬、凯保持 task-36 版（鼬判定合格/凯不动）。
- 中间版备份：`archive/fire-pre-task36b/`。终验以鼬的 `fire-audit-itachi/audit-final*` 为准。


## 终验结论（2026-12-19T16:55+08:00）

- 新独立审计员鼬（itachi）第二轮复验：**火影 17 张全部合格（17/17）、放行**。柱间 A_x 64.3%→49.9% 且脸 42%×54%→36.2%×48%（缩小约 14%）；雏田 A_x 43.9%→50.2%、B_y 39.5%→49.7%、脸 47%×49%（未放大）；大蛇丸 A_x 43.0%→49.7%、十字落鼻梁、脸缩约 10%；小樱 B_y 43.2%→49.2%；水门/鸣人/佩恩/纲手回退 before 后合格；凯未动（全身照例外）。
- 详细逐张坐标、标注图、before-after 对比见 `fire-audit-itachi/audit-final.md`、`final-annotated.jpg`、`before-after/`；根目录副本 `fire-avatar-audit-final-itachi.jpg`、`hinata-before-after-itachi.jpg`。
- 非阻塞可选微调（未做，避免破坏已通过版本）：大蛇丸 B_y 41.8%（可下移 2–3%）；雏田眼线 35.7%（可下移 2–3%）；斑 3/4 侧脸 A_x 42.4%（可右移 4%）；卡卡西 3/4 侧脸+口罩 A_x 43.9%（按可见眼轴）；鸣人大特写 A_x 44.4%（临界 -5.6%）。


## task-37：用户认可后的 4 项微调（2026-12-19T17:06+08:00）

用户反馈：“大蛇丸和雏田认可，大蛇丸不仅要往右，还要再往下一点。雏田是直接往下一点。鼬的脸稍微小一点点，佐助的脸也小一点点。其他的还OK，不需要改。”

| 角色 | 处理 | 前 sha → 新 sha |
|---|---|---|
| 大蛇丸 | 在 36b 版上整体右移 3%、下移 3%（脸大小不变） | 3bb95f4c14a4 → 3133de897bf5 |
| 雏田 | 在 36b 版上整体下移 3%（脸大小不变） | 2eda878ebf58 → 9dabe0b98c16 |
| 鼬 | 在 36b 版上缩放到 90%（脸约小 10%）并居中 | 原先 → 91755b1654e4 |
| 佐助 | 在 36b 版上缩放到 90%（脸约小 10%）并居中 | 原先 → 5b8710c6eea5 |

- 其余 13 张未动；微调前 4 张备份在 `archive/fire-pre-task37/`；新增留白为边缘延展/模糊补边（非拉伸）。
- 待新独立审计员鼬（itachi）复验后更新最终结论；`fire-audit-itachi/` 为准。


## task-37 复验结论（2026-12-19T17:12+08:00）

- 新独立审计员鼬（itachi）复验：**4 项微调全部确认，17/17 全部合格，放行**。
  - 大蛇丸：A_x 49.7%→52.2%（右移 +2.5%）、B_y 41.8%→44.8%（下移 +3.0%）、脸 29.7%×72.5% 不变；十字仍在鼻梁/鼻根。
  - 雏田：B_y 49.7%→52.8%（下移 +3.1%）、眼线 35.7%→38.8%、A_x 50.2%、脸 47%×49% 不变。
  - 鼬：脸 57%×78%→50%×69%（约小 10–12%）、A_x 48.4%、B_y 59%→52.5%，十字仍鼻梁/左颊。
  - 佐助：脸 39%×77%→35.4%×68.4%（约小 10%）、A_x 49.8%、B_y 57.5%→51.8%，十字鼻梁/鼻根。
  - 其余 13 张 sha 与 36b 逐一相同；凯未动。
- 非阻塞可选：大蛇丸 B_y 44.8 距 45% 线 0.2%（可再下移 1%）；斑/卡卡西/鸣人可选微调（用户已说其余 OK，未动）。
- 审计文件：`fire-audit-itachi/audit-final.md`（含本轮 4 项与 36b 附录）、`final-annotated.jpg`、`final/`（17:03:11 快照）；根目录副本已更新。


## task-38：鼬回调原版（2026-12-19T17:20+08:00）

- 用户反馈：“入肩（鼬）回调到原来的版本，原来版本就可以。然后（鼬）又往下一点，往左一点就 OK 了，其他的都认可。”
- 执行：**仅 `itachi.jpg` 回退到 task-37 前（36b）原版**（sha `fb1c4726f3d6`；原版倾斜大特写，脸 57%×78%、A_x 46.5%、B_y 59.0%，原本就偏左下）；缩小的 37 版归档 `archive/fire-pre-task38/itachi-shrunk.jpg`。
- 其余 16 张未动：佐助保持 37 缩小版（`5b8710c6eea5`）、大蛇丸 `3133de897bf5`、雏田 `9dabe0b98c16`、凯 `3138e067` 等。
- 待鼬按新 task-37 复审确认后更新 `fire-audit-itachi/` 与根目录标注图。


## task-38 复验结论（2026-12-19T17:25+08:00）

- 新独立审计员鼬（itachi）复验：**鼬回调 36b 原版仍合格；仅 itachi 变更，其余 16 张 sha 未变；17/17 全部合格，放行**。
- itachi：sha `fb1c4726f3d6`；A_x 46.5%（-3.5）、B_y 59.0%（+9.0）、脸 57%×78%、十字鼻梁/左颊——原版偏左下，用户认可。37 缩小版归档 `archive/fire-pre-task38/itachi-shrunk.jpg`、`fire-audit-itachi/tools/round3/`。
- 其余：sasuke 5b8710c6eea5（缩小版保持）、orochimaru 3133de897bf5、hinata 9dabe0b98c16、其余 13 张未动；凯 3138e067。
- 审计文件：`fire-audit-itachi/audit-final.md`、`final-annotated.jpg`、`final/`（17:09:09 快照）；根目录副本已更新。


## task-40：去掉模糊/马赛克补边 + 柱间回调 + 大蛇丸再下移（2026-12-19T17:45+08:00）

用户反馈：头像旁边“马赛克/模糊”不能接受，要求重新从网上下载原图；柱间回调；大蛇丸再往下一点、脸没有居中感。

- **柱间**：回调最初原版（`archive/fire-pre-task36/hashirama.jpg`，sha `818677cd5154`），无裁切、无模糊补边；36b 缩小+模糊版归档 `archive/fire-pre-task39/hashirama-blur.jpg`。
- **雏田**：改用 IGN 原始 1200×675 直接裁 400×400（x=400..800,y=0..400），脸居中且位置更低，**无模糊补边**；旧模糊版归档 `archive/fire-pre-task40/hinata.jpg`。
- **大蛇丸**：改用可干净裁切的经典成年大蛇丸正脸源（百度图库/360 图搜，500×500），裁 340×340（x=80..420,y=20..360），脸居中且更靠下，**无模糊补边**；旧模糊版归档 `archive/fire-pre-task40/orochimaru.jpg`。
- **佐助**：改用 Boruto 成年佐助高清截图（Bilibili hdslb，972×607），裁 560×560（x=120..680,y=0..560），脸居中且比旧版小，**无模糊补边**；旧缩小/模糊版归档 `archive/fire-pre-task40/sasuke.jpg`。
- 其余 13 张未动；至此 17 张火影头像均无模糊/马赛克补边。
- 柱间按用户“回调”要求恢复原版，因此不再满足“居中”口径；待鼬复审时按“用户例外”记录。


## task-40b：雏田/佐助干净裁切微调（2026-12-19T18:05+08:00）

- 鼬复审 task-40 后：雏田 B_y 41.5（偏上 8.5）→ 改裁 340×340（x=430..770,y=0..340），B_y≈49、脸更居中；佐助 A_x 44.5（偏左 5.5）→ 裁框左移 31px（x=89..649），A_x≈50；均仍为原图直接裁切，无模糊补边。
- 大蛇丸（A_x 48.9、B_y 50.2）合格；柱间按用户回调原版例外；其余 13 张未动。旧版归档 `archive/fire-pre-task40b/`。


## task-40b 复验结论（2026-12-19T18:12+08:00）

- 新独立审计员鼬（itachi）复验：**4 张变更全部无模糊/马赛克补边（边缘锐度比 1.62/1.37/0.24/0.33，旧模糊版 0.13/0.36/0.06/0.12）；16 张按居中口径合格 + 柱间按用户要求回调原版为例外；放行。**
- 雏田：改裁 340×340 后 B_y 41.5→48.9、A_x 52.5、十字鼻尖/鼻梁；脸 67%×66%（比 36b+4 大，非阻塞备注）。
- 佐助：裁框左移 31px 后 A_x 44.5→50.0、可见眼 42.6%、十字鼻梁/右颊；脸 34.5%×43.3%（更小）。
- 大蛇丸：保持 A_x 48.9、B_y 50.2，十字鼻梁/鼻根。
- 柱间：原版 818677cd5154，A_x 64.3/B_y 61.0（用户回调例外），无补边。
- 其余 13 张未动；`fire-audit-itachi/audit-final.md`、`final-annotated.jpg`、`final/` 已更新；根目录副本已同步。


## task-41：佐助脸放大到与鸣人接近（2026-12-19T17:42+08:00）

- 用户：“佐助的脸再放大一圈，要跟鸣人的脸大小差不多。”
- 处理：同一 Boruto 972×607 源图改裁 386×386（x=176..562,y=131..517），脸约 **50%×63%**（鸣人 54.5%×63.5%），中轴≈50%；仍为原图干净裁切、无补边。旧小脸版归档 `archive/fire-pre-task41/sasuke-small.jpg`。
- 雏田另由全新独立审查员小樱（sakura）专项审查（左右必须居中），见 `hinata-audit-sakura/`。


## task-41/42：佐助放大 + 雏田左右居中专项（2026-12-19T17:55+08:00）

- **佐助**：用户要求“脸再放大一圈，跟鸣人差不多”；同一 Boruto 源图改裁 386×386（x=176..562,y=131..517），脸约 **50%×63%**（鸣人 54.5%×63.5%），中轴≈50%，无补边；旧小脸版 `archive/fire-pre-task41/sasuke-small.jpg`。
- **雏田**：用户指出左右未居中，并另请**全新独立审查员小樱（sakura）**专项审查（不参考鼬结论，见 `hinata-audit-sakura/`）。小樱量测：旧 live 双眼中心 53.8%（偏右 +3.82%）、鼻 53.6%、口 53.0%、下巴 54.5%、头轮廓 54.6%；推荐改裁 330×330（x=448..778,y=0..330）。已按此裁切：预期双眼 50.0%、鼻 49.8%、口 49.2%、下巴 50.7%、头轮廓 50.8%，并下移约 1–2.5%；无补边。旧版 `archive/fire-pre-task42/hinata-right+3.8.jpg`。
- 待小樱 final 复验 live；鼬复核佐助与整体。


## task-41/42 复验结论（2026-12-19T17:58+08:00）

- **雏田专项（全新独立审查员小樱 sakura）**：旧版双眼中心 53.8%（偏右 +3.8%/19.6px；左右眼到边 175.9 vs 136.2，差 39.7px）→ 用户“左右未居中”成立；按推荐改裁 `(448,0,778,330)` 330×330 后：双眼中心 **50.04%**（暗环 49.86%）、左右眼到边 **153.2 vs 152.8px（差 0.4px）**、鼻 49.4/口 49.2/下巴 50.6/头 50.8，核心五官 ≤0.8%、全部锚点 ≤±1.9%；上下眼线 28.3→29.2、下巴 84.0→86.5（略下移）；无补边（MAE 0.56/PSNR 47.75dB）；448 框已是最优，不宜再移。
- **佐助（鼬复核）**：脸 34.5%×43.3% → **50.0%×63.0%**（鸣人 54.5%×63.5%，高度基本一致、3/4 侧脸宽略窄）；A_x 49.9%、B_y 49.7%、十字鼻梁/右颊；无补边；合格。
- **整体（鼬）**：16 张按居中口径合格 + 柱间按用户要求回调原版例外；4 张去补边保持；其余未变；放行。
- 证据：`hinata-audit-sakura/before-after-sakura.jpg`、`after-annotated.jpg`、`audit-after.md`；`fire-audit-itachi/audit-final.md`、`final-annotated.jpg`；根目录副本 `hinata-before-after-sakura.jpg`、`hinata-audit-after-sakura.jpg`、`fire-avatar-audit-final-itachi.jpg`。


---

## task-43 / v0.9.2（v3 终稿，live 2026-12-19 18:42 落盘，文档 19:15 整理）：火影 16 张头像重裁

口径：lead 18:17 终验门 + shikamaru spec v1.3 §8 + lead 18:50/18:57/19:15 源裁决 + sasuke/kakashi 独立复核。16 张重选源/重裁；**凯 `guy.jpg` 保持原样**（sha `3138e067328d233b8c8024bf31710988f154e4446cc604ffbf51644e178872f4`）。旧版归档 `archive/fire-pre-task43/`；v1 归档 `archive/fire-v1-task43/`。
处理：真方形源图裁切（无补边/拉伸/镜像/非 AI 生成/无水印），Lanczos 到 512×512，UnsharpMask(r1.2, 65%, thr2)，JPEG q92 4:4:4；带土/斑 brightness 1.14 + contrast 1.05；大蛇丸 1.18/1.06；佐助 1.22/1.06。
可复现：`avatar-rework-20261219/tools/`；预览/量测：`avatar-rework-20261219/preview/`（contact-sheet / panel-40px / before-after / metrics.json|md / crop-sources.json）。

> **最终状态（2026-12-19 用户验收）**：用户明确本次停止迭代；**仅 Minato 恢复四代目火影时期（白披风；`archive/fire-v1-task43/minato.jpg`，sha `e46d8b9634608d9063437438d0e5488be872cf592f34cd314630a7bf9e87585c`）**；**其余 15 张按用户确认保留**（以 v3.1 live 为准）；**凯 `guy.jpg` 未动**。下方“交付时自评/审查记录（PASS 0/P1 12/P0 4）”仅作过程记录，不再迭代。

### 已知妥协 / 保留项

- **发顶贴/切源图顶边（源图本身 y=0 已切，无法裁切补出留白）**：sasuke 0.5%、madara 2.5%、orochimaru 0.5%、jiraiya 0.5%、tsunade 0.5%、minato 0.5%、pain 1.3%、kakashi 2.1%。其中 sasuke/madara/jiraiya/tsunade/pain 经 lead 裁决按已知妥协计 P1；minato/kakashi/orochimaru 另有硬项 P0（轴偏/头中心/脸宽），其发顶亦按已知妥协记录。sakura 7.4%、naruto 5.0% 已达标。
- sasuke：白底成年佐助（sasuke6_00，[391,0,1080]）；发顶源切 0.5%（P1）；实测脸 47.3/头高 82.5/下巴 83.0/眼→下巴 37.2/roll -1.8/Δ3.6；sasuke_04 经 hinata 复核为大特写（chin 90.5/头高 90.5/e2c 44.5）已弃；sasuke 复核提示画风偏忍战期、非 Boruto 造型。
- madara：高精度同人插画/绘制风（非官方截帧，来源页/作者 URL 待补，无法排除 AI 绘制）；发顶 2.5%；脸 39%（窄 P1）；头中心 y 41.6、眼中点 +2.6pp。
- kakashi：官方截图 kakashi_00；发顶 2.1%（源顶切）；头发右侧尖偏长致头中心 62%（+12pp，硬项不过）、头中心 y 40.5；307805（顶 0 平切）、kakashi_18（眼线 66%）、kakashi_14（脸约 55%）均已实测排除。
- orochimaru：脸 31.6%（P0，全组最窄）+ 发顶 0.5%；已提亮 1.18/1.06；无“整头+正脸双眼+脸≥36%”可用源。
- itachi：脸 34.0%（P0 窄）+ 发顶 3.2% + 头中心偏 -4pp；主发顶留白受源图限制。
- minato：按 lead 用 minato_00；源图发顶切 0.5%、源图轻微偏转（眼→下巴轴 Δ7.2pp，眼线 43.5、下巴 79.6）；若不接受，可回退 raw 103625（发顶主 8%/外尖 2.5、Δ3.8、脸 42%、眼线 51.2、下巴 83%）。
- pain：按 lead 用 pain_raw；脸 49.1%/眼线 46.2/轴居中/roll 0 均达标，仅发顶 1.3%（源图发尖贴顶切）。pain_07 为整头但脸 35%/眼线 57%。
- hashirama 37.6%、tobirama 40.0%、jiraiya 39.0%、madara 39.0% 窄脸 P1（tobirama 原象 40 已复核）；tsunade 脸高 58%（高额头）；shikamaru 脸高 40.5（发际高）。
- 来源 URL：6 张待补（minato、sasuke、kakashi、madara、jiraiya、tsunade；wide2/wide3/wide6 无 index）；其余 10 张已有可核 URL（naruto、shikamaru、hashirama、tobirama、obito、orochimaru、itachi、sakura、hinata、pain）。
- 历史旧版归档：archive/fire-pre-task43/（task-43 前原始 17 张）；archive/fire-v1-task43/（v1 16 张，18:30 落盘版）。

### 16 张来源与裁切（v3）

| 角色 | 文件 | 源（本地） | 源 URL / 状态 | 源尺寸 | 裁切 (x0,y0,S) | 缩放 | 新 sha256 | v1 sha256 | 原始旧 sha256 |
|---|---|---|---|---|---|---|---|---|---|
| 鸣人 naruto | naruto.jpg | `wide/naruto2/naruto2_10.png` | https://static0.srcdn.com/wordpress/wp-content/uploads/2024/09/naruto-in-boruto-naruto-next-generations-2017-season-1-sitting-at-his-hokage-desk.png?q=49&fit=contain&w=1587&h=2245&dpr=2（verified: wide/naruto2/naruto2_10.png index；wide2/naruto/naruto_11 与它字节一致（sha bf160325…）） | 1587×2245 | [0, 20, 1587] | 0.3226× | `662edca32575ef43195d2c708fb66a4cebef0bc6f0ac296731ac122be2a7333c` | `c83870a9d9ca27b4bd1d7e262b40ba2d725a0331f391682337f668dc4c0e7d59` | `db45663e27c806be25f9db125f5ad2740d48fc5e8f50d1531ec58d1bfddfb917` |
| 鹿丸 shikamaru | shikamaru.jpg | `candidates/shikamaru/547638.jpg` | https://cdn.myanimelist.net/images/characters/15/547638.jpg（verified: candidates.json） | 285×444 | [30, 0, 232] | 2.2069× | `2e629768e73f4dc05a79c69f359fded3957c736187cb3ddc698aa37a221b39fa` | `2e629768e73f4dc05a79c69f359fded3957c736187cb3ddc698aa37a221b39fa` | `e1e6c45116d17f347b2cf75ed93f956ece4adf347b1ab8085e28eaeb83c28009` |
| 水门 minato | minato.jpg | `archive/fire-v1-task43/minato.jpg`（最终恢复：四代目火影时期白披风；v1 Hokage 版；`wide3/minato_00` 青年绿马甲版已弃用） | 源 `raw/minato_raw.jpg` = https://cdn.myanimelist.net/images/characters/4/103625.jpg（MAL 103625；四代目火影披风造型） | 225×350 | v1 裁切（归档 fire-v1-task43） | — | `e46d8b9634608d9063437438d0e5488be872cf592f34cd314630a7bf9e87585c` | `dcedb64b…`（v3 绿马甲，已弃用） | `257aac9e…`（task-43 前原件） |
| 佐助 sasuke | sasuke.jpg | `wide6/sasuke/sasuke6_00.jpg` | **待补** — pending URL | 1920×1080 | [391, 0, 1080] | 0.4741× | `b7a24ef851f10e8c1f8edaa9e2d90a0304a8beb7a2916fe020b17b84bc50ee01` | `6db883ecddb920065a46c5809f2cac9114e35702f2cf9098cb04ffc0db5331ea` | `7f2e7f0d3c8c68d100352f1dd09e451e1d293a2546ae3d892b8b9b132625461a` |
| 卡卡西 kakashi | kakashi.jpg | `wide6/kakashi/kakashi_00.jpg` | **待补** — pending URL | 1439×1076 | [310, 0, 810] | 0.6321× | `9533492f76f665db5121e91ed0a1eb384180b949fd4f7e0d7a36a41de1a36668` | `519320fcf18a30197b3db695083986e16e674b27f9da5b020d5f8132d531d16e` | `fc8a2069c3cc5e8e7552c89eceab8dba3c425154a77c8cf910e3c504c9106383` |
| 斑 madara | madara.jpg | `wide3/madara/madara_00.jpg` | **待补** — pending URL | 1300×891 | [385, 0, 530] | 0.966× | `1d950270e4b8264c49803c38682142a9613e7f220ede299d4f220d076528a0fe` | `f979b208101132e16d96bed28988c29f89b5566169f56e8f638f558542c4cf12` | `fcda646ba9a35ad632a67543bd50e0a863c07feb24f712981cd01661a185f12a` |
| 柱间 hashirama | hashirama.jpg | `wide/hashirama/hashirama_17.jpg` | https://images7.alphacoders.com/680/thumb-1920-680959.jpg（verified: wide/hashirama/index.json） | 1920×1080 | [555, 165, 735] | 0.6966× | `331782b19a637e5f868273722d9ea072ade445b56a0e5afa69ce15c06b7e491e` | `f78710d34370c2961aee507006e1f93275eab9acd491e3cab31f7a023d4c826b` | `818677cd5154601f50429628de7f91acd5fb5f9c767df7e4397eef9a5390314f` |
| 扉间 tobirama | tobirama.jpg | `raw/tobirama_raw.jpg` | https://cdn.myanimelist.net/images/characters/9/103799.jpg（verified: candidates.json） | 225×350 | [14, 4, 210] | 2.4381× | `b8e984665b9fd9aa0961f7f34a2c6cfcd2323d40db3313bd868528d55adca965` | `f0889d0a8f7481f997c8c9e6a302e62068adb89f5d34f52eac00be287de804eb` | `6e8ef87f735ccb5f414af83356d41a2cfcd7f77de73e327988c28ab02cb48173` |
| 带土 obito | obito.jpg | `wide/obito/obito_13.jpg` | https://static1.cbrimages.com/wordpress/wp-content/uploads/2020/09/obito-Cropped.jpg（verified: wide/obito/index.json） | 1700×850 | [596, 0, 640] | 0.8× | `6dfb88840b3b11db1b54bbacaaab1519a3d9041603bf9e4fd7dac59fb0af1229` | `6dfb88840b3b11db1b54bbacaaab1519a3d9041603bf9e4fd7dac59fb0af1229` | `79bcc1636c6b816a85c55b03c81f5eb83ac8b4efe48f67c8390c26b6de9f659a` |
| 大蛇丸 orochimaru | orochimaru.jpg | `wide3/orochimaru/orochimaru_01.jpg` | https://vignette.wikia.nocookie.net/naruto/images/1/14/Orochimaru_Infobox.png/revision/latest?cb=20150925223113（verified: wide3/orochimaru/orochimaru_01 与 wide/orochimaru/orochimaru_00 字节一致（index.json）） | 1424×1076 | [243, 0, 900] | 0.5689× | `234a32aadb30d9040cfb3a6cf9765499f5d7822a9bcb71a635569ca8f5e11e55` | `81ab676c26801d5455a6c808e62e915a2651b4b20698d37caf68bbcac5fb450e` | `b62ec2969de8ddf7f2f39f9319ff5edb7919d1990ba008c7455c5cb0bd960718` |
| 自来也 jiraiya | jiraiya.jpg | `wide3/jiraiya/jiraiya_01.jpg` | **待补** — pending URL（候选：media.animexnews.com Screenshot_20240805_174036.png 同场景，未确认同一文件） | 1440×1080 | [276, 0, 880] | 0.5818× | `7221e664de8608c05440ca3853417a94dba830dfc97b242e5dd83c6ff30ad9f3` | `c16857807f175b79aabbdd90a3549180e4c52861c7dd7c2876f49c4913b587e2` | `f22f56e14114ff681c50fc219bb229e274dc7e3d0c674b8138301a4ea004ef84` |
| 鼬 itachi | itachi.jpg | `wide/itachi2/itachi2_02.jpg` | https://vignette.wikia.nocookie.net/naruto/images/b/bb/Itachi.png/revision/latest?cb=20160125182202（verified: wide/itachi2/index.json） | 1440×1080 | [275, 0, 930] | 0.5505× | `773a1873e50e2e5dfd9fffb404cf3f27f11c6a0dc16b5a7f9eb03a51b57f341d` | `773a1873e50e2e5dfd9fffb404cf3f27f11c6a0dc16b5a7f9eb03a51b57f341d` | `fb1c4726f3d694b99b5918cf291b089851f691600de26fce20369d78164de3f3` |
| 小樱 sakura | sakura.jpg | `wide/sakura3/sakura3_04.jpg` | https://vignette.wikia.nocookie.net/p__/images/e/e9/Adult_Sakura.png/revision/latest?cb=20160311210123&path-prefix=protagonist（verified: wide/sakura3/index.json） | 1671×4092 | [472, 127, 735] | 0.6966× | `d785307ff8a1e78c3c6315cca609e1b5fb34d9b7ec56a17589299f91d31a3c25` | `0cf6ee94def36fe9d2ee68a409adc7f57444488a79fae532142719f546b8edd9` | `52a77eeaaa0e1f3f6d6d8beab357c14dd492819c9ba0c6bdbd958ccd27dc244a` |
| 纲手 tsunade | tsunade.jpg | `wide3/tsunade/tsunade_00.jpg` | **待补** — pending URL | 1481×1080 | [300, 0, 900] | 0.5689× | `77efa6e4881d7352c905726c58b20f8c91788077e4f67b40fce890efa02d7755` | `aba64cc0ec1451df65e2dff411fb234494ad85dd06cb772b43e4dac226792b90` | `85dede2d55d8cbef7c20f2a29b2da921fe58b88ccceeb4d4cbd3dc293afa190d` |
| 佩恩 pain | pain.jpg | `raw/pain_raw.jpg` | https://k.sinaimg.cn/n/sinakd10116/345/w1024h921/20200417/28e5-iskepxt0513536.jpg/w700d1q75cms.jpg（verified: 回抓 367638B JPEG 700×630，sha d4027f6740fb == raw/pain_raw.jpg） | 700×630 | [39, 0, 630] | 0.8127× | `c92207f6bdfcc8b0833ead180d5cf88cad929829d22425b7e5e20fb51fb609bc` | `8bba31ca7be2e11a7fb550a0278cca4c694954dc156f84d4803063f7a7531c4a` | `706039c04e041ba86d0d36ae6505ac26d79c5d8dc1a03fe4d3c81c31dead4171` |
| 雏田 hinata | hinata.jpg | `wide/hanata2/hanata2_02.jpg` | https://vignette.wikia.nocookie.net/boruto/images/d/d9/Hinata_Uzumaki_Screenshot.png/revision/latest?cb=20170728033349（verified: wide/hanata2/index.json） | 1040×870 | [205, 0, 640] | 0.8× | `6173fe520f5a99f4145081a73318b2f7cf5ca64abe5119abd8253f190d82f1c4` | `6173fe520f5a99f4145081a73318b2f7cf5ca64abe5119abd8253f190d82f1c4` | `f2835ca8b17001c7ccdbac290334c50e1b097dfeaaf0567f7b083b2c0932db0a` |

### 逐张说明

- **鸣人 `naruto.jpg`**（P1）：成年七代目鸣人（Boruto 官图，白披风/橙领），正面双眼、整头、居中；v3.1 按 hinata 复核上移 crop [0,20,1587]：发顶 3.7%、下巴 87.5%（hinata 实测 91；原记 84 为下颌线中段，已按下巴底修正）、头高 83.8%、眼线 51.1%、眼→下巴 36.4%、脸宽 43.5%、roll -1.2；P1（顶/下巴；源图 1587 宽已到上限，无法同时满足 top5-8+chin≤86，需更宽成年源）。 实测：脸宽 43.5% / 脸高 43.5%（遮额参考）/ 头高 83.8% / 发顶 3.7% / 眼线 51.1% / 眼→下巴 36.4% / 下巴 87.5%。
- **鹿丸 `shikamaru.jpg`**（P1）：成年鹿丸（绿马甲），正面整头、居中；v3.1 未改。发顶 5.5%、下巴 80.5%（含胡须约 83-87；hinata 实测 87.5 含须）、脸宽 43.5%。 实测：脸宽 43.5% / 脸高 40.5%（遮额参考）/ 头高 75.0% / 发顶 5.5% / 眼线 52.8% / 眼→下巴 27.8% / 下巴 80.5%。
- **水门 `minato.jpg`**（P0(FAIL)）：宽3/minato_00 重裁（[65,10,700]，绿背景、正面整头）。实测：发顶 0.5%（源图发尖贴顶被切，P0/已知妥协）、脸宽 43.9%、下巴 79.6%、眼线 43.3%、眼→下巴 36.3%、轴 46.7/50.3/52.6/53.9（Δ7.2pp，源图轻微偏转）、头中心 y 40.0。相对 v1（raw 103625：主发顶 8%/外尖 2.5、Δ3.8、脸 42）minato_00 脸更大更亮，但源图顶切且轴偏更大；按 lead“不要 raw”采用 minato_00，轴/顶记 P0。 实测：脸宽 43.9% / 脸高 41.6%（遮额参考）/ 头高 79.1% / 发顶 0.5% / 眼线 43.3% / 眼→下巴 36.3% / 下巴 79.6%。
- **佐助 `sasuke.jpg`**（P1）：成年佐助（白底、写轮眼+轮回眼；发顶源图已切；画风偏忍战期，sasuke 复核提示非 Boruto 造型）。v3.1 按 hinata 复核回退 wide6/sasuke/sasuke6_00 crop [391,0,1080]（sasuke_04 为大特写：chin 90.5/头高 90.5/e2c 44.5，已弃）：脸 47.3%、头高 82.5%、下巴 83.0%、眼线 45.8%、眼→下巴 37.2%、roll -1.8、Δ3.6；发顶 0.5%（源切，P1 已知妥协）。 实测：脸宽 47.3% / 脸高 55.0%（遮额参考）/ 头高 82.5% / 发顶 0.5% / 眼线 45.8% / 眼→下巴 37.2% / 下巴 83.0%。
- **卡卡西 `kakashi.jpg`**（P0(FAIL)）：官方动画截图 wide6/kakashi/kakashi_00 重裁（[310,0,810]）：正面、护额遮左眼+面罩（角色设定）、整头带肩。实测脸 48.4%、下巴 79.0%、眼线 45.3%、眼→下巴 33.7%、发顶 2.1%（源顶切，P1）、头发右侧尖偏长致头中心 62%（+12pp，硬项不过）；已弃 307805（发顶 0 平切）与 kakashi_18（眼线 66%/眼→下巴 20%）、kakashi_14（脸约 55%、下巴 87%）。 实测：脸宽 48.4% / 脸高 33.0%（遮额参考）/ 头高 76.9% / 发顶 2.1% / 眼线 45.3% / 眼→下巴 33.7% / 下巴 79.0%。
- **斑 `madara.jpg`**（P1）：活斑（红甲、写轮眼双眼），正面双眼、居中。v3 用 wide3/madara/madara_00 重裁 [385,0,530]：脸 39.0%、脸高 50.8%、头高 78.3%、下巴 80.8%、眼线 44.2%、眼→下巴 36.6%、roll 0；发顶 2.5%（源图上沿，P1 已知妥协）。来源为高精度同人插画/绘制风（非官方截帧），来源页/作者 URL 待补，无法排除 AI 绘制。 实测：脸宽 39.0% / 脸高 50.8%（遮额参考）/ 头高 78.3% / 发顶 2.5% / 眼线 44.2% / 眼→下巴 36.6% / 下巴 80.8%。
- **柱间 `hashirama.jpg`**（P1）：活柱间（红甲/护额），正面整头、居中；v3 crop [555,165,735] 放大：脸 37.6%、脸高 38.4%（参考）、头高 79.6%、发顶 4.8%、下巴 84.4%、眼线 52.6%、眼→下巴 31.8%、roll -1.8；脸宽 37.6% 仍偏窄（P1）。 实测：脸宽 37.6% / 脸高 38.4%（遮额参考）/ 头高 79.6% / 发顶 4.8% / 眼线 52.6% / 眼→下巴 31.8% / 下巴 84.4%。
- **扉间 `tobirama.jpg`**（P1）：二代目（白毛/护额/蓝甲），正面整头；v3 crop [14,4,210]（裁掉源顶 3px 蓝边；hinata 复核 y=0–1.5 仍有细蓝紫线，P1 残留）：脸 40.0%、脸高 45.0%、头高 75.2%、发顶 3.8%、下巴 79.0%、眼线 45.7%、眼→下巴 33.3%、roll 0；头中心 y 41.4。 实测：脸宽 40.0% / 脸高 45.0%（遮额参考）/ 头高 75.2% / 发顶 3.8% / 眼线 45.7% / 眼→下巴 33.3% / 下巴 79.0%。
- **带土 `obito.jpg`**（P1）：破面露脸带土（写轮眼+轮回眼），正面双眼、整头、居中；v3.1 未改（轻微提亮）；发顶 3.1%（源留白限制，P1）、下巴 x +2.8pp、头中心 y 43.0。 实测：脸宽 46.2% / 脸高 51.0%（遮额参考）/ 头高 79.9% / 发顶 3.1% / 眼线 52.2% / 眼→下巴 30.8% / 下巴 83.0%。
- **大蛇丸 `orochimaru.jpg`**（P0(FAIL)）：经典成年大蛇丸（长发/紫眼影/高领），正面双眼、明亮紫底；v3.1 换 wide3/orochimaru/orochimaru_01 + 提亮 1.18/1.06，crop [243,0,900]：脸 31.6%（P0，全组最窄）、头高 85.1%、下巴 85.6%、发顶 0.5%（源顶切）、眼线 45.5%、眼→下巴 40.0%。该源脸/头比 0.37，整头下最大只能到 ~32%（再放大就切下巴），无“整头+正脸双眼+脸≥36%”可用源。 实测：脸宽 31.6% / 脸高 63.6%（遮额参考）/ 头高 85.1% / 发顶 0.5% / 眼线 45.5% / 眼→下巴 40.0% / 下巴 85.6%。
- **自来也 `jiraiya.jpg`**（P1）：自来也（油字护额/白毛/红脸纹/红羽织），正面整头、居中；v3.1 换 wide3/jiraiya/jiraiya_01 crop [276,0,880]：脸 39.0%、脸高 37.4%（参考）、头高 82.9%、下巴 83.4%、眼线 52.3%、眼→下巴 31.1%、roll 0；发顶 0.5%（源图白发贴顶，P1 已知妥协）。 实测：脸宽 39.0% / 脸高 37.4%（遮额参考）/ 头高 82.9% / 发顶 0.5% / 眼线 52.3% / 眼→下巴 31.1% / 下巴 83.4%。
- **鼬 `itachi.jpg`**（P0(FAIL)）：宇智波鼬（晓袍/写轮眼），正面双眼、整头、蓝天背景；v3.1 未改；发顶 3.2%（源图限制，P1）、脸 34.0%（按像素复核；P0 窄）、头中心偏 -4.0pp。 实测：脸宽 34.0% / 脸高 44.0%（遮额参考）/ 头高 80.8% / 发顶 3.2% / 眼线 48.5% / 眼→下巴 35.5% / 下巴 84.0%。
- **小樱 `sakura.jpg`**（P1）：成年 Boruto 小樱（短发、额印、红上衣；Adult_Sakura 立绘，白底），正面双眼、整头；v3.1 按 hinata 复核改 crop [472,127,735]（原 [500,150,680] 实测 chin 88.5/顶 7.4）：发顶 10.0%、下巴 85.0%、头高 75.0%、脸宽 42.5%、脸高 56.0%、眼线 50.3%、眼→下巴 34.7%、roll 0 → P1（仅脸高 56 边界）。原 wide/sakura/sakura_03 经 sasuke 复核为 Part 1 少年小樱，已弃用。 实测：脸宽 42.5% / 脸高 56.0%（遮额参考）/ 头高 75.0% / 发顶 10.0% / 眼线 50.3% / 眼→下巴 34.7% / 下巴 85.0%。
- **纲手 `tsunade.jpg`**（P1）：纲手（绿羽织/蓝椅/蓝天），正面双眼、整头；v3.1 换 wide3/tsunade/tsunade_00 crop [300,0,900]：脸 40.0%、脸高 58.0%、头高 83.5%、下巴 84.0%、眼线 46.6%、眼→下巴 37.4%、roll 0；发顶 0.5%（源顶切，P1 已知妥协）；高额头使脸高 58%（边界）。 实测：脸宽 40.0% / 脸高 58.0%（遮额参考）/ 头高 83.5% / 发顶 0.5% / 眼线 46.6% / 眼→下巴 37.4% / 下巴 84.0%。
- **佩恩 `pain.jpg`**（P1）：天道佩恩（橙发/护额/轮回眼）；v3.1 按 hinata 复核改 raw/pain_raw.jpg crop [39,0,630]（原 [57,0,595] 实测 chin 88.3）：脸 46.4%、脸高 41.5%（参考）、头高 79.9%、下巴 81.2%、眼线 43.7%、眼→下巴 37.5%、roll 0、轴 48.0/49.4/50.3/49.4 → P1（发顶 1.3% 源图发尖贴顶被切，按已知妥协计 P1；头中心 y 41.2）。 实测：脸宽 46.4% / 脸高 41.5%（遮额参考）/ 头高 79.9% / 发顶 1.3% / 眼线 43.7% / 眼→下巴 37.5% / 下巴 81.2%。
- **雏田 `hinata.jpg`**（P1）：成年雏田（博人传紫卫衣，单人），正面双眼白眼、整头；v3.1 未改；发顶 4.5%、下巴 82.0%（hinata 实测 91 含颈领）、眼线 56.0%、脸 42.5%（按像素复核）、头中心 y 43.2。 实测：脸宽 42.5% / 脸高 35.0%（遮额参考）/ 头高 77.5% / 发顶 4.5% / 眼线 56.0% / 眼→下巴 26.0% / 下巴 82.0%。

### v3 vs v1 变更

- 变更（12）：naruto, minato, sasuke, kakashi, madara, hashirama, tobirama, orochimaru, jiraiya, sakura, tsunade, pain；未变（4）：shikamaru, obito, itachi, hinata。
- 全部 16 张 sha 均与 task-43 前不同；guy 未变。

> 版权归原作/制作方及权利人所有；仅本地个人插件静态头像使用。


### 最终用户验收（2026-12-19，停止迭代）
- 用户最终验收（2026-12-19）：本次停止迭代；仅 Minato 恢复四代目火影时期（白披风，archive/fire-v1-task43/minato.jpg，sha e46d8b963460…）；其余 15 张按用户确认保留；guy 未动。
- Minato：恢复 `archive/fire-v1-task43/minato.jpg`（白披风/四代目火影时期，MAL 103625，crop [0,0,225]，sha `e46d8b96…`），`minato/out/minato.jpg` 与 live 一致；v3.1 的 minato_00 版（dcedb64b…，源图顶切+轴偏）作废。
- 其余 15 张：保留 v3.1 live；guy 保持 `3138e067328d…`。
- 交付时自评记录（供参考、非最终验收结论）：PASS 0；P1 12；P0 4（minato/kakashi/orochimaru/itachi）；详见 `minato/v3.1-report.md`。
- 最终预览以 `avatar-rework-20261219/preview/final-17-avatars.jpg`、`panel-40px.png`、`minato-hokage-fix.jpg` 与 live 为准；`contact-sheet.jpg`、`before-after.jpg`、`metrics.md` 为 v3.1 过程记录（水门瓦片仍为旧青年版）。
- 水门为 v1 Hokage 版原样：**发顶贴源顶、鼻/脸略偏左、脸偏高**（hinata 2% 复核；卡卡西终验记为“仅轻 P1 / 无硬伤”）；用户明确选用 Hokage 白披风版，未再重裁。
