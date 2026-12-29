---
name: add-block
description: DragonEditor에 새 블록 타입을 추가하거나 기존 블록 타입의 동작 범위를 바꿀 때 수정해야 하는 위치 체크리스트
---

# 새 블록 타입 추가

블록 타입 분기가 여러 파일에 흩어져 있고, 빠뜨려도 빌드 오류가 나지 않는다. 먼저 성격을 정한다: **편집 가능**(text, heading, list, image, code) 또는 **편집 불가**(divider, custom, component, file).

## 필수

1. `src/runtime/type.d.mts`: `DE{Name}Block` 인터페이스, `DEBlockData` 유니온. `DEBlockMenutype`은 `DEBlockType`에서 파생되어 새 타입이 자동 포함되므로, `_addBlock`에 case를 만들지 않으면 텍스트 블록이 생성된다.
2. `src/runtime/components/Block/{Name}.vue`: props `data`, `isEdit`, `index`. 루트 하나에 `de-block de-{name}-block` 클래스, 선택 시 `selectedBlockId`/`selectedBlockIndex` 설정. 가까운 기존 블록(`Divider.vue`, `Text.vue`)의 memo 패턴을 따른다.
3. `src/runtime/utils/layout/body.ts`: `_getBody`의 switch.
4. `src/runtime/utils/data/block.ts`:
   - `_create{Name}BlockData`
   - `_getBlockType` (클래스명으로 판별, 빠지면 `text`로 간주)
   - `_arrangementContentData` (저장 전 정리)
   - `_checkDataIsEmpty`
   - `_addBlock` 또는 전용 `_add{Name}Block` (삽입은 `insertBlock` 헬퍼 사용)
5. `src/runtime/scss/var/_block.scss`: 에디터와 뷰어 스타일.

## 편집 불가 블록

- `utils/node/element.ts`: `_findFocusableBlock`의 제외 목록, `_findEditableElement`의 case.
- `utils/event/keyboard.ts`: `_globalKeyEvent`의 Backspace와 Delete **두 곳**.
- `utils/data/block.ts`: `_NON_EDITABLE_BLOCK_TYPES` 목록 (추가·이동·삭제 시 직접 선택).

## 편집 가능 블록

- `utils/node/element.ts`: `_findEditableElement`.
- `utils/data/block.ts`: `_checkCanUseIndent`, `_checkCanUseAlign`, `_checkCanUseDecoration`, `_setIndentData`.
- `utils/event/keyboard.ts`: Enter로 블록을 나누는 `_sliceAndNewTextBlock`(`text`가 아니면 heading으로 처리됨), 이웃 블록과 병합하는 `_defaultBackspaceEvent`(현재 블록에 글자가 있고 이전 블록이 text/heading/list가 아니면 **그 블록을 통째로 삭제**), `_defaultDeleteEvent`, `_listDeleteEvent`, 이동 함수 `_moveBlockDefaultEvent`.
- `utils/node/style.ts`: `_setAlign`의 타입 분기.

## 외부에서 추가하는 경우

- `components/MenuBar.vue`: 추가 메뉴 버튼.
- `components/DragonEditor.vue`의 `defineExpose`와 `type.d.mts`의 `DragonEditor` 인터페이스.
- 마크다운 붙여넣기 지원 시 `_convertMarkdownToEditor`.

## 확인

`playground/pages/index.vue`와 `view.vue`의 샘플 데이터에 블록을 넣고 `bun run dev`로 확인한다: 추가, 위/아래 화살표 이동, 앞뒤에서 Backspace/Delete, 순서 이동, 뷰어 렌더링.
