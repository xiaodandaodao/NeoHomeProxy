# NeoHomeProxy

OpenWrt 上的透明代理管理界面，内核为 [hiddify-core](https://github.com/hiddify/hiddify-core)，
在 [XiaoHaiSly/luci-app-homeproxy](https://github.com/XiaoHaiSly/luci-app-homeproxy) 基础上增加**可复用的节点组**。

## 特性

- **节点组**：把常用节点定义成具名组（URLTest / 故障转移 / 负载均衡），分流规则按组引用，成员只需维护一份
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

每个被引用的组生成一个共享出站 `group-<组名>-out`。**改名需同步修改引用它的规则**。

## 说明

相对上游的差异集中在节点组，其余功能与界面保持一致。内核随本仓库一并发布，无需另装 sing-box。

以 GPL-2.0 发布，详见 [LICENSE](LICENSE)。
