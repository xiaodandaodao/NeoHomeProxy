# NeoHomeProxy

OpenWrt 上的透明代理管理界面，内核为 [hiddify-core](https://github.com/hiddify/hiddify-core)，
在 [XiaoHaiSly/luci-app-homeproxy](https://github.com/XiaoHaiSly/luci-app-homeproxy) 基础上增加**可复用的节点组**。

## 特性

- **节点组**：把常用节点定义成具名组（URLTest / 故障转移 / 负载均衡），分流规则按组引用，成员只需维护一份
- **Dashboard 管理节点组**：内置 Dashboard 的「分组」页面底部新增「自定义节点组」卡片，不用打开 LuCI 就能新建 / 编辑 / 删除节点组
- **分流规则**：内置 YouTube、TikTok、Telegram、X、Google、Cloudflare、GitHub、AI 服务等预设，可自定义、拖动排序、单条启停
- **DNS**：多个服务器组成一组，支持并行 / 顺序 / 最快 / 稳定四种策略
- **出站**：URLTest、故障转移、负载均衡、指定节点、Tailscale
- **传输**：XHTTP、anytls、VLESS encryption 等
- **TUN 透明代理**，内置 Dashboard

## 安装

从 [Releases](https://github.com/xiaodandaodao/NeoHomeProxy/releases) 下载对应架构的 `hiddify-core`、`luci-app-homeproxy` 与中文语言包：

```sh
opkg install hiddify-core_*.ipk luci-app-homeproxy_*.ipk luci-i18n-homeproxy-zh-cn_*.ipk
rm -f /tmp/luci-indexcache*; rm -rf /tmp/luci-modulecache/; killall -HUP rpcd
```

apk 系统把 `opkg install` 换成 `apk add --allow-untrusted`。

界面是英文时，在「系统 → 系统 → 语言和界面」选中文，或 `uci set luci.main.lang='zh_cn'; uci commit luci`。

## 节点组

1. 客户端设置 → **节点组** → 添加：填组名、选策略、勾选成员
2. 分流规则 → 出口选 `节点组: <组名>`
3. 组内节点失效会自动剔除；组为空时，引用它的规则回到主节点

每个被引用的组生成一个共享出站 `group-<组名>-out`。在 Dashboard 里改会自动更新引用它的规则；在 LuCI 里改名后需手动到分流规则里重新选择。

### 在 Dashboard 里管理节点组

内置 Dashboard（客户端设置 → 打开面板，默认 9096 端口）的「分组 / Groups」页面底部会多出一张「自定义节点组」卡片：

- 列表展示每个节点组的组名、策略、启用状态、节点数和被引用的规则数（鼠标悬停可看规则名）
- 「新建 / 编辑」可设置组名、启用、策略（URLTest / Fallback / Balancer）及其参数，并勾选成员节点
- 「删除」后引用它的规则会在运行时回退到主节点
- 保存后由 `/etc/init.d/homeproxy reload` 让新配置生效（Dashboard 的连接流会自动重连，等几秒或点重试即可）

实现方式：Dashboard 仍是上游 sing-box-dashboard 的预构建包，只是额外加载一个不参与构建的
`/etc/homeproxy/dashboard/hp-node-groups.js`（由仓库里的 `update-homeproxy-dashboard.sh` 在每次同步
Dashboard 时自动保留并重新注入 `index.html`），通过 uhttpd 的 CGI `/cgi-bin/homeproxy-groups`
（`luci-app-homeproxy/root/www/cgi-bin/homeproxy-groups`，ucode 脚本）读写与 LuCI 相同的 UCI
`homeproxy.group` 配置。配置了 Dashboard 密钥（`homeproxy.config.dashboard_secret`）时，插件会把面板
中保存的 Secret 通过 `Authorization: Bearer` 头带给 CGI 校验；CGI 需要 uhttpd 的 `/cgi-bin` 前缀（ImmortalWrt 默认已开）。

## 分流数据

包内自带分流数据，启动时不依赖 GitHub / CDN 在线拉取：

- **国内 IP 数据**：`resources/china_ip4.txt`、`china_ip6.txt`。由
  [1715173329/IPCIDR-CHINA](https://github.com/1715173329/IPCIDR-CHINA) 与
  [gaoyifan/china-operator-ip](https://github.com/gaoyifan/china-operator-ip)
  两份大陆路由数据取并集后最小化聚合（仅大陆，不含港澳台）。
- **国内/海外规则集**：`resources/*.srs`，取自
  [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat) `sing` 分支，
  包括 `geoip_cn`、`geosite_cn`、`geosite_noncn`（海外域名）以及应用分流用到的
  `youtube` / `tiktok` / `telegram` / `twitter` / `google` / `cloudflare` / `github` / `ai_noncn`。
  `generate_client.uc` 优先使用本地文件（`type: local`），文件缺失时才回退到在线 URL。
- **自动更新**：`.github/workflows/update-assets.yml` 每周日同步上述数据并提交，
  版本记录在 `china_ip4.ver`、`china_ip6.ver`（首行展示版本，后两行记录两个来源的提交）与 `geodata.ver`。

## 说明

相对上游的差异集中在节点组与内置分流数据，其余功能与界面保持一致。内核随本仓库一并发布，无需另装 sing-box。

以 GPL-2.0 发布，详见 [LICENSE](LICENSE)。
