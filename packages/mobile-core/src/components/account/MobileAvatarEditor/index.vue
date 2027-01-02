<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import MobileAvatar from '../MobileAvatar/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
// #ifdef APP || MP-WEIXIN
import MobileNativeAvatarCropper from './modules/MobileNativeAvatarCropper.vue'
// #endif
// #ifdef H5
import { shallowRef } from 'vue'
import MobileAvatarCropper from './modules/MobileAvatarCropper.vue'
import { elementOf } from '../../../composables/forms/form-focus'
import { activeSheetSurface } from '../../../composables/overlays/overlay-focus'
import { useOverlayScrollLock } from '../../../composables/overlays/overlay-scroll'
// #endif
import { chooseAvatarImage } from '../../../utils/media/picker/media-choose'
import { createUploadQueue } from '../../../utils/media/upload/upload-queue'
import { useOverlayFocus } from '../../../composables/overlays/overlay-focus'
// #ifdef APP && VUE3-VAPOR
import { onBackPress } from '@dcloudio/uni-app'
import { useNativeOverlayPresentation } from '../../../composables/overlays/overlay-identity'
// #endif
import type { UploadedMedia } from '../../../api/media/media-upload'
import type { UploadOptions } from '../../../utils/media/upload/upload-progress'
import type { UploadImageNormalizer } from '../../../utils/media/images/image-prepare'
defineOptions({options:{styleIsolation:'apply-shared'}})
type UploadRecovery = 'login' | 'retry' | 'remove'
const recoveryLabels: Record<UploadRecovery, string> = { login: '登录后继续', retry: '重试上传', remove: '重新选择照片' }
const props=withDefaults(defineProps<{name?:string;emptyLabel?:string;scope:string|number;disabled?:boolean;upload:(path:string,options:UploadOptions)=>Promise<UploadedMedia>;errorText:(error:unknown)=>string;recovery?:(error:unknown)=>UploadRecovery;maxBytes?:number;normalizeUnsupportedImage?:UploadImageNormalizer}>(),{name:'',maxBytes:8*1024*1024})
const model=defineModel<UploadedMedia|null>({default:null})
const emit=defineEmits<{busy:[value:boolean];login:[]}>()
const selecting=ref(false),uploading=ref(false),visible=ref(false),raw=ref(''),local=ref(''),error=ref(''),progress=ref<number>(),pending=ref(''),rawNotice=ref('')
const uploadRecovery = ref<UploadRecovery>()
const panel=ref(),cropper=ref<{setRotate:(angle:number)=>void}>()
let version=0, cropVersion=0, cropScope=props.scope, disposed=false,releaseRaw:(()=>void)|undefined,angle=0,candidate=''
let releaseCrop: (() => void) | undefined
function clearCropFile() { releaseCrop?.(); releaseCrop = undefined }
const busy=computed(()=>selecting.value||uploading.value||visible.value)
// #ifdef APP && VUE3-VAPOR
const { host, presented, zIndex, handleBack } = useNativeOverlayPresentation(() => visible.value, () => 500)
onBackPress(() => handleBack(cancelCrop))
// #endif
const dialogStyle = computed(() => ({
  // #ifdef APP && VUE3-VAPOR
  zIndex: zIndex.value,
  // #endif
}))
// #ifdef H5
useOverlayScrollLock(() => visible.value)
// A filtered avatar card constrains fixed descendants. Stay in the sheet's
// focus boundary while letting the cropper use the whole viewport.
const drawerHost = shallowRef<HTMLElement>()
watch(visible, open => {
  drawerHost.value = open ? activeSheetSurface()?.closest<HTMLElement>('.glass-sheet') ?? undefined : undefined
}, { flush: 'sync' })
watch(panel, target => {
  const el = elementOf(target)
  if (!el?.isConnected || !el.showPopover || !(drawerHost.value || el.closest('.mobile-sheet, .glass-sheet'))) return
  el.setAttribute('popover', 'manual')
  if (!el.matches(':popover-open')) el.showPopover()
}, { flush: 'post' })
// #endif
watch(busy,value=>emit('busy',value),{immediate:true})
useOverlayFocus(visible,{panel:()=>panel.value,cancel:cancelCrop,initial:'.mobile-avatar-cropper__cancel, .wd-img-cropper__cancel'})
const queue=createUploadQueue<{key:string;path:string}>(async(item,signal)=>{
  const revision=version,scope=props.scope
  const current=()=>!disposed&&!signal.aborted&&revision===version&&scope===props.scope
  uploading.value=true;progress.value=undefined;error.value='';uploadRecovery.value=undefined
  let uploadPath=item.path,releaseCopy=()=>{}
  try{
    // Uni's H5 canvas exporter returns a local data URL. The common image
    // preparation accepts local blob URLs; do not widen it to remote sources.
    // #ifdef H5
    if(/^data:image\/(jpeg|png);base64,/.test(item.path)){
      const encoded=item.path.slice(item.path.indexOf(',')+1)
      if(encoded.length>Math.ceil(props.maxBytes/3)*4)throw Object.assign(new Error('IMAGE_INPUT_TOO_LARGE'),{code:'IMAGE_INPUT_TOO_LARGE'})
      const bytes=Uint8Array.from(atob(encoded),value=>value.charCodeAt(0))
      if(bytes.byteLength>props.maxBytes)throw Object.assign(new Error('IMAGE_INPUT_TOO_LARGE'),{code:'IMAGE_INPUT_TOO_LARGE'})
      uploadPath=URL.createObjectURL(new Blob([bytes],{type:item.path.startsWith('data:image/png')?'image/png':'image/jpeg'}))
      releaseCopy=()=>URL.revokeObjectURL(uploadPath)
    }
    // #endif
    if(!current())return
    const asset=await props.upload(uploadPath,{signal,onProgress:value=>{if(current())progress.value=value}})
    if(!current())return
    candidate=asset.id;local.value=item.path;model.value=asset;pending.value=''
  } catch (failure) {
    if (current()) {
      error.value = props.errorText(failure)
      uploadRecovery.value = props.recovery?.(failure) ?? 'retry'
      if (uploadRecovery.value === 'remove') {
        pending.value = ''
        clearCropFile()
      }
    }
  }
  finally{releaseCopy();if(current())uploading.value=false}
},1)
watch(()=>props.scope,()=>{version++;queue.clear();selecting.value=uploading.value=visible.value=false;error.value=local.value=pending.value='';uploadRecovery.value=undefined;releaseRaw?.();releaseRaw=undefined;clearCropFile()})
watch(()=>model.value?.id,id=>{if(id!==candidate)local.value=''})
async function choose(){
  if(props.disabled||busy.value)return
  const scope=props.scope,revision=++version
  selecting.value=true
  try{
    const media=(await chooseAvatarImage())[0]
    if(!media)return
    if(disposed||scope!==props.scope||revision!==version){media.release?.();return}
    error.value = ''
    uploadRecovery.value = undefined
    if(media.size>props.maxBytes||media.size<=0){media.release?.();error.value=`请选择 ${Math.floor(props.maxBytes/1024/1024)}MB 以内的图片`;return}
    releaseRaw?.();releaseRaw=media.release;raw.value=media.path;rawNotice.value=media.notice||'';angle=0;cropVersion=revision;cropScope=scope;visible.value=true
  } catch (failure) {
    if (!disposed && scope === props.scope && revision === version) {
      error.value = props.errorText(failure)
      uploadRecovery.value = undefined
    }
  }
  finally{if(scope===props.scope&&revision===version)selecting.value=false}
}
function cropped(result:{tempFilePath:string;dispose?:()=>void}){
  if(!result.tempFilePath||disposed||cropVersion!==version||cropScope!==props.scope){result.dispose?.();return}
  local.value = ''
  clearCropFile();releaseCrop=result.dispose
  releaseRaw?.();releaseRaw=undefined;pending.value=result.tempFilePath;visible.value=false
  queue.enqueue({key:'avatar-'+version,path:pending.value})
}
function recoverUpload() {
  if (props.disabled || busy.value) return
  if (uploadRecovery.value === 'login') emit('login')
  else if (uploadRecovery.value === 'remove') void choose()
  else if (pending.value) {
    queue.clear()
    queue.enqueue({ key: 'avatar-' + (++version), path: pending.value })
  }
}
function reset(){if(busy.value||props.disabled)return;candidate='';local.value='';pending.value='';model.value=null;error.value='';uploadRecovery.value=undefined;clearCropFile()}
function rotate(){angle=(angle+90)%360;cropper.value?.setRotate(angle)}
function cancelCrop(){version++;visible.value=false;releaseRaw?.();releaseRaw=undefined}
function cropError(){cancelCrop();error.value='这张图片暂时无法读取，请重新选择'}
onBeforeUnmount(()=>{disposed=true;queue.clear();releaseRaw?.();clearCropFile()})
</script>
<template>
  <view class="mobile-avatar-editor">
    <MobileAction class="mobile-avatar-editor__row" :aria-label="model ? '更换头像' : emptyLabel || '更换头像'"
      :disabled="disabled || busy" :aria-busy="busy" @click="choose">
      <MobileAvatar :src="local||model?.url" :name="name" :size="72"><slot /></MobileAvatar>
      <view class="mobile-avatar-editor__copy"><text class="mobile-avatar-editor__title">头像</text><text class="mobile-avatar-editor__hint" role="status">{{uploading?(progress!=null&&progress<100?`正在上传 ${Math.floor(progress)}%`:'正在处理头像…'):selecting?'正在选择…':model?'更换头像':emptyLabel||'点击更换头像'}}</text></view>
      <MobileIcon name="camera" :size="22" />
    </MobileAction>
    <view v-if="model || (error && uploadRecovery)" class="mobile-avatar-editor__actions">
      <MobileAction v-if="model" variant="link" :disabled="disabled || busy" @click="reset">
        <text class="mobile-avatar-editor__action-label">恢复默认头像</text>
      </MobileAction>
      <MobileAction v-if="error && uploadRecovery" variant="link" :disabled="disabled || busy" @click="recoverUpload">
        <text class="mobile-avatar-editor__action-label">{{ recoveryLabels[uploadRecovery] }}</text>
      </MobileAction>
    </view>
    <text v-if="error" class="mobile-avatar-editor__error" role="alert">{{error}}</text>
    <!-- #ifdef H5 -->
    <teleport v-if="visible" :to="drawerHost || 'body'" :disabled="!drawerHost">
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <Teleport v-if="presented" :to="host?.selector || ''" :disabled="!host">
    <!-- #endif -->
    <view v-if="visible" ref="panel" class="mobile-avatar-editor__dialog" :style="dialogStyle" role="dialog" aria-modal="true" aria-label="调整头像" tabindex="-1">
      <!-- #ifdef H5 -->
      <MobileAvatarCropper :src="raw" :max-bytes="maxBytes" :notice="rawNotice" :normalize-unsupported-image="normalizeUnsupportedImage" @confirm="cropped" @cancel="cancelCrop" />
      <!-- #endif -->
      <!-- #ifdef APP || MP-WEIXIN -->
      <MobileNativeAvatarCropper :src="raw" :max-bytes="maxBytes" :notice="rawNotice" @confirm="cropped" @cancel="cancelCrop" />
      <!-- #endif -->
      <!-- #ifndef H5 -->
      <!-- #ifndef APP -->
      <!-- #ifndef MP-WEIXIN -->
      <view class="mobile-avatar-editor__instructions"><text class="mobile-avatar-editor__dialog-title">调整头像</text><text>拖动或双指缩放，调整头像位置</text></view>
      <wd-img-cropper ref="cropper" v-model="visible" :img-src="raw" aspect-ratio="1:1" file-type="jpg" :quality=".88" :export-scale="2" disabled-rotate cancel-button-text="取消" confirm-button-text="使用头像" @confirm="cropped" @cancel="cancelCrop" @imgloaderror="cropError" />
      <MobileAction variant="icon" class="mobile-avatar-editor__rotate" aria-label="旋转头像" @click="rotate">
        <MobileIcon name="refresh" :size="24" />
      </MobileAction>
      <!-- #endif -->
      <!-- #endif -->
      <!-- #endif -->
    </view>
    <!-- #ifdef APP && VUE3-VAPOR -->
    </Teleport>
    <!-- #endif -->
    <!-- #ifdef H5 -->
    </teleport>
    <!-- #endif -->
  </view>
</template>
<style scoped>
.mobile-avatar-editor{display:flex;flex-direction:column;gap:var(--mobile-space-2,8px);min-width:0}
.mobile-avatar-editor__row.mobile-action{display:flex;align-items:center;gap:var(--mobile-space-4,16px);width:100%;padding:var(--mobile-space-2,8px) 0;min-height:88px;border-radius:var(--mobile-control-radius,12px)}
.mobile-avatar-editor__copy{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:var(--mobile-space-2,8px);line-height:1.5}
.mobile-avatar-editor__title{font-weight:650;font-size: var(--mobile-type-heading, 1rem);color:var(--mobile-workspace-ink,var(--tms-text-strong,var(--smis-text-strong)))}
.mobile-avatar-editor__hint{font-size: var(--mobile-type-label, .875rem);color:var(--mobile-workspace-muted,var(--tms-muted,var(--smis-muted)))}
.mobile-avatar-editor__actions{display:flex;align-items:center;flex-wrap:wrap;gap:var(--mobile-space-3,12px)}
.mobile-avatar-editor__error{font-size: var(--mobile-type-label, .875rem);line-height:1.5;color:var(--mobile-workspace-danger,var(--tms-red-strong,#b42318))}
.mobile-avatar-editor__dialog{position:fixed;top:0;right:0;bottom:0;left:0;z-index:500;background:#000}
/* #ifdef H5 */
.mobile-avatar-editor__dialog[popover]{inset:0;width:auto;height:auto;margin:0;padding:0;border:0;overflow:visible}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-avatar-editor__row.mobile-action{flex-direction:row;min-height:72px}
.mobile-avatar-editor__copy{margin-left:16px;margin-right:16px}
.mobile-avatar-editor__title{color:var(--mobile-workspace-ink,#172033);line-height:1.5}
.mobile-avatar-editor__hint{margin-top:6px;color:var(--mobile-workspace-muted,#66738a);line-height:1.5}
.mobile-avatar-editor__actions{flex-direction:row;margin-top:8px}
.mobile-avatar-editor__action-label{color:var(--mobile-workspace-accent,#126a5b);font-size:var(--mobile-action-link-font-size,13px);font-weight:700;line-height:1.25}
.mobile-avatar-editor__error{margin-top:8px;color:var(--mobile-workspace-danger,#b42318)}
/* #endif */
/* #ifndef APP */
.mobile-avatar-editor__row.mobile-action{text-align:start}
.mobile-avatar-editor__dialog{--wot-button-primary-bg:var(--mobile-workspace-accent,var(--tms-primary,#126a5b));--wot-button-primary-bg-active:var(--mobile-workspace-accent,var(--tms-primary,#126a5b));--wot-img-cropper-footer-padding:16px max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
.mobile-avatar-editor__instructions{position:fixed;top:max(20px,env(safe-area-inset-top));left:16px;right:16px;display:grid;gap:8px;text-align:center;color:#ffffffc9;font-size: var(--mobile-type-body, .875rem);line-height:1.5;pointer-events:none;z-index:10001}
.mobile-avatar-editor__dialog-title{font-size: var(--mobile-type-subtitle, 1.125rem);font-weight:650;color:#fff}
.mobile-avatar-editor__rotate.mobile-action{position:fixed;left:50%;transform:translateX(-50%);bottom:max(16px,env(safe-area-inset-bottom));z-index:10001;width:48px;height:48px;color:#fff;background:#ffffff20;border-radius:50%}
/* #endif */
</style>
