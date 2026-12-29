# khalilzheng.cn

Khalil Zheng 的 IoT 与暖通智能化作品集。站点使用静态 HTML、CSS 和 JavaScript，无需打包。GitHub Pages 从 main 分支根目录发布，CNAME 指向 khalilzheng.cn。

## 页面与资源

- `index.html` 包含手动轮播、精选作品、应用场景、项目交付、项目手记、职业经历和联系方式。点击封面进入案例，右下角链接进入在线演示。安伴可选择父母端或子女端，澜渔智控可选择管理端或养殖户端。
- `nuanshu/`、`anban/`、`aquafarm/`、`demo/`、`pathfinder/` 是独立案例页。#decision 指向项目手记。#screens 指向图集，也可用图片的 id 打开指定界面。演示程序部署在各自的项目仓库。
- `site.css` 和 `site.js` 负责公共样式、轮播、场景切换、样表下载和可放大的图集。关闭 JavaScript 后，仍可查看场景、表格和全部截图。
- `img/` 中的 building、mobile、nuanshu、operations、pathfinder、delivery、heating、network、city-grid 是 AI 生成的概念配图，带 -sm 的文件供小尺寸显示使用。ns-、iot- 和 pf- 开头的文件来自项目界面。
- 首页的循环泵交付记录为虚构示例。CSV 从样表内容在浏览器中生成，无需上传数据。项目规模和算法统计来自各自的模拟场景。
- `404.html` 为自定义错误页。历史图片保留原地址，便于已分享的链接继续使用。

## 暖枢同步

暖枢案例对应 [暖枢仓库 894c99a](https://github.com/khalilyong221/nuanshu-hvac-platform/tree/894c99ab0eade3368175a52f1ffc7a483943d40c)。ns-living 系列取自该仓库的客厅示意图。九个界面截自线上演示。设备、项目数量和健康评分均为演示数据。带编号的旧图片保留原地址。

## 本地检查

在仓库根目录运行 `python -m http.server 8000`，打开 http://localhost:8000/ 。站内链接从站点根目录解析。检查手机和桌面布局、轮播、场景切换、交付样表下载、手记与案例跳转、图集放大与关闭，再决定是否合并到 main。

## 安伴 · 家庭照护

[案例与设计参考](https://khalilzheng.cn/anban/#decision) · [双端联动](https://khalilzheng.cn/anban-care/) · [父母端](https://khalilzheng.cn/anban-care/?view=parent) · [子女端](https://khalilzheng.cn/anban-care/?view=child)

演示程序由 [anban-care](https://github.com/khalilyong221/anban-care) 独立发布。网站保留案例、截图和设计手记。可以在同一浏览器打开两个标签页，也可在两台手机上[扫码配对](https://github.com/khalilyong221/anban-care#两台手机扫码配对)。请只使用虚构的数据。

子女出示二维码，父母扫码同意。两人核对四位数字后，由子女确认。快捷配对默认长期绑定，双方都可以选择仅本次配对。同一 Wi-Fi 下的本地互扫默认仅当次有效。

绑定后，请在两台手机上各自使用原浏览器并保留站点数据。刷新、解锁回到页面或重新打开后，两端在线就会自动尝试重连。锁屏期间无法保证实时同步。需要换设备时，可先在连接管理中解除绑定。

- **日常联系**　子女点「问平安」，父母点「我很好」，子女再点「回个收到」。父母端显示实际回应时间。还可以试试大字模式、日程邀请和模拟通话。
- **家人求助**　在父母端发起紧急求助，在子女端接手，核对父母端的反馈。确认安全后再结束。另可演练卫浴雷达提示疑似跌倒和手环异常。
- **分享设置**　在父母端分别调整客厅画面、位置、健康数据的分享权限。切换外出和到家场景，检查子女端显示的内容。
- **演示范围**　`img/anban-home.webp` 是 AI 生成的情境配图，`anban-duo.webp`、`anban-sos.webp` 和 `anban-out.webp` 为原型截图。设备、通话、位置和健康数据均为模拟，无法用于医疗判断或紧急救援。

## 澜渔智控

管理端、养殖户端及运行资源由 [aquafarm-platform](https://github.com/khalilyong221/aquafarm-platform) 独立发布。此仓库保留案例、截图和旧地址兼容页。旧地址 `/aquafarm/app/`、`/aquafarm/farmer/` 会携带原查询参数与片段跳转，兼容演练、页内导航和配对邀请。

- [案例页](https://khalilzheng.cn/aquafarm/) 展示独立设计的模拟养殖场景。[管理端](https://khalilzheng.cn/aquafarm-platform/app/) 和 [养殖户端](https://khalilzheng.cn/aquafarm-platform/farmer/) 均可单独打开。所有设备和水质均为模拟，未连接真实控制器或生产系统。
- **同一浏览器**打开两个常规演示标签页即可自动同步。可在养殖户端登记一笔投喂，在管理端「生产台账」选择同一塘口，核对登记人、来源和用料。
- **跨设备**请连接同一局域网。管理端在「手机联动」中选择「跨设备配对」生成邀请，手机打开养殖户端点「配对」，扫码或粘贴邀请链接。手机生成回传码后，由管理端扫码或粘贴并确认。配对时请保持两端页面打开，只和信任的设备交换配对信息。浏览器无法使用摄像头时可改用文本配对。网络隔离可能导致直连失败。
- [低氧演练](https://khalilzheng.cn/aquafarm-platform/app/?demo=oxygen) 预选 B02 虾塘。[故障演练](https://khalilzheng.cn/aquafarm-platform/app/?demo=fault) 模拟增氧机启动失败。两种独立演练刷新即重来，不改写常规演示存档。
- 常规演示数据保存在浏览器本地。跨设备配对后，养殖户端登记的记录由管理端保存。定时执行依赖打开的页面。请勿填写实际生产数据。运行反馈和水质改善需分别确认，投饵机运行时间不自动折算为饲料重量。
- 图集 aqua-1 至 aqua-4 来自本项目模拟界面。aqua-aerator、aqua-ponds 和鱼虾图鉴为 AI 生成的示意素材。行业参考见案例页，演示参数和处理时间并非真实生产建议。
