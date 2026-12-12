# 移动端共用 Web 字典

系统字典统一从 `@mobile-core/web-dictionary` 读。读取闭包由子仓提供，继续使用该子仓的会话、
菜单权限、请求客户端和既有最小权限。Pro 不持有账号、令牌或项目配置，也不负责跨账号缓存。

- 按编码读选项：`readWebDictionary(authorizedRead, 'sysUserIdentityType')`。
  只读启用类型下的启用项，按 Web 的 `sort.asc,id.asc`，以实际返回数量推进偏移，直到空页。
  失败、重复分页或超限会抛错，不把读到的一部分当完整结果。
- 历史状态仅用于记录回显：`readWebDictionary(authorizedRead, code, { historicalValue: value })`。
  单值回查不进筛选和编辑选项。
- 应用已按类型 ID 缓存整套字典时，用 `readWebDictionaryTable(authorizedRead, table, select)`。
  子仓仍负责按原字典类型关联、转换服务端字段，并在退出和换号时清掉自己的缓存。
- 列表筛选用 `MobileSelect clearable`。字典选项不要拼接「全部」一行；未选提示由
  `placeholder` 单独提供。选中后右侧的清除按钮只清当前字段；表单必选项不启用此属性。
- 站点、地址、货物、提醒场景等若来自独立业务接口，继续按那个接口读取。不要替换为假字典，
  也不要为了复用给子仓新增读表权限。