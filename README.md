# Conflux DA Scan

本地 Conflux eSpace 开发链上的 DA 浏览器 + 提交/恢复操作台。

参考 `conflux-storage-scan` 的壳层与技术栈（Vite / React / TanStack / viem），领域层按 DA 重写：

- 浏览：索引 `DAEntrance` 的 `DataUpload` / `ErasureCommitmentVerified` / `DAReward`
- 操作：经本地 HTTP 代理调用 disperser gRPC（`DisperseBlob` / `GetBlobStatus` / `RetrieveBlob`）

## 页面

| 路由 | 作用 |
| --- | --- |
| `/` | Epoch / 上传 / 验证 / 奖励概览，含三类事件条数入口 |
| `/blobs` | Blob 列表（按 dataRoot + epoch + quorum 聚合） |
| `/blob/:dataRoot` | Blob 生命周期详情 |
| `/events` | **事件查询**：三个按钮切换 `DataUpload` / `ErasureCommitmentVerified` / `DAReward`，逐条列出原始事件（区块、交易、LogIndex、dataRoot、epoch、quorum），支持按 dataRoot 过滤与分页 |
| `/checks` | **环境状态**：RPC 连通、合约字节码部署校验、disperser 连通；DA 节点与 retriever 的启停、容器服务与端口连通检查，以及「重启环境」一键把 DA 运行时恢复到干净状态 |
| `/nodes` | 已并入 `/checks`，旧链接自动跳转 |
| `/submit` | 提交数据到 disperser |
| `/retrieve` | 只填 storageRoot 即可恢复（epoch / quorumId 从链上事件解析） |

## 与 `conflux-da-integration/doc/测试流程.md` 的对应关系

| 测试项 | 前端入口 | 说明 |
| --- | --- | --- |
| 4.1.40 合约部署验证 | `/checks` | 对 `DAEntrance` / `DASigners` 调 `eth_getCode`，字节码 > 100 bytes 判定已部署 |
| 4.1.41 客户端提交数据验证 | `/events?tab=DataUpload` | 等价于 `parse_dataupload.py`：列出 DataUpload 事件及其 dataRoot |
| 4.1.42 无请求零增长验证 | — | 界面上对比两次计数即可：停掉 test-client 前后各看一次 DataUpload 条数 |
| 4.1.43 DA Proof 生成验证 | `/events?tab=ErasureCommitmentVerified` | 列出 Verified 事件；用 dataRoot 过滤即可确认其与 DataUpload 对应 |
| 4.1.44 恢复服务可用性 | `/checks` + `/retrieve` | 在环境状态页启动 retriever，再去恢复页验证是否可用 |
| 4.1.45–4.1.47 恢复/容错验证 | `/checks` + `/retrieve` | 环境状态页停掉节点构造容错场景，再填 storageRoot 触发 `RetrieveBlob`；逐字节比对仍需 `conflux-da-recovery-test` |
| 4.1.38 / 4.1.39 服务与端口 | `/checks` 的环境检查卡 | 「容器服务状态」看各服务是否运行且健康，「节点端口连通」探测 3 个节点与 retriever 的 gRPC 端口 |

> 说明：事件统计按「事件条数」计（与脚本口径一致），不是去重后的 blob 数；
> 同一个 blob 可能被多次提交，因此 `事件数 ≥ 唯一 Blob 数`。

## 前置条件

1. 本地 DA 栈已启动（`conflux-da-integration` 的 docker compose）
2. eSpace RPC：`http://127.0.0.1:8545`
3. disperser gRPC：容器 IP + `51001`（共享 `network_mode`，未发布到宿主机）
4. 合约地址与 `da-contract/.../deployments/zg/da-addresses.json` 一致（已写入 `.env.local`）

## 两种运行模式

### 开发模式（改代码即时热更新）

```bash
cd ~/DA/conflux-da-scan
corepack pnpm install
corepack pnpm dev
```

- Web：`http://127.0.0.1:5173`（Vite dev server）
- Proxy：`http://127.0.0.1:8787`（Vite 把 `/api/da/*` 转到这里）
- 会暴露源码与项目文件，**只用于本机开发**

### 演示模式（生产构建 + 单进程托管）

```bash
corepack pnpm build     # 产出 dist/
corepack pnpm serve     # 静态托管 dist + 转发 /api/*
```

- 访问：`http://<host>:8080`
- 只有一个进程、一个端口：页面、`/api/rpc`、`/api/da/*` 全部同源
- 浏览器只会拿到打包压缩后的产物，源码 / `package.json` / lock 文件不对外

可覆盖的环境变量：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DA_SERVE_DIST` | — | 设为 `1` 时托管 `dist/` |
| `DA_BIND` | `127.0.0.1` | 监听地址，对外演示用 `0.0.0.0` |
| `DA_PROXY_PORT` | `8787` | 演示模式通常改成 `8080` |
| `DA_RPC_URL` | `http://127.0.0.1:8545` | 链 RPC 上游 |
| `DA_DISPERSER_GRPC_URL` | `127.0.0.1:51001` | disperser gRPC 上游 |

## 架构要点

- 浏览器不直连 gRPC；`server/da-proxy.ts` 用 `@grpc/grpc-js` 转发
- 浏览器也不直连链：`/api/rpc` 由同一进程转发，部署到远端时无需额外开 8545
- UI 经 `DaDataSource` 读链，不在组件里散落 RPC
- 事件按 5,000 块分片拉取、6 路并发，并增量同步：本地 RPC 在超大区间下会忽略 `topics` 过滤，
  且单次返回有 10MB 上限；冷启动约 4 秒扫完 50 万区块
- 提交 / 恢复不依赖钱包签名

## 注意

- `/api/da/disperse` 无鉴权，任何能访问该端口的人都能向 disperser 提交数据。
  公网演示时请把安全组来源限制为特定 IP，或自行加一层 Basic Auth。
- dev server 上的 `allowedHosts: true` 会让 Vite 接受任意 Host 头，仅限内部使用。
