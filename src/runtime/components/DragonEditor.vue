<template>
    <div
        :id="editorId"
        class="dragon-editor"
        :class="{ '--has-menu': props.useMenuBar === true, '--mobile': editorStore.option.isMobile === true, '--hidden-parent': editorStore.status.isParentOverflowHidden === true }"
        :data-theme="props.theme"
        ref="$editor"
    >
        <MenuBar />
        <component
            :is="_getBody(props.modelValue, true)"
            ref="$body"
        />
    </div>
</template>

<script setup lang="ts">
import MenuBar from "./MenuBar.vue";
import { _getBody } from "../utils/layout";
import { useEditorStore } from "../store/editor";
import { ref, onMounted, watch, onBeforeUnmount } from "#imports";
import { onClickOutside } from "@vueuse/core";
import { _createTextBlockData, _arrangementContentData, _addBlock, _addImageBlock, _checkDataIsEmpty, _addComponentBlock, _generateId, _addFileBlock } from "../utils/data";
import { _editorMountedEvent, _editorUnmountEvent } from "../utils/event";
import { _setDecoration, _setAlign } from "../utils/node";
import type { DEContentData } from "../type.d.mts";

interface DragonEditorOption {
    modelValue: DEContentData;
    useMenuBar?: boolean;
    mediaHostURL?: string;
    isMobile?: boolean;
    theme?: "dark" | "white";
    codeBlockSpaces?: number;
    acceptImageFormat?: string;
    acceptFileFormat?: string;
    anchorTagTarget?: string;
}

const editorStore = useEditorStore();
const props = withDefaults(defineProps<DragonEditorOption>(), {
    useMenuBar: true,
    isMobile: false,
    mediaHostURL: "",
    theme: "white",
    codeBlockSpaces: 4,
    acceptImageFormat: ".jpg,.jpeg,.png,.webp,.gif",
    acceptFileFormat: "*",
    anchorTagTarget: "_blank",
});
const emit = defineEmits<{
    (e: "update:modelValue", data: DEContentData): void;
    (e: "uploadImageEvent", files: File[]): void;
    (e: "uploadFileEvent", files: File[]): void;
}>();
const editorId = ref<string>("");
const $body = ref<HTMLDivElement | null>(null);
const $editor = ref<HTMLDivElement | null>(null);

// 옵션 저장
editorStore.option.isMobile = props.isMobile;
editorStore.option.mediaHostURL = props.mediaHostURL;
editorStore.option.codeBlockSpaces = props.codeBlockSpaces;
editorStore.option.acceptImageFormat = props.acceptImageFormat;
editorStore.option.acceptFileFormat = props.acceptFileFormat;
editorStore.option.anchorTagTarget = props.anchorTagTarget;

// 신규데이터 적용 함수
function updateEditorData(data: DEContentData): void {
    emit("update:modelValue", _arrangementContentData(data));
}

// 데이터 없는경우 텍스트 블럭 생성
function ifEmptyUpdateData(): void {
    if (props.modelValue.length === 0) {
        emit("update:modelValue", [_createTextBlockData()]);
    }
}

// 이미지 업로드 함수 래핑
function uploadImage(files: File[]): void {
    emit("uploadImageEvent", files);
}

// 파일 업로드 함수 래핑
function uploadFile(files: File[]): void {
    emit("uploadFileEvent", files);
}

// 선택 위치를 외부 삽입용 index에 동기화 (선택 해제(-1)는 반영하지 않는다)
watch(
    () => editorStore.selectedBlockIndex,
    (index) => {
        if (index !== -1) {
            editorStore.tempBlockIndex = index;
        }
    },
    { flush: "sync" }
);

onClickOutside($editor, () => {
    editorStore.selectedBlockIndex = -1;
    editorStore.selectedBlockId = "";
});

defineExpose({
    addBlock: _addBlock,
    addImageBlock: _addImageBlock,
    addFileBlock: _addFileBlock,
    updateLayout: _editorMountedEvent,
    checkDataIsEmpty: _checkDataIsEmpty,
    setDecoration: (type: "bold" | "italic" | "underline" | "strikethrough" | "code") => {
        _setDecoration(`de-${type}` as DEDecorationClass);
    },
    setAlign: _setAlign,
    addComponentBlock: _addComponentBlock,
});

watch(
    () => props.modelValue,
    () => {
        // 데이터 싱크
        editorStore.data = props.modelValue;
        ifEmptyUpdateData();
    }
);

watch(
    () => props.isMobile,
    () => {
        editorStore.option.isMobile = props.isMobile;
    }
);

onMounted(() => {
    ifEmptyUpdateData();
    editorStore.data = props.modelValue;
    editorStore.element.body = $body.value;
    editorStore.element.editor = $editor.value;
    editorStore.tempBlockIndex = -1;
    editorStore.fn.updateEditorData = updateEditorData;
    editorStore.fn.uploadImage = uploadImage;
    editorStore.fn.uploadFile = uploadFile;
    _editorMountedEvent();
    editorId.value = `dragon-editor-${_generateId()}`;
});

onBeforeUnmount(() => {
    _editorUnmountEvent();
});
</script>

<style lang="scss">
@use "../scss/editor.scss";
</style>
