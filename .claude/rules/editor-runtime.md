---
paths:
  - "src/runtime/**/*.{ts,mts,vue}"
  - "src/module.ts"
---

# 에디터 런타임 수정 규칙

## 렌더링 고정 (memo freeze)

contenteditable 커서가 튀지 않도록, 편집 중인 블록은 memo key가 `"frozen"`이 되어 데이터가 바뀌어도 다시 그리지 않는다.

- 편집 중인 블록의 내용을 코드로 바꿔 화면에 반영하려면: 선택 해제(`abortEdit`) → `updateEditorData` → `await nextTick()` → 다시 선택(`setEdit`).
- 일부 블록은 `frozen-{classList}-{depth|level|maxWidth}`처럼 key에 속성을 포함한다. 편집 중에도 반영해야 하는 속성을 추가하면 key에도 넣는다.
- `List.vue`는 블록이 아니라 항목 단위(`childId`)로 고정하며, `abortEdit`가 스토어 선택 상태를 건드리지 않고 `memoCache`를 비운다.

## 데이터 변경

- `editorStore.data`를 직접 수정하지 말고 `JSON.parse(JSON.stringify(...))`로 복사한 뒤 `editorStore.fn.updateEditorData()`를 호출한다. 컴포넌트 블록의 `props`도 JSON 직렬화가 가능해야 한다.
- DOM을 다시 읽거나 포커스를 옮기기 전에 `await nextTick()`.
- 커서/선택 영역을 쓰기 전에 `_updateCursorData()`로 갱신한다.

- 외부 삽입 위치는 `selectedBlockIndex`가 아니라 `tempBlockIndex`를 쓴다. 바깥 클릭으로 초기화되지 않으며, `DragonEditor.vue`의 watch와 `_updateCursorData`가 동기화한다.

## 키 입력

- `event.isComposing`, `"Process"`, `"Unidentified"` 검사를 유지한다. 한글 IME 조합 중 이벤트가 중복 처리된다.
- `_hotKeyEvent`의 한글 자판 분기(`ㅠ`, `ㅑ` 등)를 유지한다.

## 타입 (`type.d.mts`)

`module.ts`가 이 파일을 **텍스트로 읽어** 줄 시작의 `export`를 지우고 `declare global`에 넣는다.

- 선언은 줄 맨 앞의 `export`로 시작한다.
- `import` 문을 추가하지 않는다.
- 일부 파일이 `DE*` 타입을 import 없이 쓰는 것은 전역 타입이기 때문이다.

## 그 외

- 이미지 `src`: `_addImageBlock`은 `mediaHostURL`을 붙이고, `_arrangementContentData`가 저장 전에 제거하며, 렌더링 때 다시 붙인다.
- `_addBlock`에는 `file`, `component` 분기가 없어 텍스트 블록이 생성된다. `_addFileBlock`, `_addComponentBlock`을 사용한다.
- 붙여넣기는 `navigator.clipboard`를 사용하므로 보안 컨텍스트(https, localhost)가 필요하다.
- 코드 블록 언어 추가: `utils/plugin/highlight.ts`의 `registerLanguage`(또는 `registerAliases`)와 `store/editor.ts`의 `codeBlockLanguageList`를 함께 수정한다. 마크다운 약칭은 `utils/data/markdown.ts`의 `LANGUAGE_ALIASES`.
- 마크다운 변환 결과는 `v-html`로 출력된다. 새 구문을 추가할 때 텍스트와 속성값을 이스케이프하고, 태그를 중첩하지 않는 평면 구조를 유지한다.
