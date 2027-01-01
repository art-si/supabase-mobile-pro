<script setup lang="ts">
// Isolated, offline Vapor preview. Use the same gallery as Workspace without a session.
import { provide } from 'vue'
import { reactExampleContentKey } from '@mobile-core/glass-preview'
import { reactExampleContent } from './glass/react-documentation'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'
import MobileAppearanceMode from '@mobile-core/components/MobileAppearanceMode.vue'
import MobileGlassGallery from '@mobile-core/components/MobileGlassGallery.vue'

provide(reactExampleContentKey, reactExampleContent)
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'appearance-host', 'appearance-indigo']" scroll-body-id="preview-body">
    <view class="gallery">
      <MobileAppearanceMode />
      <MobileGlassGallery />
    </view>
  </MobileWorkspace>
</template>

<style scoped>
.gallery { padding:24px 16px 64px; }
</style>
