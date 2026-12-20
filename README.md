# khalilzheng.cn

Khalil Zheng 的 IoT 与暖通智能化作品集。站点使用静态 HTML、CSS 和 JavaScript，无需打包。GitHub Pages 从 main 分支根目录发布，CNAME 指向 khalilzheng.cn。

## 页面与资源

- `index.html` 包含手动轮播、精选作品、应用场景、项目交付、项目手记、职业经历和联系方式。封面进入案例，右下角箭头进入在线演示。
- `nuanshu/`、`demo/`、`pathfinder/` 是独立案例页。#decision 指向项目手记。#screens 指向图集，也可用图片的 id 打开指定界面。演示程序部署在各自的项目仓库。
- `site.css` 和 `site.js` 负责公共样式、轮播、场景切换、样表下载和可放大的图集。关闭 JavaScript 后，仍可查看场景、表格和全部截图。
- `img/` 中的 building、mobile、nuanshu、operations、pathfinder、delivery、heating、network、city-grid 是 AI 生成的概念配图，带 -sm 的文件供小尺寸显示使用。ns-、iot- 和 pf- 开头的文件来自项目界面。
- 首页的循环泵交付记录为虚构示例。CSV 从样表内容在浏览器中生成，无需上传数据。项目规模和算法统计来自各自的模拟场景。
- `404.html` 为自定义错误页。历史图片保留原地址，便于已分享的链接继续使用。

## 暖枢同步

暖枢案例对应 [暖枢仓库 894c99a](https://github.com/khalilyong221/nuanshu-hvac-platform/tree/894c99ab0eade3368175a52f1ffc7a483943d40c)。ns-living 系列取自该仓库的客厅示意图。九个界面截自线上演示。设备、项目数量和健康评分均为演示数据。带编号的旧图片保留原地址。

## 本地检查

在仓库根目录运行 `python -m http.server 8000`，打开 http://localhost:8000/ 。站内链接从站点根目录解析。检查手机和桌面布局、轮播、场景切换、交付样表下载、手记与案例跳转、图集放大与关闭，再决定是否合并到 main。
