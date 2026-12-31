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

## 管理员维护入口

在 Web「字典管理」中按类型编码查找。改显示名称时编辑标签，保留已用于单据的值和编码。
调整排序或启停后，重新打开表单或刷新列表查看。必选字典为空时先补齐有效项，客户端不会用旧的固定列表兜底。

| 业务位置 | 字典类型编码 |
| --- | --- |
| 员工任职状态、用工类型、流程业务类型 | `hrEmploymentStatus`、`hrEmploymentType`、`workflowBusinessType` |
| 站点水印、语言、验证控件、单号重置、AI | `sysWatermarkContentType`、`sysWebsiteLanguage`、`sysTurnstileSize`、`sysTurnstileTheme`、`documentNumberResetCycle`、`aiRunFeature`、`aiProvider` |
| 司机异常报备 | `tmsOrderExceptionType`、`tmsOrderExceptionStage` |
| 发票和运单费用 | `tmsInvoiceDirection`、`tmsInvoiceType`、`tmsExpenseClassification`、`tmsExpensePaymentChannel` |
| 现金支付、差旅交通工具、应收结算方式 | `tmsCashPaymentMethod`、`fmsTravelTransportMode`、`arSettlementMethod` |
| 主数据中的物料、库存、BOM、排班和结算 | `mdmMaterialSource`、`mdmMaterialCodeStrategy`、`mdmStockMovementDirection`、`mdmInventoryMovementType`、`mdmBomPurpose`、`mdmShiftScheduleDateMode`、`fmsPayableSettlementPurpose`、`fmsPayableSettlementMethodCategory`、`fmsPayableSettlementCashMethod` |
| 安全管理中的隐患、风险、任务、作业票和设备 | `smisHazardLevel`、`smisHazardSourceRiskLevel`、`smisHiddenHazardTaskStatus`、`smisHiddenHazardGovernanceStatus`、`smisRiskInspectionTaskStatus`、`smisSpecialOperationPermitStatus`、`smisEquipmentUseStatus`、`smisEquipmentOperationStatus` |

运单费用支付渠道位于 `tmsWaybillCostDict` 下。已有单据使用中文值「现金、油卡、微信、支付宝、银行转账、其他」。
例如把「油卡」的标签改成「加油卡」时，值仍是「油卡」，以便继续执行油卡业务校验。流程业务类型中的「出差申请单」使用值 `fms_travel_application`。

遇到数据库约束、审批流程或专用处理逻辑时，表单只接受服务端支持且字典已启用的值。
例如新增员工只允许接口支持的在职和试用状态。增加全新的业务动作需要同步更新接口与客户端。
显示模式、字体、动效等由各端实际支持的渲染能力决定，不随业务字典变化。
