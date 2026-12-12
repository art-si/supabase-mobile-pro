# 公共移动树

`@mobile-core/components/MobileTree.vue` 适合组织、分类等层级导航。传入稳定的 `id`、`parentId` 和 `label`；可选 `description`、`keywords`、`accessibleLabel`、`icon`、`disabled`。展开和选中是两个独立按钮，父节点也可以选。组件仅通过 `select` 交还 ID，不查询接口，不提交权限或筛选。

```vue
<MobileTree
  label="可用组织"
  :nodes="nodes"
  :query="keyword"
  :selected-id="draftId"
  @select="draftId = $event"
/>
```

默认收起下级，恢复已有选择时展开其路径；搜索按名称、描述、关键词匹配并保留父链，退出搜索不改变手动展开状态。空态用 `empty` 插槽。组织类型、可见范围、包含下级的查询语义和应用按钮由业务侧决定。长树放在公共弹层的滚动正文，工具栏和应用按钮留在固定区域。
