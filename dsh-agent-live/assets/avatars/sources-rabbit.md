# 兔子主题头像来源 (sources-rabbit.md)

> **2026-12-19 主题换名（task-3）**：本文件下方「历史记录」中的 roleId 均为换名前的旧映射，仅作审计追溯；**当前** roleId ↔ 兔子品种 ↔ 文件 ↔ sha256 映射见下面「当前映射（2026-12-19 主题换名后）」。本次只按新 roleId 重新落盘（图片内容不变，sha256 不变），旧文件备份在 `dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/`。

- 生成时间：2026-12-19T15:12:00+08:00（含两轮 50% 中线审计重裁）
- 任务：task-30 兔子主题 17 个角色位（仅换显示名 + 头像；未改动现有头像、README、代码、sources.json）
- 输出：`assets/avatars/rabbit-<roleId>.jpg` × 17（512×512 JPEG q90）；预览 `D:\DSH workplace\HOME_1\rabbit-review.jpg`（6×3 圆形头像 + roleId + 中文品种 + 英文品种）。
- 图源：360 图片搜索接口 `https://image.so.com/j?q=<中文名> 高清&sn=0&pn=60`（备选源未启用）。每品种查看 10–15 张候选缩略图并目视核对品种特征，选 1 张后下载、裁切。部分原站（小红书/百度/惠农/京东等）有防盗链，实际下载使用 360 图片 CDN 缓存版本；来源页与原图 URL 为 360 搜索结果记录。
- 处理：正方形裁切（头/脸居中、保留双耳与颈部，不截耳），Lanczos 等比缩放到 512×512（无拉伸），轻微 UnsharpMask（radius=1.0, percent=55, threshold=3），JPEG q90（optimize，4:2:2 采样）。全部真实照片，未使用 AI 生成/重绘。
- 结果：**17/17 成功，0 失败**；每品种 1 张，均为 512×512 JPEG。
- 版权：图片版权归原作者/拍摄者及各权利人所有；仅按用户要求用于本地个人插件备选主题，未去除明显水印（已通过裁切避开可见文字/图库水印）。

## 当前映射（2026-12-19 主题换名后）

- 依据：`agent-live-rework-20261219/research/theme-names.md` §1/§5.3（lead 已批准）；`dsh-agent-live/index.js` 的 `THEMES.rabbit.names` 已同步更新。
- 仅换 roleId ↔ 图片的归属：把旧 roleId 文件的内容写到新 roleId 文件名下，图片本身不重编码、不重裁；17 个新文件的 sha256 与换名前旧文件一一相同（见下表），且 17 个 sha 互不重复。
- 共移动 14 张；`naruto`（垂耳兔）、`guy`（法系垂耳兔）、`pain`（巨型花明兔）保持原文件。火影与猫头鹰头像未改动。
- 备份 / staging（均相对工作区根目录）：`dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/rabbit-<旧 roleId>.jpg`（换名前 17 张原文件，sha 与 `agent-live-rework-20261219/baseline-theme-avatars.json` 一致）、`dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/staged/rabbit-<新 roleId>.jpg`（本轮新映射副本）。落盘采用「从 archive 读 → staging → 临时文件 + rename 覆盖」，未在原目录边读边写。
- 校验：`agent-live-rework-20261219/impl/mapping.test.mjs` 逐张校验新文件 sha256 = `baseline-theme-avatars.json` 中对应旧文件 sha256，并核对 state / 头像路由；`agent-live-rework-20261219/impl/avatar-swap-report.json` 记录完整映射与火影头像未变证据。

### rabbit 当前映射（按 roleId 行序）

| roleId | 推荐品种 | 新文件 | 旧 roleId | 旧文件 | 动作 | sha256（新文件 = 旧文件内容） |
| --- | --- | --- | --- | --- | --- | --- |
| naruto | 垂耳兔 | `rabbit-naruto.jpg` | naruto | `rabbit-naruto.jpg` | 保持 | `9b5a4c37761547921629915d16a570dce36073ae3a9017edbd533ae350b89adc` |
| shikamaru | 侏儒兔 | `rabbit-shikamaru.jpg` | minato | `rabbit-minato.jpg` | 移动 | `e9e8f9ec6c82a039eda6c8bc7ed21e3c70ecf73ee3ad9d40be895431f24d328e` |
| minato | 荷兰兔 | `rabbit-minato.jpg` | shikamaru | `rabbit-shikamaru.jpg` | 移动 | `55020b60ef77baa78f84bcfde1b62390c78e21946e953fd60f3e512e055d9bbe` |
| sasuke | 安哥拉兔 | `rabbit-sasuke.jpg` | kakashi | `rabbit-kakashi.jpg` | 移动 | `605a198df1402442270fdb933ecbc42dcf380eb94cb2e5f86e37cce71a7056e3` |
| kakashi | 狮子兔 | `rabbit-kakashi.jpg` | sasuke | `rabbit-sasuke.jpg` | 移动 | `76e38d29e74d48cb7652934470ca1836654c363764acb5dfd1420a1d2f3894e4` |
| madara | 迷你垂耳兔 | `rabbit-madara.jpg` | tsunade | `rabbit-tsunade.jpg` | 移动 | `dba97213828dff2ab5a743e58bf8aa715ede0ff237a686f5aa3531460552a416` |
| hashirama | 雷克斯兔 | `rabbit-hashirama.jpg` | jiraiya | `rabbit-jiraiya.jpg` | 移动 | `d63c8b61442971af24e2972db1f8e663281be823088b289d7f734d4c2e51b589` |
| tobirama | 海棠兔 | `rabbit-tobirama.jpg` | hinata | `rabbit-hinata.jpg` | 移动 | `9116cf164d053990ad8e5c5aa3a43452599ac5e20fff10653a115b68303ba95b` |
| obito | 喜马拉雅兔 | `rabbit-obito.jpg` | madara | `rabbit-madara.jpg` | 移动 | `57c5b7f618a9134291795736c3e8aec6390e734e6416f1c5ba10fff9198666cb` |
| orochimaru | 新西兰白兔 | `rabbit-orochimaru.jpg` | tobirama | `rabbit-tobirama.jpg` | 移动 | `045fb5509f86c3f4a9c2f50ba21416b0ecd30f5f701814e63ae682c6f59f45a3` |
| jiraiya | 加利福尼亚兔 | `rabbit-jiraiya.jpg` | hashirama | `rabbit-hashirama.jpg` | 移动 | `93003f3974e8c34b8478172030f5fc7b78fd46cd9a2a4fb87a93f451ecbdb23b` |
| itachi | 比利时兔 | `rabbit-itachi.jpg` | obito | `rabbit-obito.jpg` | 移动 | `ab5ad4c9cac081d6e6a04e3937fab87f77505f1b99fae34e31c1f02fd6ede94d` |
| sakura | 银狐兔 | `rabbit-sakura.jpg` | itachi | `rabbit-itachi.jpg` | 移动 | `25ae898ca8eef7a528c94d7c1c1b51530364aababd585fa9a0a4fb4428c4fe29` |
| tsunade | 英国斑点兔 | `rabbit-tsunade.jpg` | orochimaru | `rabbit-orochimaru.jpg` | 移动 | `46245155900b8747872c0bbc825bd454bd33799d9d3907651d20fcc60d270f6f` |
| guy | 法系垂耳兔 | `rabbit-guy.jpg` | guy | `rabbit-guy.jpg` | 保持 | `6b9c71f831d07726313085050170a983b13e0b3da8dfacf96b08c34ee43249d7` |
| pain | 巨型花明兔 | `rabbit-pain.jpg` | pain | `rabbit-pain.jpg` | 保持 | `09b18c9ebe1e67424c43ec6a4e5c191da45afa5647fa99c727baff306c42c1c6` |
| hinata | 波兰兔 | `rabbit-hinata.jpg` | sakura | `rabbit-sakura.jpg` | 移动 | `edba64b868d5e95335f8c04d2eed7bc0f7c5e238d6e27bba65badbb902270ead` |

### 交换记录与回滚（rabbit）

- 移动 14：`shikamaru←minato`、`minato←shikamaru`、`sasuke←kakashi`、`kakashi←sasuke`、`madara←tsunade`、`hashirama←jiraiya`、`tobirama←hinata`、`obito←madara`、`orochimaru←tobirama`、`jiraiya←hashirama`、`itachi←obito`、`sakura←itachi`、`tsunade←orochimaru`、`hinata←sakura`；保持 3：`naruto`、`guy`、`pain`。
- 回滚：① 将 `dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/rabbit-<roleId>.jpg`（17 张旧文件）复制回 `dsh-agent-live/assets/avatars/rabbit-<roleId>.jpg`；② 将 `dsh-agent-live/index.js` 的 `THEMES.rabbit.names` 恢复为下方历史记录中的旧映射（旧 roleId ↔ 旧中文品种）；③ 可删除 `dsh-agent-live/assets/avatars/archive/theme-reorder-20261219/staged/`。历史来源表与审计记录未改动，仍可按旧 roleId 对照。

### 历史记录说明

下方 `## 历史记录（换名前）：映射与来源`、`## 历史记录（换名前）：50% 十字中线审计与重裁记录` 及 task-34 重裁/换源记录均以**换名前旧 roleId** 记录（例：旧 `rabbit-minato.jpg` 是侏儒兔，换名后成为 `rabbit-shikamaru.jpg`；旧 `rabbit-shikamaru.jpg` 是荷兰兔，换名后成为 `rabbit-minato.jpg`；旧 `rabbit-obito.jpg` 是比利时兔，换名后成为 `rabbit-itachi.jpg`；旧 `rabbit-sakura.jpg` 是波兰兔，换名后成为 `rabbit-hinata.jpg`）。这些记录保留用于追溯来源、裁切与历史 sha256，不代表当前 roleId 映射。

## 历史记录（换名前）：50% 十字中线审计与重裁记录

按 lead 审计两轮处理：第一轮重裁 shikamaru / hashirama / obito / sakura 并调整 naruto / pain；第二轮按复核意见，将 naruto 与 pain 换为脸/眼居中的候选。其余 12 张未动。重裁/换图均保留垂耳或大耳轮廓，无拉伸。脸部中心以「可见眼睛与鼻尖中点」为参考，最终落点：

| 文件 | 原裁切框（首版） | 最终裁切框 | 最终眼/鼻位置（约） | 处理说明 |
| --- | --- | --- | --- | --- |
| rabbit-naruto.jpg | [110,70,730,690] | [0,0,1080,1080]（换原图） | 双眼中点 x≈0.50、鼻 x≈0.50；眼/鼻中点 y≈0.46 | 原英系垂耳兔原图为侧脸朝左，无法在保留双垂耳下把脸移到中线；改用正脸荷兰垂耳兔（白灰、双垂耳完整）原图 1080×1080，脸/眼 x≈0.50、双耳完整 |
| rabbit-shikamaru.jpg | [100,170,550,620] | [140,170,590,620] | 眼 x≈0.34、鼻 x≈0.62；口鼻中点 x≈0.48 | 裁切右移，使口鼻/脸部区域居中；双耳完整 |
| rabbit-hashirama.jpg | [200,0,600,400] | [0,0,400,400]（换原图） | 眼 x≈0.47、鼻 x≈0.29；头/耳居中 x≈0.50 | 原图头在极右、无法保留双耳居中；改用同品种更居中的加州兔照片（600×400）；眼接近中线、双耳完整 |
| rabbit-obito.jpg | [80,80,700,700] | [40,80,660,700] | 眼 x≈0.57、鼻 x≈0.40；口鼻中点 x≈0.48 | 整体右移，脸/眼居中；双耳完整；Veer 水印仍在裁切外 |
| rabbit-pain.jpg | [250,0,750,500] | [120,0,520,400]（换原图） | 眼 x≈0.44、鼻 x≈0.60；口鼻中点 (x≈0.515, y≈0.495) | 原候选脸在画面下方且左耳被切；改用「巨型花明兔 比利时巨兔是花明兔么」候选（640×450），脸/眼居中在 50% 附近，双大耳完整、无水印 |
| rabbit-sakura.jpg | [300,110,820,630] | [334,110,854,630] | 眼 x≈0.43、鼻 x≈0.56；口鼻中点 x≈0.50 | 稍向左居中；双耳完整 |

未改动：minato、sasuke、kakashi、madara、tobirama、orochimaru、jiraiya、itachi、tsunade、guy、hinata（共 11 张）；连同上面 6 张共 17 张。`rabbit-review.jpg` 已用最终成图重新生成。

## 历史记录（换名前）：映射与来源

| roleId | 中文品种 | 输出文件 | 搜索词 | 来源标题 | 站点 | 来源页 | 原图 URL | 实际下载尺寸 | 裁切框 [l,t,r,b] | sha256 (成图) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| naruto | 垂耳兔 | rabbit-naruto.jpg | 垂耳兔 高清 | 小包子奕星荷兰垂耳兔 | www.xiaohongshu.com | http://www.xiaohongshu.com/discovery/item/6278e8e500000000210356c6?source=question | http://safe-img.xhscdn.com/bw1/011dbd96-e0e7-4a1c-889c-afb29749c0e2?imageView2/2/w/1080/format/jpg | 1080x1080 | [0, 0, 1080, 1080] | `9b5a4c37761547921629915d16a570dce36073ae3a9017edbd533ae350b89adc` |
| shikamaru | 荷兰兔 | rabbit-shikamaru.jpg | 荷兰兔 高清 | 荷兰兔:呆萌又可爱,中型宠物兔中最娇小的一种 | baijiahao.baidu.com | https://baijiahao.baidu.com/s?id=1607021294021942789 | https://f11.baidu.com/it/u=3849753607,1391346805&fm=173&app=25&f=JPEG?w=640&h=975&s=DF123BC1866737157190D50C0300E0D1&access=215967316 | 640x975 | [140, 170, 590, 620] | `55020b60ef77baa78f84bcfde1b62390c78e21946e953fd60f3e512e055d9bbe` |
| minato | 侏儒兔 | rabbit-minato.jpg | 侏儒兔 高清 | 小红薯:star侏儒兔舍 - 高清图片,堆糖,美图壁纸兴趣社区 | www.duitang.com | http://www.duitang.com/blog/?id=1532416170 | https://c-ssl.dtstatic.com/uploads/blog/202407/29/3BSD6llPFz4P9Db.thumb.1000_0.jpg | 1000x1333 | [110, 230, 870, 990] | `e9e8f9ec6c82a039eda6c8bc7ed21e3c70ecf73ee3ad9d40be895431f24d328e` |
| sasuke | 狮子兔 | rabbit-sasuke.jpg | 狮子兔 高清 | 狮子头兔,你认识吗? | baijiahao.baidu.com | http://baijiahao.baidu.com/s?id=1662577424796344092&wfr=spider&for=pc | http://pics4.baidu.com/feed/ae51f3deb48f8c54beda891fbba442f3e0fe7f0c.jpeg?token=33662246243e9b2a36cb418b095783ea | 640x693 | [40, 60, 600, 620] | `76e38d29e74d48cb7652934470ca1836654c363764acb5dfd1420a1d2f3894e4` |
| kakashi | 安哥拉兔 | rabbit-kakashi.jpg | 安哥拉兔 高清 | 有着毛茸茸大耳朵的安哥拉兔,你真的不是毛绒玩具? | www.sohu.com | http://www.sohu.com/a/169699207_119192 | https://5b0988e595225.cdn.sohucs.com/images/20170905/af46fd0ddd7544a79c2442b6ede59a08.jpeg | 1080x1080 | [150, 60, 930, 840] | `605a198df1402442270fdb933ecbc42dcf380eb94cb2e5f86e37cce71a7056e3` |
| madara | 喜马拉雅兔 | rabbit-madara.jpg | 喜马拉雅兔 高清 | 原来你是喜马拉雅兔0909 | www.xiaohongshu.com | http://www.xiaohongshu.com/discovery/item/62615d0b0000000021038876 | http://safe-img.xhscdn.com/bw1/6762283b-5504-481d-99f7-1ecd1eb269e4?imageView2/2/w/1080/format/jpg | 1080x1080 | [162, 108, 918, 864] | `57c5b7f618a9134291795736c3e8aec6390e734e6416f1c5ba10fff9198666cb` |
| hashirama | 加利福尼亚兔 | rabbit-hashirama.jpg | 加利福尼亚兔 高清 | 如何训练加利福尼亚兔大小便?你做对了吗? | baijiahao.baidu.com | https://baijiahao.baidu.com/s?id=1617706264604327754 | https://t10.baidu.com/it/u=3708167598,3017167800&fm=173&app=49&f=JPEG?w=600&h=400&s=A704D94F9AD3AF8EAC09FDDB03008016 | 600x400 | [0, 0, 400, 400] | `8a087bfe6dad1fee049d7219b4222afd87bc63f30821916cfa8134788917ee30` |
| tobirama | 新西兰白兔 | rabbit-tobirama.jpg | 新西兰白兔 高清 | 佛兰芒巨兔加利福尼亚兔安哥拉兔新西兰红兔新西兰白兔-兔png图像png | www.pngsucai.com | http://www.pngsucai.com/png/13656.html | https://news-vod.voc.com.cn/9/2023/01/27/efb7afffc65c121ef3100d38acdb91d289ce237f1674780412.jpg?pid=2486051 | 1578x1183 | [300, 100, 1060, 860] | `f1aa31320402e980c0972f77ec8dc453b3c3a456219344be04459b035013b262` |
| obito | 比利时兔 | rabbit-obito.jpg | 比利时兔 高清 | 比利时兔 | chacha.so.com | https://chacha.so.com/qdetail/960285 | https://p0.ssl.qhimgs1.com/t015752a16600ae548e.jpg | 1200x960 | [40, 80, 660, 700] | `ab5ad4c9cac081d6e6a04e3937fab87f77505f1b99fae34e31c1f02fd6ede94d` |
| orochimaru | 英国斑点兔 | rabbit-orochimaru.jpg | 英国斑点兔 高清 | 英国斑点兔和家兔区别_英国斑点兔多少钱一对_英国斑点兔可以洗澡吗- | www.qizuang.com | http://www.qizuang.com/baike/14376.html?d=123 | http://staticqn.qizuang.com/img/20190723/5d3669ecb792a-s3.jpg | 600x600 | [150, 0, 600, 450] | `46245155900b8747872c0bbc825bd454bd33799d9d3907651d20fcc60d270f6f` |
| jiraiya | 雷克斯兔 | rabbit-jiraiya.jpg | 雷克斯兔 高清 | 獭兔獭兔 雷克斯兔,也称獭兔,享有" the king  | mbd.baidu.com | https://mbd.baidu.com/newspage/data/dtlandingwise?nid=dt_5002746712918125256&amp;sourceFrom=homepage | https://b0.bdstatic.com/5b05a578f25e0e8eb035cc9fee0931a5.jpg@h_1280 | 1014x1280 | [120, 100, 840, 820] | `d63c8b61442971af24e2972db1f8e663281be823088b289d7f734d4c2e51b589` |
| itachi | 银狐兔 | rabbit-itachi.jpg | 银狐兔 高清 | 经典的肉兔品种——银狐兔,有人认识它吗?-宠物网 | www.chongwunet.com | http://www.chongwunet.com/cwt/yht/zs/690 | https://f.chongwunet.com/chongwunet/202012/7c/b1832f79a91f61.jpg | 1024x726 | [110, 40, 630, 560] | `25ae898ca8eef7a528c94d7c1c1b51530364aababd585fa9a0a4fb4428c4fe29` |
| sakura | 波兰兔 | rabbit-sakura.jpg | 波兰兔 高清 | 波兰兔饲养指南:让你的小兔子健康成长 | mbd.baidu.com | http://mbd.baidu.com/newspage/data/dtlandingsuper?nid=dt_4672996449740189754 | https://gips0.baidu.com/it/u=798750998,1846649158&fm=3074&app=3074&f=JPEG?w=1103&h=800&type=normal&func=S | 1103x800 | [334, 110, 854, 630] | `edba64b868d5e95335f8c04d2eed7bc0f7c5e238d6e27bba65badbb902270ead` |
| tsunade | 迷你垂耳兔 | rabbit-tsunade.jpg | 迷你垂耳兔 高清 | 呆呆今年一岁啦,是迷你垂耳兔,雪白夹杂着… - 堆糖,美图壁纸兴趣社区 | www.duitang.com | https://www.duitang.com/blog/?id=378912101 | https://c-ssl.duitang.com/uploads/item/201506/09/20150609001921_xTzJZ.thumb.1000_0.jpeg | 1000x1498 | [220, 240, 920, 940] | `dba97213828dff2ab5a743e58bf8aa715ede0ff237a686f5aa3531460552a416` |
| guy | 法系垂耳兔 | rabbit-guy.jpg | 法系垂耳兔 高清 | 法国垂耳兔 | www.photophoto.cn | http://www.photophoto.cn/tupian/faguochuiertu-28885536.html | http://picnew10.photophoto.cn/20151030/faguochuiertu-28885536_1.jpg | 991x987 | [180, 100, 820, 740] | `be1938848964a204732dafa435b233a7cb713e7e99b1fb4facbff817af6c1d00` |
| pain | 巨型花明兔 | rabbit-pain.jpg | 巨型花明兔 高清 | 巨型花明兔 比利时巨兔是花明兔么 | www.rendaohang.com | https://www.rendaohang.com/KeJeJ0EdKbT8E3M7EdE3.html | http://p3-tt.byteimg.com/large/2c3900024c10928b1407 | 640x450 | [120, 0, 520, 400] | `09b18c9ebe1e67424c43ec6a4e5c191da45afa5647fa99c727baff306c42c1c6` |
| hinata | 海棠兔 | rabbit-hinata.jpg | 海棠兔 高清 | 宠物兔品种介绍-海棠兔(一) 海棠兔俗称荷达特兔 ,熊猫兔,原产于 | mbd.baidu.com | https://mbd.baidu.com/newspage/data/dtlandingwise?nid=dt_5462317550932828143&amp;sourceFrom=homepage | https://b0.bdstatic.com/239d05ea8b12c3a0c264382145aabebd.jpg@h_1280 | 1356x1280 | [200, 0, 1060, 860] | `024332bd643b0c08b38d9b54d4a085e717afaaa51dc103ec3ad548923a438160` |

## 品种与选图说明

- **naruto / 垂耳兔**：荷兰垂耳兔（Holland Lop）：白/灰花纹、圆脸、双垂耳完整、正脸；用荷兰垂耳兔代表「垂耳兔」，与迷你垂耳兔（白色小体型、耳较短）、法系垂耳兔（奶油色大厚耳宽脸）形成三类垂耳差异。原英系垂耳兔因侧脸无法居中，已换为这张正脸居中的荷兰垂耳兔。
- **shikamaru / 荷兰兔**：荷兰兔 / 道奇兔（Dutch）：经典黑白配色（白鼻梁、白围脖、黑耳黑颊），草地背景；双耳完整。
- **minato / 侏儒兔**：荷兰侏儒兔（Netherland Dwarf）：橘色短毛、圆脸、短直耳，近景特写。
- **sasuke / 狮子兔**：狮子兔（Lionhead）：橘色，鬃毛蓬松环绕头部与颈部，双耳露出；原图右下角“百家号/熊兔子看世界”水印已裁掉。
- **kakashi / 安哥拉兔**：安哥拉兔（Angora）：灰白长毛、耳部毛簇夸张，面部清晰，黄底棚拍。
- **madara / 喜马拉雅兔**：喜马拉雅兔（Himalayan）：白身 + 黑耳/黑鼻/黑脚（重点色）、红眼，蹲坐姿态。
- **hashirama / 加利福尼亚兔**：加利福尼亚兔（Californian）：白身 + 深色耳/鼻/脚（重点色）、红眼；红布背景卧姿。审计重裁时换成更居中的单兔原图（原 600×450 图头在极右、无法保留双耳居中；新图 600×400，眼接近中线、双耳完整，原图无水印）。
- **tobirama / 新西兰白兔**：新西兰白兔（New Zealand White）：全白、粉耳粉眼、大耳；瓷砖墙背景，裁切保留完整双耳。
- **obito / 比利时兔**：比利时兔 / 比利时野兔（Belgian Hare）：栗褐色、长耳长腿、野兔体型；白底棚拍。原图左下角“Veer 图库”水印已裁掉。
- **orochimaru / 英国斑点兔**：英国斑点兔（English Spot）：白底 + 黑耳/黑眼圈/黑鼻斑/体侧斑点，典型“蝴蝶鼻”；原图右下角图库水印已裁掉。
- **jiraiya / 雷克斯兔**：雷克斯兔（Rex，獭兔）：黑色丝绒感短毛、胡须卷曲特征，白底棚拍。
- **itachi / 银狐兔**：银狐兔（Silver Fox）：银灰/灰白毛色、耳大直立、白底棚拍。
- **sakura / 波兰兔**：波兰兔（Polish）：小型、白色、粉耳粉眼、短耳圆脸，草地野花背景。
- **tsunade / 迷你垂耳兔**：迷你垂耳兔（Mini Lop）：白色、小体型、垂耳贴面颊，室内生活照；与荷兰/法系垂耳在体型与耳长上区分。
- **guy / 法系垂耳兔**：法系垂耳兔（French Lop）：奶油色、大而厚实的垂耳、宽脸，白底棚拍；原图底部水印已裁掉。
- **pain / 巨型花明兔**：巨型花明兔（Flemish Giant）：橙黄色、竖立大耳、脸居中；白墙室内、垫布背景（来源标题“巨型花明兔 比利时巨兔是花明兔么”）。第二轮审计换用该居中候选；此前灰兔候选带“摄图网”水印、上一版浅黄褐候选脸偏下，均已弃用。
- **hinata / 海棠兔**：海棠兔（Blanc de Hotot）：白身 + 标志性黑色眼圈“眼线”、黑耳；裁切上移以保留完整耳尖。

## 校验记录

- 17 张输出均经 PIL 校验为 512×512 JPEG，文件名与 roleId 一一对应；无拉伸；每张成图 sha256 见上表（重裁/换图的 6 张 sha256 已更新）。
- 目视检查 `rabbit-review.jpg` 与逐张 512 成图：头/脸居中在 50% 附近、双耳完整（或按品种自然下垂）、无明显文字/水印。
- 第二轮复核：naruto 双眼/鼻 x≈0.50、y≈0.46（双垂耳完整）；pain 眼 0.44/鼻 0.60、口鼻中点 (0.515, 0.495)（双大耳完整）。其余 15 张经审计后未再改动。
- 已剔除带明显水印候选：pain 首版候选带“摄图网”水印；obito/naruto/orochimaru/sasuke/guy 的水印均通过裁切避开。
- 原图与成图的 sha256 均已记录；原始下载文件保留在临时目录 `%TEMP%\rabbit\full\`（非交付物）。
- 品种核对：重点对照了垂耳三类（荷兰/迷你/法系）、重点色三类（喜马拉雅/加利福尼亚/新西兰白）、荷兰兔与英国斑点兔的斑纹差异、侏儒兔与波兰兔的小型短耳特征、狮子兔鬃毛、安哥拉长毛、雷克斯短绒、银狐银灰毛、比利时野兔体型。

## 失败清单

无。17 个品种全部成功（每品种 1 张）；两轮审计重裁/换图全部落地。

## 备注

- 所有 `rabbit-*.jpg` 为新增文件；task-30 当时未改动现有 17 个角色头像、README、代码或 `sources.json`（task-34 复验时仅重裁本主题 4 张）；预览图单独放在 `D:\DSH workplace\HOME_1\rabbit-review.jpg`。
- 审计换图说明：naruto 由英系垂耳兔换为正脸荷兰垂耳兔；pain 由“巨型花明兔价格”浅黄褐候选换为“巨型花明兔 比利时巨兔是花明兔么”候选；hashirama 换为更居中的加州兔候选；新来源页/原图 URL 已在上表更新。
- 如需回退/移除兔子主题：删除 `assets/avatars/rabbit-*.jpg`、`sources-rabbit.md` 与根目录 `rabbit-review.jpg` 即可。


## task-34 终验后的再次重裁（2026-12-19T15:28+08:00）

- 卡卡西终验（task-34）指出 4 张兔子脸/眼偏低或偏侧：加利福尼亚兔、新西兰白兔、法系垂耳兔、海棠兔；已重裁为头部近景（保留可见耳部），重出 `rabbit-center-audit.jpg`/`rabbit-review.jpg`。
- 重裁前归档 `archive/rabbit-<roleId>-pre-task34.jpg`。

| roleId | 品种 | 文件 | 本次裁切（基于上一版 512） | 成图 sha256 |
|---|---|---|---|---|
| hashirama | 加利福尼亚兔 | rabbit-hashirama.jpg | (30,115,400,485) | 93003f3974e8c34b8478172030f5fc7b78fd46cd9a2a4fb87a93f451ecbdb23b |
| tobirama | 新西兰白兔 | rabbit-tobirama.jpg | (30,105,400,475) | 045fb5509f86c3f4a9c2f50ba21416b0ecd30f5f701814e63ae682c6f59f45a3 |
| guy | 法系垂耳兔 | rabbit-guy.jpg | (65,10,425,370) | 11f540a5e181e14b200293e236f7a27860ab3916e13662767c28929cd959a6e0 |
| hinata | 海棠兔 | rabbit-hinata.jpg | (10,120,370,480) | 265f1d8b15c03c99dff1d9c46f6f4e536c7af2e3665f6d1d725bc4b6e1e72219 |

- 复验后 17 张白十字落在脸/眼或口鼻附近（`rabbit-center-audit.jpg`，task-34 最终版）；部分长耳品种为脸部居中而裁去耳尖，品种特征仍可辨。


## task-34 补充：海棠兔换源重裁（2026-12-19T15:29+08:00）

- 红队/终验指出 `rabbit-hinata.jpg` 上一轮裁切只剩白毛/耳根、眼圈落在右下边缘；已换用正脸海棠兔源图（白身+黑眼圈+黑耳，1080x1050），裁 (100,40,820,760) 居中，重出 `rabbit-center-audit.jpg`/`rabbit-review.jpg`。
- 来源：百度图库 `https://gips0.baidu.com/it/u=3086751059,4132176630&fm=3074&app=3074&f=JPEG`，标题「海棠兔:萌宠新宠,等你来养!」（360 图搜「海棠兔 头像 正面」）；旧版归档 `archive/rabbit-hinata-pre-task34.jpg`（上一轮）与 `archive/rabbit-hinata-pre-task34b.jpg`（本轮换源前）。

| roleId | 品种 | 文件 | 处理 | 成图 sha256 |
|---|---|---|---|---|
| hinata | 海棠兔 | rabbit-hinata.jpg | 换正脸源，裁 (100,40,820,760) 居中 | 9116cf164d053990ad8e5c5aa3a43452599ac5e20fff10653a115b68303ba95b |


## 终验补丁：法系垂耳兔保留双眼重裁（2026-12-19T15:29+08:00）

- 卡卡西终验指出 `rabbit-guy.jpg` 上一轮裁 (65,10,425,370) 把右眼裁掉；已从 `archive/rabbit-guy-pre-task34.jpg` 重裁 `(230,50,512,332)`，保留双眼/整脸与垂耳、脸中心约 (55%,55%)；重出 `rabbit-center-audit.jpg`/`rabbit-review.jpg`。

| roleId | 品种 | 文件 | 处理 | 成图 sha256 |
|---|---|---|---|---|
| guy | 法系垂耳兔 | rabbit-guy.jpg | 从 pre-task34 重裁 (230,50,512,332)，保留双眼/整脸 | 6b9c71f831d07726313085050170a983b13e0b3da8dfacf96b08c34ee43249d7 |
