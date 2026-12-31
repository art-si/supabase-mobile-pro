<script setup lang="ts">
import { useAppBack } from '@mobile-core/app-back'
useAppBack()

import { onShow } from '@dcloudio/uni-app'
import { enableManagedWorkspaceAppearance, refreshAppearance } from '@mobile-core/appearance-preference'

enableManagedWorkspaceAppearance()
onShow(() => { void refreshAppearance() })

defineOptions({ name: 'MobileStarter' })

// #ifdef APP && VUE3-VAPOR
import { useNativeIconFont } from '@mobile-core/native-icon-font'
useNativeIconFont()
// #endif
</script>

<style lang="scss">
@use '@mobile-core/styles/global.scss' as platform;
@use '@mobile-core/styles/workspace.scss' as workspace;
@use '@mobile-core/styles/typography.scss' as typography;
@use '@mobile-core/styles/workbench.scss' as workbench;
@use '@mobile-core/styles/grouped-list.scss' as groups;

/* #ifdef MP-WEIXIN */
@include platform.apply('tms', $embed-body-font: false);
/* #endif */
/* #ifndef MP-WEIXIN */
@include platform.apply('tms');
/* #endif */
@include workspace.apply();
@include groups.styles();
@include typography.apply();
@include workbench.apply('.appearance-host', 'appearance', true);
@include workbench.interactions('.appearance-host');
</style>
