# 旅行家 Traveler

> 一个本地优先的旅行记录应用：用时间轴记录足迹、行程与手账，用地图点亮去过的国家和地区，并支持网页端与 Android WebView 双端使用。

- GitHub 地址：https://github.com/guoshuhao236-rgb/travel-app
- 开发作者：guoshuhao236-rgb
- 课程：Java 程序设计期末项目
- 文档语言：中文

---

## 1. 选题理由

旅行记录类应用通常需要长期保存数据，并且会在网络不稳定或离线场景下继续使用。本项目选择“旅行足迹与行程管理”作为题目，目标是做一个不依赖后端也能记录、联网后可以同步的的个人旅行工具。

项目要解决的问题：

1. 旅行足迹分散在相册、备忘录和地图收藏中，难以形成一条完整路线。
2. 行程、日程、手账和照片之间缺少统一的数据入口。
3. 移动端和网页端需要共享同一套业务逻辑，但本地存储能力不同。
4. 多设备使用时需要增量同步，而不是每次全量覆盖。

项目最终实现了登录鉴权、足迹/行程/手账管理、地图展示、照片相册、本地优先存储和服务端增量同步。

---

## 2. 主要功能

### 2.1 账号与用户

- 注册、登录、JWT 鉴权。
- `7 天免登录` 使用 localStorage，否则使用 sessionStorage。
- 修改密码、头像、深色模式。
- 退出登录。

### 2.2 旅行记录

- 首页时间轴展示足迹概览。
- 足迹补录、详情查看、删除。
- 行程管理：已到访 / 计划两个页签，支持筛选弹窗（日期范围、城市关键词）。
- 行程详情、日程管理、行程相册。
- 手账列表与编辑器，支持置顶、删除。
- 游记编辑器。

### 2.3 地图能力

- Leaflet 地图与腾讯地图瓦片。
- 地图点选坐标、地理编码。
- 世界地图点亮国家或中国省份。
- 路线地图展示。
- GCJ-02 与 WGS-84 坐标转换。

### 2.4 本地优先与同步

- 网页端使用 IndexedDB，Android 原生侧使用 Capacitor SQLite。
- 统一 repository 层屏蔽存储差异。
- 服务端提供 `/sync/push`、`/sync/changes`。
- 使用 `change_seq` 做增量游标，`deleted` 墓碑处理删除同步。
- 图片/手账附件通过 `/sync/assets/*` 上传、下载，支持 ETag 304。

---

## 3. 技术栈

| 层次 | 技术 |
| --- | --- |
| 前端 | React 18、Vite 5、Tailwind CSS 4、React Router 6 |
| 地图 | Leaflet、leaflet.markercluster、腾讯地图瓦片、Photon 地理编码 |
| 移动端 | Capacitor 6、Android WebView、Capacitor SQLite / Filesystem / Share |
| 后端 | Java 17、Spring Boot 3.3.4、Spring Security、MyBatis-Plus |
| 数据库 | MySQL 8、Flyway migration |
| 鉴权 | JJWT 0.12.6、HS256 |
| 本地存储 | IndexedDB（浏览器）、SQLite（Android） |
| 构建 | npm、Maven |

---

## 4. 项目结构

```text
travel-app/
├── README.md                 # 项目说明
├── docs/
│   └── 报告.md               # 期末项目报告
├── backend/                  # Spring Boot 后端
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/travel/
│       │   ├── controller/   # Auth / Sync / Asset API
│       │   ├── service/      # 业务逻辑
│       │   ├── security/     # JWT 与安全配置
│       │   ├── mapper/       # MyBatis-Plus Mapper
│       │   ├── dto/          # 请求/响应对象
│       │   └── sync/         # 同步实体类型
│       └── resources/
│           ├── application.yml
│           └── db/migration/ # Flyway 建表脚本
└── web/                      # React 前端 + Capacitor 移动端
    ├── package.json
    ├── capacitor.config.json
    ├── .env.example
    └── src/
        ├── pages/            # 页面组件
        ├── components/       # 通用组件
        ├── data/             # repository / IndexedDB / SQLite / 本地 GeoJSON
        ├── map/              # 瓦片、坐标转换、地理编码
        ├── auth/             # token 与用户资料
        └── api/              # 请求封装
```

> 说明：`web/android/` 和 `web/.env.local` 当前被 `.gitignore` 忽略。Android 工程可由 `npm run build:mobile` 生成；`.env.local` 不得提交。

---

## 5. 运行方法

### 5.1 后端

环境要求：

- JDK 17
- Maven
- MySQL 8

配置环境变量或在 `backend/src/main/resources/application.yml` 中修改默认值：

```text
DB_URL=jdbc:mysql://127.0.0.1:3306/travel_app
DB_USER=root
DB_PASS=root
JWT_SECRET=自定义至少 32 字节密钥
ASSETS_DIR=data/assets
```

启动：

```bash
cd backend
mvn spring-boot:run
```

Flyway 会自动创建/迁移 `user`、`visits`、`trips`、`trip_items`、`journals`、`assets`、`sync_applied`、`sync_counter` 等表。

### 5.2 网页端

```bash
cd web
npm install
npm run dev
```

打开 `http://localhost:5173`。网页端请求走同源代理，登录和同步接口需要后端在 `http://localhost:8080` 运行。

如需复制环境变量模板，Windows PowerShell 使用 `copy .env.example .env.local`，Git Bash / macOS / Linux 使用 `cp .env.example .env.local`；网页端开发本身不依赖该文件，Android 配置见 5.3 节。

生产构建：

```bash
npm run build
```

### 5.3 移动端

```bash
cd web
npm run build:mobile
npm run cap:open
```

Android WebView 中后端地址不能写 `localhost`，需要在 `web/.env.local` 中配置电脑局域网地址，例如：

```text
VITE_API_BASE=http://192.168.x.x:8080
```

---

## 6. 测试结果

已完成的验证：

- `npm run build` 构建通过。
- 注册、登录、未登录 401、JWT 鉴权验证通过。
- `/sync/push`、`/sync/changes`、幂等、删除墓碑验证通过。
- `/sync/assets/*` 上传、下载、ETag 304、401 验证通过。
- 网页端与桌面端登录/注册后跳转 `/map`。
- 足迹删除 ID 类型不一致问题已修复。
- 行程相册重复写入问题已修复。
- 删除足迹详情页加载卡住问题已修复。
- 首页自动创建空行程问题已修复。
- 记录页、行程页页签吸顶与鼠标拖拽滚动已验证。
- 筛选弹窗在桌面与移动视口均已验证。

> 构建时会出现 chunk 大于 500 kB 的 Vite 提示，这是现有警告，不影响构建成功。

---

## 7. 第三方代码与数据来源

本项目应用层代码由作者编写。以下为依赖、数据和服务来源：

| 名称 | 用途 | 来源 |
| --- | --- | --- |
| React / React Router | 前端 UI 与路由 | https://react.dev/ |
| Vite | 前端构建 | https://vite.dev/ |
| Tailwind CSS | 样式工具 | https://tailwindcss.com/ |
| Leaflet | 地图渲染 | https://leafletjs.com/ |
| leaflet.markercluster | 点位聚合 | https://github.com/Leaflet/Leaflet.markercluster |
| Capacitor | Android WebView 容器 | https://capacitorjs.com/ |
| html2canvas | 手账/图片导出 | https://html2canvas.hertzen.com/ |
| Spring Boot | 后端框架 | https://spring.io/projects/spring-boot |
| MyBatis-Plus | MySQL 访问 | https://baomidou.com/ |
| MySQL Connector/J | MySQL 驱动 | https://dev.mysql.com/downloads/connector/j/ |
| Flyway | 数据库迁移 | https://flywaydb.org/ |
| JJWT | JWT 生成与校验 | https://github.com/jwtk/jjwt |
| 腾讯地图瓦片 | 国内地图底图 | `https://rt{s}.map.gtimg.com/tile`，代码内标注 `© 腾讯地图` |
| Photon | 免 Key 地理编码 | https://photon.komoot.io/ ，数据来自 OpenStreetMap |
| 中国省份 GeoJSON | 省份点亮 | 阿里 DataV.GeoAtlas |
| 世界国家 GeoJSON | 国家点亮 | 项目内置数据文件 `web/src/data/geo/world-countries.json`，随源码提交 |

本人对第三方内容的主要修改：

- 为腾讯瓦片编写 TMS 坐标翻转层。
- 编写 GCJ-02 与 WGS-84 坐标转换逻辑。
- 将 GeoJSON 与足迹坐标匹配，输出点亮国家/省份集合。
- 基于 Leaflet 实现点选、聚合、路线和世界地图页面。
- 基于 Spring Boot + MyBatis-Plus 实现同步、鉴权与素材接口。

> 地图瓦片署名由代码内的 `© 腾讯地图` 标注；地理编码、GeoJSON 与边界数据的来源见本节表格及第 7 节参考文献。

---

## 8. 开发记录

开发过程按功能拆分为多次 commit，GitHub 提交历史可查看完整记录。

| Commit | 说明 |
| --- | --- |
| `1a03475` | 地图页添加底部导航栏并调整布局 |
| `e2578ef` | chore: 更新项目忽略规则 |
| `a203825` | feat(backend): 添加修改密码接口 |
| `9d2301d` | feat(profile): 添加个人资料编辑与主题切换 |
| `b62b31f` | feat(data): 完善本地优先存储与数据修复 |
| `5df1dec` | feat(web): 重构应用壳、登录注册与主题样式 |
| `9f29e2a` | feat(map): 添加世界地图、足迹时间轴与地图交互 |
| `ba25f73` | feat(trips): 添加行程筛选、吸顶页签与拖拽滚动 |
| `5ef60c2` | docs: 添加 README、项目报告与登录页设计稿 |

更详细的设计与讨论见 [`docs/报告.md`](docs/报告.md)。
