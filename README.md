# khalilzheng.cn

Khalil Zheng 的 IoT 与暖通智能化作品集。站点使用静态 HTML、CSS 和 JavaScript，无需打包。GitHub Pages 从 main 分支根目录发布，CNAME 指向 khalilzheng.cn。

## 页面与资源

- `index.html` 包含手动轮播、精选作品、职业经历和联系方式。封面进入案例，右下角箭头进入在线演示。
- `nuanshu/`、`demo/`、`pathfinder/` 是独立案例页。演示程序部署在各自的项目仓库。
- `site.css` 和 `site.js` 负责公共样式、轮播和可放大的图集。关闭 JavaScript 后，案例图仍可直接查看。
- `img/` 中的 building、mobile、nuanshu、operations、pathfinder 是 AI 生成的概念配图，带 -sm 的文件供小尺寸显示使用。ns-、iot- 和 pf- 开头的文件来自项目界面。
- `404.html` 为自定义错误页。历史图片保留原地址，便于已分享的链接继续使用。

## 本地检查

在仓库根目录运行 `python -m http.server 8000`，打开 http://localhost:8000/ 。站内链接从站点根目录解析。检查手机和桌面布局、轮播、案例跳转、图集放大与关闭，再决定是否合并到 main。
