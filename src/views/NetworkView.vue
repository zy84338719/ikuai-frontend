<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">网络接入与接口</h1>
        <p class="page-desc">WAN/LAN 接口、DHCP/服务端池、多线 DNS、ARP 绑定防蹭网、VLAN、PPPoE 与 NAT/DMZ 端口映射</p>
      </div>
      <div class="page-actions">
        <a-button size="small" :loading="loading" @click="loadTab">刷新</a-button>
      </div>
    </div>

    <!-- Primary Pill Tabs matching orig-network.png -->
    <div class="pill-tabs">
      <div
        v-for="pt in primaryTabs"
        :key="pt.key"
        class="pill-tab"
        :class="{ active: tab === pt.key }"
        @click="tab = pt.key as any"
      >
        {{ pt.label }}
      </div>
    </div>

    <!-- Tab 1: 接口 (WAN Cards + LAN Cards + Physical NICs Table matching orig-network.png) -->
    <template v-if="tab === 'interfaces'">
      <div style="margin-bottom: 16px">
        <div style="font-size: 12px; font-weight: 500; color: var(--ui-text-muted); margin-bottom: 8px">WAN 接口</div>
        <div v-if="wanCards.length === 0" class="stat-card" style="text-align: center; font-size: 12px; color: var(--ui-text-muted)">暂无 WAN 接口</div>
        <div v-else class="overview-2col">
          <div
            v-for="w in wanCards"
            :key="w.name"
            class="overview-section-card"
            style="margin: 0; cursor: pointer; display: flex; flex-direction: column; gap: 10px"
            @click="openNetIface(w)"
          >
            <div style="display: flex; justify-content: space-between; align-items: center">
              <div style="display: flex; align-items: center; gap: 7px">
                <span style="width: 7px; height: 7px; border-radius: 50%; background: #22c55e" />
                <strong style="font-size: 14px; color: var(--ui-text-highlighted)">{{ w.name.toUpperCase() }}</strong>
                <a-tag color="blue" style="margin: 0; font-size: 10px; line-height: 17px; padding: 0 6px">{{ w.connectType }}</a-tag>
              </div>
              <span style="font-size: 11px; color: var(--ui-text-muted)">{{ w.statusText }}</span>
            </div>
            <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; font-size: 12px">
              <div>
                <div style="font-size: 11px; color: var(--ui-text-muted)">IP 地址</div>
                <div class="tabular-nums" style="color: var(--ui-text-highlighted)">{{ w.ip }}</div>
              </div>
              <div>
                <div style="font-size: 11px; color: var(--ui-text-muted)">网关</div>
                <div class="tabular-nums" style="color: var(--ui-text-highlighted)">{{ w.gateway || '—' }}</div>
              </div>
              <div>
                <div style="font-size: 11px; color: var(--ui-text-muted)">实时速率</div>
                <div class="tabular-nums" style="color: var(--ui-text)">↓ {{ w.down }} &nbsp; ↑ {{ w.up }}</div>
              </div>
              <div>
                <div style="font-size: 11px; color: var(--ui-text-muted)">物理网口</div>
                <div style="color: var(--ui-text)">{{ w.members || '—' }}</div>
              </div>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 6px; border-top: 1px solid var(--ui-border-card); font-size: 11px; color: var(--ui-text-muted)">
              <span>点击查看详情</span>
              <a-space :size="4" @click.stop>
                <a-popconfirm :title="`确认重拨 ${w.name.toUpperCase()}？`" @confirm="reconnectWan(w.name)">
                  <a-button size="small" type="text" style="padding: 0 4px; height: auto; font-size: 11px">重拨</a-button>
                </a-popconfirm>
                <span>›</span>
              </a-space>
            </div>
          </div>
        </div>
      </div>

      <div style="margin-bottom: 16px">
        <div style="font-size: 12px; font-weight: 500; color: var(--ui-text-muted); margin-bottom: 8px">LAN 接口</div>
        <div v-if="lanCards.length === 0" class="stat-card" style="text-align: center; font-size: 12px; color: var(--ui-text-muted)">暂无 LAN 接口</div>
        <div v-else class="overview-2col">
          <div
            v-for="l in lanCards"
            :key="l.name"
            class="overview-section-card"
            style="margin: 0; cursor: pointer; display: flex; flex-direction: column; gap: 10px"
            @click="openNetIface(l)"
          >
            <div style="display: flex; justify-content: space-between; align-items: center">
              <div style="display: flex; align-items: center; gap: 7px">
                <span style="width: 7px; height: 7px; border-radius: 50%; background: #22c55e" />
                <strong style="font-size: 14px; color: var(--ui-text-highlighted)">{{ l.name.toUpperCase() }}</strong>
                <a-tag color="green" style="margin: 0; font-size: 10px; line-height: 17px; padding: 0 6px">LAN</a-tag>
              </div>
              <span style="font-size: 11px; color: var(--ui-text-muted)">DHCP {{ l.dhcpServer ? '已开启' : '未开启' }}</span>
            </div>
            <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; font-size: 12px">
              <div>
                <div style="font-size: 11px; color: var(--ui-text-muted)">网关地址</div>
                <div class="tabular-nums" style="color: var(--ui-text-highlighted)">{{ l.ip }}</div>
              </div>
              <div>
                <div style="font-size: 11px; color: var(--ui-text-muted)">实时速率</div>
                <div class="tabular-nums" style="color: var(--ui-text)">↓ {{ l.down }} &nbsp; ↑ {{ l.up }}</div>
              </div>
              <div style="grid-column: span 2">
                <div style="font-size: 11px; color: var(--ui-text-muted)">成员网口</div>
                <div style="color: var(--ui-text)">{{ l.members || '—' }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div style="font-size: 12px; font-weight: 500; color: var(--ui-text-muted); margin-bottom: 8px">物理网卡</div>
        <div class="flat-table-wrap">
          <a-table :dataSource="physicalNics" :columns="nicCols" row-key="name" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'link'">
                <span :style="{ color: record.link ? '#16a34a' : '#9ca3af' }">{{ record.link ? '● 是' : '● 否' }}</span>
              </template>
            </template>
          </a-table>
        </div>
      </div>

      <a-drawer v-model:open="netDrawerOpen" :title="`接口详情 · ${selectedNetIface?.name?.toUpperCase() || ''}`" placement="right" :width="420">
        <a-descriptions v-if="selectedNetIface" bordered size="small" :column="1">
          <a-descriptions-item label="接口名称">{{ selectedNetIface.name?.toUpperCase() }}</a-descriptions-item>
          <a-descriptions-item label="连接类型">{{ selectedNetIface.connectType }}</a-descriptions-item>
          <a-descriptions-item label="IP / 掩码">{{ selectedNetIface.ip }}</a-descriptions-item>
          <a-descriptions-item label="网关">{{ selectedNetIface.gateway || '—' }}</a-descriptions-item>
          <a-descriptions-item label="物理成员网口">{{ selectedNetIface.members || '—' }}</a-descriptions-item>
          <a-descriptions-item label="实时速率">↓ {{ selectedNetIface.down }} / ↑ {{ selectedNetIface.up }}</a-descriptions-item>
        </a-descriptions>
      </a-drawer>
    </template>

    <!-- Other Network Tabs inside clean panel-card -->
    <div v-else class="panel-card">
        <!-- DNS -->
        <template v-if="tab === 'dns'">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
            <h4 style="margin: 0; color: var(--ui-text-highlighted)">DNS 解析服务配置</h4>
            <a-button size="small" type="primary" @click="openDnsEdit">编辑 DNS</a-button>
          </div>
          <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
            <a-descriptions-item label="DNS1">{{ dns.config?.dns1 || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DNS2">{{ dns.config?.dns2 || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DoT / DoH">{{ dns.config?.query || '未配置' }}</a-descriptions-item>
            <a-descriptions-item label="缓存 TTL">{{ dns.config?.cacheTtl ?? dns.config?.cache_ttl ?? 300 }}s</a-descriptions-item>
          </a-descriptions>
          <h4 style="margin: 8px 0">DNS 查询统计</h4>
          <a-table :dataSource="dns.stats || []" :columns="dnsStatCols" row-key="id" size="small" :pagination="false" />
        </template>

        <!-- DHCP -->
        <template v-else-if="tab === 'dhcp'">
          <h4 style="margin: 4px 0 10px">DHCP 地址池</h4>
          <a-table :dataSource="dhcpServices" :columns="dhcpCols" row-key="id" size="small" :pagination="false" style="margin-bottom: 20px" />

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
            <h4 style="margin: 0">DHCP 静态绑定（{{ dhcpStatics.length }} 条）</h4>
            <a-button size="small" type="primary" @click="openStaticModal()">新增静态绑定</a-button>
          </div>
          <a-table :dataSource="dhcpStatics" :columns="dhcpStaticCols" row-key="id" size="small" :pagination="{ pageSize: 10 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'enabled'">
                <a-switch
                  :checked="record.enabled === 'yes' || record.enabled === true"
                  size="small"
                  @change="(v: any) => toggleStatic(record, Boolean(v))"
                />
              </template>
              <template v-else-if="column.key === 'action'">
                <a-space>
                  <a-button size="small" @click="openStaticModal(record)">编辑</a-button>
                  <a-popconfirm title="确认删除该静态绑定？" @confirm="deleteStatic(record.id)">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </template>

        <!-- DHCPv6 -->
        <template v-else-if="tab === 'dhcp6'">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
            <h4 style="margin: 0">DHCPv6 客户端（{{ dhcp6Clients.length }} 条）</h4>
            <span style="font-size: 12px; color: var(--ui-text-muted)">来自路由器 /network/dhcp6/clients 实时接口</span>
          </div>
          <a-table :dataSource="dhcp6Clients" :columns="dhcp6Cols" row-key="_k" size="small" :pagination="{ pageSize: 15 }" />
        </template>

        <!-- VLAN -->
        <template v-else-if="tab === 'vlan'">
          <div style="margin-bottom: 10px; text-align: right">
            <a-button size="small" type="primary" @click="vlanModal = true">新增 VLAN</a-button>
          </div>
          <a-table :dataSource="vlans" :columns="vlanCols" row-key="id" size="small" :pagination="false" />
        </template>

        <!-- PPPoE -->
        <template v-else-if="tab === 'pppoe'">
          <a-descriptions bordered size="small" :column="2">
            <a-descriptions-item label="状态">{{ pppoe.config?.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
            <a-descriptions-item label="绑定接口">{{ pppoe.config?.interface || 'lan1' }}</a-descriptions-item>
            <a-descriptions-item label="地址池">{{ pppoe.config?.pool || '—' }}</a-descriptions-item>
            <a-descriptions-item label="服务器 IP">{{ pppoe.config?.serverIp || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DNS1">{{ pppoe.config?.dns1 || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DNS2">{{ pppoe.config?.dns2 || '—' }}</a-descriptions-item>
          </a-descriptions>
        </template>

        <!-- NAT / DNAT / DMZ -->
        <template v-else-if="tab === 'nat'">
          <a-alert
            v-if="dnatConflicts.length > 0"
            type="warning"
            show-icon
            :message="`检测到 ${dnatConflicts.length} 处外网端口冲突`"
            :description="dnatConflicts.map((c: any) => `${c.interface}: ${c.rule_a}(${c.port_a}) ↔ ${c.rule_b}(${c.port_b})`).join('；')"
            style="margin-bottom: 12px"
          />

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; flex-wrap: wrap; gap: 8px">
            <div>
              <h4 style="margin: 0">端口映射（DNAT：{{ dnatList.length }} 条 · 已占 {{ dnatSummary.wan_port_slots || 0 }} 个外网端口）</h4>
            </div>
            <a-space>
              <a-button size="small" @click="reconcileDnat">同步台账</a-button>
              <a-button size="small" type="primary" @click="openDnatModal()">新增端口映射</a-button>
            </a-space>
          </div>

          <a-table :dataSource="dnatList" :columns="dnatCols" row-key="id" size="small" :pagination="{ pageSize: 10 }" style="margin-bottom: 22px">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'lan_target'">
                <span class="tabular-nums">{{ record.lan_addr }}:{{ record.lan_port }}</span>
              </template>
              <template v-else-if="column.key === 'wan_target'">
                <span class="tabular-nums">{{ record.interface || 'wan1' }}:{{ record.wan_port }}</span>
              </template>
              <template v-else-if="column.key === 'enabled'">
                <a-switch
                  :checked="record.enabled === 'yes' || record.enabled === true"
                  size="small"
                  @change="(v: any) => toggleDnat(record, Boolean(v))"
                />
              </template>
              <template v-else-if="column.key === 'action'">
                <a-space>
                  <a-button size="small" @click="openDnatModal(record)">编辑</a-button>
                  <a-popconfirm title="确认删除该端口映射？" @confirm="deleteDnat(record.id)">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
            <h4 style="margin: 0">DMZ 主机（{{ dmzList.length }} 条）</h4>
            <a-button size="small" @click="openDmzModal()">新增 DMZ</a-button>
          </div>
          <a-table :dataSource="dmzList" :columns="dmzCols" row-key="id" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'enabled'">
                <a-switch
                  :checked="record.enabled === 'yes' || record.enabled === true"
                  size="small"
                  @change="(v: any) => toggleDmz(record, Boolean(v))"
                />
              </template>
              <template v-else-if="column.key === 'action'">
                <a-space>
                  <a-button size="small" @click="openDmzModal(record)">编辑</a-button>
                  <a-popconfirm title="确认删除该 DMZ 规则？" @confirm="deleteDmz(record.id)">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </template>

        <template v-else-if="tab === 'arp'">
          <div class="section-toolbar">
            <div class="section-toolbar-left">
              <span>ARP 绑定与防蹭网表</span>
              <span class="section-count-badge tabular-nums">{{ filteredArp.length }}</span>
            </div>
            <a-input-search v-model:value="arpKeyword" placeholder="筛选 IP / MAC / 主机名" size="small" style="width: 240px" allow-clear />
          </div>
          <div class="flat-table-wrap">
            <a-table :dataSource="filteredArp" :columns="arpCols" row-key="id" size="small" :pagination="{ pageSize: 15 }">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'bind_state'">
                  <a-tag :color="Number(record.bind_type) > 0 ? 'green' : 'default'" style="margin: 0">
                    {{ Number(record.bind_type) === 1 ? '已绑定' : Number(record.bind_type) === 2 ? '静态绑定' : '未绑定' }}
                  </a-tag>
                </template>
                <template v-else-if="column.key === 'action'">
                  <a-button v-if="Number(record.bind_type) === 0" size="small" type="primary" ghost @click="arpAction(record.id, 'up')">绑定</a-button>
                  <a-button v-else size="small" @click="arpAction(record.id, 'down')">解绑</a-button>
                </template>
              </template>
            </a-table>
          </div>
        </template>

        <template v-else-if="tab === 'dns-replace'">
          <div class="section-toolbar">
            <div class="section-toolbar-left">
              <span>多线路自定义 DNS（dns_replace）</span>
              <span class="section-count-badge tabular-nums">{{ dnsReplaces.length }}</span>
            </div>
          </div>
          <div class="flat-table-wrap">
            <a-table :dataSource="dnsReplaces" :columns="dnsReplaceCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'enabled'">
                  <a-switch size="small" :checked="record.enabled === 'yes'" @change="(v: any) => dnsReplaceAction(record.id, v ? 'up' : 'down')" />
                </template>
              </template>
            </a-table>
          </div>
        </template>
    </div>

    <!-- DNS Edit Modal -->
    <a-modal v-model:open="dnsEditModal" title="编辑 DNS 解析配置" :confirm-loading="savingDns" @ok="saveDnsEdit">
      <a-form layout="vertical">
        <a-form-item label="主 DNS (dns1)">
          <a-input v-model:value="dnsForm.dns1" placeholder="223.5.5.5" />
        </a-form-item>
        <a-form-item label="备 DNS (dns2)">
          <a-input v-model:value="dnsForm.dns2" placeholder="119.29.29.29" />
        </a-form-item>
        <a-form-item label="上游协议 (DoT / DoH)">
          <a-input v-model:value="dnsForm.query" placeholder="如 https://dns.alidns.com/dns-query" />
        </a-form-item>
        <a-form-item label="缓存 TTL (秒)">
          <a-input-number v-model:value="dnsForm.cache_ttl" :min="0" :max="86400" style="width: 100%" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- DHCP Static Modal -->
    <a-modal v-model:open="staticModal" :title="editingStaticId ? '编辑 DHCP 静态绑定' : '新增 DHCP 静态绑定'" @ok="saveStatic">
      <a-form layout="vertical">
        <a-form-item label="名称 (tagname)" required><a-input v-model:value="staticForm.tagname" /></a-form-item>
        <a-form-item label="MAC 地址" required><a-input v-model:value="staticForm.mac" placeholder="aa:bb:cc:dd:ee:ff" /></a-form-item>
        <a-form-item label="IP 地址" required><a-input v-model:value="staticForm.ip_addr" placeholder="10.10.30.60" /></a-form-item>
        <a-form-item label="备注"><a-input v-model:value="staticForm.comment" /></a-form-item>
      </a-form>
    </a-modal>

    <!-- VLAN Modal -->
    <a-modal v-model:open="vlanModal" title="新增 VLAN" @ok="saveVlan">
      <a-form layout="vertical">
        <a-form-item label="VLAN ID" required><a-input-number v-model:value="vlanForm.id" :min="2" :max="4094" style="width: 100%" /></a-form-item>
        <a-form-item label="VLAN 名称" required><a-input v-model:value="vlanForm.name" /></a-form-item>
        <a-form-item label="绑定物理网口"><a-input v-model:value="vlanForm.interface" placeholder="eth3" /></a-form-item>
      </a-form>
    </a-modal>

    <!-- DNAT Port Mapping Modal -->
    <a-modal v-model:open="dnatModal" :title="editingDnatId ? '编辑端口映射 (DNAT)' : '新增端口映射 (DNAT)'" @ok="saveDnat">
      <a-form layout="vertical">
        <a-form-item label="规则名称" required>
          <a-input v-model:value="dnatForm.tagname" placeholder="如：NAS-Web / HomeAssistant" />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="WAN 接口（多口用逗号分隔）" required>
              <a-input v-model:value="dnatForm.interface" placeholder="wan1" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="协议" required>
              <a-select v-model:value="dnatForm.protocol">
                <a-select-option value="tcp">TCP</a-select-option>
                <a-select-option value="udp">UDP</a-select-option>
                <a-select-option value="tcp+udp">TCP + UDP</a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="外网端口（支持 80 或 8000-8010，逗号分隔）" required>
              <a-input v-model:value="dnatForm.wan_port" placeholder="8443" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="内网端口（与外网端口段数一致）" required>
              <a-input v-model:value="dnatForm.lan_port" placeholder="5666" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="内网目标 IPv4（可从右侧快捷选择在线终端）" required>
          <a-auto-complete
            v-model:value="dnatForm.lan_addr"
            :options="onlineClientOptions"
            placeholder="10.10.30.253"
          />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="归属账号（用于配额台账）">
              <a-input v-model:value="dnatForm.owner" placeholder="admin" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="备注">
              <a-input v-model:value="dnatForm.comment" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>

    <!-- DMZ Modal -->
    <a-modal v-model:open="dmzModal" :title="editingDmzId ? '编辑 DMZ 主机' : '新增 DMZ 主机'" @ok="saveDmz">
      <a-alert type="warning" show-icon message="开启 DMZ 会将指定 WAN 口全部入站流量转发到内网主机，请谨慎使用。" style="margin-bottom: 12px" />
      <a-form layout="vertical">
        <a-form-item label="名称" required><a-input v-model:value="dmzForm.tagname" /></a-form-item>
        <a-form-item label="WAN 接口" required><a-input v-model:value="dmzForm.interface" placeholder="wan1" /></a-form-item>
        <a-form-item label="内网主机 IPv4" required><a-input v-model:value="dmzForm.lan_addr" placeholder="10.10.30.29" /></a-form-item>
        <a-form-item label="备注"><a-input v-model:value="dmzForm.comment" /></a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api, formatRate } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const primaryTabs = [
  { key: 'interfaces', label: '接口' },
  { key: 'dns', label: 'DNS' },
  { key: 'dhcp', label: 'DHCP' },
  { key: 'dhcp6', label: 'DHCPv6' },
  { key: 'vlan', label: 'VLAN' },
  { key: 'pppoe', label: 'PPPoE' },
  { key: 'arp', label: 'ARP 绑定' },
  { key: 'dns-replace', label: '多线 DNS' },
  { key: 'nat', label: 'NAT / 端口映射 / DMZ' },
]

const tab = useTabQuery(['interfaces', 'dns', 'dhcp', 'dhcp6', 'vlan', 'pppoe', 'arp', 'dns-replace', 'nat'], 'interfaces')
const loading = ref(false)

const sysBasic = ref<any>({})
const kernel = ref<any>({})
const interfaces = ref<any[]>([])
const wanCards = ref<any[]>([])
const lanCards = ref<any[]>([])
const physicalNics = ref<any[]>([])
const netDrawerOpen = ref(false)
const selectedNetIface = ref<any>(null)

function openNetIface(it: any) {
  selectedNetIface.value = it
  netDrawerOpen.value = true
}

const nicCols = [
  { title: '网口', dataIndex: 'name', width: 80 },
  { title: '状态', key: 'link', width: 80 },
  { title: '速率', dataIndex: 'speed', width: 105 },
  { title: '双工', dataIndex: 'duplex', width: 85 },
  { title: '绑定接口', dataIndex: 'bound', width: 100 },
  { title: '驱动', dataIndex: 'driver', width: 80 },
  { title: '型号', dataIndex: 'model', ellipsis: true },
  { title: 'MAC 地址', dataIndex: 'mac', width: 150 },
]
const dns = ref<any>({})
const dhcpServices = ref<any[]>([])
const dhcpPools = ref<any[]>([])
const dhcpStatics = ref<any[]>([])
const arpRows = ref<any[]>([])
const arpKeyword = ref('')
const dnsReplaces = ref<any[]>([])
const dhcp6Clients = ref<any[]>([])
const vlans = ref<any[]>([])
const pppoe = ref<any>({})
const dnatList = ref<any[]>([])
const dnatConflicts = ref<any[]>([])
const dnatSummary = ref<any>({})
const dmzList = ref<any[]>([])
const onlineClients = ref<any[]>([])

const staticModal = ref(false)
const editingStaticId = ref<any>(null)
const staticForm = reactive({ tagname: '', mac: '', ip_addr: '', comment: '', enabled: true })
const vlanModal = ref(false)
const vlanForm = reactive({ id: 10, name: 'vlan10', interface: 'eth3' })

const dnatModal = ref(false)
const editingDnatId = ref<any>(null)
const dnatForm = reactive({
  tagname: '',
  interface: 'wan1',
  protocol: 'tcp',
  wan_port: '',
  lan_addr: '',
  lan_port: '',
  owner: 'admin',
  comment: '',
  enabled: true,
})

const dmzModal = ref(false)
const editingDmzId = ref<any>(null)
const dmzForm = reactive({ tagname: '', interface: 'wan1', lan_addr: '', comment: '', enabled: true })
const dnsEditModal = ref(false)
const savingDns = ref(false)
const dnsForm = reactive({ dns1: '', dns2: '', query: '', cache_ttl: 300 })

function openDnsEdit() {
  dnsForm.dns1 = dns.value?.config?.dns1 || dns.value?.dns1 || ''
  dnsForm.dns2 = dns.value?.config?.dns2 || dns.value?.dns2 || ''
  dnsForm.query = dns.value?.config?.query || dns.value?.query || ''
  dnsForm.cache_ttl = Number(dns.value?.config?.cacheTtl ?? dns.value?.config?.cache_ttl ?? dns.value?.cache_ttl ?? 300)
  dnsEditModal.value = true
}

async function saveDnsEdit() {
  savingDns.value = true
  try {
    await api.v4Put(
      store.activeRouterId,
      '/network/dns/config',
      { ...(dns.value?.config || {}), dns1: dnsForm.dns1, dns2: dnsForm.dns2, query: dnsForm.query, cache_ttl: dnsForm.cache_ttl },
      store.dryRun
    )
    message.success(store.dryRun ? 'DNS 配置演练完成' : 'DNS 配置已保存')
    dnsEditModal.value = false
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '保存 DNS 配置失败')
  } finally {
    savingDns.value = false
  }
}

const onlineClientOptions = computed(() =>
  onlineClients.value
    .filter((c) => c.ip_addr)
    .map((c) => ({
      value: c.ip_addr,
      label: `${c.ip_addr} (${c.comment || c.hostname || c.termname || c.mac})`,
    }))
)

const ifaceCols = [
  { title: '接口', dataIndex: 'interface' },
  { title: 'IP 地址', dataIndex: 'addr' },
  { title: '连接类型', dataIndex: 'connect_type' },
  { title: '实时下行', customRender: ({ record }: any) => formatRate(record.download_rate || record.down || 0, true) },
  { title: '实时上行', customRender: ({ record }: any) => formatRate(record.upload_rate || record.up || 0, true) },
]

const dnsStatCols = [
  { title: '日期', dataIndex: 'date' },
  { title: '总请求', dataIndex: 'request' },
  { title: '命中', dataIndex: 'hit' },
  { title: '未命中', dataIndex: 'miss' },
]

const dhcpCols = [
  { title: '接口', dataIndex: 'interface' },
  { title: '名称', dataIndex: 'tag' },
  { title: '地址池', dataIndex: 'pool' },
  { title: '网关', dataIndex: 'gateway' },
  { title: 'DNS', customRender: ({ record }: any) => `${record.dns1 || '-'} / ${record.dns2 || '-'}` },
  { title: '剩余可用', dataIndex: 'available' },
]

const arpCols = [
  { title: 'IP 地址', dataIndex: 'ip_addr', width: 130 },
  { title: 'MAC 地址', dataIndex: 'mac', width: 155 },
  { title: '接口', dataIndex: 'interface', width: 90 },
  { title: '主机名 / 备注', customRender: ({ record }: any) => record.termname || record.tagname || record.comment || '—' },
  { title: '绑定状态', key: 'bind_state', width: 105 },
  { title: '操作', key: 'action', width: 95 },
]

const dnsReplaceCols = [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name || `DNS_${record.id}`, width: 140 },
  { title: '出口接口', dataIndex: 'interface', width: 95 },
  { title: '主 DNS', dataIndex: 'dns1' },
  { title: '备 DNS', dataIndex: 'dns2' },
  { title: '备注', dataIndex: 'comment' },
  { title: '启用', key: 'enabled', width: 76 },
]

const filteredArp = computed(() => {
  const kw = arpKeyword.value.trim().toLowerCase()
  if (!kw) return arpRows.value
  return arpRows.value.filter((r) => JSON.stringify(r).toLowerCase().includes(kw))
})

const dhcpStaticCols = [
  { title: '名称', dataIndex: 'tag' },
  { title: '主机名', dataIndex: 'hostname' },
  { title: 'IP 地址', dataIndex: 'ip_addr' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '接口', dataIndex: 'interface' },
  { title: '启用', key: 'enabled', width: 85 },
  { title: '操作', key: 'action', width: 130 },
]

const dhcp6Cols = [
  { title: '主机名 / 终端', customRender: ({ record }: any) => record.hostname || record.termname || record.tagname || record.name || '—' },
  { title: 'IPv6 地址', customRender: ({ record }: any) => String(record.ipv6_addr || record.ip_addr || record.ipv6 || record.ip6 || record.addr || '—').trim() },
  { title: '链路本地地址', customRender: ({ record }: any) => String(record.link_addr || record.duid || '—').trim(), ellipsis: true },
  { title: 'MAC 地址', customRender: ({ record }: any) => record.mac || record.mac_addr || '—', width: 160 },
  { title: '接口', customRender: ({ record }: any) => record.interface || record.iface || 'lan1', width: 90 },
  { title: '租约到期', customRender: ({ record }: any) => formatLeaseExpire(record.expires || record.expire_time || record.expires_time), width: 165 },
  { title: '备注', customRender: ({ record }: any) => record.comment || '—', ellipsis: true },
]

function formatLeaseExpire(v: any): string {
  const n = Number(v || 0)
  if (!n) return '—'
  const ms = n > 1e12 ? n : n * 1000
  const d = new Date(ms)
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('zh-CN', { hour12: false })
}

const vlanCols = [
  { title: 'VLAN ID', dataIndex: 'id' },
  { title: '名称', dataIndex: 'name' },
  { title: '接口', dataIndex: 'interface' },
  { title: '备注', dataIndex: 'comment' },
]

const dnatCols = [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name || `PM_${record.id}` },
  { title: '外网入口', key: 'wan_target' },
  { title: '内网目标', key: 'lan_target' },
  { title: '协议', dataIndex: 'protocol', width: 90 },
  { title: '归属', dataIndex: 'owner', width: 90 },
  { title: '状态', key: 'enabled', width: 85 },
  { title: '操作', key: 'action', width: 130 },
]

const dmzCols = [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name || `DMZ_${record.id}` },
  { title: '接口', dataIndex: 'interface' },
  { title: '内网主机 IP', dataIndex: 'lan_addr' },
  { title: '备注', dataIndex: 'comment' },
  { title: '状态', key: 'enabled', width: 85 },
  { title: '操作', key: 'action', width: 130 },
]

function pickArray(res: any, key?: string): any[] {
  if (Array.isArray(res)) return res
  if (key && Array.isArray(res?.[key])) return res[key]
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.items)) return res.items
  return []
}

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  loading.value = true
  try {
    if (tab.value === 'interfaces') {
      const [ov, wansRes, lansRes, physApiRes, physV4Res] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/overview`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/network/wan`, undefined, true).catch(() => []),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/network/lan`, undefined, true).catch(() => []),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/interfaces/physical`, undefined, true).catch(() => null),
        api.v4Get(rid, '/monitoring/interfaces-physical', undefined, true).catch(() => ({})),
      ])
      const physRes = physApiRes || physV4Res
      const sys = ov?.system?.sysinfo || (Array.isArray(ov?.system) ? ov.system[0] : ov?.system) || {}
      sysBasic.value = {
        hostname: sys.hostname,
        name: sys.verinfo?.verstring || sys.verinfo?.version || '',
        timezone: 'UTC+8',
      }
      const history = pickArray(ov?.interfaces?.traffic?.wans_stat_history ?? ov?.interfaces?.wans_stat_history)
      const latestWanRate = new Map<string, { down: number; up: number; ts: number }>()
      for (const h of history) {
        const key = String(h.interface || h.name || '').toLowerCase()
        if (!key) continue
        const ts = Number(h.timestamp || 0)
        const cur = latestWanRate.get(key)
        if (!cur || ts >= cur.ts) {
          latestWanRate.set(key, { down: Number(h.download || 0), up: Number(h.upload || 0), ts })
        }
      }

      wanCards.value = pickArray(wansRes).map((w: any, idx: number) => {
        const key = String(w.name || w.tagname || '').toLowerCase()
        const isPppoe = Number(w.internet) === 2 || Number(w.pppoe_status) > 0
        const isDhcp = Number(w.internet) === 1 || Number(w.dhcp_status) > 0
        const connType = isPppoe ? 'PPPOE' : isDhcp ? 'DHCP' : '静态'
        const ip = w.pppoe_ip_addr || w.dhcp_ip_addr || w.ip_mask || '—'
        const gw = w.pppoe_gateway || w.dhcp_gateway || w.gateway || '—'
        const rate = latestWanRate.get(key)
        return {
          id: `wan_${idx}`,
          name: w.tagname || w.name || `wan${idx + 1}`,
          connectType: connType,
          statusText: ip !== '—' ? '线路检测成功' : '未连接',
          ip,
          gateway: gw,
          members: w.bandeth || w.interface || (key === 'wan1' ? 'eth2' : key === 'wan2' ? 'eth1' : '—'),
          down: rate ? formatRate(rate.down, true) : '0 B/s',
          up: rate ? formatRate(rate.up, true) : '0 B/s',
        }
      })

      lanCards.value = pickArray(lansRes).map((l: any, idx: number) => ({
        id: `lan_${idx}`,
        name: l.tagname || l.name || `lan${idx + 1}`,
        connectType: l.linkmode === 4 ? '已连接' : 'LAN',
        dhcpServer: Number(l.dhcp_server) === 1,
        ip: l.ip_mask || l.ip_addr || '—',
        gateway: '',
        members: l.bandeth || 'eth0, eth3, eth4',
        down: formatRate(sys.stream?.download || 0, false),
        up: formatRate(sys.stream?.upload || 0, false),
      }))

      const etherInfo = physRes?.ether_info || physRes?.data?.ether_info || {}
      const nicRows: any[] = []
      for (const [name, info] of Object.entries<any>(etherInfo)) {
        const bound = lanCards.value.find((l) => l.members.split(/[,\s]+/).includes(name))?.name
          || wanCards.value.find((w) => w.members.split(/[,\s]+/).includes(name))?.name
          || 'Null'
        nicRows.push({
          name,
          link: Number(info?.link) === 1,
          speed: Number(info?.speed) > 0 ? `${info.speed} Mbps` : '—',
          duplex: Number(info?.duplex) === 1 ? '全双工' : '自动',
          bound: info?.interface || bound,
          driver: info?.driver || '—',
          model: info?.model || (info?.driver === 'igc' ? 'Intel Corporation Ethernet Controller I226-V' : info?.driver === 'ixgbe' ? 'Intel Corporation 82599ES 10-Gigabit SFI/SFP+ Network Connection' : '—'),
          mac: info?.mac || '—',
        })
      }
      if (nicRows.length > 0) {
        physicalNics.value = nicRows
      } else {
        const ifaces = await api.v4Get(rid, '/monitoring/interfaces-traffic', undefined, true).catch(() => ({}))
        physicalNics.value = pickArray(ifaces).map((x, idx) => ({
          name: x.interface || `if_${idx}`,
          link: true,
          speed: '—',
          duplex: '自动',
          bound: x.interface || '—',
          driver: '—',
          mac: '—',
        }))
      }
    } else if (tab.value === 'dns') {
      const [cfg, stats] = await Promise.all([
        api.v4Get(rid, '/network/dns/config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/network/dns/stats', undefined, true).catch(() => ({})),
      ])
      dns.value = { ...(cfg || {}), stats: Array.isArray(stats) ? stats : stats?.data || [] }
    } else if (tab.value === 'dhcp') {
      const [svcs, statics] = await Promise.all([
        api.v4Get(rid, '/network/dhcp/services', { limit: 100 }, true).catch(() => []),
        api.v4Get(rid, '/network/dhcp/static', { limit: 100 }, true).catch(() => []),
      ])
      dhcpServices.value = pickArray(svcs)
      dhcpStatics.value = pickArray(statics, 'static_data').map((x, i) => ({ ...x, id: x.id || i }))
      api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/network/dhcp-servers`, undefined, true)
        .then((r) => { dhcpPools.value = pickArray(r) })
        .catch(() => { dhcpPools.value = [] })
    } else if (tab.value === 'arp') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/arp`, { keyword: arpKeyword.value.trim() || undefined }, true).catch(() => ({}))
      arpRows.value = pickArray(res).map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
    } else if (tab.value === 'dns-replace') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/network/dns-replace`, undefined, true).catch(() => ({}))
      dnsReplaces.value = pickArray(res).map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
    } else if (tab.value === 'dhcp6') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/network/dhcp6/clients`, undefined, true).catch(() => [])
      dhcp6Clients.value = pickArray(res).map((x: any, i: number) => ({ ...x, _k: x.id ?? x.mac ?? x.ip_addr ?? i }))
    } else if (tab.value === 'vlan') {
      const res = await api.v4Get(rid, '/network/vlan', { limit: 100 }, true).catch(() => [])
      vlans.value = pickArray(res)
    } else if (tab.value === 'pppoe') {
      pppoe.value = (await api.v4Get(rid, '/network/pppoe/services', undefined, true).catch(() => ({}))) || {}
    } else if (tab.value === 'nat') {
      const [pmRes, dmz] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/port-mappings`, undefined, true).catch(() => ({ rules: [], conflicts: [], summary: {} })),
        api.v4Get(rid, '/network/dmz/rules', undefined, true).catch(() => []),
      ])
      dnatList.value = Array.isArray(pmRes?.rules) ? pmRes.rules : []
      dnatConflicts.value = Array.isArray(pmRes?.conflicts) ? pmRes.conflicts : []
      dnatSummary.value = pmRes?.summary || {}
      dmzList.value = pickArray(dmz).map((x, i) => ({ ...x, id: x.id || i }))
      // Lazy-load online clients for DNAT target picker
      if (onlineClients.value.length === 0) {
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/clients/ipv4-online`, { limit: 200 }, true)
          .then((res) => { onlineClients.value = pickArray(res) })
          .catch(() => {})
      }
    }
  } finally {
    loading.value = false
  }
}

function openStaticModal(rec?: any) {
  editingStaticId.value = rec?.id ?? null
  staticForm.tagname = rec?.tagname || rec?.hostname || ''
  staticForm.mac = rec?.mac || ''
  staticForm.ip_addr = rec?.ip_addr || ''
  staticForm.comment = rec?.comment || ''
  staticForm.enabled = rec ? rec.enabled === 'yes' || rec.enabled === true : true
  staticModal.value = true
}

async function saveStatic() {
  if (!staticForm.tagname || !staticForm.mac || !staticForm.ip_addr) {
    message.warning('请填写名称、MAC 与 IP 地址')
    return
  }
  const body = {
    enabled: staticForm.enabled ? 'yes' : 'no',
    interface: 'lan1',
    tagname: staticForm.tagname,
    mac: staticForm.mac,
    ip_addr: staticForm.ip_addr,
    comment: staticForm.comment,
  }
  if (editingStaticId.value) {
    await api.v4Put(store.activeRouterId, `/network/dhcp/static/${editingStaticId.value}`, body)
    message.success('已更新静态绑定')
  } else {
    await api.v4Post(store.activeRouterId, '/network/dhcp/static', body)
    message.success('已添加静态绑定')
  }
  staticModal.value = false
  loadTab()
}

async function toggleStatic(rec: any, enabled: boolean) {
  await api.v4Patch(store.activeRouterId, `/network/dhcp/static/${rec.id}`, { enabled: enabled ? 'yes' : 'no' })
  message.success(enabled ? '已启用' : '已停用')
  loadTab()
}

async function deleteStatic(id: any) {
  await api.v4Delete(store.activeRouterId, `/network/dhcp/static/${id}`)
  message.success('已删除静态绑定')
  loadTab()
}

async function saveVlan() {
  await api.v4Post(store.activeRouterId, '/network/vlan', {
    id: String(vlanForm.id),
    name: vlanForm.name,
    interface: vlanForm.interface,
    enabled: 'yes',
  })
  message.success('已创建 VLAN')
  vlanModal.value = false
  loadTab()
}

function openDnatModal(rec?: any) {
  editingDnatId.value = rec?.id ?? null
  dnatForm.tagname = rec?.tagname || rec?.name || ''
  dnatForm.interface = rec?.interface || 'wan1'
  dnatForm.protocol = rec?.protocol || 'tcp'
  dnatForm.wan_port = rec?.wan_port || ''
  dnatForm.lan_addr = rec?.lan_addr || ''
  dnatForm.lan_port = rec?.lan_port || ''
  dnatForm.owner = rec?.owner && rec.owner !== 'router' ? rec.owner : 'admin'
  dnatForm.comment = rec?.comment || ''
  dnatForm.enabled = rec ? rec.enabled === 'yes' || rec.enabled === true : true
  dnatModal.value = true
}

async function saveDnat() {
  if (!dnatForm.wan_port || !dnatForm.lan_port || !dnatForm.lan_addr) {
    message.warning('请填写外网端口、内网端口与内网目标 IP')
    return
  }
  const rid = encodeURIComponent(store.activeRouterId)
  const body = { ...dnatForm }
  try {
    if (editingDnatId.value) {
      await api.put(`/api/v1/ikuai/${rid}/port-mappings/${editingDnatId.value}`, body)
      message.success('已更新端口映射')
    } else {
      await api.post(`/api/v1/ikuai/${rid}/port-mappings`, body)
      message.success('已创建端口映射')
    }
    dnatModal.value = false
    loadTab()
  } catch (e: any) {
    if (e?.code === 1005) {
      message.error(e.message || '检测到外网端口冲突')
    }
  }
}

async function toggleDnat(rec: any, enabled: boolean) {
  const rid = encodeURIComponent(store.activeRouterId)
  await api.patch(`/api/v1/ikuai/${rid}/port-mappings/${rec.id}`, { enabled })
  message.success(enabled ? '已启用端口映射' : '已停用端口映射')
  loadTab()
}

async function deleteDnat(id: any) {
  const rid = encodeURIComponent(store.activeRouterId)
  await api.del(`/api/v1/ikuai/${rid}/port-mappings/${id}`)
  message.success('已删除端口映射')
  loadTab()
}

async function reconcileDnat() {
  const rid = encodeURIComponent(store.activeRouterId)
  const res = await api.post(`/api/v1/ikuai/${rid}/port-mappings/reconcile`)
  message.success(`台账对账完成（实时规则 ${res?.live_rules ?? 0} 条，清理过期台账 ${res?.pruned ?? 0} 条）`)
  loadTab()
}

function openDmzModal(rec?: any) {
  editingDmzId.value = rec?.id ?? null
  dmzForm.tagname = rec?.tagname || rec?.name || ''
  dmzForm.interface = rec?.interface || 'wan1'
  dmzForm.lan_addr = rec?.lan_addr || ''
  dmzForm.comment = rec?.comment || ''
  dmzForm.enabled = rec ? rec.enabled === 'yes' || rec.enabled === true : true
  dmzModal.value = true
}

async function saveDmz() {
  if (!dmzForm.lan_addr) {
    message.warning('请填写内网主机 IPv4')
    return
  }
  const body = {
    tagname: dmzForm.tagname,
    interface: dmzForm.interface || 'wan1',
    lan_addr: dmzForm.lan_addr,
    comment: dmzForm.comment,
    enabled: dmzForm.enabled ? 'yes' : 'no',
  }
  if (editingDmzId.value) {
    await api.v4Put(store.activeRouterId, `/network/dmz/rules/${editingDmzId.value}`, body)
    message.success('已更新 DMZ')
  } else {
    await api.v4Post(store.activeRouterId, '/network/dmz/rules', body)
    message.success('已新增 DMZ')
  }
  dmzModal.value = false
  loadTab()
}

async function toggleDmz(rec: any, enabled: boolean) {
  await api.v4Patch(store.activeRouterId, `/network/dmz/rules/${rec.id}`, { enabled: enabled ? 'yes' : 'no' })
  message.success(enabled ? '已启用 DMZ' : '已停用 DMZ')
  loadTab()
}

async function deleteDmz(id: any) {
  await api.v4Delete(store.activeRouterId, `/network/dmz/rules/${id}`)
  message.success('已删除 DMZ')
  loadTab()
}

async function reconnectWan(ifaceName: string) {
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/wan/reconnect`, { interface_id: ifaceName === 'wan2' ? 2 : 1 })
    message.success(store.dryRun ? 'WAN 重拨演练完成' : `已发起 ${ifaceName.toUpperCase()} 重拨`)
  } catch (e: any) {
    message.error(e?.message || 'WAN 重拨失败')
  }
}

async function arpAction(id: any, action: 'up' | 'down') {
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/arp/${encodeURIComponent(String(id))}/${action}`, {}, { silent: true })
    message.success(store.dryRun ? 'ARP 绑定演练完成' : (action === 'up' ? '已启用 ARP 绑定' : '已解除 ARP 绑定'))
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || 'ARP 操作失败')
  }
}

async function dnsReplaceAction(id: any, action: 'up' | 'down') {
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/network/dns-replace/${encodeURIComponent(String(id))}/${action}`, {}, { silent: true })
    message.success(store.dryRun ? '多线 DNS 演练完成' : '状态已更新')
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '操作失败')
  }
}

watch(tab, () => loadTab())
watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
