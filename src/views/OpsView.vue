<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">系统配置、日志与备份</h1>
        <p class="page-desc">路由器日志查询、可编辑系统/网络服务、配置备份与固件升级、操作审计与命令白名单</p>
      </div>
      <div class="page-actions">
        <a-button v-if="tab === 'logs'" size="small" :loading="loading" @click="loadTab">刷新</a-button>
        <a-popconfirm
          v-if="tab === 'logs' && store.activeRouterId"
          :title="`确认清空当前「${currentLogLabel}」日志？`"
          @confirm="clearCurrentLog"
        >
          <a-button size="small" danger>清空</a-button>
        </a-popconfirm>
        <a-button v-if="tab === 'system' && store.activeRouterId" type="primary" size="small" @click="openSysEdit">
          编辑系统参数
        </a-button>
        <a-button v-if="tab === 'services' && store.activeRouterId" type="primary" size="small" @click="openSvcEdit">
          编辑服务配置
        </a-button>
        <a-button v-if="tab === 'backup' && store.activeRouterId" type="primary" size="small" :loading="acting === 'create-bk'" @click="createBackup">
          + 立即备份配置
        </a-button>
        <a-button v-if="tab !== 'logs'" size="small" :loading="loading" @click="loadTab">刷新</a-button>
      </div>
    </div>

    <!-- Primary Pill Tabs -->
    <div class="pill-tabs">
      <div
        v-for="pt in primaryTabs"
        :key="pt.key"
        class="pill-tab"
        :class="{ active: activePrimary === pt.key }"
        @click="selectPrimary(pt.key)"
      >
        <component :is="pt.icon" />
        <span>{{ pt.label }}</span>
      </div>
    </div>

    <!-- Tab 1: Logs -->
    <template v-if="tab === 'logs'">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px">
        <div class="pill-subtabs" style="margin-bottom: 0">
          <div
            v-for="lt in logTypeTabs"
            :key="lt.key"
            class="pill-subtab"
            :class="{ active: logType === lt.key }"
            @click="logType = lt.key; loadTab()"
          >
            {{ lt.label }}
          </div>
        </div>
        <a-input-search v-model:value="logFilter" placeholder="筛选关键字" size="small" style="width: 220px" allow-clear />
      </div>
      <div class="flat-table-wrap">
        <a-table :dataSource="filteredLogs" :columns="logCols" row-key="_k" size="small" :pagination="{ pageSize: 20 }" />
      </div>
    </template>

    <!-- Tab 2: System (with Edit Modal!) -->
    <div v-else-if="tab === 'system'" class="panel-card">
      <div class="panel-title">
        <span>基础系统、转发与远程管理</span>
        <a-tag color="blue" style="margin: 0">iKuai OS v4</a-tag>
      </div>
      <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
        <a-descriptions-item label="主机名">{{ sysBasic.hostname || sysBasic.name || '—' }}</a-descriptions-item>
        <a-descriptions-item label="系统版本">{{ sysBasic.verstring || sysBasic.verinfo?.verstring || '—' }}</a-descriptions-item>
        <a-descriptions-item label="时区">{{ sysBasic.time_zone || sysBasic.timezone || 'UTC+8' }}</a-descriptions-item>
        <a-descriptions-item label="NTP 同步">{{ sysBasic.switch_ntp ? '已启用' : '未启用' }} ({{ sysBasic.ntpserver_list || '默认服务器' }})</a-descriptions-item>
        <a-descriptions-item label="Web 管理端口">HTTP {{ remote.http_port || 80 }} / HTTPS {{ remote.https_port || 443 }}</a-descriptions-item>
        <a-descriptions-item label="安全与远程访问">
          强制 HTTPS: {{ remote.force_https ? '开启' : '关闭' }} · 外网 Web: {{ (remote.open_wanweb || remote.web_wan) ? '允许' : '禁止' }}
        </a-descriptions-item>
        <a-descriptions-item label="硬件与快速转发">
          NAT: {{ sysBasic.switch_nat ? '开启' : '关闭' }} · 快速转发: {{ sysBasic.fast_nat ? '开启' : '关闭' }} · BBR: {{ bbrEnabled ? '开启' : '关闭' }}
        </a-descriptions-item>
        <a-descriptions-item label="SSH / Telnet">
          SSH {{ remote.open_sshd ? `开启 (${remote.sshd_port || 22})` : '关闭' }} · Telnet {{ remote.open_telnetd ? '开启' : '关闭' }}
        </a-descriptions-item>
      </a-descriptions>

      <h4 style="margin: 4px 0 10px; color: var(--ui-text-highlighted)">ALG 应用层网关</h4>
      <a-descriptions bordered size="small" :column="4">
        <a-descriptions-item label="FTP ALG">{{ algCfg.support_ftp ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="TFTP ALG">{{ algCfg.support_tftp ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="SIP ALG">{{ algCfg.support_sip ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="H.323 ALG">{{ algCfg.support_h323 ? '已开启' : '未开启' }}</a-descriptions-item>
      </a-descriptions>
    </div>

    <!-- Tab 3: Advanced Services (FTP / Samba / SNMP editable!) -->
    <div v-else-if="tab === 'services'" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px">
      <div class="panel-card" style="margin: 0">
        <div class="panel-title">
          <span>FTP 服务</span>
          <a-tag :color="ftpEnabled ? 'green' : 'default'" style="margin: 0">{{ ftpEnabled ? '运行中' : '未启用' }}</a-tag>
        </div>
        <a-descriptions bordered size="small" :column="1">
          <a-descriptions-item label="监听端口">{{ ftpCfg.ftp_port || 21 }}</a-descriptions-item>
          <a-descriptions-item label="允许范围">{{ ftpCfg.ftp_access || '内网访问' }}</a-descriptions-item>
          <a-descriptions-item label="被动模式">PASV {{ ftpCfg.pasv_min || 50001 }} - {{ ftpCfg.pasv_max || 51000 }}</a-descriptions-item>
        </a-descriptions>
      </div>
      <div class="panel-card" style="margin: 0">
        <div class="panel-title">
          <span>Samba (SMB) 共享</span>
          <a-tag :color="sambaEnabled ? 'green' : 'default'" style="margin: 0">{{ sambaEnabled ? '运行中' : '未启用' }}</a-tag>
        </div>
        <a-descriptions bordered size="small" :column="1">
          <a-descriptions-item label="工作组">{{ sambaCfg.workgroup || 'WORKGROUP' }}</a-descriptions-item>
          <a-descriptions-item label="允许匿名">{{ sambaCfg.guest_ok ? '允许' : '需账号' }}</a-descriptions-item>
          <a-descriptions-item label="共享目录">{{ sambaCfg.share_dir || sambaCfg.path || '/mnt/disk' }}</a-descriptions-item>
        </a-descriptions>
      </div>
      <div class="panel-card" style="margin: 0">
        <div class="panel-title">
          <span>SNMP 监控代理</span>
          <a-tag :color="snmpEnabled ? 'green' : 'default'" style="margin: 0">{{ snmpEnabled ? '运行中' : '未启用' }}</a-tag>
        </div>
        <a-descriptions bordered size="small" :column="1">
          <a-descriptions-item label="版本 / 端口">v{{ snmpCfg.version || 2 }} · UDP {{ snmpCfg.listen_port || 161 }}</a-descriptions-item>
          <a-descriptions-item label="只读团体名">{{ snmpCfg.community ? '已配置 (••••)' : 'public' }}</a-descriptions-item>
          <a-descriptions-item label="联系人 / 位置">{{ snmpCfg.syscontact || '—' }} / {{ snmpCfg.syslocation || '—' }}</a-descriptions-item>
        </a-descriptions>
      </div>
    </div>

    <!-- Tab 4: Backup, Upgrade & Web Admin Accounts (Migrated!) -->
    <div v-else-if="tab === 'backup'" style="display: grid; grid-template-columns: 1.4fr 1fr; gap: 14px">
      <div class="panel-card" style="margin: 0">
        <div class="panel-title">
          <span>配置备份文件</span>
          <span class="section-count-badge tabular-nums">{{ backups.length }}</span>
        </div>
        <a-table :dataSource="backups" :columns="backupCols" row-key="id" size="small" :pagination="false">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'time'">
              <span class="tabular-nums">{{ record.time ? dayjs.unix(Number(record.time)).format('YYYY-MM-DD HH:mm') : '—' }}</span>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space size="small">
                <a-popconfirm title="确认恢复该配置备份？路由器网络配置将被覆盖！" @confirm="restoreBackup(record.id)">
                  <a-button size="small">恢复</a-button>
                </a-popconfirm>
                <a-popconfirm title="确认删除该备份文件？" @confirm="deleteBackup(record.id)">
                  <a-button size="small" danger>删除</a-button>
                </a-popconfirm>
              </a-space>
            </template>
          </template>
        </a-table>
      </div>

      <div style="display: flex; flex-direction: column; gap: 14px">
        <div class="panel-card" style="margin: 0">
          <div class="panel-title">
            <span>固件升级状态</span>
            <a-button size="small" :loading="acting === 'check-upg'" @click="checkUpgrade">检查新版本</a-button>
          </div>
          <a-descriptions bordered size="small" :column="1">
            <a-descriptions-item label="当前版本">{{ upgradeInfo.current_version || sysBasic.verstring || '—' }}</a-descriptions-item>
            <a-descriptions-item label="最新版本">{{ upgradeInfo.new_version || upgradeInfo.latest_version || '已是最新' }}</a-descriptions-item>
            <a-descriptions-item label="升级提示">{{ upgradeInfo.release_notes || upgradeInfo.msg || '无需升级' }}</a-descriptions-item>
          </a-descriptions>
        </div>

        <div class="panel-card" style="margin: 0">
          <div class="panel-title">
            <span>自动定时备份策略</span>
            <a-button size="small" @click="openAutoBkEdit">编辑策略</a-button>
          </div>
          <a-descriptions bordered size="small" :column="1">
            <a-descriptions-item label="启用状态">{{ autoBackup.enabled === 'yes' || autoBackup.enabled === true ? '已开启' : '未开启' }}</a-descriptions-item>
            <a-descriptions-item label="执行周期">{{ autoBackup.strategy === 'week' ? '每周' : '每月' }} · {{ autoBackup.time || '03:00' }}</a-descriptions-item>
            <a-descriptions-item label="保留天数">{{ autoBackup.valid_days ? `${autoBackup.valid_days} 天` : '永久保留' }}</a-descriptions-item>
          </a-descriptions>
        </div>

        <div class="panel-card" style="margin: 0">
          <div class="panel-title">
            <span>Web 管理员与云服务绑定</span>
            <a-tag v-if="cloudBinding" color="blue" style="margin: 0">{{ cloudBinding.comment || cloudBinding.code || '已绑定' }}</a-tag>
          </div>
          <a-table :dataSource="webAdmins" :columns="adminCols" row-key="id" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'actions'">
                <a-popconfirm v-if="webAdmins.length > 1" title="确认删除该 Web 管理员账号？" @confirm="deleteWebAdmin(record.id)">
                  <a-button size="small" type="text" danger>删除</a-button>
                </a-popconfirm>
              </template>
            </template>
          </a-table>
        </div>
      </div>
    </div>

    <!-- Tab 5: Toolbox & Global Switches -->
    <template v-else-if="tab === 'toolbox'">
      <div style="display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); margin-bottom: 14px">
        <div class="panel-card" style="margin: 0">
          <div class="panel-title">
            <span>快捷线路测速</span>
            <a-button size="small" type="link" style="padding: 0" @click="router.push('/diagnostics?tab=speedtest')">
              前往完整排障中心 →
            </a-button>
          </div>
          <a-space style="margin-bottom: 10px" wrap>
            <a-input v-model:value="speedWan" size="small" style="width: 140px" placeholder="wan1,wan2" />
            <a-button type="primary" size="small" :loading="acting === 'speedtest'" @click="runSpeedtest">发起测速</a-button>
          </a-space>
          <div v-if="speedtestIfaces.length > 0" style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px">
            <a-tag
              v-for="it in speedtestIfaces"
              :key="it.interface"
              :color="speedWan === it.interface ? 'blue' : 'default'"
              style="cursor: pointer; margin: 0"
              @click="speedWan = it.interface"
            >
              {{ it.interface.toUpperCase() }}{{ it.isp ? ` · ${it.isp}` : '' }}{{ it.ip ? ` (${it.ip})` : '' }}
            </a-tag>
          </div>
          <div v-if="speedtestRecent.length > 0" style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto">
            <div
              v-for="(r, i) in speedtestRecent.slice(0, 5)"
              :key="i"
              class="setting-row"
              style="margin: 0; font-size: 12px"
            >
              <span>{{ r.interface || r.name || 'WAN' }}</span>
              <span class="tabular-nums">↓ {{ r.download || r.down || '—' }} · ↑ {{ r.upload || r.up || '—' }}</span>
            </div>
          </div>
          <div v-else class="kpi-hint" style="margin-top: 4px">
            暂无近期测速记录，点击「发起测速」或前往完整排障中心查看进度与曲线
          </div>
        </div>

        <div class="panel-card" style="margin: 0">
          <div class="panel-title"><span>线路重拨与健康体检</span></div>
          <a-space wrap>
            <a-button size="small" :loading="acting === 'reconnect'" @click="runReconnect">重拨 WAN1 (PPPoE)</a-button>
            <a-button size="small" :loading="acting === 'syscheck'" @click="runSyscheck">发起快速体检</a-button>
          </a-space>
          <div style="margin-top: 10px; font-size: 12.5px; color: var(--ui-text-muted)">
            健康分：<strong class="tabular-nums" style="color: var(--ui-text-highlighted)">{{ healthInfo.score >= 0 ? `${healthInfo.score} / 100` : '未体检' }}</strong> · 异常项：{{ healthInfo.abnormal_count ?? 0 }}
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-title"><span>全局功能开关</span></div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px">
          <div class="setting-row" style="margin: 0">
            <span>UPnP 自动端口映射</span>
            <a-switch :checked="switches.upnp_enabled" :loading="acting === 'upnp'" @change="(v: any) => toggleSwitch('upnp', Boolean(v))" />
          </div>
          <div class="setting-row" style="margin: 0">
            <span>ARP 防蹭网 / 绑定过滤</span>
            <a-switch :checked="switches.arp_filter_enabled" :loading="acting === 'arp_filter'" @change="(v: any) => toggleSwitch('arp_filter', Boolean(v))" />
          </div>
          <div class="setting-row" style="margin: 0">
            <span>智能流控引擎</span>
            <a-switch :checked="switches.stream_control_enabled" :loading="acting === 'stream_control'" @change="(v: any) => toggleSwitch('stream_control', Boolean(v))" />
          </div>
        </div>
      </div>
    </template>

    <!-- Tab 6: Hardware & Messages (Zero raw <pre>!) -->
    <div v-else-if="tab === 'hardware'" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px">
      <div class="panel-card" style="margin: 0">
        <div class="panel-title"><span>硬件与核心组件状态</span></div>
        <a-descriptions bordered size="small" :column="1">
          <a-descriptions-item label="防火墙引擎">{{ hardwareInfo.firewall?.status === 1 ? '运行中' : (hardwareInfo.firewall?.message || '未启用') }}</a-descriptions-item>
          <a-descriptions-item label="VRRP 双机热备">{{ hardwareInfo.vrrp?.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="硬件看门狗">{{ hardwareInfo.watchdog?.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="物理磁盘数">{{ hardwareDisks.length }} 块</a-descriptions-item>
        </a-descriptions>
        <div v-if="hardwareDisks.length > 0" style="margin-top: 12px">
          <div class="kpi-hint" style="margin-bottom: 6px">已识别磁盘</div>
          <div v-for="d in hardwareDisks" :key="d.disk || d.name" class="setting-row">
            <div>
              <strong>{{ d.disk || d.name }}</strong>
              <span style="margin-left: 6px; color: var(--ui-text-muted)">{{ d.model || '' }}</span>
            </div>
            <span class="tabular-nums">{{ formatBytes(d.size) }}</span>
          </div>
        </div>
      </div>

      <div class="panel-card" style="margin: 0">
        <div class="panel-title">
          <span>消息中心 (notice / warning)</span>
          <span class="section-count-badge tabular-nums">{{ eventMessages.length }}</span>
        </div>
        <a-empty v-if="eventMessages.length === 0" description="暂无系统告警消息" />
        <div v-else style="display: flex; flex-direction: column; gap: 8px; max-height: 300px; overflow-y: auto">
          <div v-for="(m, idx) in eventMessages" :key="idx" class="setting-row" style="flex-direction: column; align-items: flex-start; gap: 2px; margin: 0">
            <div style="font-size: 12.5px; color: var(--ui-text-highlighted)">{{ m.message || m.msg || m.title || JSON.stringify(m) }}</div>
            <div class="tabular-nums" style="font-size: 11px; color: var(--ui-text-muted)">{{ m.time || m.created_at || '' }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 7: Schedules -->
    <div v-else-if="tab === 'schedules'" class="flat-table-wrap">
      <a-table :dataSource="schedules" :columns="schedCols" row-key="id" size="small" :pagination="false" />
    </div>

    <!-- Tab 8: Scheduled Rule Sync (Structured Cards) -->
    <div v-else-if="tab === 'sync'" class="panel-card">
      <div class="panel-title">
        <span>定时分流规则同步 (Custom ISP / 域名分流)</span>
        <a-space>
          <a-button type="primary" size="small" @click="triggerSync('custom_isp')">立即同步 Custom ISP</a-button>
          <a-button type="primary" size="small" @click="triggerSync('stream_domain')">立即同步域名分流</a-button>
        </a-space>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin-bottom: 12px">
        <div class="setting-row" style="margin: 0"><span>Custom ISP 同步状态</span><a-tag color="blue">{{ syncStatus.custom_isp?.status || '空闲' }}</a-tag></div>
        <div class="setting-row" style="margin: 0"><span>域名分流同步状态</span><a-tag color="purple">{{ syncStatus.stream_domain?.status || '空闲' }}</a-tag></div>
      </div>
      <pre class="ops-code-block" style="max-height: 220px">{{ JSON.stringify(syncStatus, null, 2) }}</pre>
    </div>

    <!-- Tab 9: Audit Ledger -->
    <div v-else-if="tab === 'audit'" class="flat-table-wrap">
      <a-table :dataSource="auditRows" :columns="auditCols" row-key="id" size="small" :pagination="{ pageSize: 15 }" />
    </div>

    <!-- Tab 10: Command Whitelist -->
    <div v-else-if="tab === 'commands'" class="panel-card">
      <a-row :gutter="16">
        <a-col :span="12">
          <h4 style="margin: 0 0 8px; color: var(--ui-text-highlighted)">只读命令（{{ commands.read?.length || 0 }}）</h4>
          <pre class="ops-code-block" style="max-height: 380px">{{ (commands.read || []).join('\n') }}</pre>
        </a-col>
        <a-col :span="12">
          <h4 style="margin: 0 0 8px; color: var(--ui-text-highlighted)">写操作命令（{{ commands.write?.length || 0 }}）</h4>
          <pre class="ops-code-block" style="max-height: 380px">{{ (commands.write || []).join('\n') }}</pre>
        </a-col>
      </a-row>
    </div>

    <!-- Auto Backup Edit Modal -->
    <a-modal v-model:open="autoBkModal" title="编辑自动定时备份策略" :confirm-loading="saving" @ok="saveAutoBk">
      <a-form layout="vertical">
        <div class="setting-row"><span>启用自动定时备份</span><a-switch v-model:checked="autoBkForm.enabled" /></div>
        <a-row :gutter="12" style="margin-top: 10px">
          <a-col :span="12">
            <a-form-item label="执行周期">
              <a-select v-model:value="autoBkForm.strategy">
                <a-select-option value="week">每周</a-select-option>
                <a-select-option value="month">每月</a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="执行时间 (HH:MM)">
              <a-input v-model:value="autoBkForm.time" placeholder="03:00" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="备份保留天数（0 表示永久保留）">
          <a-input-number v-model:value="autoBkForm.valid_days" :min="0" :max="365" style="width: 100%" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- Edit System Parameters Modal -->
    <a-modal v-model:open="sysEditModal" title="编辑系统与远程访问参数" :confirm-loading="saving" @ok="saveSysEdit">
      <a-form layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="主机名 (hostname)">
              <a-input v-model:value="sysForm.hostname" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="Web HTTPS 端口">
              <a-input-number v-model:value="sysForm.https_port" :min="1" :max="65535" style="width: 100%" />
            </a-form-item>
          </a-col>
        </a-row>
        <div class="setting-row"><span>开启 NTP 自动校时</span><a-switch v-model:checked="sysForm.switch_ntp" /></div>
        <div class="setting-row"><span>NAT 转发 / 快速转发 (Fast NAT)</span><a-switch v-model:checked="sysForm.fast_nat" /></div>
        <div class="setting-row"><span>BBR 拥塞控制加速</span><a-switch v-model:checked="sysForm.bbr" /></div>
        <div class="setting-row"><span>强制 HTTPS 访问管理页</span><a-switch v-model:checked="sysForm.force_https" /></div>
        <div class="setting-row"><span>允许外网访问 Web 管理页</span><a-switch v-model:checked="sysForm.open_wanweb" /></div>
        <div class="setting-row"><span>开启 SSHD 远程管理</span><a-switch v-model:checked="sysForm.open_sshd" /></div>
      </a-form>
    </a-modal>

    <!-- Edit Advanced Services Modal -->
    <a-modal v-model:open="svcEditModal" title="编辑高级服务（FTP / Samba / SNMP）" :confirm-loading="saving" @ok="saveSvcEdit">
      <a-form layout="vertical">
        <div class="setting-row">
          <div><strong>FTP 服务</strong><div style="font-size: 11.5px; color: var(--ui-text-muted)">监听端口 {{ svcForm.ftp_port }}</div></div>
          <a-space>
            <a-input-number v-model:value="svcForm.ftp_port" :min="1" :max="65535" size="small" style="width: 90px" />
            <a-switch v-model:checked="svcForm.open_ftp" />
          </a-space>
        </div>
        <div class="setting-row">
          <div><strong>Samba 共享</strong><div style="font-size: 11.5px; color: var(--ui-text-muted)">工作组 {{ svcForm.workgroup }}</div></div>
          <a-space>
            <a-input v-model:value="svcForm.workgroup" size="small" style="width: 120px" />
            <a-switch v-model:checked="svcForm.open_samba" />
          </a-space>
        </div>
        <div class="setting-row">
          <div><strong>SNMP 监控代理</strong><div style="font-size: 11.5px; color: var(--ui-text-muted)">端口 {{ svcForm.snmp_port }}</div></div>
          <a-space>
            <a-input-number v-model:value="svcForm.snmp_port" :min="1" :max="65535" size="small" style="width: 90px" />
            <a-switch v-model:checked="svcForm.open_snmp" />
          </a-space>
        </div>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  AppstoreOutlined,
  AuditOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  CloudUploadOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FileTextOutlined,
  SyncOutlined,
  ToolOutlined,
} from '@ant-design/icons-vue'
import { api, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const router = useRouter()

const primaryTabs = [
  { key: 'logs', label: '日志', icon: FileTextOutlined },
  { key: 'system', label: '系统参数', icon: DesktopOutlined },
  { key: 'services', label: '网络服务', icon: AppstoreOutlined },
  { key: 'backup', label: '备份与固件', icon: CloudUploadOutlined },
  { key: 'toolbox', label: '工具箱与开关', icon: ToolOutlined },
  { key: 'schedules', label: '计划任务', icon: ClockCircleOutlined },
  { key: 'sync', label: '定时分流同步', icon: SyncOutlined },
  { key: 'hardware', label: '硬件与消息', icon: DatabaseOutlined },
  { key: 'audit', label: '操作审计', icon: AuditOutlined },
  { key: 'commands', label: '命令白名单', icon: CodeOutlined },
]

const logTypeTabs = [
  { key: 'system', label: '系统日志' },
  { key: 'arp', label: 'ARP' },
  { key: 'auth', label: '认证' },
  { key: 'dhcp', label: 'DHCP' },
  { key: 'pppoe', label: 'PPPoE' },
  { key: 'web', label: 'Web 访问' },
  { key: 'url-visits', label: 'URL 访问' },
  { key: 'ddns', label: 'DDNS' },
  { key: 'notice', label: '通知' },
  { key: 'wireless', label: '无线' },
]

const tab = useTabQuery(
  ['logs', 'system', 'services', 'backup', 'toolbox', 'schedules', 'sync', 'hardware', 'audit', 'commands'],
  'logs'
)

const activePrimary = computed(() => tab.value)
function selectPrimary(key: string) {
  tab.value = key as any
}

const currentLogLabel = computed(() => logTypeTabs.find((x) => x.key === logType.value)?.label || logType.value)

const loading = ref(false)
const saving = ref(false)
const acting = ref('')
const logType = ref('system')
const logFilter = ref('')
const speedWan = ref('wan1')

const logs = ref<any[]>([])
const sysBasic = ref<any>({})
const algCfg = ref<any>({})
const ntp = ref<any>({})
const remote = ref<any>({})
const kernel = ref<any>({})
const ftpCfg = ref<any>({})
const sambaCfg = ref<any>({})
const snmpCfg = ref<any>({})
const backups = ref<any[]>([])
const upgradeInfo = ref<any>({})
const webAdmins = ref<any[]>([])
const cloudBinding = ref<any>(null)
const autoBackup = ref<any>({})
const autoBkModal = ref(false)
const autoBkForm = reactive({ enabled: true, strategy: 'week', time: '03:00', valid_days: 0 })

function openAutoBkEdit() {
  autoBkForm.enabled = autoBackup.value?.enabled === 'yes' || autoBackup.value?.enabled === true
  autoBkForm.strategy = autoBackup.value?.strategy || 'week'
  autoBkForm.time = autoBackup.value?.time || '03:00'
  autoBkForm.valid_days = Number(autoBackup.value?.valid_days || 0)
  autoBkModal.value = true
}

async function saveAutoBk() {
  const rid = store.activeRouterId
  if (!rid) return
  saving.value = true
  try {
    await api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/backup-auto`, {
      ...autoBackup.value,
      enabled: autoBkForm.enabled ? 'yes' : 'no',
      strategy: autoBkForm.strategy,
      time: autoBkForm.time,
      valid_days: autoBkForm.valid_days,
    })
    message.success(store.dryRun ? '自动备份策略演练完成' : '自动备份策略已保存')
    autoBkModal.value = false
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '保存自动备份策略失败')
  } finally {
    saving.value = false
  }
}

const sysEditModal = ref(false)
const sysForm = reactive({
  hostname: '',
  https_port: 443,
  switch_ntp: true,
  fast_nat: true,
  bbr: false,
  force_https: false,
  open_wanweb: false,
  open_sshd: false,
})

const svcEditModal = ref(false)
const svcForm = reactive({
  open_ftp: false,
  ftp_port: 21,
  open_samba: false,
  workgroup: 'WORKGROUP',
  open_snmp: false,
  snmp_port: 161,
})

const ftpEnabled = computed(() => Boolean(ftpCfg.value?.open_ftp || ftpCfg.value?.enabled === 'yes' || ftpCfg.value?.enabled === true))
const sambaEnabled = computed(() => Boolean(sambaCfg.value?.enabled === 'yes' || sambaCfg.value?.enabled === true || sambaCfg.value?.open_samba))
const snmpEnabled = computed(() => Boolean(snmpCfg.value?.enabled === 'yes' || snmpCfg.value?.enabled === true || snmpCfg.value?.enable))
const bbrEnabled = computed(() => {
  const v = kernel.value?.bbr
  return v === true || v === 'yes' || Number(v) > 0
})
const schedules = ref<any[]>([])
const syncStatus = ref<any>({})
const auditRows = ref<any[]>([])
const commands = ref<any>({ read: [], write: [] })
const speedtestData = ref<any>({})
const healthInfo = ref<any>({})
const switches = ref<any>({ upnp_enabled: false, arp_filter_enabled: false, stream_control_enabled: false })
const hardwareInfo = ref<any>({})
const eventsInfo = ref<any>({})

const speedtestIfaces = computed(() => {
  const list = speedtestData.value?.interfaces?.interface
  return Array.isArray(list) ? list : []
})
const speedtestRecent = computed(() => {
  const list = speedtestData.value?.recent?.recent_data?.data
    ?? speedtestData.value?.recent?.data
    ?? speedtestData.value?.recent?.recent_data
  return Array.isArray(list) ? list : []
})

const hardwareDisks = computed(() => {
  const d = hardwareInfo.value?.disks
  if (Array.isArray(d)) return d
  if (Array.isArray(d?.data)) return d.data
  return []
})
const eventMessages = computed(() => {
  const m = eventsInfo.value?.messages
  if (Array.isArray(m)) return m
  if (Array.isArray(m?.data)) return m.data
  return []
})

const logCols = [
  { title: '时间', customRender: ({ record }: any) => formatLogTime(record), width: 190 },
  { title: '内容', customRender: ({ record }: any) => formatLogContent(record) },
  { title: 'ID', dataIndex: 'id', width: 70 },
]
const schedCols = [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name },
  { title: '动作', dataIndex: 'action' },
  { title: '时间', dataIndex: 'time' },
  { title: '周期', dataIndex: 'cycle' },
  { title: '启用', dataIndex: 'enabled' },
]
const backupCols = [
  { title: '名称', customRender: ({ record }: any) => record.filename || record.tagname || `backup-${record.id}` },
  { title: '创建时间', key: 'time', width: 175 },
  { title: '操作', key: 'actions', width: 140 },
]
const adminCols = [
  { title: '用户名', dataIndex: 'username' },
  { title: '角色/备注', customRender: ({ record }: any) => record.comment || (Number(record.group_id) === 1 ? '超级管理员' : '管理账号') },
  { title: '操作', key: 'actions', width: 76 },
]
const auditCols = [
  { title: '时间', customRender: ({ record }: any) => record.created_at ? dayjs(record.created_at).format('YYYY-MM-DD HH:mm:ss') : '—', width: 170 },
  { title: '操作者', dataIndex: 'actor', width: 120 },
  { title: '方法', dataIndex: 'method', width: 80 },
  { title: '路径', dataIndex: 'path' },
  { title: '状态码', dataIndex: 'status', width: 85 },
  { title: 'IP', dataIndex: 'ip', width: 120 },
]

function formatBytes(b: number) {
  const n = Number(b || 0)
  if (n <= 0) return '0 B'
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024).toFixed(0)} KB`
}

function formatLogTime(r: any) {
  const ts = Number(r.timestamp ?? r.time ?? 0)
  if (ts > 1e9) return dayjs.unix(ts).format('YYYY/M/D HH:mm:ss')
  if (typeof r.time === 'string' && r.time) return r.time
  return '—'
}

function formatLogContent(r: any) {
  if (r.content) return r.content
  if (r.host || r.url) {
    const target = r.host || r.url
    const who = [r.ip_addr, r.mac, r.appname].filter(Boolean).join(' · ')
    return who ? `[${who}] ${target}` : String(target)
  }
  if (r.username && r.event) {
    return `[${r.ip_addr || ''}] ${r.username} · ${r.function && r.function !== '--' ? `${r.function}: ` : ''}${r.event}`
  }
  if (r.result && r.ip_addr) return `[${r.interface || ''}] ${r.result} (${r.ip_addr})`
  if (r.mac && r.interface) return `[${r.interface}] ${r.event || 'DHCP'} ${r.mac}`
  return r.log || r.info || r.message || JSON.stringify(r)
}

async function clearCurrentLog() {
  const rid = store.activeRouterId
  if (!rid) return
  await api.del(`/api/v1/ikuai/${encodeURIComponent(rid)}/log/${encodeURIComponent(logType.value)}`)
  message.success(`已清空${currentLogLabel.value}`)
  loadTab()
}

const filteredLogs = computed(() => {
  const kw = logFilter.value.trim().toLowerCase()
  if (!kw) return logs.value
  return logs.value.filter((r) => JSON.stringify(r).toLowerCase().includes(kw))
})

let loadSeq = 0

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  const activeTab = tab.value
  const seq = ++loadSeq
  loading.value = true
  try {
    if (activeTab === 'logs') {
      const pathMap: Record<string, string> = {
        system: '/log/system',
        arp: '/log/arp',
        auth: '/log/auth',
        dhcp: '/log/dhcp',
        pppoe: '/log/pppoe',
        web: '/log/web-activity',
        'url-visits': '/log/url-visits',
        ddns: '/log/ddns',
        notice: '/log/notice',
        wireless: '/log/wireless',
      }
      const res = await api.v4Get(rid, pathMap[logType.value] || '/log/system', { limit: 100, order: 'desc', order_by: 'id' }, true).catch(() => [])
      if (seq !== loadSeq) return
      logs.value = unwrapList(res)
        .sort((a: any, b: any) => Number(b.id || 0) - Number(a.id || 0))
        .map((x: any, i: number) => ({ ...x, _k: x.id ?? i }))
    } else if (activeTab === 'system') {
      const [bc, alg, r, kp, ov] = await Promise.all([
        api.v4Get(rid, '/system/basic/config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/alg', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/remote-access', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/kernel-params', undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/overview`, undefined, true).catch(() => ({})),
      ])
      if (seq !== loadSeq) return
      const liveSys = ov?.system?.sysinfo || (Array.isArray(ov?.system) ? ov.system[0] : ov?.system) || {}
      sysBasic.value = {
        ...(bc || {}),
        hostname: bc?.hostname || liveSys.hostname || store.activeRouter?.name || '',
        verstring: liveSys.verinfo?.verstring || liveSys.verinfo?.version || '',
      }
      algCfg.value = alg || {}
      ntp.value = { switch_ntp: bc?.switch_ntp, ntpserver_list: bc?.ntpserver_list }
      remote.value = r || {}
      kernel.value = kp || {}
    } else if (activeTab === 'services') {
      const [f, s, sn] = await Promise.all([
        api.v4Get(rid, '/advanced-service/ftp-config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/advanced-service/samba-config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/advanced-service/snmpd-config', undefined, true).catch(() => ({})),
      ])
      if (seq !== loadSeq) return
      ftpCfg.value = f || {}
      sambaCfg.value = s || {}
      snmpCfg.value = sn || {}
    } else if (activeTab === 'backup') {
      const [bk, upg, wa, cb, ab] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/backup`, undefined, true).catch(() => []),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/upgrade`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/web-admin-full`, undefined, true).catch(() => []),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/cloud-binding`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/backup-auto`, undefined, true).catch(() => ({})),
      ])
      if (seq !== loadSeq) return
      backups.value = unwrapList(bk)
      upgradeInfo.value = upg || {}
      webAdmins.value = unwrapList(wa)
      const cbList = Array.isArray(cb?.data) ? cb.data : Array.isArray(cb) ? cb : []
      cloudBinding.value = cbList[0] || null
      const abList = Array.isArray(ab?.data) ? ab.data : Array.isArray(ab) ? ab : []
      autoBackup.value = abList[0] || ab || {}
    } else if (activeTab === 'toolbox') {
      const [sp, hl, sw] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/speedtest`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/health-score`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/switches`, undefined, true).catch(() => ({})),
      ])
      if (seq !== loadSeq) return
      speedtestData.value = sp || {}
      healthInfo.value = hl || {}
      switches.value = sw || {}
    } else if (activeTab === 'hardware') {
      const [hw, ev] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/hardware`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/events`, undefined, true).catch(() => ({})),
      ])
      if (seq !== loadSeq) return
      hardwareInfo.value = hw || {}
      eventsInfo.value = ev || {}
    } else if (activeTab === 'schedules') {
      const sc = await api.v4Get(rid, '/system/reboot-schedules', undefined, true).catch(() => [])
      if (seq !== loadSeq) return
      schedules.value = unwrapList(sc)
    } else if (activeTab === 'sync') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/sync/status`, undefined, true).catch(() => ({}))
      if (seq !== loadSeq) return
      syncStatus.value = res
    } else if (activeTab === 'audit') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/ops/audit`, { limit: 100 }, true).catch(() => [])
      if (seq !== loadSeq) return
      auditRows.value = Array.isArray(res) ? res : []
    } else if (activeTab === 'commands') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/ops/commands`, undefined, true).catch(() => ({ read: [], write: [] }))
      if (seq !== loadSeq) return
      commands.value = res
    }
  } finally {
    if (seq === loadSeq) {
      loading.value = false
    }
  }
}

function openSysEdit() {
  sysForm.hostname = sysBasic.value.hostname || ''
  sysForm.https_port = Number(remote.value.https_port || 443)
  sysForm.switch_ntp = Boolean(sysBasic.value.switch_ntp)
  sysForm.fast_nat = Boolean(sysBasic.value.fast_nat)
  sysForm.bbr = Boolean(bbrEnabled.value)
  sysForm.force_https = Boolean(remote.value.force_https)
  sysForm.open_wanweb = Boolean(remote.value.open_wanweb || remote.value.web_wan)
  sysForm.open_sshd = Boolean(remote.value.open_sshd)
  sysEditModal.value = true
}

async function saveSysEdit() {
  const rid = store.activeRouterId
  if (!rid) return
  saving.value = true
  try {
    await api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/basic-config`, {
      ...sysBasic.value,
      hostname: sysForm.hostname,
      switch_ntp: sysForm.switch_ntp ? 1 : 0,
      fast_nat: sysForm.fast_nat ? 1 : 0,
    })
    await api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/remote-access`, {
      ...remote.value,
      https_port: sysForm.https_port,
      force_https: sysForm.force_https ? 1 : 0,
      open_wanweb: sysForm.open_wanweb ? 1 : 0,
      open_sshd: sysForm.open_sshd ? 1 : 0,
    })
    await api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/kernel-params`, {
      ...kernel.value,
      bbr: sysForm.bbr ? 1 : 0,
    })
    message.success(store.dryRun ? '系统参数演练完成' : '系统参数已更新')
    sysEditModal.value = false
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '保存系统参数失败')
  } finally {
    saving.value = false
  }
}

function openSvcEdit() {
  svcForm.open_ftp = ftpEnabled.value
  svcForm.ftp_port = Number(ftpCfg.value.ftp_port || 21)
  svcForm.open_samba = sambaEnabled.value
  svcForm.workgroup = sambaCfg.value.workgroup || 'WORKGROUP'
  svcForm.open_snmp = snmpEnabled.value
  svcForm.snmp_port = Number(snmpCfg.value.listen_port || 161)
  svcEditModal.value = true
}

async function saveSvcEdit() {
  const rid = store.activeRouterId
  if (!rid) return
  saving.value = true
  try {
    await Promise.all([
      api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/advanced-service/ftp-config`, {
        ...ftpCfg.value,
        open_ftp: svcForm.open_ftp ? 1 : 0,
        ftp_port: svcForm.ftp_port,
      }),
      api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/advanced-service/samba-config`, {
        ...sambaCfg.value,
        enabled: svcForm.open_samba ? 'yes' : 'no',
        workgroup: svcForm.workgroup,
      }),
      api.put(`/api/v1/ikuai/${encodeURIComponent(rid)}/advanced-service/snmpd-config`, {
        ...snmpCfg.value,
        enabled: svcForm.open_snmp ? 'yes' : 'no',
        listen_port: svcForm.snmp_port,
      }),
    ])
    message.success(store.dryRun ? '高级服务演练完成' : '高级服务配置已保存')
    svcEditModal.value = false
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '保存服务配置失败')
  } finally {
    saving.value = false
  }
}

async function createBackup() {
  const rid = store.activeRouterId
  if (!rid) return
  acting.value = 'create-bk'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/backup`, { tagname: `bk-${dayjs().format('MMDD-HHmm')}` })
    message.success(store.dryRun ? '备份演练完成' : '配置备份已创建')
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '创建备份失败')
  } finally {
    acting.value = ''
  }
}

async function restoreBackup(id: any) {
  const rid = store.activeRouterId
  if (!rid) return
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/backup/restore`, { id })
    message.success(store.dryRun ? '配置恢复演练完成' : '配置恢复指令已下发')
  } catch (e: any) {
    message.error(e?.message || '恢复备份失败')
  }
}

async function deleteBackup(id: any) {
  const rid = store.activeRouterId
  if (!rid) return
  try {
    await api.del(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/backup/${encodeURIComponent(String(id))}`)
    message.success(store.dryRun ? '删除备份演练完成' : '备份已删除')
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '删除备份失败')
  }
}

async function deleteWebAdmin(id: any) {
  const rid = store.activeRouterId
  if (!rid) return
  try {
    await api.del(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/web-admin-full/${encodeURIComponent(String(id))}`)
    message.success(store.dryRun ? '删除管理员演练完成' : '管理员账号已删除')
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '删除管理员失败')
  }
}

async function checkUpgrade() {
  const rid = store.activeRouterId
  if (!rid) return
  acting.value = 'check-upg'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(rid)}/system/upgrade/check`)
    message.success(store.dryRun ? '升级检查演练完成' : '已触发在线版本检查')
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '检查更新失败')
  } finally {
    acting.value = ''
  }
}

async function runSpeedtest() {
  acting.value = 'speedtest'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/speedtest`, { interface: speedWan.value || 'wan1' })
    message.success(store.dryRun ? '测速演练完成' : '测速已发起，可前往排障中心查看进度')
    if (!store.dryRun) setTimeout(loadTab, 2500)
  } catch (e: any) {
    if (!e?.aborted) message.error(e?.message || '发起测速失败')
  } finally {
    acting.value = ''
  }
}

async function runReconnect() {
  acting.value = 'reconnect'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/wan/reconnect`, { interface_id: 1 })
    message.success(store.dryRun ? 'WAN 重拨演练完成' : '已发起 WAN1 重拨')
  } catch (e: any) {
    if (!e?.aborted) message.error(e?.message || 'WAN 重拨失败')
  } finally {
    acting.value = ''
  }
}

async function runSyscheck() {
  acting.value = 'syscheck'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/health-score/run`, undefined, { silent: true })
    message.success(store.dryRun ? '体检演练完成' : '体检已启动')
  } catch (e: any) {
    if (e?.aborted) return
    if (e?.status === 404) {
      message.warning('当前路由器固件不支持在线体检接口 (HTTP 404)')
    } else {
      message.error(e?.message || '发起路由体检失败')
    }
  } finally {
    acting.value = ''
  }
}

async function toggleSwitch(target: string, enabled: boolean) {
  acting.value = target
  try {
    await api.put(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/switches`, { target, enabled })
    message.success(store.dryRun ? '开关演练完成' : '开关已更新')
    if (!store.dryRun) loadTab()
  } catch (e: any) {
    if (!e?.aborted) message.error(e?.message || '开关更新失败')
  } finally {
    acting.value = ''
  }
}

async function triggerSync(kind: string) {
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/sync/${kind}`)
  message.success(store.dryRun ? '同步演练完成' : '同步任务已触发')
  if (!store.dryRun) loadTab()
}

watch(tab, () => loadTab())
watch(() => store.activeRouterId, loadTab)
onMounted(() => loadTab())
</script>
