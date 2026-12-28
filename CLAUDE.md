# DragonEditor

Nuxt 전용 WYSIWYG 블록 에디터 모듈 (npm: `dragon-editor`). Vue 3 + Pinia + `@vueuse` + `highlight.js`.

## 폴더 구조

```
src/module.ts                 모듈 진입점: 컴포넌트/타입 등록, componentNameList 처리
src/runtime/type.d.mts        전역 타입 (DE*)
src/runtime/store/editor.ts   Pinia 스토어 (데이터, 선택 상태, 옵션, DOM 참조)
src/runtime/components/       DragonEditor, DragonEditorViewer, MenuBar, Block/*
src/runtime/utils/data/       블록 생성/정리, 마크다운 변환, 커서 계산
src/runtime/utils/event/      키보드, 붙여넣기, 커서, 마운트 이벤트
src/runtime/utils/node/       데코레이션/정렬/링크, DOM 탐색
src/runtime/utils/layout/     _getBody (블록 → VNode), 아이콘
src/runtime/utils/plugin/     highlight.js 등록
src/runtime/scss/             에디터/뷰어 스타일
playground/                   수동 확인용 Nuxt 앱 (`/` 에디터, `/view` 뷰어)
test/                         vitest + @nuxt/test-utils
```

`.nuxt`, `dist`, `node_modules`는 생성물/의존성이므로 읽지 않는다.

## 명령어

패키지 매니저는 bun (`bun.lock`). CI(`.github/workflows/npm-publish.yml`)는 GitHub 릴리스 생성 시 Node 24 + npm으로 배포한다.

| 명령 | 설명 |
| --- | --- |
| `bun run dev:prepare` | 모듈 stub 빌드 + playground 준비. 최초 1회 필요, `dist`를 덮어씀 |
| `bun run dev` | prepare 후 playground 실행 |
| `bun run prepack` | 배포용 빌드, `dist`를 덮어씀 |
| `bun run test` | vitest |

### 린트 · 타입 검사 · 배포

- 린트와 타입 검사는 에디터 플러그인으로 진행하며, 필요한 모듈을 프로젝트에 두지 않는다. `bun run lint`, `bun run test:types`의 실패는 오류로 취급하지 않고, 이를 고치려고 설정이나 의존성을 바꾸지 않는다.
- 배포는 정상 동작한다. 위 실패를 배포 문제로 판단하지 않는다.
- 린트/타입 검사 환경은 추후 개선할 수 있다. 요청이 있을 때만 작업한다.
- `bun run test`는 fixture 페이지의 `<div>basic</div>` 렌더링만 확인한다. **에디터 동작은 playground에서 직접 확인해야 한다.**

루트 `tsconfig.json`은 `playground/.nuxt/tsconfig.json`을 상속한다.

## 데이터 흐름

컨텐츠는 `DEContentData` (블록 배열)이며 `v-model`로 주고받는다.

```
editorStore.data 깊은 복사 → 수정 → editorStore.fn.updateEditorData(newData)
  → _arrangementContentData → emit("update:modelValue")
  → DragonEditor의 watch가 store.data 동기화
  → await nextTick() → 포커스/커서 복원
```

- 블록은 `_getBody`가 `h()`로 렌더링하며, `editorStore.element.body.children[i]`가 `data[i]`에 대응한다. 블록 컴포넌트는 루트 엘리먼트를 하나만 가져야 한다.
- 스토어는 하나뿐이다. 한 페이지의 여러 에디터/뷰어는 상태와 옵션을 공유한다.

## 외부 API

- 컴포넌트: `DragonEditor`, `DragonEditorViewer`
- expose: `addBlock`, `addImageBlock`, `addFileBlock`, `addComponentBlock`, `setDecoration`, `setAlign`, `updateLayout`, `checkDataIsEmpty`
- emit: `update:modelValue`, `uploadImageEvent`, `uploadFileEvent`
- 모듈 옵션: `componentNameList` (component 블록에서 쓸 컴포넌트를 전역 등록)

저장된 사용자 데이터와 외부 코드가 의존하므로 블록 데이터 구조, expose, `de-*` 클래스명 변경은 호환성을 확인한다.

## 코드 컨벤션

- 들여쓰기 4칸 (`.prettierrc`와 실제 코드 기준. `.editorconfig`의 2칸은 따르지 않음), 큰따옴표, 세미콜론.
- 공용 유틸 함수는 `_` 접두어, DOM 참조 변수는 `$` 접두어.
- 타입은 `DE` 접두어, CSS 클래스는 `de-`, 상태 modifier는 `--`.
- 비교는 `=== true`처럼 명시적으로 작성.
- 주석은 한국어. 콘솔 에러는 `[Dragon Editor]:` 접두어.
- 자동 import가 꺼져 있음(`.nuxtrc`). 명시적으로 import한다.
- `currunt`, `preveious`, `Editorble` 같은 철자는 기존 식별자다. 작업과 무관하게 고치지 않는다.
- 커밋 메시지: `feat:`, `fix:`, `refactor:`. 작업 브랜치 `dev`, 기본 브랜치 `main`.
